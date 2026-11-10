"use client";
import { useTranslations } from "next-intl";
import type { LinguaState } from "./types";

export function ComposerPanel({ composer }: { composer: NonNullable<LinguaState["display"]["composer"]> }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  return <div lang="en" dir="ltr" className="min-w-0 space-y-3 break-words" data-testid="lingua-composer">
    <p>{composer.notice}</p>
    <ul className="space-y-2" data-testid="lingua-composer-plan">{composer.plan.map((line, i) => <li key={i}>{line}</li>)}</ul>
    <h4>{t("originalText")}</h4>
    <p lang="es" dir="ltr" className="whitespace-pre-wrap" data-testid="lingua-composer-original">{composer.original}</p>
    {composer.sources.length > 0 && <div className="space-y-2" data-testid="lingua-composer-sources"><h4>{t("evidence")}</h4>{composer.sources.map((source, i) => <div key={i}><p lang="es">{source.label}</p><blockquote lang="es" className="whitespace-pre-wrap">{source.excerpt}</blockquote></div>)}</div>}
    <h4>{composer.meaningTitle}</h4>
    <p lang="es" dir="ltr" className="whitespace-pre-wrap" data-testid="lingua-composer-span">{composer.selection || composer.from}</p>
    {composer.meaningDraft && <div className="space-y-2 rounded-lg border p-3" data-testid="lingua-composer-meaning">
      <p>{composer.effect}</p><p>{composer.reason}</p>
      <p lang="es" dir="ltr" className="whitespace-pre-wrap" data-testid="lingua-composer-revised">{composer.meaningDraft}</p>
    </div>}
    {composer.finalDraft && <div className="space-y-2 rounded-lg border p-3" data-testid="lingua-composer-form">
      <h4>{composer.formTitle}</h4>
      <p lang="es" dir="ltr" data-testid="lingua-composer-correction">{composer.formBefore} → {composer.formAfter}</p>
      <p>{composer.formReason}</p>
      <p lang="es" dir="ltr" className="whitespace-pre-wrap" data-testid="lingua-composer-final">{composer.finalDraft}</p>
    </div>}
  </div>;
}
