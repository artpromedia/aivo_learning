"use client";
import { useTranslations } from "next-intl";
import type { LinguaState } from "./types";
import { ReadingPanel } from "./ReadingPanel";
import { SpeechPanel } from "./SpeechPanel";
import { EntryPanel } from "./EntryPanel";
import { FormPanel } from "./FormPanel";
import { LexicalPanel } from "./LexicalPanel";
import { ScriptPanel } from "./ScriptPanel";
import { ComposerPanel } from "./ComposerPanel";
import { MediationPanel } from "./MediationPanel";

export function LinguaSceneView({ state, caption }: { state: LinguaState; caption?: string }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  return <section className="min-w-0 space-y-3 break-words rounded-lg border p-3" data-testid="lingua-scene" aria-label={t(state.display.mediation ? "target" : state.display.composer ? "target" : state.display.script ? "target" : state.display.lexical ? "target" : state.display.form ? "purpose" : state.display.entry ? "target" : state.display.speech ? "writtenMessage" : state.display.reading ? "originalText" : "transcript")}>
    {!state.display.mediation && !state.display.composer && !state.display.script && !state.display.lexical && !state.display.form && !state.display.entry && !state.display.speech && !state.display.reading && <h4>{t("transcript")}</h4>}
    {!state.display.mediation && !state.display.composer && !state.display.script && !state.display.lexical && !state.display.form && !state.display.entry && !state.display.speech && !state.display.reading && <ol className="min-w-0 space-y-3">{state.lines.map((line, index) => <li key={index}>
      <p>{t("speaker")}: {line.speaker}</p>
      <p>{t("target")}</p><p lang="es">{line.text}</p>
      <p>{t("support")}: {line.purpose}</p>
    </li>)}</ol>}
    {state.display.mediation && <MediationPanel mediation={state.display.mediation} />}
    {state.display.composer && <ComposerPanel composer={state.display.composer} />}
    {state.display.script && <ScriptPanel script={state.display.script} />}
    {state.display.lexical && <LexicalPanel lexical={state.display.lexical} />}
    {state.display.form && <FormPanel form={state.display.form} caption={caption} />}
    {state.display.entry && <EntryPanel entry={state.display.entry} />}
    {state.display.speech && <SpeechPanel key={state.display.speech.message + state.display.message} speech={state.display.speech} />}
    {state.display.reading && <ReadingPanel key={state.display.reading.title + state.display.message} reading={state.display.reading} />}
    {state.display.interaction && <div className="min-w-0 space-y-2 break-words" lang="en" data-testid="lingua-interaction">
      <p>{state.display.interaction.simulation}</p>
      {!caption?.includes(state.display.interaction.context) && <p>{state.display.interaction.context}</p>}
      <p>{state.display.interaction.relationship}</p>
      <ul>{state.display.interaction.knowledge.map((fact, index) => <li key={index}>{fact}</li>)}</ul>
      <p data-testid="lingua-repair">{state.display.interaction.repair}</p>
    </div>}
    <p lang="en">{state.display.register}</p>
    {!state.display.mediation && !state.display.composer && !state.display.script && !state.display.lexical && !state.display.form && <p>{state.display.message}</p>}
    {!state.display.mediation && !state.display.composer && !state.display.script && !state.display.lexical && !state.display.form && !state.display.entry && <p>{t("evidence")}: <span lang="es">{state.display.evidence}</span></p>}
  </section>;
}
