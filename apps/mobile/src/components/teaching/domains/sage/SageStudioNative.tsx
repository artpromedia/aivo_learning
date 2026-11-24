import * as React from "react";
import { useTeachingTelemetry, type TeachingCursorProps } from "@mobile/components/teaching/TeachingTelemetry";
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../../../ApprovedType";
import type { TeachingSegment } from "@aivo/lesson-shell/client";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { speak } from "@mobile/speak";
import type { SageModel } from "./sage-types";
import { SageSceneViewNative } from "./SageSceneViewNative";

type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "done";
interface Cursor { stage: Stage; beat: number; segmentId: string; theme: string; drafts: Record<string, string> }
const normalizeDraft = (s: string) => s.replace(/\s+/g, " ").trim();
const CURSORS = new Map<string, Cursor>();

export function SageStudioNative({ segment, tutorName, tutorColor, large, awaitingNext, cursorKey, interestSlug, initialCursor, onCursorChange, onDone }: {
  segment: TeachingSegment;
  tutorName: string;
  tutorColor: string;
  large: boolean;
  awaitingNext: boolean;
  cursorKey?: string | null;
  initialCursor?: TeachingCursorProps["initialCursor"];
  onCursorChange?: TeachingCursorProps["onCursorChange"];
  interestSlug?: string | null;
  onDone: () => void;
}) {
  const t = useTranslations("learner.lesson.teaching");
  const telemetry = useTeachingTelemetry();
  const sage = useTranslations("learner.lesson.teaching.domains.sage");
  const model = segment.model as unknown as SageModel;
  const [cursor, setCursor] = React.useState<Cursor>(() => {
    const saved = cursorKey ? CURSORS.get(cursorKey) : undefined;
    const theme = model.themes?.some((item) => item.interest === interestSlug) ? interestSlug! : "plain";
    if (saved?.segmentId === segment.segmentId) return { ...saved, theme: saved.theme === "plain" || saved.theme === interestSlug ? saved.theme : theme };
    const stage = initialCursor && ["model", "guided", "misconception", "reteach", "fresh", "done"].includes(initialCursor.stage) ? initialCursor.stage as Stage : "model";
    const beats = stage === "reteach" ? model.misconception?.reteach ?? [] : model.beats;
    const beat = Math.max(0, Math.min(Number.isFinite(initialCursor?.beat) ? Math.floor(initialCursor!.beat) : 0, beats.length - 1));
    return { stage, beat, segmentId: segment.segmentId, theme, drafts: {} };
  });
  React.useEffect(() => { if (cursorKey) CURSORS.set(cursorKey, cursor); }, [cursorKey, cursor]);
  const report = React.useRef(onCursorChange);
  report.current = onCursorChange;
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) { first.current = false; return; }
    report.current?.({ stage: cursor.stage, beat: cursor.beat });
  }, [cursor.stage, cursor.beat]);
  const [choice, setChoice] = React.useState<number | null>(null);
  const [fails, setFails] = React.useState(0);
  const [claim, setClaim] = React.useState<"yes" | "no" | null>(null);
  const [showAll, setShowAll] = React.useState(false);
  const [draftUndo, setDraftUndo] = React.useState<Record<string, string>>({});
  const activeTask = cursor.stage === "guided"
    ? model.guided
    : cursor.stage === "fresh"
      ? model.misconception?.fresh ?? model.guided
      : undefined;
  const activeTheme = cursor.stage === "fresh"
    ? model.themes?.find((item) => item.interest === cursor.theme) ?? model.themes?.find((item) => item.interest === "plain")
    : undefined;
  const activeDraftKey = activeTask ? `${activeTask.id}:${activeTheme?.interest ?? "plain"}` : "";
  const activeSeed = activeTheme?.seed ?? activeTask?.draftSeed ?? "";
  const activeDraftText = activeTask ? cursor.drafts[activeDraftKey] ?? activeSeed : "";
  const activeHasLearnerWork = activeTask?.action === "draft" &&
    normalizeDraft(activeDraftText) !== "" &&
    normalizeDraft(activeDraftText) !== normalizeDraft(activeSeed);
  const previousDraftWork = React.useRef<{ key: string; hasLearnerWork: boolean } | null>(null);
  React.useEffect(() => {
    const previous = previousDraftWork.current;
    if (
      activeTask?.action === "draft" &&
      previous?.key === activeDraftKey &&
      previous.hasLearnerWork &&
      !activeHasLearnerWork &&
      Platform.OS === "ios"
    ) {
      AccessibilityInfo.announceForAccessibility?.(sage("draftNeedsChange"));
    }
    previousDraftWork.current = activeTask?.action === "draft"
      ? { key: activeDraftKey, hasLearnerWork: activeHasLearnerWork }
      : null;
  }, [activeDraftKey, activeHasLearnerWork, activeTask?.action, sage]);
  const doneCalled = React.useRef(false);
  const setStage = (stage: Stage, beat = 0) => {
    setChoice(null); setFails(0); setClaim(null);
    const next = { ...cursor, stage, beat };
    setCursor(next);
    if (cursorKey) CURSORS.set(cursorKey, next);
  };
  const setBeat = (beat: number) => {
    const next = { ...cursor, beat };
    setCursor(next);
    if (cursorKey) CURSORS.set(cursorKey, next);
  };
  const Button = ({ label, onPress, primary = false, testID, disabled = false, selected = false }: { label: string; onPress: () => void; primary?: boolean; testID?: string; disabled?: boolean; selected?: boolean }) => (
    <Pressable onPress={onPress} disabled={disabled} testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected }} style={[primary ? s.primary : s.secondary, !primary && { borderColor: tutorColor }, selected && { backgroundColor: tutorColor }, disabled && s.disabled]}>
      <Text style={[primary ? s.primaryText : s.secondaryText, !primary && { color: selected ? C.bg : tutorColor }]}>{label}</Text>
    </Pressable>
  );
  const badge = (label: string) => <View style={[s.badge, { backgroundColor: tutorColor }]}><Text style={s.badgeText} testID="teaching-mode">{label}</Text></View>;
  const inPlayer = cursor.stage === "model" || cursor.stage === "reteach";
  const beats = cursor.stage === "reteach" ? model.misconception?.reteach ?? [] : model.beats;
  const current = inPlayer ? beats[Math.min(cursor.beat, beats.length - 1)] : undefined;
  React.useEffect(() => {
    if (current) telemetry.beatViewed({ segmentId: segment.segmentId, beat: cursor.beat, beatId: current.id, stage: cursor.stage });
  }, [current, cursor.beat, cursor.stage, segment.segmentId, telemetry]);
  React.useEffect(() => {
    if (cursor.stage === "reteach") telemetry.reteachViewed({ segmentId: segment.segmentId });
  }, [cursor.stage, segment.segmentId, telemetry]);
  const all = [...model.beats, ...(model.misconception?.reteach ?? [])];
  if (showAll) return <View style={s.wrap} testID="teaching-static">
    {all.map((item, i) => <View key={item.id} style={s.card}>
      <Text style={s.meta}>{t("stepOf", { current: i + 1, total: all.length })}</Text>
      <SageSceneViewNative kind={model.kind} state={item.state} large={large} />
      <Text style={[s.body, large && s.largeBody]}>{item.caption}</Text>
      {item.why ? <Text style={s.meta}>{t("why", { text: item.why })}</Text> : null}
    </View>)}
    <Button label={t("backToPlayer")} onPress={() => setShowAll(false)} />
  </View>;

  if (inPlayer && current) {
    const last = cursor.beat >= beats.length - 1;
    const leave = () => setStage(cursor.stage === "model" ? "guided" : "fresh");
    return <View style={s.wrap} testID={`teaching-studio-${cursor.stage}-${current.id}`}>
      {badge(cursor.stage === "model" ? t("tutorShowing", { tutor: tutorName }) : t("lookAgain"))}
      {segment.path ? <Text style={s.meta}>{segment.path}</Text> : null}
      <SageSceneViewNative kind={model.kind} state={current.state} large={large} />
      <View style={[s.caption, { borderLeftColor: tutorColor }]}>
        <Text style={[s.body, large && s.largeBody]} accessibilityLiveRegion="polite" testID="teaching-caption">{current.caption}</Text>
        {current.why ? <Text style={s.meta}>{t("why", { text: current.why })}</Text> : null}
      </View>
      <Text style={s.meta} testID="teaching-step">{t("stepOf", { current: cursor.beat + 1, total: beats.length })}</Text>
      <View style={s.row}>
        <Button label={t("back")} disabled={cursor.beat === 0} onPress={() => setBeat(Math.max(0, cursor.beat - 1))} />
        <Button label={t("replay")} disabled={cursor.beat === 0} onPress={() => setBeat(0)} />
        <Button label={t("hearStep")} onPress={() => speak(current.caption)} />
        <Button label={t("allSteps")} onPress={() => setShowAll(true)} />
      </View>
      <View style={s.row}>
        {last ? <Button primary label={cursor.stage === "model" ? t("yourTurn") : t("tryNewOne")} onPress={leave} testID="teaching-your-turn" /> :
          <Button primary label={t("next")} onPress={() => setBeat(cursor.beat + 1)} testID="teaching-next" />}
        {cursor.stage === "model" && !last ? <Button label={t("skipToTurn")} onPress={() => { telemetry.skipped({ segmentId: segment.segmentId, stage: "model" }); setStage("guided"); }} testID="teaching-skip" /> : null}
      </View>
    </View>;
  }

  if (cursor.stage === "guided" || cursor.stage === "fresh") {
    const task = activeTask!;
    const draft = task.action === "draft";
    const theme = activeTheme;
    const draftKey = activeDraftKey;
    const seed = activeSeed;
    const draftText = activeDraftText;
    const hasLearnerWork = activeHasLearnerWork;
    const checklist = theme?.checklist ?? task.state.board?.checklist ?? [];
    const hint = fails > 0 ? task.hints[Math.min(fails - 1, task.hints.length - 1)] : undefined;
    return <View style={s.wrap} testID={`teaching-studio-${cursor.stage}-${task.id}`}>
      {badge(t("together"))}
      <Text style={[s.body, large && s.largeBody]}>{task.prompt}</Text>
      {draft && model.themes ? <View style={s.row}>{model.themes.filter((item) => item.interest === "plain" || item.interest === interestSlug).map((item) => <Button key={item.interest} label={item.interest === "plain" ? t("usePlain") : `${t("fromInterests")}: ${item.topic}`} selected={theme?.interest === item.interest} testID={`teaching-theme-${item.interest}`} onPress={() => setCursor((current) => ({ ...current, theme: item.interest }))} />)}</View> : null}
      {task.state ? <SageSceneViewNative kind={model.kind} state={theme?.state ?? task.state} large={large} /> : null}
      {draft ? <View style={s.card} testID="teaching-draft-panel">
        <Text style={[s.body, large && s.largeBody]}>{sage("draftLabel")}</Text>
        <TextInput multiline textAlignVertical="top" accessibilityLabel={sage("draftLabel")} testID="teaching-draft-input" style={[s.draft, large && s.largeBody]} maxLength={4000} value={draftText} onChangeText={(text) => { setDraftUndo((current) => ({ ...current, [draftKey]: draftText })); setCursor((current) => ({ ...current, drafts: { ...current.drafts, [draftKey]: text } })); }} />
        <View style={s.row}>
          <Button label={sage("undoDraft")} testID="teaching-draft-undo" disabled={draftUndo[draftKey] === undefined} onPress={() => { const previous = draftUndo[draftKey]; setDraftUndo((current) => { const next = { ...current }; delete next[draftKey]; return next; }); setCursor((current) => ({ ...current, drafts: { ...current.drafts, [draftKey]: previous } })); }} />
        </View>
        {!hasLearnerWork ? <Text accessibilityLiveRegion="polite" testID="teaching-draft-needs-change" style={s.meta}>{sage("draftNeedsChange")}</Text> : null}
        <Text style={s.meta}>{sage("localDraftNote")}</Text>
        <Text style={s.body} accessibilityRole="header">{sage("draftChecklist")}</Text>
        <View style={s.card} testID="teaching-draft-checklist">{checklist.map((item, i) => <Text key={i} style={[s.body, large && s.largeBody]}>{item}</Text>)}</View>
      </View> : task.choices.map((item, i) => <Pressable key={`${item.label}-${i}`} testID={`teaching-choice-${i}`} accessibilityRole="button" accessibilityLabel={item.label} disabled={choice === task.correct} onPress={() => {
        const correct = i === task.correct;
        telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: task.id, pickedCount: fails + 1, correct, hintIndex: correct ? fails : Math.min(fails + 1, task.hints.length) });
        if (correct) setChoice(i);
        else setFails((n) => Math.min(n + 1, task.hints.length));
      }} style={[s.choice, { borderColor: tutorColor }]}>
        {item.state ? <SageSceneViewNative kind={model.kind} state={item.state} mini large={large} /> : null}
        <Text style={s.body}>{item.label}</Text>
      </Pressable>)}
      {!draft && choice !== null ? <Text style={s.right} accessibilityLiveRegion="polite" testID="teaching-guided-right">{task.right} {t("practiceNote")}</Text> : !draft && hint ? <Text style={s.hint} accessibilityLiveRegion="polite" testID="teaching-hint">{hint}</Text> : null}
      <View style={s.row}>
        <Button primary label={t("next")} disabled={draft ? !hasLearnerWork : choice === null} onPress={() => setStage(cursor.stage === "guided" && model.misconception ? "misconception" : "done")} testID="teaching-guided-next" />
        {draft ? (
          <>
            <Button label={sage("skipDraft")} testID="teaching-skip-draft" onPress={() => { telemetry.skipped({ segmentId: segment.segmentId, stage: cursor.stage }); setStage(cursor.stage === "guided" && model.misconception ? "misconception" : "done"); }} />
            <Button label={sage("paperDraft")} testID="teaching-paper-draft" onPress={() => { telemetry.skipped({ segmentId: segment.segmentId, stage: cursor.stage }); setStage(cursor.stage === "guided" && model.misconception ? "misconception" : "done"); }} />
          </>
        ) : <Button label={t("skipTogether")} onPress={() => setStage("done")} />}
      </View>
    </View>;
  }

  if (cursor.stage === "misconception" && model.misconception) {
    const m = model.misconception;
    const correct = claim !== null && (claim === "yes") === m.claimHolds;
    return <View style={s.wrap} testID="teaching-studio-misconception">
      {badge(t("together"))}
      <Text style={[s.body, large && s.largeBody]}>{m.prompt}</Text>
      <SageSceneViewNative kind={model.kind} state={m.state} large={large} />
      <View style={s.row}>
        <Button label={t("yesItIs")} selected={claim === "yes"} onPress={() => { telemetry.misconceptionAnswered({ segmentId: segment.segmentId, claimId: m.id, correct: m.claimHolds }); setClaim("yes"); }} testID="teaching-claim-yes" />
        <Button label={t("noItIsNot")} selected={claim === "no"} onPress={() => { telemetry.misconceptionAnswered({ segmentId: segment.segmentId, claimId: m.id, correct: !m.claimHolds }); setClaim("no"); }} testID="teaching-claim-no" />
      </View>
      {claim ? <Text style={correct ? s.right : s.hint} accessibilityLiveRegion="polite" testID="teaching-misconception-feedback">{claim === "yes" ? m.feedbackYes : m.feedbackNo}</Text> : null}
      {claim ? <Button primary label={t("showWhy")} onPress={() => setStage("reteach")} testID="teaching-reteach" /> : null}
    </View>;
  }

  return <View style={s.wrap} testID="teaching-studio-done">
    {badge(t("together"))}
    <Text style={[s.body, large && s.largeBody]}>{t("doneNote")}</Text>
    <View style={s.row}>
      <Button primary label={t("readyToPractice")} disabled={awaitingNext} onPress={() => {
        if (doneCalled.current || awaitingNext) return;
        doneCalled.current = true;
        onDone();
      }} testID="teaching-done" />
      <Button label={t("watchAgain")} onPress={() => { doneCalled.current = false; setStage("model"); }} />
    </View>
  </View>;
}

const s = StyleSheet.create({
  draft: { minHeight: 180, minWidth: 44, padding: 12, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg, color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24 },
  wrap: { gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  card: { gap: 8, padding: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg },
  caption: { borderLeftWidth: 4, paddingLeft: 12, paddingVertical: 8, backgroundColor: C.bg, gap: 6 },
  body: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink },
  largeBody: { fontSize: 20, lineHeight: 30 },
  meta: { fontFamily: FONT.body, fontSize: 13, color: C.muted, fontWeight: "700" },
  badge: { alignSelf: "flex-start", borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 4 },
  badgeText: { color: C.bg, fontWeight: "800", fontSize: 12 },
  primary: { minHeight: 52, borderRadius: RADIUS.md, paddingHorizontal: 24, justifyContent: "center", backgroundColor: C.primary },
  primaryText: { color: C.bg, fontFamily: FONT.heading, fontSize: 16, fontWeight: "700" },
  secondary: { minHeight: 44, borderRadius: RADIUS.md, paddingHorizontal: 14, justifyContent: "center", borderWidth: 2, backgroundColor: C.bg },
  secondaryText: { fontFamily: FONT.heading, fontSize: 14, fontWeight: "700" },
  disabled: { opacity: 0.5 },
  choice: { gap: 4, borderWidth: 2, borderRadius: RADIUS.md, padding: 10, backgroundColor: C.bg },
  right: { padding: 12, borderRadius: RADIUS.md, backgroundColor: C.bg, color: C.ink, fontWeight: "700" },
  hint: { padding: 12, borderRadius: RADIUS.md, backgroundColor: C.bg, color: C.ink, fontWeight: "700" },
});
