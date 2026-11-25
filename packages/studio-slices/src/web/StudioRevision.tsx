import * as React from 'react';
import type { Attempt, Studio } from '../core/types';

function Snapshot({
  studio,
  attempt,
  title,
  canObserve,
}: {
  studio: Studio;
  attempt: Attempt;
  title: string;
  canObserve: boolean;
}) {
  const w = attempt.work;
  const name = (id: string) =>
    studio.options.find((option) => option.id === id)?.label || id;
  let items: string[] = [];
  switch (studio.tool) {
    case 'mark':
      items = w.selected.map(name);
      break;
    case 'order':
      items = w.ordered.map((id, i) => `${i + 1}. ${name(id)}`);
      break;
    case 'model':
      if (w.recordedCounts)
        items = studio.options.map(
          (o) => `${o.label} · ${w.quantities[o.id] || 0}`,
        );
      break;
    case 'compose':
      items = studio.options
        .filter((o) => w.fields[o.id]?.trim())
        .map((o) => `${o.label} · ${w.fields[o.id]}`);
      break;
    case 'observe':
      if (w.fields.learnerReport) items.push(name(w.fields.learnerReport));
      if (canObserve && w.observation) items.push(name(w.observation));
      if (canObserve && w.support) items.push(`Support · ${w.support}`);
      break;
    case 'sketch':
    case 'board':
      items = Object.entries(w.cells).map(
        ([cell, id]) => `${cell} · ${name(id)}`,
      );
      if (w.description.trim()) items.push(w.description);
      break;
  }
  return (
    <div className="aivo-snapshot">
      <h4>{title}</h4>
      {items.length > 0 && (
        <ul>
          {items.map((text, i) => (
            <li key={i}>{text}</li>
          ))}
        </ul>
      )}
      {w.strokes.length > 0 && (
        <figure>
          <svg
            viewBox="0 0 400 200"
            preserveAspectRatio="none"
            role="img"
            aria-label={`${w.strokes.length} drawn stroke${w.strokes.length === 1 ? '' : 's'}`}
          >
            {w.strokes
              .filter((line) => line.length)
              .map((line, i) =>
                line.length === 1 ? (
                  <circle
                    key={i}
                    cx={line[0].x * 400}
                    cy={line[0].y * 200}
                    r="2"
                    fill="currentColor"
                  />
                ) : (
                  <polyline
                    key={i}
                    points={line
                      .map((pt) => `${pt.x * 400},${pt.y * 200}`)
                      .join(' ')}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ),
              )}
          </svg>
        </figure>
      )}
      <p className="aivo-minor">
        {attempt.hintUsed ? 'Hint used' : 'Worked without a studio hint'}
      </p>
    </div>
  );
}
export function StudioRevision({
  studio,
  first,
  last,
  canObserve,
}: {
  studio: Studio;
  first?: Attempt;
  last?: Attempt;
  canObserve: boolean;
}) {
  if (
    !first ||
    !last ||
    JSON.stringify(first.work) === JSON.stringify(last.work)
  )
    return null;
  return (
    <details className="aivo-disclosure">
      <summary>Compare my attempts</summary>
      <div className="aivo-snapshots">
        <Snapshot
          title="First attempt"
          studio={studio}
          attempt={first}
          canObserve={canObserve}
        />
        <Snapshot
          title="Latest attempt"
          studio={studio}
          attempt={last}
          canObserve={canObserve}
        />
      </div>
    </details>
  );
}
