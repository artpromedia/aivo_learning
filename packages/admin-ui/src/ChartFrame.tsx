"use client";

import { useId, useState, type ReactNode } from "react";
import type { ChartFrameProps } from "./types";
import { SourceLine } from "./SourceLine";
import "./shared.css";

/** The table and plot share the same input rows. Keep the plot mounted so
 * switching views does not lose the selected observation. */
export function ChartFrame({
  title,
  source,
  period,
  asOf,
  labels,
  retry,
  children,
  table,
}: ChartFrameProps & { children: ReactNode; table: ReactNode }) {
  const uid = useId();
  const [tableOpen, setTableOpen] = useState(false);
  const tableId = uid + "-rows";
  const plotId = uid + "-plot";

  return (
    <figure
      className="adu-base adu-card adu-chart"
      role="group"
      aria-labelledby={uid}
      aria-describedby={uid + "-source"}
    >
      <figcaption>
        <h3 id={uid}>{title}</h3>
        <div role="group" aria-labelledby={uid} className="adu-switch">
          <button
            type="button"
            aria-pressed={!tableOpen}
            aria-controls={plotId}
            onClick={() => setTableOpen(false)}
          >
            {labels.chart}
          </button>
          <button
            type="button"
            aria-pressed={tableOpen}
            aria-controls={tableId}
            onClick={() => setTableOpen(true)}
          >
            {labels.table}
          </button>
        </div>
      </figcaption>
      <div id={plotId} className="adu-plot" hidden={tableOpen}>
        {children}
      </div>
      <div
        id={tableId}
        hidden={!tableOpen}
        role="region"
        aria-labelledby={uid}
        tabIndex={0}
        className="adu-table-scroll"
      >
        {table}
      </div>
      {retry && <div className="adu-chart-retry">{retry}</div>}
      <div id={uid + "-source"}>
        <SourceLine source={source} period={period} asOf={asOf} />
      </div>
    </figure>
  );
}
