/**
 * CodeGridNative — Pixel's code-grid / debug primitive on Expo: arrow
 * chips build the plan (scene.code.seed pre-fills debug scenes), tapping
 * a chip removes it, "Go" runs the plan at the robot step cadence. Every
 * run submits the RAW PLAN for server grading (C03) — the robot animation
 * is interaction feedback from the same shared simulation the server runs
 * (`simulateCodePlan`, same board), and the verdict that comes back is what
 * lands. A miss is framed as "check the plan" — never "you failed" — and
 * the plan stays for editing. No verdict (offline) → awaiting verification.
 */
import * as React from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View, findNodeHandle } from "react-native";
import { Text } from "../ApprovedType";
// Subpath imports only (babel.config.js): the bare content-pack index pulls node:crypto.
import { codeGridOf, simulateCodePlan, type CodeDirection } from "@aivo/content-pack/scene-answer";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { AnswerResponse, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { isAnswerNotSent, type AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";
import { C } from "@mobile/theme";

export interface CodeGridNativeProps {
  /** The wire scene: board + seed plan are stimulus; there is no key. */
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  /** Submit the raw plan for SERVER grading; resolves with the verdict (null = none landed). */
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: "tap" | "type" | "voice",
    opts?: { hintsUsed?: number },
  ) => Promise<(Pick<AnswerResponse, "result" | "feedback"> & Partial<Pick<AnswerResponse, "revealHint" | "revealAnotherWay">>) | AnswerNotSent | null | void>;
  /** LearnerEvent stream (same payload shapes as web's StageScene emitter):
   *  every run logs stage_answer_submit with the SERVER's verdict. */
  onLearnerEvent?: (type: string, payload: Record<string, string | number | boolean>) => void;
  /** "I'm stuck" (C03): the SERVER's next rung — recorded server-side, returns the stored scene's nudge. */
  onStuck?: () => Promise<{ kind: string; text: string } | null | void> | { kind: string; text: string } | null | void;
  /**
   * D01 §1: the screen's connectivity. `true` → a lost response is an ONLINE
   * loss and the coach line says so ("we couldn't sync it … when you're
   * ready"); otherwise the offline copy ("back online"). Absent → offline copy.
   */
  online?: boolean;
  /**
   * D01 §1: the verdict the HOST landed for this step's last attempt (the
   * shared hook's reconnect resend of the same attempt key). Rendered exactly
   * like a verdict from the grid's own run, but only while the grid holds an
   * unverified plan — once per attempt key, never over a verdict already
   * rendered from its own promise.
   */
  hostVerdict?: { attemptKey: string; verdict: CodeGridNativeVerdict } | null;
  /**
   * D01 §1: the sync card shows the DEFINITIVE refusal with the screen's
   * exit; "Go" then stays closed so a run cannot loop into the same refusal.
   */
  hostUnavailable?: boolean;
  /**
   * D01 §1: the learner edited the plan that was sent and never verified:
   * the host forgets the resend so neither "Try again" nor the reconnect
   * sends a plan the learner walked away from.
   */
  onDiscardUnverified?: () => void;
  /**
   * D01 §1 (fix 4): the shared hook has a send of this step's attempt on
   * the wire (its own reconnect resend of the held plan): "Go" stays closed
   * until that verdict lands, so a run can never be refused as "busy".
   * Editing stays open — an edit is "change my answer" (`discardAttempt`).
   */
  hostPending?: boolean;
}

/** The verdict fields the grid renders (win = `feedback`, wrong = `revealHint`, together = `revealAnotherWay`). */
export type CodeGridNativeVerdict = Pick<AnswerResponse, "result" | "feedback"> & Partial<Pick<AnswerResponse, "revealHint" | "revealAnotherWay">>;

type Dir = CodeDirection;
const STEP_MS = 420;
const DIRS: Array<{ dir: Dir; arrow: string; key: string }> = [
  { dir: "u", arrow: "⬆️", key: "dirUp" },
  { dir: "d", arrow: "⬇️", key: "dirDown" },
  { dir: "l", arrow: "⬅️", key: "dirLeft" },
  { dir: "r", arrow: "➡️", key: "dirRight" },
];

export function CodeGridNative({ scene, tutor, awaitingNext, onAnswer, onLearnerEvent, onStuck, online, hostVerdict, hostUnavailable, onDiscardUnverified, hostPending }: CodeGridNativeProps) {
  const t = useTranslations("learner.lesson.stage.band");
  const tStage = useTranslations("learner.lesson.stage");
  // The scene's authored board, else the shared default — the very board
  // the server simulates the submitted plan on ([col,row], origin top-left).
  const grid = codeGridOf(scene);
  const [plan, setPlan] = React.useState<Dir[]>(() => scene.code?.seed ?? []);
  const [robo, setRobo] = React.useState<[number, number]>(() => [grid.start[0], grid.start[1]]);
  const [running, setRunning] = React.useState(false);
  const [hintsUsed, setHintsUsed] = React.useState(0);
  const [coachLine, setCoachLine] = React.useState(() => scene.greet ?? scene.prompt);
  const resolvedRef = React.useRef(false);
  const attemptsRef = React.useRef(0);
  const timersRef = React.useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const onLearnerEventRef = React.useRef(onLearnerEvent);
  onLearnerEventRef.current = onLearnerEvent;
  const emitEvent = React.useCallback(
    (type: string, payload: Record<string, string | number | boolean> = {}) => {
      onLearnerEventRef.current?.(type, { sceneId: scene.sceneId, ...payload });
    },
    [scene.sceneId],
  );

  /** A plan that was sent and got no verdict: kept on the board, the same run resends it. */
  const [unverified, setUnverified] = React.useState<Dir[] | null>(null);

  React.useEffect(() => () => timersRef.current.forEach(clearTimeout), []);

  // D01 §1: what "not checked yet" says depends on WHY — an online loss
  // invites another run now, an offline one waits for the connection, and a
  // definitive refusal (the card's "unavailable" + exit) offers no rerun.
  const unverifiedCopy = hostUnavailable ? tStage("unverifiedOnline") : online === true ? t("unverifiedOnline") : t("unverified");
  React.useEffect(() => {
    if (unverified) setCoachLine(unverifiedCopy);
  }, [unverified, unverifiedCopy]);
  // Fix 4 (verify-3 F3): on an ONLINE loss "Go" (the same run resends the
  // held plan) IS the retry control for the retryable sync failure (the sync
  // card renders nothing for a scene-owned loss), so the reader's focus moves
  // to it once per held plan — the rule the AttemptSyncCard follows.
  const goRef = React.useRef<View | null>(null);
  React.useEffect(() => {
    if (!unverified || online !== true || hostUnavailable) return;
    const tag = goRef.current ? findNodeHandle(goRef.current) : null;
    if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unverified]);

  /** Render a landed verdict — from the grid's own run or the host's resend of the same plan. */
  const renderVerdict = (verdict: CodeGridNativeVerdict) => {
    setUnverified(null);
    attemptsRef.current += 1;
    emitEvent("stage_answer_submit", { verdict: verdict.result, attempts: attemptsRef.current });
    if (verdict.result === "incorrect") {
      // The nudge, when it arrives, is the SERVER's revealed hint.
      setCoachLine(scene.oops || verdict.revealHint || scene.prompt);
      return;
    }
    resolvedRef.current = true;
    if (verdict.result === "support") {
      const another = verdict.revealAnotherWay;
      setCoachLine(another ? t("solveTogether", { another }) : t("solveTogetherPlain"));
      return;
    }
    // The scene's win line is the verdict's feedback (never on the wire scene).
    setCoachLine(verdict.feedback);
  };

  /** Send the raw plan; render whatever the SERVER says. `rerun`: this run resends a plan held as unverified. */
  const submitPlan = (ran: Dir[], rerun = false) => {
    setUnverified(null);
    setCoachLine(t("checking"));
    void Promise.resolve(onAnswer({ sceneResponse: { plan: ran } }, "tap", { hintsUsed }))
      .then((verdict) => {
        if (isAnswerNotSent(verdict)) {
          // Refused by the host (busy / advanced): not offline, nothing to
          // show. A rerun the host refused because ITS resend of the same
          // plan is still on the wire keeps the plan unverified, so the
          // verdict that resend lands is rendered here (`hostVerdict`).
          if (rerun) {
            setUnverified(ran);
            return;
          }
          setCoachLine(scene.prompt);
          return;
        }
        if (!verdict) {
          // Sent, no verdict landed: awaiting verification. The plan stays
          // for editing or another run; nothing is credited.
          setUnverified(ran);
          setCoachLine(unverifiedCopy);
          return;
        }
        renderVerdict(verdict);
      })
      .catch(() => {
        setUnverified(ran);
        setCoachLine(unverifiedCopy);
      });
  };

  // D01 §1: a verdict the HOST landed for the plan this grid is holding as
  // unverified (the hook's reconnect resend of the same attempt key) renders
  // exactly like one from the grid's own run — once per attempt key, and only
  // while an unverified plan is held (never over a verdict already rendered
  // from the grid's own promise, never while its own rerun is on the wire,
  // since `submitPlan` clears the held plan first).
  const renderVerdictRef = React.useRef(renderVerdict);
  renderVerdictRef.current = renderVerdict;
  const unverifiedRef = React.useRef(unverified);
  unverifiedRef.current = unverified;
  const appliedHostKeyRef = React.useRef<string | null>(null);
  const hostKey = hostVerdict?.attemptKey ?? null;
  React.useEffect(() => {
    if (!hostVerdict || !hostKey || appliedHostKeyRef.current === hostKey) return;
    appliedHostKeyRef.current = hostKey;
    if (!unverifiedRef.current) return;
    renderVerdictRef.current(hostVerdict.verdict);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostKey]);

  /** Editing a plan that was sent and never verified is "change my answer": the host forgets the resend. */
  const discardUnverified = () => {
    if (!unverifiedRef.current) return;
    setUnverified(null);
    setCoachLine(scene.prompt);
    onDiscardUnverified?.();
  };

  const run = () => {
    if (awaitingNext || running || plan.length === 0 || resolvedRef.current || hostUnavailable || hostPending) return;
    setRunning(true);
    setRobo([grid.start[0], grid.start[1]]);
    setCoachLine(t("running"));
    // The robot walks the shared simulation's path (uncredited feedback);
    // the plan itself is what goes to the server.
    const ran = [...plan];
    // D01 §1: a rerun of a plan held as unverified. If the HOST's resend of
    // that same plan lands while the robot is still walking, its verdict is
    // rendered by the host seam above and this run must NOT submit again —
    // the hook has released the attempt key by then, so a second send would
    // be scored as a second attempt.
    const rerun = unverifiedRef.current !== null;
    const hostKeyAtRun = appliedHostKeyRef.current;
    const { path } = simulateCodePlan(scene, ran);
    ran.forEach((_dir, i) => {
      timersRef.current.push(
        setTimeout(() => {
          setRobo(path[i + 1]);
          if (i === ran.length - 1) {
            timersRef.current.push(
              setTimeout(() => {
                setRunning(false);
                if (rerun && appliedHostKeyRef.current !== hostKeyAtRun) return;
                submitPlan(ran, rerun);
              }, STEP_MS),
            );
          }
        }, STEP_MS * (i + 1)),
      );
    });
  };

  const askHint = () => {
    setHintsUsed((h) => h + 1);
    // One-rung ladder natively — always the nudge (rung 0), same payload
    // shape as the web Stage's help emitter. The SERVER serves and records
    // it (the wire scene carries no nudge copy).
    void Promise.resolve(onStuck?.())
      .then((support) => {
        if (support?.text) setCoachLine(support.text);
        emitEvent("stage_help_request", { rung: 0, served: Boolean(support) });
      })
      .catch(() => emitEvent("stage_help_request", { rung: 0, served: false }));
  };

  return (
    <View style={c.card}>
      <Text style={c.status} accessibilityLiveRegion="polite">
        {coachLine}
      </Text>
      <View style={[c.grid, { width: grid.w * 50 + (grid.w - 1) * 5 }]} accessibilityLabel={t("a11yCodeGrid", { x: grid.goal[0] + 1, y: grid.goal[1] + 1 })}>
        {Array.from({ length: grid.w * grid.h }, (_, i) => {
          const x = i % grid.w;
          const y = Math.floor(i / grid.w);
          const isRobo = robo[0] === x && robo[1] === y;
          const isGoal = grid.goal[0] === x && grid.goal[1] === y;
          return (
            <View key={i} style={c.cell}>
              <Text style={{ fontSize: 20 }}>{isRobo ? "🤖" : isGoal ? "⭐" : ""}</Text>
            </View>
          );
        })}
      </View>
      {/* Switch-scan (design §10): plan chips + every builder control. */}
      <View style={c.planRow} accessibilityLabel={t("planLabel")}>
        <Text style={c.planLabel}>{t("planLabel")}</Text>
        {plan.map((dir, i) => {
          const meta = DIRS.find((d) => d.dir === dir)!;
          const removeStep = () => {
            if (awaitingNext || running) return;
            discardUnverified();
            setPlan((p) => p.filter((_, j) => j !== i));
          };
          return (
            <ScanTarget
              key={`${i}-${dir}`}
              onActivate={removeStep}
              label={t("a11yRemoveStep", { n: i + 1, dir: t(meta.key) })}
              enabled={!awaitingNext && !running}
              radius={9}
            >
              <Pressable
                disabled={awaitingNext || running}
                onPress={removeStep}
                accessibilityRole="button"
                accessibilityLabel={t("a11yRemoveStep", { n: i + 1, dir: t(meta.key) })}
                style={c.planChip}
              >
                <Text style={{ fontSize: 17 }}>{meta.arrow}</Text>
              </Pressable>
            </ScanTarget>
          );
        })}
      </View>
      <View style={c.controlsRow}>
        {DIRS.map((d) => {
          const full = plan.length >= 12;
          const addStep = () => {
            if (awaitingNext || running || full) return;
            discardUnverified();
            setPlan((p) => [...p, d.dir]);
          };
          return (
            <ScanTarget
              key={d.dir}
              onActivate={addStep}
              label={t("a11yAddStep", { dir: t(d.key) })}
              enabled={!awaitingNext && !running && !full}
              radius={11}
            >
              <Pressable
                disabled={awaitingNext || running || full}
                onPress={addStep}
                accessibilityRole="button"
                accessibilityLabel={t("a11yAddStep", { dir: t(d.key) })}
                style={c.dirBtn}
              >
                <Text style={{ fontSize: 19 }}>{d.arrow}</Text>
              </Pressable>
            </ScanTarget>
          );
        })}
        <ScanTarget onActivate={run} label={t("go")} enabled={!awaitingNext && !running && plan.length > 0 && !hostUnavailable && !hostPending} radius={999}>
          <Pressable
            ref={goRef}
            disabled={awaitingNext || running || plan.length === 0 || !!hostUnavailable || !!hostPending}
            onPress={run}
            accessibilityRole="button"
            testID="code-grid-go"
            style={[c.goBtn, { backgroundColor: tutor.color }, (awaitingNext || running || plan.length === 0 || hostUnavailable || hostPending) && { opacity: 0.5 }]}
          >
            <Text style={c.goBtnText}>▶ {t("go")}</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget onActivate={askHint} label={t("hint")} radius={999}>
          <Pressable onPress={askHint} accessibilityRole="button" style={c.hintBtn}>
            <Text style={[c.hintBtnText, { color: tutor.color }]}>{t("hint")}</Text>
          </Pressable>
        </ScanTarget>
      </View>
    </View>
  );
}

const c = StyleSheet.create({
  card: { backgroundColor: C.inkNeutral, borderRadius: 18, padding: 14, gap: 12 },
  status: { color: "rgba(255,255,255,.92)", fontWeight: "700", fontSize: 14.5, lineHeight: 20 },
  grid: { flexDirection: "row", flexWrap: "wrap", alignSelf: "center", gap: 5 },
  cell: { width: 50, height: 50, borderRadius: 9, borderWidth: 1, borderColor: "rgba(255,255,255,.15)", backgroundColor: "rgba(255,255,255,.08)", alignItems: "center", justifyContent: "center" },
  planRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, minHeight: 44 },
  planLabel: { color: "rgba(255,255,255,.6)", fontWeight: "800", fontSize: 10.5, textTransform: "uppercase", marginRight: 2 },
  planChip: { width: 42, height: 42, borderRadius: 9, backgroundColor: "rgba(255,255,255,.9)", alignItems: "center", justifyContent: "center" },
  controlsRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7 },
  dirBtn: { width: 46, height: 46, borderRadius: 11, borderWidth: 2, borderColor: "rgba(255,255,255,.3)", backgroundColor: "rgba(255,255,255,.12)", alignItems: "center", justifyContent: "center" },
  goBtn: { height: 46, paddingHorizontal: 22, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  goBtnText: { color: C.white, fontWeight: "800", fontSize: 15 },
  hintBtn: { height: 44, paddingHorizontal: 14, borderRadius: 999, backgroundColor: "rgba(255,255,255,.9)", alignItems: "center", justifyContent: "center" },
  hintBtnText: { fontWeight: "800", fontSize: 12.5 },
});
