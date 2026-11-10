"use client";
import { useTranslations } from "next-intl";
import type { LinguaState } from "./types";

export function ScriptPanel({ script }: { script: NonNullable<LinguaState["display"]["script"]> }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  return <div className="min-w-0 space-y-3 break-words" lang="en" dir={script.direction} data-testid="lingua-script">
    <p>{script.notice}</p>
    <p lang="es" dir="ltr" className="whitespace-pre-wrap" data-testid="lingua-script-text">{script.text}</p>
    <ul className="min-w-0 space-y-2">{script.samples.map((sample, i) => <li key={i} className="min-w-0 space-y-2 rounded-lg border p-3">
      <p lang="es" dir="ltr" data-testid={`lingua-script-word-${i}`}>{sample.parts.map((part, j) => part.highlighted ? <strong key={j} className="underline" data-testid="lingua-script-unit">{part.text}</strong> : <span key={j}>{part.text}</span>)}</p>
      {sample.syllables.length > 0 && <p lang="es" dir="ltr" data-testid={`lingua-script-syllables-${i}`}>{sample.syllables.join(" · ")}</p>}
    </li>)}</ul>
    <p data-testid="lingua-script-convention">{script.convention}</p>
    {script.transcript && <div className="min-w-0 space-y-2"><h4>{t("transcript")}</h4><p lang="es" dir="ltr" className="whitespace-pre-wrap" data-testid="lingua-script-transcript">{script.transcript}</p></div>}
    {script.dictionary.length > 0 && <ol lang="es" dir="ltr" data-testid="lingua-script-dictionary">{script.dictionary.map((word, i) => <li key={i}>{word}</li>)}</ol>}
    {script.selected && <p lang="es" dir="ltr" className="whitespace-pre-wrap" data-testid="lingua-script-selected">{script.selected}</p>}
  </div>;
}
