"use client";

/**
 * StageScene — the Learner Stage `manipulate` renderer: a 1280×800 design
 * space scaled to fit (ADR-002), driven entirely by the pure scene engine
 * in `@aivo/stage-engine`. Pointer drag plus the full tap-tap alternative,
 * keyboard/switch operable, ≥64px effective targets, read-aloud with word
 * sweep, ink layer with the ADR-003 assessor stub, ten-frame scaffold,
 * theme packs as data, and celebration within the motion register.
 *
 * Correctness (C03): the Stage renders a `ClientSceneSpec` — stimulus and
 * affordances, NO scoring key — so it cannot grade. Every check snapshots
 * the raw board (`snapshotAnswer`) and submits it; the SERVER's verdict is
 * what renders (`applyVerdict`): celebration and credit on correct/support,
 * the soft dim + scaffold ladder on incorrect. Until a verdict lands the
 * scene is `awaiting`; a submission that never reaches the server is
 * marked unverified (saved on this device, checked later), never a win.
 * Rejected drops, the show-me walk and the ten-frame remain immediate,
 * uncredited interaction feedback.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { CircleDot, Volume2 } from "lucide-react";
import { CloudCoachStrip, type CloudCoachPose } from "@/components/primitives/CloudCoachStrip";
import type { ClientSceneSpec, SceneResponse } from "@aivo/content-pack/client";
import type { AnswerResponse, ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { STAGE_MOTION } from "@aivo/brand";
import {
  DEFAULT_MATH_KEYPAD_LABELS,
  hasUnfilledMathSlot,
  MathKeypad,
  type MathKeypadCapabilities,
  type MathKeypadLabels,
} from "@aivo/learner-ui";
import { REGISTER_PROFILES, resolveRegister, type AgeBand } from "@aivo/learner-ui/presentation";
import {
  IdleTracker,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  STAGE_THEME_KEYS,
  applyVerdict,
  fitStageScale,
  getThemePack,
  helpRung,
  initScene,
  itemAriaLabel,
  markUnverified,
  nearestZone,
  padInput,
  placeItem,
  placedCount,
  promptLine,
  releaseSoft,
  resolveMotionFlags,
  resumeWorking,
  returnHome,
  sceneAddends,
  selectItem,
  setCoach,
  snapshotAnswer,
  switchTheme,
  tapZone,
  themeCopy,
  toInstruction,
  toWorking,
  type InkStroke,
  type SceneEngineState,
  type ServerSceneVerdict,
} from "@aivo/stage-engine";
import { useReducedMotion } from "@aivo/learner-ui";
import { cn } from "@/lib/cn";
import { isAnswerNotSent, type AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";
import type { StageSoundControls } from "@/lib/lesson-shell/useStageSound";
import { FOCUS_RING } from "../lesson-shell/identity";
import { InkLayer } from "./InkLayer";
import { StageWorlds } from "./worlds";

/**
 * What the Stage needs back from a submission: the server's verdict; null
 * when the snapshot was sent and no verdict landed (awaiting verification);
 * the not-sent sentinel when the host refused to send (a no-op: the board
 * goes back to `working`, no offline copy).
 */
export type SceneSubmitResult =
  | (Pick<AnswerResponse, "result" | "reveal" | "feedback"> &
      Partial<Pick<AnswerResponse, "revealHint" | "revealAnotherWay" | "responseInterpretation">>)
  | AnswerNotSent
  | null;

/** One support rung the SERVER served for the current step. */
export interface StuckSupport {
  kind: string;
  text: string;
}

export interface StageSceneProps {
  step: ClientStep;
  /** The wire scene (no scoring key). A stored SceneSpec is assignable, never needed. */
  scene: ClientSceneSpec;
  learnerAgeBand?: AgeBand | null;
  prefersReducedMotion?: boolean;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  sound: Pick<StageSoundControls, "cue" | "count">;
  /**
   * Submit the raw snapshot for server grading. Resolves with the verdict;
   * `null`/`undefined` (or a rejection) means no verdict landed and the
   * work is shown as awaiting verification.
   */
  onSubmit: (
    response: Record<string, unknown>,
    opts: { hintsUsed: number },
  ) => Promise<SceneSubmitResult | void> | SceneSubmitResult | void;
  /**
   * Read a line aloud (TTS). `opts.lang` forces a voice locale — the Stage
   * passes the scene's target-language voice for target-language words
   * (see `speakTargetWord`), so they never come out in the UI-locale voice.
   */
  speak?: (text: string, opts?: { lang?: string }) => void;
  /** LearnerEvent stream (Session 4): persisted per session by the caller. */
  onLearnerEvent?: (type: string, payload: Record<string, string | number | boolean>) => void;
  /**
   * "I'm stuck" (C03): the SERVER's next support rung for this step
   * (`hint_requested` → nextStuckSupport on the STORED step). It records the
   * hint level the credit rule runs on and returns the stored scene's nudge
   * / another way; the wire scene carries no such copy. Every help rung the
   * Stage opens — including the auto-nudge after the first rejected drop —
   * goes through it first.
   */
  onStuck?: () => Promise<StuckSupport | null | void> | StuckSupport | null | void;
  /**
   * Render profile `reducedChoices` flag (design §5): choice answers render
   * only the scene's `answer.reduced` option-index subset when on.
   */
  reducedChoices?: boolean;
  /**
   * D01 §1: the host's connectivity. `false` → a lost response is the
   * OFFLINE awaiting state this Stage owns (polite status, "back online",
   * its own "Send it again"). `true` → a lost response is an ONLINE loss:
   * the host's sync card carries the alert + "Try again", so this overlay
   * is a short polite status with only "Change my answer". Absent (older
   * hosts / tests) → the offline treatment as before.
   */
  online?: boolean;
  /**
   * D01 §1: the verdict the HOST landed for this step's last attempt (a
   * "Try again" on the sync card, or the reconnect resend): applied to the
   * board exactly like a verdict from this Stage's own submission, but only
   * while the Stage is holding an unverified snapshot — a verdict the Stage
   * already rendered from its own promise is never applied twice.
   *
   * Fix 8: `restored: true` marks the verdict of an attempt the host rebuilt
   * from the device record after a tab restore and resent itself. No Stage
   * instance holds that snapshot, so such a verdict is applied to the fresh
   * board once the learner is working (deferred past the load / instruction
   * beats, never skipping them) — the wrong-#1 nudge and the celebration
   * line are then shown exactly as after a live check.
   */
  hostVerdict?: { attemptKey: string; verdict: NonNullable<Exclude<SceneSubmitResult, AnswerNotSent>>; restored?: boolean } | null;
  /**
   * D01 §1: the learner walked away from the unverified snapshot ("Change
   * my answer"): the host forgets the resend so neither "Try again" nor the
   * reconnect sends work the learner abandoned.
   */
  onDiscardUnverified?: () => void;
}

const RING_COLORS = ["#A78BFA", "#67E8F9"];

export function StageScene({
  scene,
  learnerAgeBand,
  prefersReducedMotion,
  tutor,
  awaitingNext,
  sound,
  onSubmit,
  speak,
  onLearnerEvent,
  onStuck,
  reducedChoices,
  online,
  hostVerdict,
  onDiscardUnverified,
}: StageSceneProps) {
  const t = useTranslations("learner.lesson.stage");
  const tLesson = useTranslations("learner.lesson");
  const [state, setState] = React.useState<SceneEngineState>(() => initScene(scene));
  /** Latest state for async help requests (the server round trip outlives the closure). */
  const stateRef = React.useRef(state);
  stateRef.current = state;
  /** One help request on the wire at a time. */
  const helpPendingRef = React.useRef(false);
  const [reading, setReading] = React.useState(-1);
  const [inkOn, setInkOn] = React.useState(false);
  const [particles, setParticles] = React.useState<Array<Record<string, string>>>([]);
  const strokesRef = React.useRef<InkStroke[]>([]);
  /** In-flight submission guard (one snapshot on the wire at a time). */
  const submittingRef = React.useRef(false);
  const mountedRef = React.useRef(true);
  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  /** The value the server revealed on solve-together (rendered in the celebration). */
  const [revealedValue, setRevealedValue] = React.useState<string | null>(null);
  /** True only after a verified "correct" verdict from the server (never on solve-together support). */
  const [verifiedCorrect, setVerifiedCorrect] = React.useState(false);
  const wrongDropsRef = React.useRef(0);
  const [oopsToast, setOopsToast] = React.useState<string | null>(null);
  const oopsTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(
    () => () => {
      if (oopsTimerRef.current) clearTimeout(oopsTimerRef.current);
    },
    [],
  );
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const stageRef = React.useRef<HTMLDivElement | null>(null);
  const dragRef = React.useRef<{ id: string; startX: number; startY: number; originX: number; originY: number; moved: boolean } | null>(null);
  const [hoverZone, setHoverZone] = React.useState(-1);
  const [scale, setScale] = React.useState(0.5);
  const [hostWidth, setHostWidth] = React.useState(0);

  // LearnerEvent stream + idle detection (> 20 s without interaction).
  const emitEvent = React.useCallback(
    (type: string, payload: Record<string, string | number | boolean> = {}) => {
      onLearnerEvent?.(type, { sceneId: scene.sceneId, ...payload });
    },
    [onLearnerEvent, scene.sceneId],
  );
  const idleRef = React.useRef<IdleTracker | null>(null);
  if (!idleRef.current) idleRef.current = new IdleTracker(Date.now());
  const touchIdle = React.useCallback(() => idleRef.current?.touch(Date.now()), []);
  React.useEffect(() => {
    const timer = setInterval(() => {
      if (idleRef.current?.tick(Date.now())) emitEvent("stage_idle");
    }, 5000);
    return () => clearInterval(timer);
  }, [emitEvent]);

  // Canonical hook (Design Program Spec 3): subscribed, so a mid-session OS
  // change takes effect — the old inline matchMedia read never re-evaluated.
  const systemReducedMotion = useReducedMotion();
  const reducedMotion = prefersReducedMotion ?? systemReducedMotion;
  const reg = resolveRegister({ learnerAge: learnerAgeBand ?? null, contentBand: scene.band });
  const mathKeypadLabels = React.useMemo<Partial<MathKeypadLabels>>(() => {
    const read = (key: keyof MathKeypadLabels): string => {
      const fullKey = `mathKeypad.${key}`;
      const hasFn = (t as unknown as { has?: (k: string) => boolean }).has;
      if (typeof hasFn === "function" && !hasFn(fullKey)) {
        return DEFAULT_MATH_KEYPAD_LABELS[key];
      }
      try {
        const resolved = t(fullKey);
        return resolved && resolved !== fullKey && !resolved.startsWith("learner.lesson.stage.")
          ? resolved
          : DEFAULT_MATH_KEYPAD_LABELS[key];
      } catch {
        return DEFAULT_MATH_KEYPAD_LABELS[key];
      }
    };
    return {
      keypadLabel: read("keypadLabel"),
      divide: read("divide"),
      decimal: read("decimal"),
      minus: read("minus"),
      openParen: read("openParen"),
      closeParen: read("closeParen"),
      fraction: read("fraction"),
      fractionLabel: read("fractionLabel"),
      backspace: t("a11yDelete"),
    };
  }, [t]);
  const motion = resolveMotionFlags({ prefersReducedMotion: reducedMotion, band: scene.band, register: reg.register });
  const pack = getThemePack(state.themeKey);
  const prompt = promptLine(scene, pack);

  // ---- target-language sources (Lingua locale design) --------------------
  // A source carrying `lang` is TARGET-LANGUAGE content (the Spanish word
  // chips): its chip renders with that HTML lang attribute, and tapping it —
  // or landing it in a zone — ALWAYS speaks it in the scene's target voice,
  // whatever the UI locale is. UI copy (prompt, zone labels, coach) keeps the
  // UI-locale voice. `state.items` is index-aligned with `scene.sources`
  // (initScene maps them 1:1), so an item's index is its source's index.
  const sourceLangAt = (index: number): string | undefined => scene.sources?.[index]?.lang;
  const speakTargetWord = (itemId: string) => {
    const index = state.items.findIndex((it) => it.id === itemId);
    const lang = index < 0 ? undefined : sourceLangAt(index);
    // Region-qualified scene voice wins ("es-ES"); the markup tag ("es") is
    // the fallback — either way it is the target language, never the UI one.
    if (lang) speak?.(state.items[index].label, { lang: scene.targetVoice ?? lang });
  };

  // Fit the logical stage to the measured host width.
  React.useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const update = () => {
      setHostWidth(host.clientWidth);
      setScale(Math.max(0.1, fitStageScale(host.clientWidth, (host.clientWidth * STAGE_HEIGHT) / STAGE_WIDTH)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  // loading → instruction after the load beat (1.1 s, matching the prototype).
  React.useEffect(() => {
    const timer = setTimeout(() => setState((s) => toInstruction(s)), motion.loadingDriftEnabled ? 1100 : 200);
    return () => clearTimeout(timer);
  }, [motion.loadingDriftEnabled]);

  // Soft-dim auto-release (1.6 s).
  React.useEffect(() => {
    if (!state.soft) return;
    const timer = setTimeout(() => setState((s) => releaseSoft(s)), STAGE_MOTION.sceneDimReleaseMs);
    return () => clearTimeout(timer);
  }, [state.soft]);

  const mathKeypadCapabilities = React.useMemo<MathKeypadCapabilities>(() => {
    const isRange = scene.answer.kind === "range";
    const allowFraction = scene.answer.kind === "range" && Boolean(scene.answer.numericGrammar?.fraction);
    return {
      fractions: allowFraction,
      decimals: isRange,
      negatives: isRange,
      parentheses: false,
    };
  }, [scene.answer]);

  // Keyboard: digits, supported math operators, Backspace, and Enter while working (M7).
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (state.phase !== "working" || inkOn || awaitingNext) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      const interactiveControl = target?.closest?.(
        'button, a[href], summary, [role="button"], [role="link"], [role="menuitem"], [role="radio"], [role="checkbox"], [role="tab"]',
      );
      const key = event.key;
      if (interactiveControl) {
        if (key === "Enter" || !interactiveControl.closest('[data-testid="stage-math-keypad"]')) {
          return;
        }
      }
      const isDigit = /^[0-9]$/.test(key);
      const isAllowedMinus = (key === "-" || key === "−") && mathKeypadCapabilities.negatives !== false;
      const isAllowedDecimal = key === "." && mathKeypadCapabilities.decimals !== false;
      const isAllowedSlash = key === "/" && mathKeypadCapabilities.fractions !== false;
      if (isDigit || isAllowedMinus || isAllowedDecimal || isAllowedSlash) {
        event.preventDefault();
        sound.cue("tap");
        setState((s) => padInput(s, key));
      } else if (key === "Backspace") {
        event.preventDefault();
        setState((s) => padInput(s, "del"));
      } else if (key === "Enter" && state.entry !== "" && !hasUnfilledMathSlot(state.entry)) {
        event.preventDefault();
        runCheck();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const stagePercent = (clientX: number, clientY: number) => {
    const rect = stageRef.current!.getBoundingClientRect();
    return { x: ((clientX - rect.left) / rect.width) * 100, y: ((clientY - rect.top) / rect.height) * 100 };
  };

  // Rejected drop (design README §6: wrong-drop toast + auto-hint): a brief
  // oops toast — the scene's authored line when it has one — and, after the
  // FIRST wrong drop only, the scene's nudge auto-arrives as help rung 0.
  // Never red, never a penalty: the work stays on the board.
  const handleRejectedDrop = (itemId: string, zoneIndex: number, reason: "occupied" | "rejected") => {
    sound.cue("soft");
    touchIdle();
    // Drift back home so a not-placed item never rests on a zone (no-op for
    // the tap-tap path, where the item never left home).
    setState((s) => returnHome(s, itemId));
    emitEvent("stage_drop", { itemId, zone: zoneIndex, rejected: true, reason });
    setOopsToast(scene.oops ?? t(reason === "occupied" ? "oopsFull" : "oopsWrongSpot"));
    if (oopsTimerRef.current) clearTimeout(oopsTimerRef.current);
    oopsTimerRef.current = setTimeout(() => setOopsToast(null), 2600);
    if (wrongDropsRef.current === 0) {
      // The auto-nudge is a hint like any other: the SERVER serves and
      // records it (the wire scene has no nudge copy to show locally). C04:
      // it rides the same `stage_help_request` learner event as a manual
      // rung, flagged `auto` — never a client-written `scaffold_applied`,
      // which is a runtime-owned receipt row the `/event` routes refuse.
      void requestHelp(0, "wrong_drop_auto_hint");
    }
    wrongDropsRef.current += 1;
  };

  const handlePlace = (id: string, zoneIndex: number) => {
    const result = placeItem(state, id, zoneIndex);
    if (result.ok) {
      setState(result.state);
      sound.cue("snap");
      if (oopsTimerRef.current) clearTimeout(oopsTimerRef.current);
      setOopsToast(null);
      const order = result.order;
      setTimeout(() => sound.count(order), 110);
      touchIdle();
      emitEvent("stage_drop", { itemId: id, zone: zoneIndex, order });
      speakTargetWord(id); // the word lands: say it in the target voice
      if (result.allPlaced) {
        // "All aboard!" — theme-pack copy, interpolated from the scene.
        setState((s) => setCoach(s, themeCopy(pack.copy.full, sceneAddends(scene))));
      }
    } else if (result.reason === "not_working") {
      sound.cue("soft");
    } else {
      handleRejectedDrop(id, zoneIndex, result.reason);
    }
    setHoverZone(-1);
  };

  const itemPointerDown = (id: string, event: React.PointerEvent) => {
    if (inkOn || state.phase !== "working" || awaitingNext) return;
    const item = state.items.find((it) => it.id === id);
    if (!item || item.prePlaced) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { id, startX: event.clientX, startY: event.clientY, originX: item.position.x, originY: item.position.y, moved: false };
    sound.cue("pick");
    touchIdle();
    emitEvent("stage_drag_start", { itemId: id });
  };
  const itemPointerMove = (event: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
    if (!drag.moved) return;
    const x = drag.originX + (dx / rect.width) * 100;
    const y = drag.originY + (dy / rect.height) * 100;
    setState((s) => ({ ...s, items: s.items.map((it) => (it.id === drag.id ? { ...it, position: { x, y } } : it)) }));
    const occupied = new Set(state.items.filter((it) => it.zone >= 0 && it.id !== drag.id).map((it) => it.zone));
    setHoverZone(nearestZone(x, y, state.zones.map((z) => z.center), occupied));
  };
  const itemPointerUp = (id: string) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    if (!drag.moved) {
      // Tap: select (tap-tap alternative) or replay the count tone.
      const item = state.items.find((it) => it.id === id);
      if (item && item.zone >= 0) {
        if (item.badge) {
          sound.count(item.badge);
          touchIdle();
          emitEvent("stage_tap_count", { itemId: id, count: item.badge });
        }
        return;
      }
      setState((s) => selectItem(s, id));
      sound.cue("pick");
      speakTargetWord(id);
      return;
    }
    const item = state.items.find((it) => it.id === id);
    if (!item) return;
    const occupied = new Set(state.items.filter((it) => it.zone >= 0 && it.id !== id).map((it) => it.zone));
    const target = nearestZone(item.position.x, item.position.y, state.zones.map((z) => z.center), occupied);
    if (target >= 0) handlePlace(id, target);
    else {
      setState((s) => ({
        ...s,
        items: s.items.map((it) => (it.id === id ? { ...it, position: it.home, zone: -1, badge: 0 } : it)),
      }));
      setHoverZone(-1);
    }
  };

  const readAloudSweep = () => {
    speak?.(prompt);
    const words = prompt.split(/\s+/).filter(Boolean);
    let i = -1;
    const interval = setInterval(() => {
      i += 1;
      if (i >= words.length) {
        clearInterval(interval);
        setReading(-1);
        return;
      }
      setReading(i);
      sound.cue("tick");
    }, motion.readAloudWordMs);
  };

  const celebrate = () => {
    sound.cue("win");
    if (motion.particleCap > 0) {
      const parts: Array<Record<string, string>> = [];
      for (let i = 0; i < motion.particleCap; i++) {
        parts.push({
          e: pack.parts[i % 3],
          dx: `${((Math.random() * 2 - 1) * 44).toFixed(0)}vw`,
          dy: `${(-(Math.random() * 36 + 8)).toFixed(0)}vh`,
          rot: `${((Math.random() * 2 - 1) * 220).toFixed(0)}deg`,
          dur: `${(1.1 + Math.random() * 0.8).toFixed(2)}s`,
          delay: `${(Math.random() * 0.35).toFixed(2)}s`,
          fs: `${(20 + Math.random() * 26).toFixed(0)}px`,
          left: `${(36 + Math.random() * 28).toFixed(1)}%`,
          top: `${(42 + Math.random() * 28).toFixed(1)}%`,
        });
      }
      setParticles(parts);
    }
  };

  const toServerVerdict = (result: AnswerResponse["result"]): ServerSceneVerdict =>
    result === "incorrect" ? "incorrect" : result === "support" ? "support" : result === "accepted" ? "accepted" : "correct";

  /**
   * Send one raw snapshot and render whatever the server says. No local
   * grade anywhere on this path: `applyVerdict` only re-skins the board.
   */
  const submitSnapshot = async (response: SceneResponse, hintsUsed: number, attempts: number) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    let verdict: SceneSubmitResult = null;
    try {
      verdict = (await onSubmit({ sceneResponse: response }, { hintsUsed })) ?? null;
    } catch {
      verdict = null;
    } finally {
      submittingRef.current = false;
    }
    if (!mountedRef.current) return;
    if (isAnswerNotSent(verdict)) {
      // The host refused to send (busy / already advanced): nothing was
      // lost on the wire, so this is not the offline state — back to work.
      setState((s) => resumeWorking(s));
      return;
    }
    if (!verdict) {
      // Sent, no verdict landed: awaiting verification — the work stays on
      // the board, nothing is celebrated or credited, same snapshot resent.
      setState((s) => markUnverified(s, response, online === true ? t("unverifiedOnline") : t("unverified")));
      sound.cue("soft");
      return;
    }
    renderLandedVerdict(verdict, attempts);
  };

  /** Render a landed verdict on the board — from this Stage's own submission or the host's resend. */
  const renderLandedVerdict = (verdict: NonNullable<Exclude<SceneSubmitResult, AnswerNotSent>>, attempts: number) => {
    const interpretation = verdict.responseInterpretation;
    if (
      interpretation?.version === "numeric-interpretation/v1" &&
      interpretation.status !== "valid"
    ) {
      setRevealedValue(null);
      setVerifiedCorrect(false);
      setState((s) => setCoach(resumeWorking(s), tLesson(`responseInterpretation.${interpretation.status}`)));
      stageRef.current?.focus();
      return;
    }
    emitEvent("stage_answer_submit", { verdict: verdict.result, attempts: attempts + 1 });
    const serverVerdict = toServerVerdict(verdict.result);
    setVerifiedCorrect(serverVerdict === "correct");
    const revealed = verdict.result === "support" ? verdict.reveal?.sceneResponse?.value : undefined;
    setRevealedValue(revealed === undefined ? null : String(revealed));
    // The celebration line is the verdict's feedback (the scene's win, never
    // on the wire); the wrong #1 nudge is the verdict's revealHint (the
    // server recorded hint level 1 with it).
    const copy = { feedback: verdict.feedback, revealHint: verdict.revealHint ?? null };
    setState((s) => applyVerdict(s, serverVerdict, copy).state);
    if (serverVerdict === "incorrect") {
      sound.cue("soft");
      setTimeout(() => sound.cue("chime"), 700);
    } else {
      celebrate();
    }
  };

  // D01 §1: a verdict the HOST landed for the snapshot this Stage is holding
  // as unverified (the sync card's "Try again", the reconnect resend of the
  // same attempt key) renders exactly like one from the Stage's own
  // submission. Applied once per attempt key, and only while an unverified
  // snapshot is held — never over a verdict already rendered from this
  // Stage's own promise.
  const renderLandedVerdictRef = React.useRef(renderLandedVerdict);
  renderLandedVerdictRef.current = renderLandedVerdict;
  const appliedHostKeyRef = React.useRef<string | null>(null);
  /**
   * Fix 8: a RESTORED verdict that landed before the learner reached the
   * board (the host resends a restored attempt the moment the tab is back
   * online, usually during the load / instruction beats) waits here and is
   * applied when the phase turns `working`, so the nudge or the celebration
   * greets the learner on the board instead of being dropped.
   */
  const deferredRestoredVerdictRef = React.useRef<NonNullable<Exclude<SceneSubmitResult, AnswerNotSent>> | null>(null);
  const hostKey = hostVerdict?.attemptKey ?? null;
  React.useEffect(() => {
    if (!hostVerdict) {
      // Advance / re-prepare cleared it: nothing restored is owed any more.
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
    // Fix 8: the verdict of a restored attempt (no snapshot of this instance
    // ever held it — the host resent it from the device record) is rendered
    // on the fresh board: at once while working, or as soon as the learner
    // gets there; never over a verdict already rendered from this Stage's
    // own promise (an unmarked verdict on a board without a snapshot is one).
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
    if (awaitingNext || submittingRef.current || state.phase !== "working") return;
    const outcome = snapshotAnswer(state);
    setState(outcome.state);
    touchIdle();
    if (outcome.kind !== "submit") return;
    void submitSnapshot(outcome.response, outcome.state.helpUsed, outcome.state.attempts);
  };

  /** Resend the SAME unverified snapshot (offline retry). */
  const retryUnverified = () => {
    const pending = state.unverified;
    if (!pending || submittingRef.current) return;
    setState((s) => setCoach(s, t("checking")));
    void submitSnapshot(pending, state.helpUsed, state.attempts);
  };

  /** "Change my answer": back to work, and the host forgets the resend. */
  const discardUnverified = () => {
    setState((s) => resumeWorking(s));
    onDiscardUnverified?.();
  };

  /**
   * Open a help rung. The SERVER is asked first (`onStuck`): it records the
   * rung where the credit rule runs and returns the stored scene's line —
   * the nudge for rung 0, the another-way for rung 1 when authored. Without
   * a served line (offline) the engine speaks the theme's generic nudge or
   * the count-on strategy; the show-me walk (rung 2) is local by design.
   * `autoReason` marks a rung the scene opened on the learner's behalf (the
   * first wrong drop) on the learner-event stream.
   */
  const requestHelp = async (rung: 0 | 1 | 2, autoReason?: "wrong_drop_auto_hint") => {
    if (helpPendingRef.current) return;
    helpPendingRef.current = true;
    let support: StuckSupport | null = null;
    try {
      support = (await onStuck?.()) ?? null;
    } catch {
      support = null;
    } finally {
      helpPendingRef.current = false;
    }
    if (!mountedRef.current) return;
    const served =
      rung === 0 && support?.kind === "hint"
        ? support.text
        : rung === 1 && support?.kind === "another_way"
          ? support.text
          : null;
    const result = helpRung(stateRef.current, rung, served);
    setState(result.state);
    emitEvent("stage_help_request", {
      rung,
      served: support !== null,
      ...(autoReason ? { auto: true, reason: autoReason } : {}),
    });
    if (result.showMe) {
      result.showMe.moves.forEach((move, i) => {
        setTimeout(() => {
          setState((current) => {
            const placed = placeItem(current, move.id, move.zone);
            if (placed.ok) {
              sound.cue("snap");
              return placed.state;
            }
            return current;
          });
        }, 620 * (i + 1));
      });
      const closing = result.showMe.closing;
      setTimeout(() => setState((s) => setCoach(s, closing)), 620 * result.showMe.moves.length + 750);
    }
  };

  const help = (rung: 0 | 1 | 2) => {
    sound.cue("tap");
    touchIdle();
    void requestHelp(rung);
  };

  const checkDisabled =
    (state.entry === "" || hasUnfilledMathSlot(state.entry)) && scene.answer.kind !== "placement";
  // Choice answers render as option chips ("number pad or choice chips" —
  // scene-spec). REDUCED CHOICES RULE (design §5): with the reducedChoices
  // render flag on and the scene serving `answer.reduced`, only that
  // option-index subset renders — the contract guarantees the correct
  // option is in it, so scoring never changes, only the visible choices.
  const choiceAnswer = scene.answer.kind === "choice" ? scene.answer : null;
  const choiceOptionIndexes = choiceAnswer
    ? reducedChoices && choiceAnswer.reduced?.length
      ? choiceAnswer.reduced.filter((i) => i >= 0 && i < choiceAnswer.options.length)
      : choiceAnswer.options.map((_, i) => i)
    : [];
  const pickChoice = (option: number | string) => {
    sound.cue("tap");
    touchIdle();
    // The engine's number pad is digit-at-a-time (padInput); a chip sets the
    // whole entry in one tap. The server still decides correctness.
    setState((s) => (s.phase === "working" ? { ...s, entry: String(option) } : s));
  };
  const words = prompt.split(/\s+/).filter(Boolean);
  const helpRungs: Array<{ label: string; rung: 0 | 1 | 2 }> = [
    { label: t("ladderNudge"), rung: 0 },
    { label: t("ladderStrategy"), rung: 1 },
    { label: t("ladderShowMe"), rung: 2 },
  ];
  const isPhone = hostWidth > 0 && hostWidth < 640;
  const externalPad = isPhone || scale * 46 < 44;
  const coachPose: CloudCoachPose =
    reading >= 0
      ? "reading"
      : state.phase === "celebration" && verifiedCorrect
        ? "well-done"
        : state.scaffoldOn
          ? "pointing"
          : state.helpUsed > 0
            ? "hint"
            : "listening";
  const visibleHelpRungs = state.helpUsed === 0 ? helpRungs.slice(0, 1) : helpRungs;
  const helpGroup =
    state.phase === "working"
      ? {
          label: t("a11yHelp"),
          controls: (
            <>
              {visibleHelpRungs.map(({ label, rung }) => {
                const locked = rung > state.helpUsed;
                return (
                  <button
                    key={rung}
                    type="button"
                    disabled={locked && rung !== 0}
                    onClick={() => help(rung)}
                    className={cn("min-h-[64px] min-w-[64px] rounded-lg px-4 text-lg font-extrabold", FOCUS_RING)}
                    style={{ minHeight: 64, minWidth: 64 }}
                  >
                    {label}
                  </button>
                );
              })}
            </>
          ),
        }
      : undefined;

  return (
    <div ref={hostRef} className="w-full min-w-0 overflow-hidden" data-register={reg.register} data-content-band={scene.band} data-stage-phase={state.phase}>
      <div className="relative w-full min-w-0 overflow-clip rounded-lg" style={{ height: STAGE_HEIGHT * scale, background: "#0B1026" }}>
        <div
          ref={stageRef}
          tabIndex={-1}
          className="absolute left-0 top-0 select-none"
          style={{
            width: STAGE_WIDTH,
            height: STAGE_HEIGHT,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
          onPointerDown={(event) => {
            // Stylus auto-enters ink mode (prototype parity).
            if (event.pointerType === "pen" && !inkOn && state.phase === "working") setInkOn(true);
          }}
        >
          <StageWorlds activeKey={state.themeKey} crossfadeMs={motion.themeCrossfadeMs} />

          {/* container panel (hero scenes) */}
          {scene.container && (
            <div className="absolute z-[1] rounded-lg" style={{ left: "44%", top: "46%", width: "44%", height: "26%", background: "rgba(255,255,255,.09)", border: "1.5px solid rgba(255,255,255,.22)" }}>
              <div className="absolute left-5 top-3 flex items-baseline gap-2.5">
                <span className="font-heading text-lg font-semibold" style={{ color: "rgba(255,255,255,.9)" }}>
                  {scene.container.label ?? pack.container}
                </span>
                <span className="text-sm font-bold" style={{ color: "rgba(255,255,255,.55)" }}>
                  {t("spaces", { count: state.zones.length })}
                </span>
              </div>
            </div>
          )}

          {/* drop zones */}
          {state.zones.map((zone) => {
            const eligible = hoverZone === zone.index || (state.selectedId != null && zone.filled < zone.capacity);
            const filled = zone.filled > 0;
            return (
              <button
                key={zone.index}
                type="button"
                aria-label={`${zone.label ?? `${pack.zoneWord} ${zone.index + 1}`} — ${filled ? t("zoneFilled") : t("zoneEmpty")}`}
                onClick={() => {
                  const selectedId = state.selectedId;
                  const result = tapZone(state, zone.index);
                  if (result.ok) {
                    setState(result.state);
                    sound.cue("snap");
                    if (oopsTimerRef.current) clearTimeout(oopsTimerRef.current);
                    setOopsToast(null);
                    setTimeout(() => sound.count(result.order), 110);
                    if (selectedId) speakTargetWord(selectedId);
                  } else if (selectedId && result.reason !== "not_working") {
                    // Tap-tap alternative gets the same wrong-drop treatment.
                    handleRejectedDrop(selectedId, zone.index, result.reason);
                  }
                }}
                className={cn("absolute z-[2] grid place-items-center rounded-full", FOCUS_RING)}
                style={{
                  left: `${zone.center.x}%`,
                  top: `${zone.center.y}%`,
                  width: 84,
                  height: 84,
                  marginLeft: -42,
                  marginTop: -42,
                  border: eligible ? `3px solid ${pack.accent}` : filled ? "3px solid rgba(255,255,255,.25)" : "3px dashed rgba(255,255,255,.42)",
                  background: eligible ? "rgba(255,255,255,.22)" : filled ? "rgba(255,255,255,.08)" : "rgba(255,255,255,.05)",
                  transform: hoverZone === zone.index ? `scale(${STAGE_MOTION.zoneEligibleScale})` : undefined,
                  transition: "transform .18s ease, background .18s ease, border-color .18s ease",
                }}
              >
                {!filled && (
                  <span className="font-heading text-2xl font-semibold" style={{ color: "rgba(255,255,255,.38)" }} aria-hidden>
                    {zone.emoji ?? zone.index + 1}
                  </span>
                )}
                {zone.bin && zone.label && (
                  <span className="absolute -bottom-6 whitespace-nowrap text-xs font-extrabold" style={{ color: "rgba(255,255,255,.8)" }}>
                    {zone.label}
                  </span>
                )}
              </button>
            );
          })}

          {/* manipulatives */}
          {state.items.map((item, index) => {
            const selected = state.selectedId === item.id;
            const dragging = dragRef.current?.id === item.id && dragRef.current.moved;
            // Target-language chips carry their own lang; UI chrome does not.
            const itemLang = sourceLangAt(index);
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={item.prePlaced ? -1 : 0}
                aria-label={itemAriaLabel(state, item.id)}
                onPointerDown={(event) => itemPointerDown(item.id, event)}
                onPointerMove={itemPointerMove}
                onPointerUp={() => itemPointerUp(item.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setState((s) => selectItem(s, item.id));
                    sound.cue("pick");
                    speakTargetWord(item.id);
                  }
                }}
                className="absolute touch-none"
                style={{
                  left: `${item.position.x}%`,
                  top: `${item.position.y}%`,
                  width: 76,
                  height: 76,
                  marginLeft: -38,
                  marginTop: -38,
                  zIndex: dragging ? 12 : 5,
                  cursor: item.prePlaced ? "default" : "grab",
                  transform: dragging ? `scale(${STAGE_MOTION.grabLiftScale})` : selected ? "scale(1.1)" : item.zone >= 0 ? "scale(.92)" : undefined,
                  transition: dragging
                    ? "none"
                    : `left ${motion.snapSettleMs}ms cubic-bezier(0,0,.2,1), top ${motion.snapSettleMs}ms cubic-bezier(0,0,.2,1), transform .2s ease`,
                }}
              >
                <span
                  className={cn("grid h-full w-full place-items-center rounded-full text-4xl", motion.bobEnabled && item.zone < 0 && !dragging && "motion-safe:animate-floaty")}
                  style={{
                    background: "radial-gradient(circle at 35% 30%, rgba(255,255,255,.28), rgba(255,255,255,.1) 60%, rgba(15,23,42,.18))",
                    border: `3px solid ${RING_COLORS[item.group] ?? RING_COLORS[0]}`,
                    boxShadow: dragging
                      ? "0 20px 32px rgba(2,6,23,.5)"
                      : selected
                        ? "0 0 0 4px rgba(255,255,255,.85), 0 10px 22px rgba(2,6,23,.4)"
                        : "0 8px 16px rgba(2,6,23,.32)",
                  }}
                >
                  <span aria-hidden lang={itemLang} className={cn(item.label.length > 2 && "text-xl font-extrabold text-white")}>{item.label}</span>
                </span>
                {item.badge > 0 && (
                  <span
                    className="absolute -right-1.5 -top-1.5 z-[2] grid size-[30px] place-items-center rounded-full border-[2.5px] border-white font-heading text-lg font-bold text-white motion-safe:animate-pop-in"
                    style={{ background: "var(--brand-600)" }}
                    aria-hidden
                  >
                    {item.badge}
                  </span>
                )}
              </div>
            );
          })}

          {/* soft (incorrect) dim — auto-releases; work stays on the board */}
          <div className="pointer-events-none absolute inset-0 z-10" style={{ background: `rgba(15,23,42,${STAGE_MOTION.sceneDimOpacity})`, opacity: state.soft ? 1 : 0, transition: `opacity ${motion.sceneDimMs}ms ease` }} aria-hidden />

          {/* wrong-drop oops toast — brief, warm, auto-dismisses */}
          {oopsToast && (
            <div
              role="status"
              className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2 rounded-lg border px-[18px] py-3 text-base font-extrabold motion-safe:animate-pop-in"
              style={{ top: 14, maxWidth: 560, background: "#FFF7ED", borderColor: "#FED7AA", color: "#9A3412" }}
            >
              {oopsToast}
            </div>
          )}

          {/* awaiting verification: in flight, or saved here until the server can check it.
              D01 §1: OFFLINE (online !== true) the Stage owns the state — "back online" copy and
              its own "Send it again"; ONLINE the host's sync card is the alert + "Try again", so
              this stays a short polite status with only "Change my answer" (one retry per tap). */}
          {!isPhone && state.phase === "awaiting" && (
            <div
              className="absolute left-1/2 top-1/2 z-[45] w-[560px] max-w-[92%] -translate-x-1/2 -translate-y-1/2 rounded-lg p-6 text-center"
              style={{ background: "rgba(255,255,255,.96)", backdropFilter: "blur(8px)" }}
              data-testid="stage-awaiting"
              data-stage-awaiting={state.unverified ? (online === true ? "unverified-online" : "unverified-offline") : "checking"}
            >
              <p role="status" aria-live="polite" className="font-heading text-xl font-semibold text-slate-900">
                {state.unverified ? (online === true ? t("unverifiedOnline") : t("unverified")) : t("checking")}
              </p>
              {state.unverified && (
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {online !== true && (
                    <button
                      type="button"
                      onClick={retryUnverified}
                      className={cn("h-12 rounded-pill px-6 font-heading text-lg font-semibold text-white", FOCUS_RING)}
                      style={{ background: "linear-gradient(135deg,var(--brand-600),#9333EA)" }}
                    >
                      {t("retrySend")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={discardUnverified}
                    className={cn("h-12 rounded-pill bg-slate-100 px-5 text-base font-extrabold text-slate-700", FOCUS_RING)}
                  >
                    {t("editAnswer")}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* prompt card (tablet/desktop; reflowed unscaled below stage on phones) */}
          {!isPhone && (state.phase === "working" || state.phase === "celebration") && (
            <div className="absolute z-20 flex items-start gap-3 rounded-lg p-3.5 pr-4" style={{ left: 16, top: 68, maxWidth: 440, background: "rgba(255,255,255,.95)", backdropFilter: "blur(8px)" }}>
              <button
                type="button"
                aria-label={t("a11yReadAloud")}
                onClick={readAloudSweep}
                className={cn("grid size-11 shrink-0 place-items-center rounded-full", FOCUS_RING)}
                style={{ background: "var(--brand-100)", color: "var(--brand-600)" }}
              >
                <Volume2 className="size-5" aria-hidden />
              </button>
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap text-lg font-bold leading-relaxed text-slate-900">
                  <span className="sr-only">{prompt}</span>
                  <span aria-hidden>
                    {words.map((word, i) => (
                      <span key={`${i}-${word}`} className="rounded-sm px-[3px]" style={reading === i ? { background: "var(--brand-200)" } : undefined}>
                        {word}{" "}
                      </span>
                    ))}
                  </span>
                </div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">{scene.skill}</div>
              </div>
            </div>
          )}

          {/* ten-frame scaffold — arrives as a gift, fills with placement progress */}
          {state.scaffoldOn && state.phase === "working" && (
            <div className="absolute z-20 rounded-lg p-3.5 motion-safe:animate-pop-in" style={{ right: 76, bottom: 16, background: "rgba(255,255,255,.95)", backdropFilter: "blur(8px)" }}>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                <span style={{ color: "#F59E0B" }} aria-hidden>✦</span>
                {t("tenFrame")}
              </div>
              <div className="grid grid-cols-5 gap-1.5" role="img" aria-label={t("a11yTenFrame", { filled: placedCount(state) })}>
                {Array.from({ length: 10 }, (_, i) => (
                  <span key={i} className="size-[34px] rounded-md border-2 border-slate-200" style={{ background: i < placedCount(state) ? "var(--brand-600)" : "#fff", transition: "background .3s" }} />
                ))}
              </div>
            </div>
          )}

          {/* answer dock (tablet/desktop; reflowed unscaled outside stage on phones) */}
          {!isPhone && state.phase === "working" && scene.answer.kind !== "placement" && (choiceAnswer || !externalPad) && (
            <div className={cn("absolute z-20 flex flex-col gap-2.5 rounded-lg p-3.5", choiceAnswer ? "w-[264px]" : "w-[320px]")} style={{ right: 16, top: 66, background: "rgba(255,255,255,.95)", backdropFilter: "blur(8px)", opacity: inkOn ? 0.35 : 1, transition: "opacity .3s" }}>
              <div className="flex items-center justify-between gap-2">
                <span className="whitespace-nowrap text-xs font-extrabold uppercase tracking-wider text-slate-500">{t("myAnswer")}</span>
                <span className="grid h-10 min-w-[60px] place-items-center rounded-lg border-2 border-slate-200 bg-slate-50 px-2.5 font-heading text-2xl font-bold text-slate-900" role="status">
                  {state.entry === "" ? "—" : state.entry}
                </span>
              </div>
              {choiceAnswer ? (
                <>
                  {choiceAnswer.question && (
                    <p className="text-sm font-extrabold leading-snug text-slate-700">{choiceAnswer.question}</p>
                  )}
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={choiceAnswer.question ?? t("myAnswer")}>
                    {choiceOptionIndexes.map((optionIndex) => {
                      const option = choiceAnswer.options[optionIndex];
                      const picked = state.entry !== "" && state.entry === String(option);
                      return (
                        <button
                          key={optionIndex}
                          type="button"
                          aria-pressed={picked}
                          onClick={() => pickChoice(option)}
                          className={cn("h-[52px] min-w-[64px] flex-1 rounded-lg border-2 bg-white font-heading text-xl font-semibold text-slate-900 shadow-sm hover:bg-slate-50 active:scale-95", FOCUS_RING)}
                          style={{
                            borderColor: picked ? tutor.color : "#E2E8F0",
                            minHeight: Math.max(52, 32 / scale),
                            minWidth: Math.max(64, 32 / scale),
                          }}
                        >
                          {String(option)}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <MathKeypad
                  audience="learner"
                  register={reg.register}
                  stageScale={scale}
                  disabled={awaitingNext}
                  capabilities={mathKeypadCapabilities}
                  labels={mathKeypadLabels}
                  testId="stage-math-keypad"
                  onKey={(key) => {
                    sound.cue("tap");
                    setState((s) => padInput(s, key));
                  }}
                />
              )}
              <button
                type="button"
                disabled={checkDisabled || awaitingNext}
                onClick={runCheck}
                className={cn("h-12 rounded-pill font-heading text-lg font-semibold text-white", FOCUS_RING)}
                style={{ background: "linear-gradient(135deg,var(--brand-600),#9333EA)", opacity: checkDisabled ? 0.55 : 1 }}
              >
                {t("check")}
              </button>
            </div>
          )}

          {/* placement scenes: check button only (tablet/desktop; reflowed unscaled on phones) */}
          {!isPhone && state.phase === "working" && scene.answer.kind === "placement" && (
            <div className="absolute bottom-5 right-5 z-20">
              <button
                type="button"
                disabled={awaitingNext}
                onClick={runCheck}
                className={cn("h-12 rounded-pill px-6 font-heading text-lg font-semibold text-white", FOCUS_RING)}
                style={{ background: "linear-gradient(135deg,var(--brand-600),#9333EA)" }}
              >
                {t("check")}
              </button>
            </div>
          )}

          {/* theme dots */}
          <div className="absolute right-3.5 top-3 z-[32] flex gap-1.5 rounded-pill border p-1.5" style={{ background: "rgba(255,255,255,.1)", borderColor: "rgba(255,255,255,.2)", backdropFilter: "blur(6px)" }}>
            {STAGE_THEME_KEYS.map((key) => {
              const themePack = getThemePack(key);
              return (
                <button
                  key={key}
                  type="button"
                  aria-label={t("a11yTheme", { name: themePack.name })}
                  aria-pressed={state.themeKey === key}
                  onClick={() => {
                    setState((s) => switchTheme(s, key));
                    sound.cue("tap");
                  }}
                  className={cn("flex items-center justify-center rounded-full", FOCUS_RING)}
                  style={{ width: Math.max(20, 24 / scale), height: Math.max(20, 24 / scale) }}
                >
                  <span
                    aria-hidden
                    className="size-5 rounded-full"
                    style={{ background: themePack.dot, border: state.themeKey === key ? "2.5px solid #fff" : "2.5px solid transparent" }}
                  />
                </button>
              );
            })}
          </div>

          {/* ink layer + controls */}
          <InkLayer
            inkOn={inkOn}
            colors={pack.ink}
            onToggle={setInkOn}
            onStrokes={(strokes) => {
              strokesRef.current = strokes;
              touchIdle();
              emitEvent("stage_ink_strokes", { strokeCount: strokes.length });
            }}
            answerBoxLabel={t("inkBox")}
            targetScale={scale}
            disabled={state.phase !== "working"}
          />

          {/* instruction overlay (tablet/desktop; reflowed unscaled below stage on phones) */}
          {!isPhone && state.phase === "instruction" && (
            <div className="absolute inset-0 z-40 grid place-items-center" style={{ background: "rgba(15,23,42,.5)", backdropFilter: "blur(5px)" }}>
              <div className="mx-6 max-w-[620px] rounded-lg p-8 motion-safe:animate-pop-in" style={{ background: "rgba(255,255,255,.97)" }}>
                <div className="mb-3 text-sm font-extrabold uppercase tracking-[.12em] text-primary">{pack.name} · {scene.skill}</div>
                <div className="flex items-start gap-3.5">
                  <button type="button" aria-label={t("a11yReadAloud")} onClick={readAloudSweep} className={cn("grid size-[52px] shrink-0 place-items-center rounded-full", FOCUS_RING)} style={{ background: "var(--brand-100)", color: "var(--brand-600)" }}>
                    <Volume2 className="size-6" aria-hidden />
                  </button>
                  <p className="font-heading text-2xl font-semibold leading-snug text-slate-900">{prompt}</p>
                </div>
                <div className="mt-6 flex items-center justify-end">
                  <button
                    type="button"
                    data-testid="stage-lets-go"
                    onClick={() => {
                      setState((s) => toWorking(s));
                      sound.cue("tap");
                    }}
                    className={cn("h-14 rounded-pill px-8 font-heading text-xl font-semibold text-white", FOCUS_RING)}
                    style={{ background: "linear-gradient(135deg,var(--brand-600),#9333EA)" }}
                  >
                    {t("letsGo")}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* loading */}
          {state.phase === "loading" && (
            <div className="absolute inset-0 z-[46] flex flex-col items-center justify-center gap-4" style={{ background: "rgba(11,16,38,.88)", backdropFilter: "blur(6px)" }}>
              <div className="relative h-14 w-[70%] max-w-[560px]">
                <div className="absolute left-0 right-0 top-1/2 h-0.5" style={{ background: "rgba(255,255,255,.15)" }} />
                <span className={cn("absolute top-1/2 -translate-y-[58%]", motion.loadingDriftEnabled && "motion-safe:animate-slide-in-up")} aria-hidden>
                  <CircleDot className="size-8" />
                </span>
              </div>
              <span role="status" className="font-heading text-xl font-semibold" style={{ color: "rgba(255,255,255,.85)" }}>
                {pack.loadText}
              </span>
            </div>
          )}

          {/* celebration — skippable, ≤ particle cap, quiet for 9–12 */}
          {state.phase === "celebration" && (
            <div className="pointer-events-none absolute inset-0 z-[44]">
              {particles.map((p, i) => (
                <span
                  key={i}
                  className="absolute opacity-0"
                  style={{
                    left: p.left,
                    top: p.top,
                    fontSize: p.fs,
                    ["--dx" as string]: p.dx,
                    ["--dy" as string]: p.dy,
                    ["--rot" as string]: p.rot,
                    animation: `stageBurst ${p.dur} ease-out ${p.delay} forwards`,
                  }}
                  aria-hidden
                >
                  {p.e}
                </span>
              ))}
              <style>{`@keyframes stageBurst{0%{transform:translate(0,0) scale(.4) rotate(0)}12%{opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(1) rotate(var(--rot));opacity:0}}`}</style>
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center motion-safe:animate-pop-in">
                {scene.answer.kind !== "placement" && (
                  <div className="font-heading text-[110px] font-bold leading-none text-white" style={{ textShadow: "0 8px 40px rgb(var(--brand-600-rgb)/.75)" }}>
                    {/* Solve-together: the SERVER's revealed answer, never a local one. */}
                    {revealedValue ?? state.entry}
                  </div>
                )}
                {revealedValue !== null && (
                  <div role="status" className="mt-1 text-lg font-bold" style={{ color: "rgba(255,255,255,.85)" }}>
                    {t("revealedAnswer", { value: revealedValue })}
                  </div>
                )}
                <div role="status" className="mt-1.5 font-heading text-2xl font-semibold" style={{ color: "rgba(255,255,255,.92)" }}>
                  {state.coach}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* phone instruction card — unscaled outside the stage so targets stay >= 64px */}
      {isPhone && state.phase === "instruction" && (
        <div
          data-testid="stage-phone-instruction"
          className="mt-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="mb-2 text-xs font-extrabold uppercase tracking-[.12em] text-primary">
            {pack.name} · {scene.skill}
          </div>
          <div className="flex items-start gap-3">
            <button
              type="button"
              aria-label={t("a11yReadAloud")}
              onClick={readAloudSweep}
              className={cn("grid min-h-[64px] min-w-[64px] shrink-0 place-items-center rounded-full", FOCUS_RING)}
              style={{ background: "var(--brand-100)", color: "var(--brand-600)", minHeight: 64, minWidth: 64 }}
            >
              <Volume2 className="size-6" aria-hidden />
            </button>
            <p className="font-heading text-lg font-semibold leading-snug text-slate-900">{prompt}</p>
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              data-testid="stage-lets-go"
              onClick={() => {
                setState((s) => toWorking(s));
                sound.cue("tap");
              }}
              className={cn("min-h-[64px] min-w-[64px] w-full rounded-pill px-6 font-heading text-lg font-semibold text-white", FOCUS_RING)}
              style={{ background: "linear-gradient(135deg,var(--brand-600),#9333EA)", minHeight: 64, minWidth: 64 }}
            >
              {t("letsGo")}
            </button>
          </div>
        </div>
      )}

      {/* phone awaiting verification — unscaled outside the stage */}
      {isPhone && state.phase === "awaiting" && (
        <div
          className="mt-3 rounded-lg border border-slate-200 bg-white p-4 text-center shadow-sm"
          data-testid="stage-awaiting"
          data-stage-awaiting={state.unverified ? (online === true ? "unverified-online" : "unverified-offline") : "checking"}
        >
          <p role="status" aria-live="polite" className="font-heading text-lg font-semibold text-slate-900">
            {state.unverified ? (online === true ? t("unverifiedOnline") : t("unverified")) : t("checking")}
          </p>
          {state.unverified && (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {online !== true && (
                <button
                  type="button"
                  onClick={retryUnverified}
                  className={cn("min-h-[64px] min-w-[64px] flex-1 rounded-pill px-5 font-heading text-lg font-semibold text-white", FOCUS_RING)}
                  style={{ background: "linear-gradient(135deg,var(--brand-600),#9333EA)", minHeight: 64, minWidth: 64 }}
                >
                  {t("retrySend")}
                </button>
              )}
              <button
                type="button"
                onClick={discardUnverified}
                className={cn("min-h-[64px] min-w-[64px] flex-1 rounded-pill bg-slate-100 px-5 text-lg font-extrabold text-slate-700", FOCUS_RING)}
                style={{ minHeight: 64, minWidth: 64 }}
              >
                {t("editAnswer")}
              </button>
            </div>
          )}
        </div>
      )}

      {/* phone prompt card — reflowed outside the scaled artwork */}
      {isPhone && (state.phase === "working" || state.phase === "celebration") && (
        <div
          data-testid="stage-phone-prompt"
          className="mt-3 flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3.5 shadow-sm"
        >
          <button
            type="button"
            aria-label={t("a11yReadAloud")}
            onClick={readAloudSweep}
            className={cn("grid min-h-[64px] min-w-[64px] shrink-0 place-items-center rounded-full", FOCUS_RING)}
            style={{ background: "var(--brand-100)", color: "var(--brand-600)", minHeight: 64, minWidth: 64 }}
          >
            <Volume2 className="size-6" aria-hidden />
          </button>
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap text-lg font-bold leading-relaxed text-slate-900">
              <span className="sr-only">{prompt}</span>
              <span aria-hidden>
                {words.map((word, i) => (
                  <span key={`${i}-${word}`} className="rounded-sm px-[3px]" style={reading === i ? { background: "var(--brand-200)" } : undefined}>
                    {word}{" "}
                  </span>
                ))}
              </span>
            </div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600">{scene.skill}</div>
          </div>
        </div>
      )}

      {/* unscaled response dock on phones (all answer kinds) or when scaled pad keys shrink below 44px */}
      {state.phase === "working" && (isPhone || (scene.answer.kind !== "placement" && !choiceAnswer && externalPad)) && (
        <div
          data-testid={isPhone ? "stage-phone-response" : "stage-external-pad"}
          className="mt-3 flex flex-col gap-2.5 rounded-lg border border-slate-200 bg-white p-3.5 shadow-sm"
          style={{ opacity: inkOn ? 0.45 : 1, transition: "opacity .3s" }}
        >
          {scene.answer.kind !== "placement" && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="whitespace-nowrap text-xs font-extrabold uppercase tracking-wider text-slate-600">{t("myAnswer")}</span>
                <span className="grid h-12 min-w-[64px] place-items-center rounded-lg border-2 border-slate-200 bg-slate-50 px-3 font-heading text-2xl font-bold text-slate-900" role="status">
                  {state.entry === "" ? "—" : state.entry}
                </span>
              </div>
              {choiceAnswer ? (
                <>
                  {choiceAnswer.question && (
                    <p className="text-lg font-extrabold leading-snug text-slate-800">{choiceAnswer.question}</p>
                  )}
                  <div className="flex flex-wrap gap-2" role="group" aria-label={choiceAnswer.question ?? t("myAnswer")}>
                    {choiceOptionIndexes.map((optionIndex) => {
                      const option = choiceAnswer.options[optionIndex];
                      const picked = state.entry !== "" && state.entry === String(option);
                      return (
                        <button
                          key={optionIndex}
                          type="button"
                          aria-pressed={picked}
                          onClick={() => pickChoice(option)}
                          className={cn("min-h-[64px] min-w-[64px] flex-1 rounded-lg border-2 bg-white font-heading text-xl font-semibold text-slate-900 shadow-sm hover:bg-slate-50 active:scale-95", FOCUS_RING)}
                          style={{
                            borderColor: picked ? tutor.color : "#E2E8F0",
                            minHeight: 64,
                            minWidth: 64,
                          }}
                        >
                          {String(option)}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <MathKeypad
                  audience="learner"
                  register={reg.register}
                  disabled={awaitingNext}
                  capabilities={mathKeypadCapabilities}
                  labels={mathKeypadLabels}
                  testId="stage-math-keypad"
                  onKey={(key) => {
                    sound.cue("tap");
                    setState((s) => padInput(s, key));
                  }}
                />
              )}
            </>
          )}
          <button
            type="button"
            disabled={checkDisabled || awaitingNext}
            onClick={runCheck}
            className={cn("min-h-[64px] min-w-[64px] rounded-pill font-heading text-lg font-semibold text-white", FOCUS_RING)}
            style={{ background: "linear-gradient(135deg,var(--brand-600),#9333EA)", opacity: checkDisabled ? 0.55 : 1, minHeight: 64, minWidth: 64 }}
          >
            {t("check")}
          </button>
        </div>
      )}

      {/* CloudCoachStrip mounted below the scaled artwork, outside any scaled canvas */}
      <CloudCoachStrip
        subject={tutor.subject || tutor.shellName || tutor.shell}
        message={state.coach}
        pose={coachPose}
        size={REGISTER_PROFILES[reg.register].coachPx}
        quiet={reducedMotion}
        teen={reg.register === "g912"}
        help={helpGroup}
      />
    </div>
  );
}
