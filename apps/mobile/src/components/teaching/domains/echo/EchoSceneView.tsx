import * as React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { aacMessage, type AacState } from "../../../../../../../packages/lesson-shell/src/teaching/domains/echo-engine";
import { directionAction, directionMessage, directionResult, sentenceMessage, listeningEvidence, listeningMessage, type EchoLanguageState } from "../../../../../../../packages/lesson-shell/src/teaching/domains/echo-language-engine";
import { conversationTurn, conversationMessage, storyPlan, storyMessage } from "../../../../../../../packages/lesson-shell/src/teaching/domains/echo-discourse-engine";
import { ECHO_REVIEWED_WORDS, soundPositions, soundDifference, soundMessage, contourPlan, contourGroups, contourMessage, composerPreview, composerMissing, composerPrivate } from "../../../../../../../packages/lesson-shell/src/teaching/domains/echo-awareness-engine";

export function EchoSceneView({ state, onPick, large }: { state: AacState | EchoLanguageState; onPick?: (id: string) => void; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.echo");
  if (!("cells" in state)) return <LanguageScene state={state} large={large} />;
  return <View style={s.board} testID="echo-scene" accessibilityLabel={t("board")}>
    <Text style={[s.text, large && s.large]}>{state.situation}</Text>
    <View style={s.grid}>{state.cells.map(cell => onPick ? <Pressable key={cell.id} style={s.cell} accessibilityRole="button" accessibilityLabel={cell.word} onPress={() => onPick(cell.id)}><Text style={[s.text, large && s.large]}>{cell.word}</Text></Pressable> : <View key={cell.id} style={s.cell}><Text style={[s.text, large && s.large]}>{cell.word}</Text></View>)}</View>
    <Text style={[s.text, large && s.large]} accessibilityLiveRegion="polite">{t("message")}: {aacMessage(state) || t("empty")}</Text>
  </View>;
}
function LanguageScene({ state, large }: { state: EchoLanguageState; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.echo");
  const style = [s.text, large && s.large];
  const line = (text: string, key?: string | number) => <Text style={style} key={key}>{text}</Text>;
  const title = "wordIds" in state ? "sound" : "phraseWords" in state ? "contour" : "requiredSlots" in state ? "composer" : "instructions" in state ? "directions" : "features" in state ? "semantic" : "units" in state ? "sentence" : "turns" in state ? "conversation" : "events" in state ? "story" : "listening";
  const frame = (content: React.ReactNode) => <View style={s.board} testID="echo-scene" accessibilityLabel={t(title)}>{line(t(title))}{line(state.situation)}{content}</View>;
  if ("wordIds" in state) return frame(<>
    {line(t("visualOnly"))}{line(`${t("sounds")}: /${state.targetSound}/ — ${t(state.position)}`)}
    {state.wordIds.map(id=>{const w=ECHO_REVIEWED_WORDS[id]!;return <View key={id} style={s.cell}>{line(w.word)}{line(`${t("sounds")}: /${w.segments.join(" / ")}/`)}{line(`${t("syllables")}: ${w.syllables.join(" · ")} (${w.syllables.length}) ${"● ".repeat(w.syllables.length)}`)}{line(`${t("mouth")}: ${w.mouth}`)}{line(`${t("positions")}: ${soundPositions(id,state.targetSound).map(i=>i+1).join(", ")||t("none")}`)}</View>;})}
    {line(`${t("differences")}: ${soundDifference(state.wordIds[0]!,state.wordIds[1]!).map(i=>i+1).join(", ")||t("none")}`)}
    <Text style={style} accessibilityLiveRegion="polite">{t("response")}: {soundMessage(state)||t("empty")}</Text>
  </>);
  if ("phraseWords" in state) {const plan=contourPlan(state);return frame(<>
    {line(t("optionalVoice"))}{line(state.phraseWords.join(" "))}
    {state.meanings.map(m=>line(`${t("stress")}: ${state.phraseWords[m.stressIndex]} — ${m.text}`,m.stressIndex))}
    {plan&&<>{line(`${t("stress")}: ${state.phraseWords[plan.stressIndex]}`)}{line(`${t("pauses")}: ${contourGroups(state).join(" / ")}`)}{line(t(plan.ending))}</>}
    <Text style={style} accessibilityLiveRegion="polite">{t("response")}: {contourMessage(state)||t("empty")}</Text>
  </>);}
  if ("requiredSlots" in state) return frame(<>
    {line(t("previewOnly"))}{line(t("privacyOnly"))}{line(`${t("recipient")}: ${state.recipient}`)}{line(`${t("purpose")}: ${state.purpose}`)}
    {state.parts.map(part=>line(`${part.text}${part.private?` — ${t("privateFlags")}`:""}`,part.id))}
    <Text style={style} accessibilityLiveRegion="polite">{t("message")}: {composerPreview(state)}</Text>
    {line(`${t("missing")}: ${composerMissing(state).join(", ")||t("none")}`)}{line(`${t("privateFlags")}: ${composerPrivate(state).length}`)}
  </>);
  if ("instructions" in state) return frame(<>
    {line(`${t(state.connector === "first-then" ? "firstThen" : state.connector)}${state.connector === "if" ? `: ${t(state.condition ? "conditionMet" : "conditionNotMet")}` : ""}`)}
    <View style={s.grid}>{directionResult(state).map(o => <View style={s.cell} key={o.id}>{line(`${o.name}: ${o.color}, ${t(o.size)}, ${o.position}`)}</View>)}</View>
    {state.instructions.map((_, i) => line(`${i + 1}. ${directionAction(state, i)}`, i))}
    <Text style={style} accessibilityLiveRegion="polite">{t("response")}: {state.question || state.selectedOrder.length ? directionMessage(state) : t("empty")}</Text>
  </>);
  if ("features" in state) return frame(<>
    {line(`${state.targetWord} — ${t(state.relation === "category" ? "features" : state.relation)}`)}
    {state.focus.map(key => line(`${t(key)}: ${state.features[key]}`, key))}
    <View style={s.grid}>{state.candidates.map(candidate => <View style={s.cell} key={candidate.word}>{line(candidate.word)}{state.focus.map(key => line(`${t(key)}: ${candidate.features[key]}`, key))}</View>)}</View>
    <Text style={style} accessibilityLiveRegion="polite">{t("response")}: {state.selectedWord ?? t("empty")}</Text>
  </>);
  if ("units" in state) return frame(<>
    {line(`${t(state.time)} · ${t(state.number)}${state.connectorMeaning ? ` · ${t(state.connectorMeaning)}` : ""}`)}
    <View style={s.grid}>{state.units.map(unit => <View key={unit.id} style={s.cell}>{line(unit.text)}</View>)}</View>
    <Text style={style} accessibilityLiveRegion="polite">{t("response")}: {sentenceMessage(state) || t("empty")}</Text>
  </>);
  if ("turns" in state) {
    const turn = conversationTurn(state);
    return frame(<>
      {line(t("autonomy"))}{line(`${t("goal")}: ${t(state.goal.function)}`)}
      {state.turns.map(turn => <View key={turn.id} style={s.cell}>{line(`${t(turn.speaker)}: ${turn.text}`)}</View>)}
      {state.sharedFacts.map(fact => line(`${t(fact.knownBy === "both" ? "shared" : fact.knownBy)}: ${fact.text}`, fact.id))}
      <Text style={style} accessibilityLiveRegion="polite">{t("response")}: {conversationMessage(state) || t("empty")}</Text>
      {turn && <View style={s.cell}>{line(`${t("partner")}: ${turn.partnerReply}`)}</View>}
    </>);
  }
  if ("events" in state) {
    const plan = storyPlan(state);
    return frame(<>
      {state.events.map(event => <View key={event.id} style={s.cell}>{line(event.text)}{line(event.detail)}</View>)}
      {line(`${t("audience")}: ${state.goal.audience}`)}
      <Text style={style} accessibilityLiveRegion="polite">{t("response")}: {storyMessage(state) || t("empty")}</Text>
      {plan && <>{line(`${t("claim")}: ${state.claims.find(claim => claim.id === plan.organizer.claim)!.text}`)}{line(`${t("evidence")}: ${plan.organizer.evidence.map(id => state.events.find(e => e.id === id)!.text).join(", ")}`)}{plan.links.map((link, i) => line(`${state.events.find(e => e.id === link.from)!.text} ${t(link.type)} ${state.events.find(e => e.id === link.to)!.text}`, i))}</>}
    </>);
  }
  const evidence = state.selectedMeaning ? listeningEvidence(state, state.selectedMeaning) : [];
  return frame(<>
    {state.segments.map((segment, i) => <View style={s.cell} key={segment.id}>{line(`${i + 1}. ${segment.speaker}`)}{line(segment.text)}{line(t(segment.checked ? "checked" : "unchecked"))}</View>)}
    <Text style={style} accessibilityLiveRegion="polite">{t("response")}: {listeningMessage(state) || t("empty")}</Text>
    {state.selectedMeaning && line(`${t("evidence")}: ${evidence.length ? evidence.map(id => state.segments.find(s => s.id === id)!.speaker).join(", ") : t("empty")}`)}
  </>);
}
const s = StyleSheet.create({
  board: { padding: 12, gap: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg },
  text: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 22, lineHeight: 32 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, cell: { minHeight: 48, minWidth: 64, flexGrow: 1, padding: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
});
