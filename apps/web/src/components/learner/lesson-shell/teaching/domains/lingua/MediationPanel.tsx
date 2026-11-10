import * as React from "react";
import { useTranslations } from "next-intl";
import type { LinguaState } from "./types";

export function MediationPanel({ mediation }: { mediation: NonNullable<LinguaState["display"]["mediation"]> }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  return <div className="min-w-0 space-y-3" dir="ltr" data-testid="lingua-mediation">
    <p>{mediation.notice}</p><p>{mediation.audience}</p><p>{mediation.purpose}</p>
    {mediation.cards.map((card, i) => <blockquote key={i} className="min-w-0 space-y-2 whitespace-pre-wrap break-words rounded-lg border p-3" lang="es" dir="ltr" data-testid="lingua-mediation-source">
      <p>{card.title}</p><p>{card.who} · {card.where} · {card.when}</p>
      <p data-testid="lingua-mediation-text">{card.text}</p>
    </blockquote>)}
    {!!mediation.selected && <div className="min-w-0 space-y-2 whitespace-pre-wrap break-words rounded-lg border p-3" data-testid="lingua-mediation-relay">
      <p lang={mediation.selectedLanguage} dir="ltr" data-testid="lingua-mediation-selected">{mediation.selected}</p>
      <p>{mediation.relation}</p><p>{mediation.reason}</p>
      {mediation.citations.length > 0 && <div data-testid="lingua-mediation-evidence"><p>{t("evidence")}</p>{mediation.citations.map((citation, i) => <div key={i}><p>{citation.label}</p><p lang="es" dir="ltr">{citation.text}</p></div>)}</div>}
    </div>}
  </div>;
}
