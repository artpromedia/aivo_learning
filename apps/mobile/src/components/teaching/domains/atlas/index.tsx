import * as React from "react";
import { AccessibilityInfo, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { speak } from "@mobile/speak";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { Scene } from "./Scene";
import { Action, Copy, s } from "./ui";
import type { AtlasSegment } from "./types";
import { useTeachingTelemetry, type TeachingCursorProps } from "../../TeachingTelemetry";

type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "done";
interface Cursor { segmentId: string; stage: Stage; beat: number; variant: string }
const CURSORS = new Map<string, Cursor>();

export function AtlasTeachingStudio(props: TeachingStudioNativeProps & TeachingCursorProps) {
  return <Studio key={props.segment.segmentId} {...props} />;
}
function Studio({ segment: raw, large, reducedMotion, awaitingNext, cursorKey, initialCursor, onCursorChange, onDone }: TeachingStudioNativeProps & TeachingCursorProps) {
  const segment = raw as unknown as AtlasSegment, m = segment.model;
  const telemetry = useTeachingTelemetry();
  const picks = React.useRef(0);
  const t = useTranslations("learner.lesson.teaching.domains.atlas");
  const [cursor, setCursor] = React.useState<Cursor>(() => {
    const saved = cursorKey ? CURSORS.get(cursorKey) : undefined;
    if (saved?.segmentId === segment.segmentId) return saved;
    const stages: Stage[] = ["model", "guided", "misconception", "reteach", "fresh", "done"];
    const stage = initialCursor && stages.includes(initialCursor.stage as Stage) ? initialCursor.stage as Stage : "model";
    const beats = stage === "reteach" ? m.misconception.reteach : m.beats;
    return { segmentId: segment.segmentId, stage, beat: initialCursor && Number.isInteger(initialCursor.beat) ? Math.max(0, Math.min(initialCursor.beat, beats.length - 1)) : 0, variant: "plain" };
  });
  const [all, setAll] = React.useState(false), [choice, setChoice] = React.useState<number | null>(null);
  const [hintCount, setHintCount] = React.useState(0), [workedExample, setWorkedExample] = React.useState(false);
  const [claim, setClaim] = React.useState<"yes" | "no" | null>(null);
  const [osReduced, setReduced] = React.useState(true), done = React.useRef(false);
  const reduced = Boolean(reducedMotion) || osReduced;
  React.useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduced(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  React.useEffect(() => { if (cursorKey) CURSORS.set(cursorKey, cursor); }, [cursor, cursorKey]);
  const report = React.useRef(onCursorChange);
  report.current = onCursorChange;
  React.useEffect(() => { report.current?.({ stage: cursor.stage, beat: cursor.beat }); }, [cursor.stage, cursor.beat]);
  const variants = m.variants ?? [], variant = variants.find(v => v.variant === cursor.variant);
  const beats = cursor.stage === "reteach" ? m.misconception.reteach : variant?.beats ?? m.beats;
  const inPlayer = cursor.stage === "model" || cursor.stage === "reteach", beat = beats[Math.min(cursor.beat, beats.length - 1)]!;
  React.useEffect(() => {
    const modelBeats = variant?.beats ?? m.beats;
    if (all) {
      modelBeats.forEach((b, i) => telemetry.beatViewed({ segmentId: segment.segmentId, beat: i, beatId: b.id, stage: "model" }));
      m.misconception.reteach.forEach((b, i) => telemetry.beatViewed({ segmentId: segment.segmentId, beat: modelBeats.length + i, beatId: b.id, stage: "reteach" }));
    } else if (inPlayer) {
      telemetry.beatViewed({ segmentId: segment.segmentId, beat: cursor.beat + (cursor.stage === "reteach" ? modelBeats.length : 0), beatId: beat.id, stage: cursor.stage });
    }
  }, [all, inPlayer, beat, cursor.beat, cursor.stage, m, variant, segment.segmentId, telemetry]);
  React.useEffect(() => {
    if (cursor.stage === "reteach") telemetry.reteachViewed({ segmentId: segment.segmentId });
  }, [cursor.stage, segment.segmentId, telemetry]);
  const pick = (i: number) => {
    if (cursor.stage === "guided" || cursor.stage === "fresh") {
      const task = cursor.stage === "guided" ? m.guided : m.misconception.fresh;
      telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: task.id, pickedCount: ++picks.current, correct: i === task.correct, hintIndex: hintCount });
    }
    setChoice(i);
  };
  const answerClaim = (answer: "yes" | "no") => {
    telemetry.misconceptionAnswered({ segmentId: segment.segmentId, correct: (answer === "yes") === m.misconception.claimHolds });
    setClaim(answer);
  };
  const last = cursor.beat >= beats.length - 1;
  const stage = (next: Stage) => { setAll(false); picks.current = 0; setChoice(null); setHintCount(0); setWorkedExample(false); setClaim(null); setCursor(c => ({ ...c, stage: next, beat: 0 })); };
  const btn = (label: string, onPress: () => void, disabled = false, testID?: string) => <Action label={label} onPress={onPress} disabled={disabled} testID={testID} large={large} />;
  const scene = (state: typeof m.guided.state, worked = false, key = cursor.stage as string) => <Scene key={key} kind={m.kind} state={state} large={large} worked={worked} />;
  const currentState = inPlayer ? beat.state : cursor.stage === "misconception" ? m.misconception.state : cursor.stage === "fresh" ? m.misconception.fresh.state : m.guided.state;
  return <View style={s.wrap} testID={`atlas-stage-${cursor.stage}`}>
    <View testID={reduced ? "atlas-reduced" : "atlas-motion"} />
    <Copy large={large} accessibilityRole="header" style={s.bold}>{m.construct}</Copy>
    {segment.path && <Copy large={large}>{segment.path}</Copy>}
    {variants.length > 0 && <View style={s.wrap}><Copy large={large}>{t("variant")}</Copy><Action label={t("plain")} selected={cursor.variant === "plain"} large={large} onPress={() => setCursor(c => ({ ...c, variant: "plain", beat: 0 }))} />{variants.map(v => <Action key={v.variant} label={v.label} selected={cursor.variant === v.variant} large={large} onPress={() => setCursor(c => ({ ...c, variant: v.variant, beat: 0 }))} />)}</View>}
    {cursor.stage === "model" && btn(t("skipToTurn"), () => { telemetry.skipped({ segmentId: segment.segmentId, stage: cursor.stage }); stage("guided"); })}
    {all ? <View testID="atlas-all" style={s.wrap}>{[...(variant?.beats ?? m.beats), ...m.misconception.reteach].map(b => <View key={b.id} style={s.panel}>{scene(b.state, true, b.id)}<Copy large={large}>{b.caption}</Copy>{b.why && <Copy large={large} style={s.bold}>{t("why", { text: b.why })}</Copy>}</View>)}{btn(t("backToPlayer"), () => setAll(false))}</View> : inPlayer ? <>
      {scene(beat.state, true, `${cursor.stage}-${beat.id}`)}
      <Copy large={large} testID="atlas-caption" accessibilityLiveRegion="polite">{beat.caption}</Copy>
      {beat.why && <Copy large={large} style={s.bold}>{t("why", { text: beat.why })}</Copy>}
      <Copy large={large}>{t("stepOf", { current: cursor.beat + 1, total: beats.length })}</Copy>
      <View style={s.row}>{btn(t("back"), () => setCursor(c => ({ ...c, beat: Math.max(0, c.beat - 1) })), cursor.beat === 0)}{btn(t("replay"), () => setCursor(c => ({ ...c, beat: 0 })), cursor.beat === 0)}{btn(t("speak"), () => { void speak(beat.caption); })}{btn(t("allSteps"), () => setAll(true))}
      {btn(last ? cursor.stage === "model" ? t("guided") : t("fresh") : t("next"), () => { if (last) stage(cursor.stage === "model" ? "guided" : "fresh"); else setCursor(c => ({ ...c, beat: c.beat + 1 })); }, false, "atlas-next")}</View>
    </> : cursor.stage === "guided" || cursor.stage === "fresh" ? (() => {
      const q = cursor.stage === "guided" ? m.guided : m.misconception.fresh;
      const showHow = () => {
        telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: q.id, pickedCount: picks.current, correct: false, hintIndex: hintCount });
        setWorkedExample(true);
      };
      const skipQuestion = () => {
        telemetry.skipped({ segmentId: segment.segmentId, stage: cursor.stage });
        stage(cursor.stage === "guided" ? "misconception" : "done");
      };
      return <View style={s.wrap}><Copy large={large}>{q.prompt}</Copy>{scene(q.state)}<View style={s.wrap}>{q.choices.map((c, i) => <Action key={i} testID={`atlas-choice-${i}`} label={c.label} selected={choice === i} large={large} onPress={() => pick(i)} />)}</View>
        {btn(t("hint"), () => setHintCount(count => Math.min(q.hints.length, count + 1)), hintCount >= q.hints.length)}{hintCount > 0 && <Copy large={large} testID="atlas-hint" accessibilityLiveRegion="polite">{q.hints[hintCount - 1]}</Copy>}
        {choice !== null && choice === q.correct && <Copy large={large} testID="atlas-feedback" accessibilityLiveRegion="polite">{t("notice")} {q.right}</Copy>}
        {choice !== null && choice !== q.correct && !workedExample && <Copy large={large} testID="atlas-feedback" accessibilityLiveRegion="polite">{t("lookAgain")}</Copy>}
        {workedExample && <Copy large={large} testID="atlas-worked-example" accessibilityLiveRegion="polite">{q.right}</Copy>}
        <View style={s.row}>{btn(t("showMeHow"), showHow, workedExample)}{btn(t("skipQuestion"), skipQuestion)}{btn(t("continue"), () => stage(cursor.stage === "guided" ? "misconception" : "done"), choice !== q.correct && !workedExample)}</View>
      </View>;
    })() : cursor.stage === "misconception" ? <View style={s.wrap}><Copy large={large}>{m.misconception.prompt}</Copy>{scene(m.misconception.state)}{btn(t("yes"), () => answerClaim("yes"))}{btn(t("no"), () => answerClaim("no"))}{claim && <Copy large={large} accessibilityLiveRegion="polite">{claim === "yes" ? m.misconception.feedbackYes : m.misconception.feedbackNo}</Copy>}{btn(t("reteach"), () => stage("reteach"), claim === null)}</View> : <View style={s.wrap}><Copy large={large}>{t("doneNote")}</Copy>{btn(t("done"), () => { if (!awaitingNext && !done.current) { done.current = true; onDone(); } }, awaitingNext)}{btn(t("watchAgain"), () => { done.current = false; stage("model"); })}</View>}
    {currentState.inputLabels?.map((label, i) => <Copy key={i} large={large}>{label}</Copy>)}
  </View>;
}

export const atlasTeachingDomain = {
  kinds: ["atlas_grid_map", "atlas_route", "atlas_lat_long", "atlas_climate_chart", "atlas_elevation", "atlas_data_layers", "atlas_population", "atlas_flow_chain", "atlas_region_compare", "atlas_decision_matrix", "atlas_place_sort"] as readonly string[],
  Studio: AtlasTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
