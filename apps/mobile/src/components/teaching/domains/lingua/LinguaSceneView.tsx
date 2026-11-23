import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { LinguaState } from "./types";
import { ReadingPanel } from "./ReadingPanel";
import { SpeechPanel } from "./SpeechPanel";
import { EntryPanel } from "./EntryPanel";
import { FormPanel } from "./FormPanel";
import { LexicalPanel } from "./LexicalPanel";
import { ScriptPanel } from "./ScriptPanel";
import { ComposerPanel } from "./ComposerPanel";
import { MediationPanel } from "./MediationPanel";

export function LinguaSceneView({ state, large, caption }: { state: LinguaState; large?: boolean; caption?: string }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  const body = [s.text, large && s.large];
  return <View style={s.root} testID="lingua-scene" accessibilityLabel={t(state.display.mediation ? "target" : state.display.composer ? "target" : state.display.script ? "target" : state.display.lexical ? "target" : state.display.form ? "purpose" : state.display.entry ? "target" : state.display.speech ? "writtenMessage" : state.display.reading ? "originalText" : "transcript")}>
    {!state.display.mediation && !state.display.composer && !state.display.script && !state.display.lexical && !state.display.form && !state.display.entry && !state.display.speech && !state.display.reading && <Text style={body}>{t("transcript")}</Text>}
    {!state.display.mediation && !state.display.composer && !state.display.script && !state.display.lexical && !state.display.form && !state.display.entry && !state.display.speech && !state.display.reading && state.lines.map((line, index) => <View key={index} style={s.line}>
      <Text style={body}>{t("speaker")}: {line.speaker}</Text>
      <Text style={body}>{t("target")}</Text><Text style={body} accessibilityLanguage="es">{line.text}</Text>
      <Text style={body}>{t("support")}: {line.purpose}</Text>
    </View>)}
    {state.display.mediation && <MediationPanel mediation={state.display.mediation} large={large} />}
    {state.display.composer && <ComposerPanel composer={state.display.composer} large={large} />}
    {state.display.script && <ScriptPanel script={state.display.script} large={large} />}
    {state.display.lexical && <LexicalPanel lexical={state.display.lexical} large={large} />}
    {state.display.form && <FormPanel form={state.display.form} large={large} caption={caption} />}
    {state.display.entry && <EntryPanel entry={state.display.entry} large={large} />}
    {state.display.speech && <SpeechPanel key={state.display.speech.message + state.display.message} speech={state.display.speech} large={large} />}
    {state.display.reading && <ReadingPanel key={state.display.reading.title + state.display.message} reading={state.display.reading} large={large} />}
    {state.display.interaction && <View style={s.line} testID="lingua-interaction">
      <Text style={body}>{state.display.interaction.simulation}</Text>
      {!caption?.includes(state.display.interaction.context) && <Text style={body}>{state.display.interaction.context}</Text>}
      <Text style={body}>{state.display.interaction.relationship}</Text>
      {state.display.interaction.knowledge.map((fact, index) => <Text style={body} key={index}>{fact}</Text>)}
      <Text style={body} testID="lingua-repair">{state.display.interaction.repair}</Text>
    </View>}
    <Text style={body}>{state.display.register}</Text>{!state.display.mediation && !state.display.composer && !state.display.script && !state.display.lexical && !state.display.form && <Text style={body}>{state.display.message}</Text>}
    {!state.display.mediation && !state.display.composer && !state.display.script && !state.display.lexical && !state.display.form && !state.display.entry && <Text style={body}>{t("evidence")}: {state.display.evidence}</Text>}
  </View>;
}
const s = StyleSheet.create({ root: { minWidth: 0, gap: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12 }, line: { minWidth: 0, gap: 4 }, text: { flexShrink: 1, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 22, lineHeight: 32 } });
