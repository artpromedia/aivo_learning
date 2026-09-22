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
import { Pressable, StyleSheet, Text, View } from "react-native";
// Subpath imports only (babel.config.js): the bare content-pack index pulls node:crypto.
import { codeGridOf, simulateCodePlan, type CodeDirection } from "@aivo/content-pack/scene-answer";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { AnswerResponse, TutorShellIdentity } from "@aivo/lesson-shell";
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
}

type Dir = CodeDirection;
const STEP_MS = 420;
const DIRS: Array<{ dir: Dir; arrow: string; key: string }> = [
  { dir: "u", arrow: "⬆️", key: "dirUp" },
  { dir: "d", arrow: "⬇️", key: "dirDown" },
  { dir: "l", arrow: "⬅️", key: "dirLeft" },
  { dir: "r", arrow: "➡️", key: "dirRight" },
];

export function CodeGridNative({ scene, tutor, awaitingNext, onAnswer, onLearnerEvent, onStuck }: CodeGridNativeProps) {
  const t = useTranslations("learner.lesson.stage.band");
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

  React.useEffect(() => () => timersRef.current.forEach(clearTimeout), []);

  /** Send the raw plan; render whatever the SERVER says. */
  const submitPlan = (ran: Dir[]) => {
    setCoachLine(t("checking"));
    void Promise.resolve(onAnswer({ sceneResponse: { plan: ran } }, "tap", { hintsUsed }))
      .then((verdict) => {
        if (isAnswerNotSent(verdict)) {
          // Refused by the host (busy / advanced): not offline, nothing to show.
          setCoachLine(scene.prompt);
          return;
        }
        if (!verdict) {
          // Sent, no verdict landed: awaiting verification. The plan stays
          // for editing or another run; nothing is credited.
          setCoachLine(t("unverified"));
          return;
        }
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
      })
      .catch(() => setCoachLine(t("unverified")));
  };

  const run = () => {
    if (awaitingNext || running || plan.length === 0 || resolvedRef.current) return;
    setRunning(true);
    setRobo([grid.start[0], grid.start[1]]);
    setCoachLine(t("running"));
    // The robot walks the shared simulation's path (uncredited feedback);
    // the plan itself is what goes to the server.
    const ran = [...plan];
    const { path } = simulateCodePlan(scene, ran);
    ran.forEach((_dir, i) => {
      timersRef.current.push(
        setTimeout(() => {
          setRobo(path[i + 1]);
          if (i === ran.length - 1) {
            timersRef.current.push(
              setTimeout(() => {
                setRunning(false);
                submitPlan(ran);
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
          const removeStep = () => { if (!awaitingNext && !running) setPlan((p) => p.filter((_, j) => j !== i)); };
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
          const addStep = () => { if (!awaitingNext && !running && !full) setPlan((p) => [...p, d.dir]); };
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
        <ScanTarget onActivate={run} label={t("go")} enabled={!awaitingNext && !running && plan.length > 0} radius={999}>
          <Pressable
            disabled={awaitingNext || running || plan.length === 0}
            onPress={run}
            accessibilityRole="button"
            style={[c.goBtn, { backgroundColor: tutor.color }, (awaitingNext || running || plan.length === 0) && { opacity: 0.5 }]}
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
  goBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  hintBtn: { height: 44, paddingHorizontal: 14, borderRadius: 999, backgroundColor: "rgba(255,255,255,.9)", alignItems: "center", justifyContent: "center" },
  hintBtnText: { fontWeight: "800", fontSize: 12.5 },
});
