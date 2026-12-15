/**
 * StageSceneNative — the Learner Stage `manipulate` renderer for Expo,
 * driven by the SAME pure scene engine as the web Stage
 * (`@aivo/stage-engine/scene-engine`): both dialects (hero manipulatives +
 * container, topic sources + zones/bins/tiles), tap-tap as the primary
 * touch path plus direct drag (core PanResponder — no extra deps), the
 * number pad, ten-frame scaffold, coach + nudge/strategy/show-me ladder,
 * theme worlds (expo-linear-gradient) with the three swappable packs,
 * read-aloud via expo-speech, and the instruction/working/celebration
 * phases.
 *
 * Positions are percentages of a 1280×800-proportioned box scaled to the
 * device (ADR-002; floor 0.55 with horizontal pan so targets stay
 * tappable). Correctness is the SERVER's (C03): the Stage renders a
 * `ClientSceneSpec` with no scoring key, submits the raw board snapshot on
 * every check (`snapshotAnswer`) and renders the verdict that comes back
 * (`applyVerdict`); until then the scene is awaiting, and a submission
 * that never reaches the server is marked unverified — saved here, never a
 * win. Sound cues are optional by contract and are not played natively
 * (no audio dependency); the lights and lit states carry every beat.
 * Incorrect answers never clear the learner's work.
 */
import * as React from "react";
import { AccessibilityInfo, PanResponder, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../ApprovedType";
import { LinearGradient } from "expo-linear-gradient";
import { speakStageText } from "./stageSpeech";
import type { AnswerResponse, ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { isAnswerNotSent, type AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import { REGISTER_PROFILES, resolveRegister, type AgeBand } from "@aivo/learner-ui/presentation";
import {
  applyVerdict,
  helpRung,
  initScene,
  itemAriaLabel,
  markUnverified,
  padInput,
  placeItem,
  placedCount,
  promptLine,
  releaseSoft,
  resumeWorking,
  selectItem,
  snapshotAnswer,
  switchTheme,
  tapZone,
  toInstruction,
  toWorking,
  type SceneEngineState,
  type ServerSceneVerdict,
} from "@aivo/stage-engine/scene-engine";
import { nearestZone } from "@aivo/stage-engine/geometry";
import { STAGE_THEME_KEYS, getThemePack } from "@aivo/stage-engine/theme-packs";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";
import { C, colorWithAlpha } from "@mobile/theme";
import { StageShowMeTrace } from "./StageShowMeTrace.native";
import { hasUnfilledMathSlot, type MathKeypadCapabilities } from "@aivo/learner-ui/math-keypad";
import { MathKeypadNative } from "../MathKeypadNative";
import type { ShowMePlan } from "@aivo/stage-engine/scene-engine";

export interface StageSceneNativeProps {
  step: ClientStep;
  revision?: number | null;
  /** The wire scene (no scoring key). */
  scene: ClientSceneSpec;
  learnerAgeBand?: AgeBand | null;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  /** Submit the raw snapshot for SERVER grading; resolves with the verdict (null = sent, none landed; AnswerNotSent = refused, a no-op). */
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: "tap" | "type" | "voice",
    opts?: { hintsUsed?: number },
  ) => Promise<StageVerdict | AnswerNotSent | null | void>;
  /** LearnerEvent stream (same contract as web StageScene.onLearnerEvent):
   *  stage_* events persisted per session by the caller. */
  onLearnerEvent?: (type: string, payload: Record<string, string | number | boolean>) => void;
  /**
   * "I'm stuck" (C03, same contract as web StageScene.onStuck): the SERVER's
   * next support rung — recorded server-side, returns the stored scene's
   * nudge / another way. Every help rung asks it first.
   */
  onStuck?: () => Promise<StuckSupport | null | void> | StuckSupport | null | void;
  /**
   * D01 §1: the screen's connectivity (same contract as web StageScene.online).
   * `false` → a lost response is the OFFLINE awaiting state this Stage owns
   * (polite, "back online", its own "Send it again"); `true` → an ONLINE
   * loss: the screen's sync card carries the alert + "Try again", so this
   * overlay is a short polite status with only "Change my answer". Absent →
   * the offline treatment as before.
   */
  online?: boolean;
  /**
   * D01 §1: the verdict the HOST landed for this step's last attempt (the
   * sync card's "Try again", the reconnect resend): rendered exactly like a
   * verdict from this Stage's own submission, only while an unverified
   * snapshot is held, once per attempt key.
   *
   * Fix 8: `restored: true` marks the verdict of an attempt the host rebuilt
   * from the device record after an app restart and resent itself — no Stage
   * instance holds that snapshot, so it is applied to the fresh board once
   * the learner is working (deferred past the load / instruction beats).
   */
  hostVerdict?: { attemptKey: string; verdict: StageVerdict; restored?: boolean } | null;
  /** D01 §1: "Change my answer" — the host forgets the resend of the abandoned snapshot. */
  onDiscardUnverified?: () => void;
}

/** The verdict fields the Stage renders (win = `feedback`, wrong #1 nudge = `revealHint`). */
type StageVerdict = Pick<AnswerResponse, "result" | "reveal" | "feedback"> &
  Partial<Pick<AnswerResponse, "revealHint" | "revealAnotherWay" | "responseInterpretation">>;

/** One support rung the SERVER served. */
export interface StuckSupport {
  kind: string;
  text: string;
}

const DESIGN_W = 1280;
const DESIGN_H = 800;
const MIN_SCALE = 0.55;
const RING_COLORS = [C.primaryTint, C.cyanBright];

const WORLD_GRADIENTS: Record<string, [string, string, string, string]> = {
  space: [C.canvasNight, C.indigoNight, C.indigoDarkest, C.indigoDeeper],
  ocean: [C.cyanNight, C.cyanDeeper, C.cyanDeep, C.cyan],
  dinosaurs: [C.successInkDeepest, C.successInkDeep, C.successInk, C.green],
};

export function StageSceneNative({ step, revision, scene, learnerAgeBand, tutor, awaitingNext, onAnswer, onLearnerEvent, onStuck, online, hostVerdict, onDiscardUnverified }: StageSceneNativeProps) {
  const t = useTranslations("learner.lesson");
  const [state, setState] = React.useState<SceneEngineState>(() => initScene(scene));
  const [hostWidth, setHostWidth] = React.useState(0);
  const [hoverZone, setHoverZone] = React.useState(-1);
  const [dragId, setDragId] = React.useState<string | null>(null);
  const [reduceMotion, setReduceMotion] = React.useState(false);
  const traceScope = React.useMemo(() => ({}), [scene, step.id, revision]);
  const scopeRef = React.useRef(traceScope); scopeRef.current = traceScope;
  const [trace, setTrace] = React.useState<{ scope: object; plan: ShowMePlan } | null>(null);
  const reg = resolveRegister({ learnerAge: learnerAgeBand ?? null, contentBand: scene.band });
  const registerProfile = REGISTER_PROFILES[reg.register];
  /** One snapshot on the wire at a time. */
  const submittingRef = React.useRef(false);
  /** One help request on the wire at a time. */
  const helpPendingRef = React.useRef(false);
  const mountedRef = React.useRef(true);
  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  /** The value the server revealed on solve-together (rendered in the celebration). */
  const [revealedValue, setRevealedValue] = React.useState<string | null>(null);
  const stateRef = React.useRef(state);
  stateRef.current = state;

  // LearnerEvent stream — identical payload shapes to the web StageScene
  // (stage_drop/stage_tap_count/stage_answer_submit/stage_help_request, every
  // payload stamped with the sceneId).
  const onLearnerEventRef = React.useRef(onLearnerEvent);
  onLearnerEventRef.current = onLearnerEvent;
  const emitEvent = React.useCallback(
    (type: string, payload: Record<string, string | number | boolean> = {}) => {
      onLearnerEventRef.current?.(type, { sceneId: scene.sceneId, ...payload });
    },
    [scene.sceneId],
  );

  const pack = getThemePack(state.themeKey);
  const prompt = promptLine(scene, pack);
  const gradient = WORLD_GRADIENTS[state.themeKey] ?? WORLD_GRADIENTS.space;

  React.useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  // loading → instruction after the load beat (shortened under reduce motion).
  React.useEffect(() => {
    const timer = setTimeout(() => setState((s) => toInstruction(s)), reduceMotion ? 150 : 900);
    return () => clearTimeout(timer);
  }, [reduceMotion]);

  // Soft-dim auto-release (1.6 s) — work stays on the board.
  React.useEffect(() => {
    if (!state.soft) return;
    const timer = setTimeout(() => setState((s) => releaseSoft(s)), 1600);
    return () => clearTimeout(timer);
  }, [state.soft]);

  const scale = hostWidth > 0 ? Math.max(MIN_SCALE, hostWidth / DESIGN_W) : MIN_SCALE;
  const stageW = DESIGN_W * scale;
  const stageH = DESIGN_H * scale;
  const px = (percentX: number) => (percentX / 100) * stageW;
  const py = (percentY: number) => (percentY / 100) * stageH;

  const toServerVerdict = (result: AnswerResponse["result"]): ServerSceneVerdict =>
    result === "incorrect" ? "incorrect" : result === "support" ? "support" : result === "accepted" ? "accepted" : "correct";

  /** Send one raw snapshot; render whatever the SERVER says (never a local grade). */
  const submitSnapshot = React.useCallback(
    async (response: SceneResponse, hintsUsed: number, attempts: number) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      let verdict: StageVerdict | AnswerNotSent | null = null;
      try {
        verdict = (await onAnswer({ sceneResponse: response }, "tap", { hintsUsed })) ?? null;
      } catch {
        verdict = null;
      } finally {
        submittingRef.current = false;
      }
      if (!mountedRef.current) return;
      if (isAnswerNotSent(verdict)) {
        // Refused by the host (busy / advanced): not offline — back to work.
        setState((s) => resumeWorking(s));
        return;
      }
      if (!verdict) {
        // Sent, no verdict landed: awaiting verification — the work stays on
        // the board, never celebrated or credited, same snapshot resent.
        setState((s) => markUnverified(s, response, online === true ? t("stage.unverifiedOnline") : t("stage.unverified")));
        return;
      }
      renderLandedVerdictRef.current(verdict, attempts);
    },
    [onAnswer, t, online],
  );

  /** Render a landed verdict on the board — from this Stage's own submission or the host's resend. */
  const renderLandedVerdict = (landed: StageVerdict, attempts: number) => {
    const interpretation = landed.responseInterpretation;
    if (
      interpretation?.version === "numeric-interpretation/v1" &&
      interpretation.status !== "valid"
    ) {
      setRevealedValue(null);
      setState((s) => resumeWorking(s));
      return;
    }
    emitEvent("stage_answer_submit", { verdict: landed.result, attempts: attempts + 1 });
    const revealed = landed.result === "support" ? landed.reveal?.sceneResponse?.value : undefined;
    setRevealedValue(revealed === undefined ? null : String(revealed));
    // Celebration line = the verdict's feedback (the scene's win, never on
    // the wire); wrong #1 nudge = the verdict's revealHint (recorded server-side).
    const copy = { feedback: landed.feedback, revealHint: landed.revealHint ?? null };
    setState((s) => applyVerdict(s, toServerVerdict(landed.result), copy).state);
  };
  const renderLandedVerdictRef = React.useRef(renderLandedVerdict);
  renderLandedVerdictRef.current = renderLandedVerdict;

  // D01 §1: a verdict the HOST landed for the snapshot this Stage holds as
  // unverified (the sync card's "Try again", the reconnect resend of the same
  // attempt key) renders exactly like one from the Stage's own submission —
  // once per attempt key, and only while an unverified snapshot is held.
  // Fix 8: a RESTORED verdict (the host resent an attempt rebuilt from the
  // device record; no snapshot of this instance) is applied to the fresh
  // board — at once while working, else once the learner gets there (the
  // load / instruction beats are never skipped) — same rule as web.
  const appliedHostKeyRef = React.useRef<string | null>(null);
  const deferredRestoredVerdictRef = React.useRef<StageVerdict | null>(null);
  const hostKey = hostVerdict?.attemptKey ?? null;
  React.useEffect(() => {
    if (!hostVerdict) {
      deferredRestoredVerdictRef.current = null;
      return;
    }
    if (!hostKey || appliedHostKeyRef.current === hostKey) return;
    appliedHostKeyRef.current = hostKey;
    const held = stateRef.current;
    if (held.phase === "awaiting" && held.unverified) {
      renderLandedVerdictRef.current(hostVerdict.verdict, held.attempts);
      return;
    }
    if (hostVerdict.restored !== true) return;
    if (held.phase === "working") {
      renderLandedVerdictRef.current(hostVerdict.verdict, held.attempts);
      return;
    }
    if (held.phase === "loading" || held.phase === "instruction") deferredRestoredVerdictRef.current = hostVerdict.verdict;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostKey]);
  React.useEffect(() => {
    if (state.phase !== "working" || !deferredRestoredVerdictRef.current) return;
    const verdict = deferredRestoredVerdictRef.current;
    deferredRestoredVerdictRef.current = null;
    renderLandedVerdictRef.current(verdict, state.attempts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase]);

  const runCheck = () => {
    if (awaitingNext || submittingRef.current || stateRef.current.phase !== "working") return;
    const outcome = snapshotAnswer(stateRef.current);
    setState(outcome.state);
    if (outcome.kind !== "submit") return;
    void submitSnapshot(outcome.response, outcome.state.helpUsed, outcome.state.attempts);
  };

  /** Resend the SAME unverified snapshot (offline retry). */
  const retryUnverified = () => {
    const pending = stateRef.current.unverified;
    if (!pending || submittingRef.current) return;
    setState((s) => ({ ...s, coach: t("stage.checking") }));
    void submitSnapshot(pending, stateRef.current.helpUsed, stateRef.current.attempts);
  };

  /** "Change my answer": back to work, and the host forgets the resend. */
  const discardUnverified = () => {
    setState((s) => resumeWorking(s));
    onDiscardUnverified?.();
  };

  const handleTapZone = (zoneIndex: number) => {
    // tapZone places the SELECTED item — capture its id for the drop event.
    const itemId = stateRef.current.selectedId;
    const result = tapZone(stateRef.current, zoneIndex);
    if (result.ok) {
      setState(result.state);
      if (itemId) emitEvent("stage_drop", { itemId, zone: zoneIndex, order: result.order });
    }
  };

  const handleTapItem = (id: string) => {
    // Web parity: tapping an already-placed counted item replays its count
    // (stage_tap_count); tapping an unplaced item selects it for tap-tap.
    const item = stateRef.current.items.find((it) => it.id === id);
    if (item && item.zone >= 0) {
      if (item.badge > 0) emitEvent("stage_tap_count", { itemId: id, count: item.badge });
      return;
    }
    setState((s) => selectItem(s, id));
  };

  /**
   * Open a help rung: the SERVER is asked first (records the rung, returns
   * the stored scene's line — nudge for rung 0, another-way for rung 1);
   * without a served line the engine speaks the theme nudge / strategy.
   */
  const help = async (rung: 0 | 1 | 2) => {
    if (helpPendingRef.current) return;
    helpPendingRef.current = true;
    const requestScope = traceScope;
    let support: StuckSupport | null = null;
    try {
      support = (await onStuck?.()) ?? null;
    } catch {
      support = null;
    } finally {
      helpPendingRef.current = false;
    }
    if (!mountedRef.current || scopeRef.current !== requestScope) return;
    const served =
      rung === 0 && support?.kind === "hint" ? support.text : rung === 1 && support?.kind === "another_way" ? support.text : null;
    const result = helpRung(stateRef.current, rung, served);
    setState(result.state);
    emitEvent("stage_help_request", { rung, served: support !== null });
    setTrace(result.showMe ? { scope: requestScope, plan: result.showMe } : null);
  };

  const readAloud = () => {
    speakStageText(prompt);
  };

  // Direct drag (core PanResponder). Tap-tap stays the primary path: a
  // press without movement falls through to select — same as the web.
  const dragPositions = React.useRef(new Map<string, { x: number; y: number }>());
  const makePanResponder = (id: string) =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => {
        const item = stateRef.current.items.find((it) => it.id === id);
        return !!item && !item.prePlaced && stateRef.current.phase === "working" && !awaitingNext;
      },
      onMoveShouldSetPanResponder: (_evt, g) => Math.abs(g.dx) + Math.abs(g.dy) > 8,
      onPanResponderGrant: () => {
        const item = stateRef.current.items.find((it) => it.id === id);
        if (item) dragPositions.current.set(id, { ...item.position });
        emitEvent("stage_drag_start", { itemId: id });
      },
      onPanResponderMove: (_evt, g) => {
        const item = stateRef.current.items.find((it) => it.id === id);
        const origin = dragPositions.current.get(id);
        if (!item || !origin) return;
        const x = origin.x + (g.dx / stageW) * 100;
        const y = origin.y + (g.dy / stageH) * 100;
        setDragId(id);
        setState((s) => ({
          ...s,
          items: s.items.map((it) => (it.id === id ? { ...it, position: { x, y } } : it)),
        }));
        const occupied = new Set(
          stateRef.current.items.filter((it) => it.zone >= 0 && it.id !== id).map((it) => it.zone),
        );
        setHoverZone(nearestZone(x, y, stateRef.current.zones.map((z) => z.center), occupied));
      },
      onPanResponderRelease: (_evt, g) => {
        setDragId(null);
        const moved = Math.abs(g.dx) + Math.abs(g.dy) > 8;
        const item = stateRef.current.items.find((it) => it.id === id);
        if (!item) return;
        if (!moved) {
          handleTapItem(id);
          setHoverZone(-1);
          return;
        }
        const occupied = new Set(
          stateRef.current.items.filter((it) => it.zone >= 0 && it.id !== id).map((it) => it.zone),
        );
        const target = nearestZone(
          item.position.x,
          item.position.y,
          stateRef.current.zones.map((z) => z.center),
          occupied,
        );
        if (target >= 0) {
          const placed = placeItem(stateRef.current, id, target);
          if (placed.ok) {
            setState(placed.state);
            emitEvent("stage_drop", { itemId: id, zone: target, order: placed.order });
          } else setState((s) => ({ ...s, items: s.items.map((it) => (it.id === id ? { ...it, position: it.home } : it)) }));
        } else {
          setState((s) => ({
            ...s,
            items: s.items.map((it) => (it.id === id ? { ...it, position: it.home, zone: -1, badge: 0 } : it)),
          }));
        }
        setHoverZone(-1);
      },
    });
  const respondersRef = React.useRef(new Map<string, ReturnType<typeof PanResponder.create>>());
  const responderFor = (id: string) => {
    let responder = respondersRef.current.get(id);
    if (!responder) {
      responder = makePanResponder(id);
      respondersRef.current.set(id, responder);
    }
    return responder;
  };

  const beginWorking = () => setState((s) => toWorking(s));

  const itemSize = Math.max(44, 76 * scale);
  const zoneSize = Math.max(48, 84 * scale);
  const showPad = state.phase === "working" && scene.answer.kind !== "placement" && scene.answer.kind !== "none";
  const ladderLabels = [t("ladderHint"), t("ladderStrategy"), t("ladderShowMe")];

  return (
    <View style={n.card} onLayout={(e) => setHostWidth(e.nativeEvent.layout.width)}>
      <ScrollView horizontal={stageW > hostWidth + 1} showsHorizontalScrollIndicator={false} bounces={false}>
        <View style={{ width: stageW, height: stageH, borderRadius: 18, overflow: "hidden" }}>
          <LinearGradient colors={gradient} style={StyleSheet.absoluteFill} />

          {/* container panel (hero scenes) */}
          {scene.container ? (
            <View
              style={[n.containerPanel, { left: px(44), top: py(46), width: px(44), height: py(26) }]}
              accessibilityElementsHidden
            >
              <Text style={n.containerLabel}>
                {scene.container.label ?? pack.container} · {t("stage.spaces", { count: state.zones.length })}
              </Text>
            </View>
          ) : null}

          {/* drop zones — switch-scan targets (design §10). The absolute
              placement lives on the ScanTarget wrapper so the highlight ring
              lands exactly on the zone and the geometry is unchanged. */}
          {state.zones.map((zone) => {
            const eligible = hoverZone === zone.index || (state.selectedId != null && zone.filled < zone.capacity);
            const filled = zone.filled > 0;
            const zoneLabel = `${zone.label ?? `${pack.zoneWord} ${zone.index + 1}`} — ${filled ? t("stage.zoneFilled") : t("stage.zoneEmpty")}`;
            return (
              <ScanTarget
                key={zone.index}
                onActivate={() => handleTapZone(zone.index)}
                label={zoneLabel}
                enabled={!awaitingNext && state.phase === "working"}
                radius={zoneSize / 2}
                style={{
                  position: "absolute",
                  left: px(zone.center.x) - zoneSize / 2,
                  top: py(zone.center.y) - zoneSize / 2,
                  width: zoneSize,
                  height: zoneSize,
                  zIndex: 2,
                }}
              >
                <Pressable
                  onPress={() => handleTapZone(zone.index)}
                  accessibilityRole="button"
                  accessibilityLabel={zoneLabel}
                  style={[
                    n.zone,
                    {
                      width: "100%",
                      height: "100%",
                      borderRadius: zoneSize / 2,
                      borderStyle: filled ? "solid" : "dashed",
                      borderColor: eligible ? pack.accent : filled ? "rgba(255,255,255,.25)" : "rgba(255,255,255,.45)",
                      backgroundColor: eligible ? "rgba(255,255,255,.22)" : filled ? "rgba(255,255,255,.08)" : "rgba(255,255,255,.05)",
                    },
                  ]}
                >
                  {!filled ? <Text style={n.zoneGhost}>{zone.emoji ?? zone.index + 1}</Text> : null}
                  {zone.bin && zone.label ? <Text style={n.zoneLabel}>{zone.label}</Text> : null}
                  {zone.sublabel ? <Text style={n.zoneLabel}>{zone.sublabel}</Text> : null}
                </Pressable>
              </ScanTarget>
            );
          })}

          {/* manipulatives — tap-tap select is the scannable action (the drag
              path stays on the inner view's PanResponder, untouched). */}
          {state.items.map((item) => {
            const selected = state.selectedId === item.id;
            const isText = item.label.length > 2;
            return (
              <ScanTarget
                key={item.id}
                onActivate={() => handleTapItem(item.id)}
                label={itemAriaLabel(state, item.id)}
                enabled={!awaitingNext && state.phase === "working" && !item.prePlaced}
                radius={itemSize / 2}
                style={{
                  position: "absolute",
                  left: px(item.position.x) - itemSize / 2,
                  top: py(item.position.y) - itemSize / 2,
                  width: itemSize,
                  height: itemSize,
                  zIndex: dragId === item.id ? 12 : 5,
                }}
              >
                <View
                  {...responderFor(item.id).panHandlers}
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel={itemAriaLabel(state, item.id)}
                  style={[
                    n.item,
                    {
                      width: "100%",
                      height: "100%",
                      borderRadius: itemSize / 2,
                      borderColor: RING_COLORS[item.group] ?? RING_COLORS[0],
                      transform: [{ scale: dragId === item.id ? 1.14 : selected ? 1.1 : item.zone >= 0 ? 0.94 : 1 }],
                    },
                    selected && n.itemSelected,
                  ]}
                >
                  <Text style={isText ? n.itemText : { fontSize: itemSize * 0.5 }}>{item.label}</Text>
                  {item.badge > 0 ? (
                    <View style={n.badge}>
                      <Text style={n.badgeText}>{item.badge}</Text>
                    </View>
                  ) : null}
                </View>
              </ScanTarget>
            );
          })}

          {trace?.scope === traceScope && <StageShowMeTrace plan={trace.plan} reducedMotion={reduceMotion || registerProfile.quietMotion} width={stageW} height={stageH} itemSize={itemSize} />}

          {/* soft (incorrect) dim — work stays on the board */}
          {state.soft ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(15,23,42,.28)" }]} /> : null}

          {/* ten-frame scaffold */}
          {state.scaffoldOn && state.phase === "working" ? (
            <View style={[n.scaffold, { right: 10, bottom: 10 }]} accessibilityLabel={t("stage.a11yTenFrame", { filled: placedCount(state) })}>
              <Text style={n.scaffoldTitle}>✦ {t("stage.tenFrame")}</Text>
              <View style={n.tenFrame}>
                {Array.from({ length: 10 }, (_, i) => (
                  <View key={i} style={[n.tenCell, i < placedCount(state) && { backgroundColor: C.primary }]} />
                ))}
              </View>
            </View>
          ) : null}

          {/* celebration overlay */}
          {state.phase === "celebration" ? (
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, n.celebrate]}>
              {!reduceMotion && !registerProfile.quietMotion ? (
                <Text style={n.celebrateParts} testID="stage-celebration-particles">{pack.parts.join("  ")}</Text>
              ) : null}
              {/* Solve-together: the SERVER's revealed answer, never a local one. */}
              {revealedValue !== null || state.entry !== "" ? <Text style={n.celebrateBig}>{revealedValue ?? state.entry}</Text> : null}
              {revealedValue !== null ? <Text style={n.celebrateLine}>{t("stage.revealedAnswer", { value: revealedValue })}</Text> : null}
              <Text style={n.celebrateLine} accessibilityLiveRegion="polite">
                {state.coach}
              </Text>
            </View>
          ) : null}

          {/* instruction overlay */}
          {state.phase === "instruction" ? (
            <View style={[StyleSheet.absoluteFill, n.instructionWrap]}>
              <View style={n.instructionCard}>
                <Text style={n.instructionEyebrow}>
                  {pack.name} · {scene.skill}
                </Text>
                <Text style={n.instructionPrompt}>{prompt}</Text>
                <View style={n.instructionRow}>
                  <ScanTarget onActivate={readAloud} label={t("stage.a11yReadAloud")} radius={23}>
                    <Pressable onPress={readAloud} accessibilityRole="button" accessibilityLabel={t("stage.a11yReadAloud")} style={n.speakBtn}>
                      <Text style={{ fontSize: 18 }}>🔊</Text>
                    </Pressable>
                  </ScanTarget>
                  <ScanTarget onActivate={beginWorking} label={t("stage.letsGo")} radius={999}>
                    <Pressable
                      onPress={beginWorking}
                      accessibilityRole="button"
                      style={n.goBtn}
                    >
                      <Text style={n.goBtnText}>{t("stage.letsGo")}</Text>
                    </Pressable>
                  </ScanTarget>
                </View>
              </View>
            </View>
          ) : null}

          {/* loading */}
          {state.phase === "loading" ? (
            <View style={[StyleSheet.absoluteFill, n.loading]}>
              <Text style={{ fontSize: 34 }}>{pack.mover}</Text>
              <Text style={n.loadingText} accessibilityLiveRegion="polite">
                {pack.loadText}
              </Text>
            </View>
          ) : null}

          {/* theme dots (swappable packs only) */}
          {scene.theme in WORLD_GRADIENTS ? (
            <View style={n.themeDots}>
              {STAGE_THEME_KEYS.map((key) => {
                const themePack = getThemePack(key);
                const pick = () => setState((s) => switchTheme(s, key));
                return (
                  <ScanTarget key={key} onActivate={pick} label={t("stage.a11yTheme", { name: themePack.name })} radius={11}>
                    <Pressable
                      onPress={pick}
                      hitSlop={{ top: 11, bottom: 11, left: 11, right: 11 }}
                      accessibilityRole="button"
                      accessibilityLabel={t("stage.a11yTheme", { name: themePack.name })}
                      style={[n.themeDot, { backgroundColor: themePack.dot, borderColor: state.themeKey === key ? "#fff" : "transparent" }]}
                    />
                  </ScanTarget>
                );
              })}
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* prompt + read-aloud (below the stage on small screens) */}
      {state.phase === "working" || state.phase === "celebration" ? (
        <View style={n.promptRow}>
          <ScanTarget onActivate={readAloud} label={t("stage.a11yReadAloud")} radius={22}>
            <Pressable onPress={readAloud} accessibilityRole="button" accessibilityLabel={t("stage.a11yReadAloud")} style={n.speakBtnLight}>
              <Text style={{ fontSize: 16 }}>🔊</Text>
            </Pressable>
          </ScanTarget>
          <Text style={n.promptText}>{prompt}</Text>
        </View>
      ) : null}

      {/* awaiting verification: in flight, or saved here until the server can check it.
          D01 §1: OFFLINE (online !== true) the Stage owns the state — "back online" copy and its
          own "Send it again"; ONLINE the screen's sync card is the alert + "Try again", so this
          stays a short polite status with only "Change my answer" (one retry per tap). */}
      {state.phase === "awaiting" ? (
        <View style={n.awaitingCard} testID="stage-awaiting">
          <Text style={n.awaitingText} accessibilityLiveRegion="polite">
            {state.unverified ? (online === true ? t("stage.unverifiedOnline") : t("stage.unverified")) : t("stage.checking")}
          </Text>
          {state.unverified ? (
            <View style={n.ladderRow}>
              {online !== true ? (
                <ScanTarget onActivate={retryUnverified} label={t("stage.retrySend")} radius={999}>
                  <Pressable onPress={retryUnverified} accessibilityRole="button" style={n.checkBtn} testID="stage-retry-send">
                    <Text style={n.checkBtnText}>{t("stage.retrySend")}</Text>
                  </Pressable>
                </ScanTarget>
              ) : null}
              <ScanTarget onActivate={discardUnverified} label={t("stage.editAnswer")} radius={999}>
                <Pressable onPress={discardUnverified} accessibilityRole="button" style={n.ladderChip} testID="stage-edit-answer">
                  <Text style={[n.ladderChipText, { color: tutor.color }]}>{t("stage.editAnswer")}</Text>
                </Pressable>
              </ScanTarget>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* coach + ladder */}
      <View style={n.coachRow}>
        <Text style={{ fontSize: 22 }} accessibilityElementsHidden>
          {tutor.emoji}
        </Text>
        <Text style={n.coachBubble} accessibilityLiveRegion="polite">
          {state.coach}
        </Text>
      </View>
      {state.phase === "working" ? (
        <View style={n.ladderRow} accessibilityLabel={t("imStuck")}>
          {ladderLabels.map((label, rung) => {
            const locked = rung > state.helpUsed;
            const operable = !(locked && rung !== 0);
            return (
              <ScanTarget key={label} onActivate={() => void help(rung as 0 | 1 | 2)} label={label} enabled={operable} radius={999}>
                <Pressable
                  disabled={!operable}
                  onPress={() => void help(rung as 0 | 1 | 2)}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !operable }}
                  style={[n.ladderChip, !operable && { opacity: 0.45 }]}
                >
                  <Text style={[n.ladderChipText, { color: tutor.color }]}>{label}</Text>
                </Pressable>
              </ScanTarget>
            );
          })}
        </View>
      ) : null}

      {/* answer dock */}
      {showPad ? (() => {
        const isRange = scene.answer.kind === "range";
        const grammar = (scene.answer as { numericGrammar?: { fraction?: boolean } }).numericGrammar;
        const allowFraction = isRange && (grammar ? Boolean(grammar.fraction) : true);
        const mathCapabilities: MathKeypadCapabilities = {
          fractions: allowFraction,
          decimals: isRange,
          negatives: isRange,
          parentheses: false,
        };
        const checkBlocked = awaitingNext || state.entry === "" || hasUnfilledMathSlot(state.entry);
        return (
          <View style={n.dock}>
            <View style={n.dockHeader}>
              <Text style={n.dockLabel}>{t("stage.myAnswer")}</Text>
              <Text style={n.dockEntry} accessibilityLiveRegion="polite">
                {state.entry === "" ? "—" : state.entry}
              </Text>
            </View>
            <MathKeypadNative
              audience="learner"
              register={reg.register}
              disabled={awaitingNext}
              capabilities={mathCapabilities}
              labels={{ backspace: t("stage.a11yDelete") }}
              testIdPrefix="stage-pad-key"
              testID="stage-math-keypad-native"
              onKey={(key) => setState((s) => padInput(s, key))}
            />
            <ScanTarget onActivate={runCheck} label={t("stage.check")} enabled={!checkBlocked} radius={999}>
              <Pressable
                onPress={runCheck}
                disabled={checkBlocked}
                accessibilityRole="button"
                style={[n.checkBtn, checkBlocked && { opacity: 0.55 }]}
              >
                <Text style={n.checkBtnText}>{t("stage.check")}</Text>
              </Pressable>
            </ScanTarget>
          </View>
        );
      })() : null}
      {state.phase === "working" && scene.answer.kind === "placement" ? (
        <ScanTarget onActivate={runCheck} label={t("stage.check")} enabled={!awaitingNext} radius={999}>
          <Pressable onPress={runCheck} disabled={awaitingNext} accessibilityRole="button" style={[n.checkBtn, awaitingNext && { opacity: 0.55 }]}>
            <Text style={n.checkBtnText}>{t("stage.check")}</Text>
          </Pressable>
        </ScanTarget>
      ) : null}
    </View>
  );
}

const n = StyleSheet.create({
  card: { gap: 10 },
  awaitingCard: { gap: 8, borderRadius: 16, padding: 12, backgroundColor: "rgba(255,255,255,.96)", borderWidth: 1, borderColor: "rgba(15,23,42,.08)" },
  awaitingText: { fontSize: 15, fontWeight: "800", color: C.slateInk, textAlign: "center" },
  containerPanel: { position: "absolute", borderRadius: 20, borderWidth: 1.5, borderColor: "rgba(255,255,255,.22)", backgroundColor: "rgba(255,255,255,.09)", padding: 8 },
  containerLabel: { color: "rgba(255,255,255,.9)", fontWeight: "700", fontSize: 13 },
  // Position/z-order live on the ScanTarget wrapper (see the zone/item
  // renderers); these keep only the visual box so the two compose cleanly.
  zone: { borderWidth: 3, alignItems: "center", justifyContent: "center" },
  zoneGhost: { color: "rgba(255,255,255,.4)", fontWeight: "700", fontSize: 18 },
  zoneLabel: { position: "absolute", bottom: -18, color: "rgba(255,255,255,.85)", fontWeight: "800", fontSize: 10, width: 120, textAlign: "center" },
  item: { borderWidth: 3, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,.14)" },
  itemSelected: { shadowColor: C.white, shadowOpacity: 0.9, shadowRadius: 6, elevation: 8, borderColor: C.white },
  itemText: { color: C.white, fontWeight: "800", fontSize: 13, textAlign: "center" },
  badge: { position: "absolute", right: -5, top: -5, width: 24, height: 24, borderRadius: 12, backgroundColor: C.primary, borderWidth: 2, borderColor: C.white, alignItems: "center", justifyContent: "center" },
  badgeText: { color: C.white, fontWeight: "800", fontSize: 12 },
  scaffold: { position: "absolute", backgroundColor: "rgba(255,255,255,.95)", borderRadius: 14, padding: 8 },
  scaffoldTitle: { fontSize: 10, fontWeight: "800", color: C.slateMuted, textTransform: "uppercase", marginBottom: 5 },
  tenFrame: { flexDirection: "row", flexWrap: "wrap", width: 24 * 5 + 4 * 4, gap: 4 },
  tenCell: { width: 24, height: 24, borderRadius: 5, borderWidth: 2, borderColor: C.slateBorder, backgroundColor: C.card },
  celebrate: { alignItems: "center", justifyContent: "center", backgroundColor: "rgba(11,16,38,.45)" },
  celebrateParts: { fontSize: 28, marginBottom: 6 },
  celebrateBig: { color: C.white, fontSize: 64, fontWeight: "800", textShadowColor: colorWithAlpha(C.primary, 0.75), textShadowRadius: 24 },
  celebrateLine: { color: "rgba(255,255,255,.95)", fontSize: 17, fontWeight: "700", textAlign: "center", paddingHorizontal: 20, marginTop: 4 },
  instructionWrap: { alignItems: "center", justifyContent: "center", backgroundColor: "rgba(15,23,42,.5)", padding: 14 },
  instructionCard: { backgroundColor: "rgba(255,255,255,.97)", borderRadius: 20, padding: 18, maxWidth: 460, width: "94%" },
  instructionEyebrow: { fontSize: 11, fontWeight: "800", letterSpacing: 1, textTransform: "uppercase", color: C.primary, marginBottom: 8 },
  instructionPrompt: { fontSize: 17, fontWeight: "700", color: C.slateInk, lineHeight: 24 },
  instructionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 14 },
  speakBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.primaryWashDeep, alignItems: "center", justifyContent: "center" },
  speakBtnLight: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.primaryWashDeep, alignItems: "center", justifyContent: "center" },
  goBtn: { height: 48, paddingHorizontal: 26, borderRadius: 999, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  goBtnText: { color: C.white, fontWeight: "800", fontSize: 16 },
  loading: { alignItems: "center", justifyContent: "center", backgroundColor: "rgba(11,16,38,.88)", gap: 8 },
  loadingText: { color: "rgba(255,255,255,.85)", fontWeight: "700", fontSize: 15 },
  themeDots: { position: "absolute", right: 8, top: 8, flexDirection: "row", gap: 6, backgroundColor: "rgba(255,255,255,.12)", borderRadius: 999, padding: 6 },
  themeDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2.5 },
  promptRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  promptText: { flex: 1, fontSize: 14.5, fontWeight: "700", color: C.slateInkDeep, lineHeight: 20 },
  coachRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  coachBubble: { flex: 1, backgroundColor: C.card, borderRadius: 14, borderTopLeftRadius: 4, padding: 10, fontSize: 13.5, fontWeight: "700", color: C.slateInk2, borderWidth: 1, borderColor: C.slateBorder },
  ladderRow: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  ladderChip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 999, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.slateBorder, alignItems: "center", justifyContent: "center" },
  ladderChipText: { fontWeight: "800", fontSize: 12.5 },
  dock: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.slateBorder, padding: 12, gap: 8 },
  dockHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  dockLabel: { fontSize: 11, fontWeight: "800", textTransform: "uppercase", color: C.slateMuted },
  dockEntry: { minWidth: 56, textAlign: "center", fontSize: 22, fontWeight: "800", color: C.slateInk, backgroundColor: C.slateSurface, borderRadius: 10, borderWidth: 2, borderColor: C.slateBorder, paddingHorizontal: 8, paddingVertical: 2 },
  padGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  // The 3-per-row width lives on the ScanTarget wrapper (the flex child of
  // padGrid); the key itself fills it.
  padKeyWrap: { width: "31%" },
  padKey: { width: "100%", height: 46, borderRadius: 12, borderWidth: 1, borderColor: C.slateBorderSoft, backgroundColor: C.card, alignItems: "center", justifyContent: "center", elevation: 1 },
  padKeyText: { fontSize: 19, fontWeight: "700", color: C.slateInk },
  checkBtn: { height: 48, borderRadius: 999, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  checkBtnText: { color: C.white, fontWeight: "800", fontSize: 16 },
});
