"use client";
import { useTranslations } from "next-intl";
import type { LinguaState } from "./types";

export function LinguaSceneView({ state }: { state: LinguaState }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  return <section className="min-w-0 space-y-3 break-words rounded-lg border p-3" data-testid="lingua-scene" aria-label={t("transcript")}>
    <h4>{t("transcript")}</h4>
    <ol className="min-w-0 space-y-3">{state.lines.map((line, index) => <li key={index}>
      <p>{t("speaker")}: {line.speaker}</p>
      <p>{t("target")}</p><p lang="es">{line.text}</p>
      <p>{t("support")}: {line.purpose}</p>
    </li>)}</ol>
    <p lang="en">{state.display.register}</p>
    <p>{state.display.message}</p>
    <p>{t("evidence")}: <span lang="es">{state.display.evidence}</span></p>
  </section>;
}
