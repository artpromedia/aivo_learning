"use client";
import { useTranslations } from "next-intl";
import type { LinguaState } from "./types";

export function LexicalPanel({ lexical }: { lexical: NonNullable<LinguaState["display"]["lexical"]> }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  return <div className="min-w-0 space-y-3 break-words" lang="en" data-testid="lingua-lexical">
    <p>{lexical.medium}</p>
    <p lang="es" data-testid="lingua-lexical-word"><strong>{lexical.word}</strong></p>
    <p lang="es" className="whitespace-pre-line" data-testid="lingua-lexical-context">{lexical.context}</p>
    <ul className="min-w-0 space-y-2">{lexical.referents.map((r, i) => <li key={i} className="min-w-0 space-y-1 rounded-lg border p-3" data-testid={`lingua-referent-${i}`}>
      <p><span aria-hidden="true">{r.glyph} </span><strong>{r.meaning}</strong></p>
      <p>{r.description}</p><p>{r.category}</p>{r.quantity && <p>{r.quantity}</p>}
    </li>)}</ul>
    {lexical.family.length > 0 && <ul data-testid="lingua-lexical-family">{lexical.family.map((f, i) => <li key={i}><span lang="es">{f.word}</span> — <span>{f.meaning}</span></li>)}</ul>}
    <h4>{t("evidence")}</h4>
    <ol className="min-w-0 space-y-2">{lexical.evidence.map((e, i) => <li key={i}>
      <p lang={e.language}>{e.span}</p><p>{e.explanation}</p>
    </li>)}</ol>
    {lexical.selected && <div className="min-w-0 space-y-1 rounded-lg border p-3" data-testid="lingua-lexical-selected">
      <p>{lexical.selected.meaning}</p><p>{lexical.selected.description}</p>
      {lexical.selected.evidence.map((e, i) => <p key={i}>{e}</p>)}
    </div>}
  </div>;
}
