"use client";
import type { LinguaState } from "./types";

export function EntryPanel({ entry }: { entry: NonNullable<LinguaState["display"]["entry"]> }) {
  return <div className="min-w-0 space-y-3 break-words" lang="en" data-testid="lingua-entry">
    <p>{entry.target}</p><p>{entry.instruction}</p><p>{entry.home}</p>
    <ul className="min-w-0 space-y-3">{entry.cards.map((card, i) => <li key={i} className="min-w-0 rounded-lg border p-3">
      <p>{card.label}</p><p lang={card.language}>{card.text}</p><p>{card.context}</p>
    </li>)}</ul>
    <p data-testid="lingua-comparison">{entry.comparison}</p>
    <p data-testid="lingua-practice">{entry.practice}</p>
  </div>;
}
