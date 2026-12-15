"use client";

import { useId, useState, type ReactNode } from "react";
import type {
  SharedKpiFields,
  KpiComparison,
  KpiComparisonNoneReason,
  KpiDirection,
} from "@aivo/admin-contracts/dashboard";
import { SourceLine } from "./SourceLine";
import { Sparkline } from "./TimeSeries";
import type { ChartFrameProps, ValueFormatter } from "./types";
import { readable, valueText } from "./values";
import "./shared.css";
import "./KpiCard.css";

export interface ChangeLabels {
  up: string;
  down: string;
  flat: string;
  favorable: string;
  adverse: string;
  neutral: string;
  omitted: Record<KpiComparisonNoneReason, string>;
}

export interface KpiCardProps extends ChartFrameProps {
  metric: SharedKpiFields;
  icon: ReactNode;
  format: ValueFormatter;
  change: ChangeLabels;
  /** Formats a magnitude. This part supplies the sign and the direction. */
  formatChange: (magnitude: number, unit: "absolute" | "percent") => string;
  changeUnit: "absolute" | "percent";
  dates?: readonly string[];
  renderLink?: (title: string) => ReactNode;
  methodology?: { label: string; content: ReactNode };
  setup?: ReactNode;
}

type Real = Extract<KpiComparison, { kind: "real" }>;

function Delta({
  comparison,
  direction,
  formatChange,
  change,
  changeUnit,
}: Pick<KpiCardProps, "formatChange" | "change" | "changeUnit"> & {
  comparison: Real;
  direction: KpiDirection;
}) {
  // Both deltas are supplied by the server. A zero baseline has no relative percentage.
  const relative = changeUnit === "percent" ? comparison.deltaPct : null;
  const delta = relative ?? comparison.deltaAbsolute;
  const key = delta > 0 ? "up" : delta < 0 ? "down" : "flat";
  const meaning =
    !delta || (direction !== "up_good" && direction !== "down_good")
      ? "neutral"
      : delta > 0 === (direction === "up_good")
        ? "favorable"
        : "adverse";
  return (
    <div className="adu-comparison">
      <span className="adu-change" data-meaning={meaning}>
        <span aria-hidden="true">{key === "up" ? "↗" : key === "down" ? "↘" : "→"}</span>
        <span className="adu-sr">{change[key]} </span>
        <bdi dir="ltr">
          {delta > 0 ? "+" : delta < 0 ? "−" : ""}
          {formatChange(Math.abs(delta), relative == null ? "absolute" : "percent")}
        </bdi>
        <span>{change[meaning]}</span>
      </span>
      <span>{comparison.periodLabel}</span>
    </div>
  );
}

export function KpiCard(props: KpiCardProps) {
  const {
    metric,
    title,
    icon,
    format,
    formatChange,
    change,
    changeUnit,
    dates,
    labels,
    states,
    source,
    period,
    asOf,
    renderLink,
    methodology,
    retry,
    setup,
  } = props;
  const { figure, comparison, series, direction } = metric;
  const id = useId();
  const [open, setOpen] = useState(false);
  const valid = readable(figure);
  const dated =
    figure.state !== "stale"
      ? (metric.asOf ?? asOf)
      : figure.snapshotAt && metric.asOf?.at === figure.snapshotAt
        ? metric.asOf
        : undefined;
  // A change across two verified windows is only comparable to a verified
  // current reading. Never infer a missing historical window from its state.
  const omitted = valid && comparison.kind === "none" ? change.omitted?.[comparison.reason] : undefined;
  const real =
    valid &&
    figure.state === "ok" &&
    comparison.kind === "real" &&
    Number.isFinite(comparison.previousValue) &&
    Number.isFinite(comparison.deltaAbsolute) &&
    (comparison.deltaPct === null || Number.isFinite(comparison.deltaPct)) &&
    comparison.windowStart &&
    comparison.windowEnd &&
    comparison.periodLabel.trim()
      ? comparison
      : null;
  return (
    <article aria-labelledby={id} className="adu-base adu-card adu-kpi">
      <h3 id={id}>
        <span className="adu-icon" aria-hidden="true">
          {icon}
        </span>
        {renderLink ? renderLink(title) : title}
      </h3>
      {methodology && (
        <div className="adu-method">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id + "-note"}
            onClick={() => setOpen(!open)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && open) {
                event.stopPropagation();
                setOpen(false);
              }
            }}
          >
            {methodology.label}
          </button>
          <div id={id + "-note"} hidden={!open}>
            {methodology.content}
          </div>
        </div>
      )}
      <div className="adu-figure">
        {valid ? (
          <strong>
            <bdi>{format(figure.value)}</bdi>
          </strong>
        ) : (
          <span className="adu-unread">{valueText(figure, format, states)}</span>
        )}
        {real && series && dates && <Sparkline {...{ series, title, dates, format, labels, states }} />}
      </div>
      {valid && figure.state !== "ok" && <span className="adu-qualifier">{states[figure.state]}</span>}
      {real ? (
        <Delta comparison={real} {...{ direction, change, formatChange, changeUnit }} />
      ) : omitted ? (
        <span className="adu-no-history">{omitted}</span>
      ) : null}
      {figure.state === "unavailable" && retry && <div className="adu-secondary">{retry}</div>}
      {figure.state === "not_configured" && setup && <div className="adu-secondary">{setup}</div>}
      <SourceLine source={source} period={period} asOf={dated} />
    </article>
  );
}

export function KpiRow({ children }: { children: ReactNode }) {
  return (
    <div className="adu-base adu-row-wrap">
      <div className="adu-kpis">{children}</div>
    </div>
  );
}
