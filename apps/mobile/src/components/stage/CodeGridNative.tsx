/**
 * CodeGridNative — Pixel's code-grid / debug primitive on Expo: arrow
 * chips build the plan (scene.code.seed pre-fills debug scenes), tapping
 * a chip removes it, "Go" runs the plan deterministically at the robot
 * step cadence. A miss is framed as "check the plan" — never "you
 * failed" — and the plan stays for editing.
 */
import * as React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";
import { C } from "@mobile/theme";

export interface CodeGridNativeProps {
  scene: SceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: "tap" | "type" | "voice",
    opts?: { hintsUsed?: number },
  ) => Promise<void>;
  /** LearnerEvent stream (same payload shapes as web's StageScene emitter):
   *  every run logs stage_answer_submit — a failed run stays local (the plan
   *  is editable, never a server miss), so this event is the only durable
   *  evidence of those attempts. */
  onLearnerEvent?: (type: string, payload: Record<string, string | number | boolean>) => void;
}

type Dir = "u" | "d" | "l" | "r";
const COLS = 5;
const ROWS = 4;
const START: [number, number] = [0, 0];
const GOAL: [number, number] = [2, 2];
const STEP_MS = 420;
const DIRS: Array<{ dir: Dir; arrow: string; key: string }> = [
  { dir: "u", arrow: "⬆️", key: "dirUp" },
  { dir: "d", arrow: "⬇️", key: "dirDown" },
  { dir: "l", arrow: "⬅️", key: "dirLeft" },
  { dir: "r", arrow: "➡️", key: "dirRight" },
];

function stepFrom([x, y]: [number, number], dir: Dir): [number, number] {
  const next: [number, number] =
    dir === "u" ? [x, y + 1] : dir === "d" ? [x, y - 1] : dir === "l" ? [x - 1, y] : [x + 1, y];
  return [Math.max(0, Math.min(COLS - 1, next[0])), Math.max(0, Math.min(ROWS - 1, next[1]))];
}

export function CodeGridNative({ scene, tutor, awaitingNext, onAnswer, onLearnerEvent }: CodeGridNativeProps) {
  const t = useTranslations("learner.lesson.stage.band");
  const [plan, setPlan] = React.useState<Dir[]>(() => scene.code?.seed ?? []);
  const [robo, setRobo] = React.useState<[number, number]>(START);
  const [running, setRunning] = React.useState(false);
  const [hintsUsed, setHintsUsed] = React.useState(0);
  const [coachLine, setCoachLine] = React.useState(() => scene.greet ?? scene.prompt);
  const submittedRef = React.useRef(false);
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

  const run = () => {
    if (awaitingNext || running || plan.length === 0 || submittedRef.current) return;
    setRunning(true);
    setRobo(START);
    setCoachLine(t("running"));
    let position = START;
    plan.forEach((dir, i) => {
      timersRef.current.push(
        setTimeout(() => {
          position = stepFrom(position, dir);
          setRobo(position);
          if (i === plan.length - 1) {
            timersRef.current.push(
              setTimeout(() => {
                setRunning(false);
                const reached = position[0] === GOAL[0] && position[1] === GOAL[1];
                attemptsRef.current += 1;
                emitEvent("stage_answer_submit", {
                  verdict: reached ? "correct" : "incorrect",
                  attempts: attemptsRef.current,
                });
                if (reached) {
                  submittedRef.current = true;
                  void onAnswer({ sceneResponse: { reachedGoal: true } }, "tap", { hintsUsed });
                } else {
                  setCoachLine(scene.oops || scene.nudge || scene.prompt);
                }
              }, STEP_MS),
            );
          }
        }, STEP_MS * (i + 1)),
      );
    });
  };

  const askHint = () => {
    if (scene.nudge) setCoachLine(scene.nudge);
    setHintsUsed((h) => h + 1);
    // One-rung ladder natively — always the nudge (rung 0), same
    // payload shape as the web Stage's help emitter.
    emitEvent("stage_help_request", { rung: 0 });
  };

  return (
    <View style={c.card}>
      <Text style={c.status} accessibilityLiveRegion="polite">
        {coachLine}
      </Text>
      <View style={c.grid} accessibilityLabel={t("a11yCodeGrid", { x: GOAL[0] + 1, y: GOAL[1] + 1 })}>
        {Array.from({ length: ROWS * COLS }, (_, i) => {
          const x = i % COLS;
          const y = ROWS - 1 - Math.floor(i / COLS);
          const isRobo = robo[0] === x && robo[1] === y;
          const isGoal = GOAL[0] === x && GOAL[1] === y;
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
  grid: { flexDirection: "row", flexWrap: "wrap", alignSelf: "center", width: 5 * 50 + 4 * 5, gap: 5 },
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
