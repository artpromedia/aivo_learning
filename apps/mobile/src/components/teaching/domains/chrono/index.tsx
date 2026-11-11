import * as React from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { C, RADIUS } from "@mobile/theme";
import { speak } from "@mobile/speak";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { ChronoViewNative, Copy, LargeText } from "./ChronoViewNative";
import { useTeachingTelemetry } from "@mobile/components/teaching/TeachingTelemetry";
import { CHRONO_KINDS, isChronoModel, type ChronoModel, type Stage, type Translate } from "./types";

interface Cursor { stage: Stage; beat: number }
const stages: Stage[] = ["model", "guided", "misconception", "reteach", "fresh", "done"];
const CURSORS = new Map<string, Cursor>();
function Button({ label, onPress, disabled = false, selected = false, testID }: { label: string; onPress: () => void; disabled?: boolean; selected?: boolean; testID?: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected }} onPress={onPress} disabled={disabled} testID={testID} style={[s.button, selected && s.selected, disabled && s.disabled]}><Copy strong>{label}</Copy></Pressable>;
}
function ChronoPlayer({ model, ...props }: TeachingStudioNativeProps & { model: ChronoModel }) {
  const telemetry = useTeachingTelemetry();
  const picks = React.useRef(0);
  const t: Translate = useTranslations("learner.lesson.teaching.domains.chrono");
  const [cursor, setCursor] = React.useState<Cursor>(() => (props.cursorKey ? CURSORS.get(props.cursorKey) : undefined) ?? (() => {
    const saved = props.initialCursor;
    if (!saved || !stages.includes(saved.stage as Stage)) return { stage: "model", beat: 0 };
    const count = saved.stage === "reteach" ? model.misconception.reteach.length : saved.stage === "model" ? model.beats.length : 1;
    return { stage: saved.stage as Stage, beat: Math.max(0, Math.min(Number.isInteger(saved.beat) ? saved.beat : 0, count - 1)) };
  })());
  const previousCursor = React.useRef(cursor);
  React.useEffect(() => { if (previousCursor.current.stage === cursor.stage && previousCursor.current.beat === cursor.beat) return; previousCursor.current = cursor; props.onCursorChange?.(cursor); }, [cursor, props.onCursorChange]);
  const [osReduced, setReduced] = React.useState(true);
  const reduced = Boolean(props.reducedMotion) || osReduced;
  const [playing, setPlaying] = React.useState(false);
  const [showAll, setShowAll] = React.useState(false);
  const [choice, setChoice] = React.useState<string | null>(null);
  const [hints, setHints] = React.useState(0);
  const [reflection, setReflection] = React.useState<string | null>(null);
  const done = React.useRef(false);
  const inPlayer = cursor.stage === "model" || cursor.stage === "reteach";
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats;
  const at = Math.max(0, Math.min(cursor.beat, beats.length - 1)); const beat = beats[at]!; const last = at === beats.length - 1;
  React.useEffect(() => { let active = true; void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (active) setReduced(value); }).catch(() => undefined); const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced); return () => { active = false; subscription.remove(); }; }, []);
  React.useEffect(() => { if (props.cursorKey) CURSORS.set(props.cursorKey, cursor); }, [cursor, props.cursorKey]);
  React.useEffect(() => { if (!playing) return; if (reduced || !inPlayer || last || showAll) { setPlaying(false); return; } const id = setTimeout(() => setCursor((value) => ({ ...value, beat: value.beat + 1 })), 5000); return () => clearTimeout(id); }, [playing, reduced, inPlayer, last, showAll, cursor.beat]);
  React.useEffect(() => { if (inPlayer && !showAll) telemetry.beatViewed({ segmentId: props.segment.segmentId, beat: at, beatId: beat.id, stage: cursor.stage }); }, [telemetry, props.segment.segmentId, inPlayer, showAll, at, beat.id, cursor.stage]);
  React.useEffect(() => { if (cursor.stage === "reteach") telemetry.reteachViewed({ segmentId: props.segment.segmentId }); }, [telemetry, props.segment.segmentId, cursor.stage]);
  const move = (stage: Stage) => { picks.current = 0; setPlaying(false); setChoice(null); setHints(0); setReflection(null); setCursor({ stage, beat: 0 }); };
  const finish = () => { if (done.current || props.awaitingNext) return; done.current = true; move("done"); props.onDone(); };
  const view = (display: typeof beat.state.display) => <ChronoViewNative kind={model.kind} display={display} t={t} task={cursor.stage === "guided" || cursor.stage === "fresh"} />;
  const title = showAll ? t("allSteps") : cursor.stage === "model" ? t("showing", { tutor: props.tutorName }) : cursor.stage === "guided" ? t("yourTurn") : cursor.stage === "fresh" ? t("fresh") : cursor.stage === "reteach" ? t("reteach") : cursor.stage === "done" ? t("finished") : t("explanation");
  return <LargeText.Provider value={props.large}><View style={s.stack} testID="chrono-studio"><Copy heading live>{title}</Copy><Copy>{t("practice")}</Copy>
    {showAll ? <>{[...model.beats, ...model.misconception.reteach].map((item, index) => <View key={`${item.id}-${index}`} style={s.card}>{view(item.state.display)}<Copy>{item.caption}</Copy>{!!item.why && <Copy>{t("why", { text: item.why })}</Copy>}</View>)}<Button label={t("backToPlayer")} onPress={() => setShowAll(false)} /></> : inPlayer ? <>
      {view(beat.state.display)}<View style={s.card}><Copy live testID="chrono-caption">{beat.caption}</Copy>{!!beat.why && <Copy>{t("why", { text: beat.why })}</Copy>}</View><Copy>{t("step", { current: at + 1, total: beats.length })}</Copy>
      <View style={s.controls}><Button label={t("back")} disabled={at === 0} onPress={() => { setPlaying(false); setCursor((value) => ({ ...value, beat: at - 1 })); }} /><Button label={t("replay")} onPress={() => { setPlaying(false); setCursor((value) => ({ ...value, beat: 0 })); }} />
        {!reduced && !last && <Button label={playing ? t("pause") : t("play")} selected={playing} onPress={() => setPlaying((value) => !value)} />}
        <Button label={t("allSteps")} onPress={() => { setPlaying(false); setShowAll(true); }} /><Button label={t("listen")} onPress={() => speak(beat.caption)} />
        {!last && <Button label={t("next")} testID="chrono-next" onPress={() => { setPlaying(false); setCursor((value) => ({ ...value, beat: at + 1 })); }} />}
        <Button label={cursor.stage === "model" ? t("yourTurn") : t("fresh")} testID="chrono-turn" onPress={() => { if (cursor.stage === "model" && !last) telemetry.skipped({ segmentId: props.segment.segmentId, stage: "model" }); move(cursor.stage === "model" ? "guided" : "fresh"); }} />
      </View>
    </> : cursor.stage === "guided" || cursor.stage === "fresh" ? (() => {
      const task = cursor.stage === "guided" ? model.guided : model.fresh; const response = task.presentation.responses.find((entry) => entry.id === choice);
      return <><Copy strong>{task.prompt}</Copy>{!!task.statement && <Copy>{task.statement}</Copy>}{view(task.state.display)}{task.presentation.choices.map((item, index) => <Button key={item.id} label={item.label} selected={choice === item.id} testID={`chrono-choice-${index}`} onPress={() => { setChoice(item.id); telemetry.guidedAttempt({ segmentId: props.segment.segmentId, taskId: task.id, pickedCount: ++picks.current, correct: task.presentation.responses.find((entry) => entry.id === item.id)!.accepted, hintIndex: hints }); }} />)}
        {hints < task.hints.length && <Button label={t("hint")} onPress={() => setHints((value) => value + 1)} />}{task.hints.slice(0, hints).map((hint, index) => <Copy key={index}>{hint}</Copy>)}
        {!!response && <View style={s.card}><Copy heading>{t("explanation")}</Copy><Copy live testID="chrono-feedback">{response.explanation}</Copy></View>}
        <Button label={cursor.stage === "guided" ? t("continue") : t("finish")} disabled={!response || props.awaitingNext} onPress={() => { if (cursor.stage === "guided") move("misconception"); else finish(); }} />
      </>;
    })() : cursor.stage === "misconception" ? <><Copy strong>{model.misconception.claim}</Copy>{(["agree", "disagree"] as const).map((option) => <Button key={option} label={t(option)} selected={reflection === option} onPress={() => { setReflection(option); telemetry.misconceptionAnswered({ segmentId: props.segment.segmentId, claimId: model.misconception.name ?? "claim", correct: option === "disagree" }); }} />)}{!!reflection && <><Copy live>{model.misconception.explanation}</Copy><Button label={t("reteach")} onPress={() => move("reteach")} /></>}</> : <><Copy live>{props.awaitingNext ? t("waiting") : t("finished")}</Copy><Button label={t("finish")} disabled={done.current || props.awaitingNext} onPress={finish} /><Button label={t("replay")} onPress={() => move("model")} /></>}
  </View></LargeText.Provider>;
}
export function ChronoTeachingStudioNative(props: TeachingStudioNativeProps) {
  const t = useTranslations("learner.lesson.teaching.domains.chrono"); const model: unknown = props.segment?.model;
  return isChronoModel(model) ? <ChronoPlayer key={props.segment.segmentId} {...props} model={model} /> : <Copy>{t("unavailable")}</Copy>;
}
export const chronoTeachingDomain = { kinds: CHRONO_KINDS, Studio: ChronoTeachingStudioNative };
const s = StyleSheet.create({ stack: { gap: 16, minWidth: 0, alignSelf: "stretch" }, card: { gap: 8, padding: 12, borderRadius: RADIUS.md, backgroundColor: C.white, borderWidth: 1, borderColor: C.muted }, controls: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, button: { minHeight: 48, maxWidth: "100%", paddingHorizontal: 14, paddingVertical: 10, justifyContent: "center", borderWidth: 2, borderRadius: RADIUS.md, borderColor: C.ink, backgroundColor: C.white }, selected: { borderWidth: 3 }, disabled: { opacity: 0.5 } });
