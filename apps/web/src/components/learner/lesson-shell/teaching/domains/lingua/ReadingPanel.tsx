"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import type { LinguaState } from "./types";

export function ReadingPanel({ reading }: { reading: NonNullable<LinguaState["display"]["reading"]> }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  const [glosses, setGlosses] = React.useState(false);
  const [selected, setSelected] = React.useState(reading.selectedEvidence);
  return <div className="min-w-0 space-y-3 break-words" data-testid="lingua-reading">
    <h4>{t("originalText")}: <span lang="es">{reading.title}</span></h4>
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      <ol className="min-w-0 space-y-2">{reading.spans.map(span => <li key={span.number}>
        <button type="button" className="min-h-12 w-full break-words rounded border p-3 text-left" aria-label={span.label + ". " + span.text} aria-pressed={selected.includes(span.number)} onClick={() => setSelected(current => current.includes(span.number) ? current.filter(n => n !== span.number) : [...current, span.number])} data-testid={`lingua-span-${span.number}`}>
          <span>{span.label}</span><p lang="es">{span.text}</p>
        </button>
      </li>)}</ol>
      <aside className="min-w-0 space-y-2">
        {reading.glosses.length > 0 && <button type="button" className="min-h-12 rounded border p-3" aria-expanded={glosses} onClick={() => setGlosses(!glosses)}>{t(glosses ? "hideGlosses" : "showGlosses")}</button>}
        {glosses && <div data-testid="lingua-glosses"><h5>{t("glosses")}</h5>{reading.glosses.map(g => <p key={g.word}><span lang="es">{g.word}</span> → <span lang="en">{g.gloss}</span></p>)}</div>}
        <h5>{t("structureMap")}</h5>{reading.structure.map((part, i) => <p key={i}>{part.label}: {part.spans}</p>)}
      </aside>
    </div>
    <p data-testid="lingua-selected-evidence">{t("selectedEvidence")}: {reading.spans.filter(s => selected.includes(s.number)).map(s => s.label).join(", ")}</p>
    <p lang="en">{reading.claim}</p><p lang="en">{reading.support}</p>
  </div>;
}
