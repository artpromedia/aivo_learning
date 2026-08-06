"use client";

import * as React from "react";

/**
 * Labeled horizontal bars (SPEC §11 + dataviz method): one hue — identity
 * lives in the visible row labels, meaning in the words, never in colour.
 * The visible label + tabular value on every row IS the data table, so the
 * chart↔table parity requirement is satisfied structurally. Rounded 4px
 * data-end, 2px gap between rows, values in text tokens.
 */
export interface BarRow {
  key: string;
  label: string;
  value: number;
}

export function Bars({ rows, maxValue }: { rows: BarRow[]; maxValue?: number }) {
  const max = Math.max(1, maxValue ?? Math.max(...rows.map((r) => r.value)));
  return (
    <ul className="space-y-2.5">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-[13px]">
            <span className="font-bold text-ink">{row.label}</span>
            <span className="tabular-nums font-extrabold text-muted-strong">
              {row.value.toLocaleString()}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-[4px] bg-surface">
            <div
              className="h-full rounded-e-[4px] bg-primary"
              style={{ width: `${Math.round((row.value / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
