"use client";
import { useTranslations } from "next-intl";
import type { LinguaState } from "./types";

export function LinguaSceneView({ state, caption }: { state: LinguaState; caption?: string }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  return <section className="min-w-0 space-y-3 break-words rounded-lg border p-3" data-testid="lingua-scene" aria-label={t("transcript")}>
    <h4>{t("transcript")}</h4>
    <ol className="min-w-0 space-y-3">{state.lines.map((line, index) => <li key={index}>
      <p>{t("speaker")}: {line.speaker}</p>
      <p>{t("target")}</p><p lang="es">{line.text}</p>
      <p>{t("support")}: {line.purpose}</p>
    </li>)}</ol>
    {state.display.interaction && <div className="min-w-0 space-y-2 break-words" lang="en" data-testid="lingua-interaction">
      <p>{state.display.interaction.simulation}</p>
      {!caption?.includes(state.display.interaction.context) && <p>{state.display.interaction.context}</p>}
      <p>{state.display.interaction.relationship}</p>
      <ul>{state.display.interaction.knowledge.map((fact, index) => <li key={index}>{fact}</li>)}</ul>
      <p data-testid="lingua-repair">{state.display.interaction.repair}</p>
    </div>}
    <p lang="en">{state.display.register}</p>
    <p>{state.display.message}</p>
    <p>{t("evidence")}: <span lang="es">{state.display.evidence}</span></p>
  </section>;
}
