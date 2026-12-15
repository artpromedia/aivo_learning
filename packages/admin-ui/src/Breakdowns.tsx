"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { bars, clampPct, donutArcs } from "@aivo/admin-contracts/chart-geometry";
import type {
  RankedRowsPanelData,
  RingPanelData,
  StackedBarPanelData,
} from "@aivo/admin-contracts/dashboard";
import { ChartFrame } from "./ChartFrame";
import type { ChartFrameProps, ValueFormatter } from "./types";
import { readable, valueText } from "./values";
import "./Breakdowns.css";

type BreakdownProps<T> = ChartFrameProps & {
  data: T;
  format: ValueFormatter;
  percent: ValueFormatter;
};

type Row = { id: string; name: string; text: string; sublabel?: string; href?: string; tone?: string };
type RenderLink = (href: string, label: string) => ReactNode;

// The table and readout share their exact formatted values, including failure
// and withholding reasons. No chart ever labels a missing value as zero.
function breakdownTable(
  { title, labels }: ChartFrameProps,
  rows: Row[],
  footer?: ReactNode,
  renderLink?: RenderLink,
  direction?: string,
) {
  return (
    <table>
      <caption>{title}</caption>
      <thead>
        <tr>
          <th scope="col">{labels.category}</th>
          <th scope="col">
            {labels.value}
            {direction && <span className="adu-row-note">{direction}</span>}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            <th scope="row">
              {row.href && renderLink ? renderLink(row.href, row.name) : row.name}
              {row.sublabel && <span className="adu-row-note">{row.sublabel}</span>}
              {row.tone && <span className="adu-row-note">{row.tone}</span>}
            </th>
            <td>
              <bdi>{row.text}</bdi>
            </td>
          </tr>
        ))}
        {!rows.length && (
          <tr>
            <td colSpan={2}>{labels.empty}</td>
          </tr>
        )}
      </tbody>
      {footer && <tfoot>{footer}</tfoot>}
    </table>
  );
}

export function RingChart({ data, format, percent, ...frame }: BreakdownProps<RingPanelData>) {
  const { states, labels } = frame;
  // Every pair of operands discloses the third. Withhold the whole ring,
  // including its table, accessible summary and formatter inputs.
  const hidden = [data.value, data.total, data.pct].find((v) => v.state === "withheld");
  if (hidden) {
    const text = states[hidden.reason];
    return (
      <ChartFrame
        {...frame}
        table={breakdownTable(frame, [{ id: "withheld", name: frame.title, text }])}
      >
        <p role="status">{text}</p>
      </ChartFrame>
    );
  }
  const used = valueText(data.value, format, states);
  const total = valueText(data.total, format, states);
  // A stale summary or percentage can reveal a newly withheld operand.
  // Only draw the server's percentage when its two inputs are also valid.
  const { value, total: capacity, pct } = data;
  const valid =
    value.state === "ok" &&
    readable(value) &&
    value.value >= 0 &&
    capacity.state === "ok" &&
    readable(capacity) &&
    capacity.value > 0;
  const gauge =
    valid && pct.state === "ok" && readable(pct) && pct.value >= 0
      ? { used: value.value, total: capacity.value, pct: pct.value }
      : null;
  // Preserve a qualified reading in both text views without promoting it to
  // a verified meter. Never publish a share if either operand is protected.
  const share =
    valid && (!readable(pct) || pct.value >= 0) ? valueText(pct, percent, states) : undefined;
  const table = breakdownTable(frame, [
    { id: "value", name: labels.value, text: used },
    { id: "total", name: labels.total, text: total },
    ...(share ? [{ id: "share", name: frame.title, text: share }] : []),
  ]);
  return (
    <ChartFrame {...frame} table={table}>
      {gauge ? (
        <div className="adu-gauge">
          <div
            className="adu-disc"
            role="meter"
            tabIndex={0}
            aria-label={frame.title}
            aria-valuemin={0}
            aria-valuemax={gauge.total}
            aria-valuenow={Math.min(gauge.used, gauge.total)}
            aria-valuetext={`${data.summary} · ${share}`}
          >
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle className="adu-track" r="51" cx="60" cy="60" />
              <circle
                className="adu-progress"
                r="51"
                cx="60"
                cy="60"
                pathLength="100"
                strokeDasharray={`${clampPct(gauge.pct)} 100`}
                transform="rotate(-90 60 60)"
              />
            </svg>
            <strong className="adu-centre">
              <bdi dir="ltr">{share}</bdi>
            </strong>
          </div>
          <p>{data.summary}</p>
        </div>
      ) : (
        <div className="adu-no-gauge">
          <p>
            {labels.value} · <bdi>{used}</bdi>
          </p>
          <p>
            {labels.total} · <bdi>{total}</bdi>
          </p>
          {share && <p>{share}</p>}
        </div>
      )}
    </ChartFrame>
  );
}

type Marker = {
  selected: boolean;
  onPointerMove: (event: PointerEvent) => void;
  onPointerUp: () => void;
};

function RowPicker({
  title,
  rows,
  mark,
  drawing,
  renderLink,
}: {
  renderLink?: RenderLink;
  title: string;
  rows: Row[];
  mark: (index: number) => ReactNode;
  drawing?: (marker: (index: number) => Marker) => ReactNode;
}) {
  const id = useId();
  const [pinned, setPinned] = useState(0);
  const [hover, setHover] = useState<number>();
  const current = pinned < rows.length ? pinned : 0;
  const active = hover !== undefined && hover < rows.length ? hover : current;
  const row = rows[active];
  function select(index: number) {
    setPinned(index);
    setHover(undefined);
  }
  function move(event: KeyboardEvent<HTMLDivElement>) {
    const rtl = event.currentTarget.closest("[dir]")?.getAttribute("dir") === "rtl";
    const next: Record<string, number> = {
      ArrowDown: current + 1,
      ArrowUp: current - 1,
      ArrowRight: current + (rtl ? -1 : 1),
      ArrowLeft: current + (rtl ? 1 : -1),
      Home: 0,
      End: rows.length - 1,
      Escape: 0,
    };
    if (!Object.hasOwn(next, event.key)) return;
    event.preventDefault();
    const index = Math.max(0, Math.min(rows.length - 1, next[event.key]));
    select(index);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]')[index]?.focus();
  }
  const marker = (index: number) => ({
    selected: active === index,
    onPointerMove: (event: PointerEvent) => {
      if (event.pointerType !== "touch") setHover(index);
    },
    onPointerUp: () => select(index),
  });
  return (
    <>
      <div className="adu-picker" onPointerLeave={() => setHover(undefined)}>
        {drawing?.(marker)}
        <div
          id={id}
          role="listbox"
          aria-label={title}
          onKeyDown={move}
          onPointerLeave={() => setHover(undefined)}
        >
          {rows.map((entry, i) => (
            <button
              key={entry.id}
              type="button"
              role="option"
              aria-selected={current === i}
              className={drawing ? "adu-slice" : "adu-rank"}
              data-active={i === active}
              tabIndex={i === current ? 0 : -1}
              onFocus={() => select(i)}
              onClick={() => select(i)}
              onPointerMove={marker(i).onPointerMove}
            >
              {mark(i)}
              <span>
                {entry.name}
                {entry.sublabel && <span className="adu-row-note">{entry.sublabel}</span>}
                {entry.tone && <span className="adu-row-note">{entry.tone}</span>}
              </span>
              <bdi>{entry.text}</bdi>
            </button>
          ))}
        </div>
      </div>
      <output className="adu-selection" htmlFor={id} role="status" aria-live="polite" aria-atomic="true">
        {row.href && renderLink && active === current ? renderLink(row.href, row.name) : row.name} ·{" "}
        <bdi>{row.text}</bdi>
      </output>
    </>
  );
}

/** Only the explicit ok rows determine the fallback scale. A missing total
 * and a total deliberately withheld by the source are different cases. */
function rankScale(data: RankedRowsPanelData) {
  if (data.total !== undefined) {
    return data.total.state === "ok" && readable(data.total) ? data.total.value : 0;
  }
  return data.rows.reduce(
    (max, { value }) => (value.state === "ok" && readable(value) ? Math.max(max, value.value) : max),
    0,
  );
}

export function RankedBars({
  data,
  format,
  percent,
  renderLink,
  ...frame
}: BreakdownProps<RankedRowsPanelData> & { renderLink?: RenderLink }) {
  const max = rankScale(data);
  const direction = frame.labels.direction?.[data.direction];
  const rows = data.rows.map(({ id, label, sublabel, href, value, sharePct, tone }) => {
    const amount = valueText(value, format, frame.states);
    const share =
      readable(value) && sharePct && (data.total === undefined || max > 0)
        ? valueText(sharePct, percent, frame.states)
        : undefined;
    return {
      id,
      name: label,
      sublabel,
      href: readable(value) || value.state === "unavailable" ? href : undefined,
      tone:
        tone && value.state !== "withheld" && value.state !== "permission_limited"
          ? frame.labels.tone?.[tone]
          : undefined,
      text: share ? `${amount} (${share})` : amount,
    };
  });
  function mark(index: number) {
    const { value, sharePct } = data.rows[index];
    // A full-width track against a known total encodes the very share a
    // read may have declined to disclose. Keep that row text-only.
    if (sharePct && !readable(sharePct)) return null;
    if (!readable(value) || value.value < 0 || !(max > 0)) return null;
    const [bar] = bars([value.value], { width: 1, height: 100, gap: 0, max });
    return (
      <svg className="adu-horizontal" aria-hidden="true">
        <rect className="adu-track" width="100%" height="100%" rx="5" />
        <rect className="adu-progress" width={`${clampPct(bar.height)}%`} height="100%" rx="5" />
      </svg>
    );
  }
  const note =
    data.total !== undefined && data.total.state !== "ok"
      ? valueText(data.total, format, frame.states)
      : undefined;
  const footer = note && (
    <tr>
      <th scope="row">{frame.labels.total}</th>
      <td>{note}</td>
    </tr>
  );
  return (
    <ChartFrame {...frame} table={breakdownTable(frame, rows, footer, renderLink, direction)}>
      {rows.length > 0 && direction && <p className="adu-row-note">{direction}</p>}
      {rows.length ? (
        <RowPicker title={frame.title} rows={rows} mark={mark} renderLink={renderLink} />
      ) : (
        <p>{frame.labels.empty}</p>
      )}
      {note && (
        <p>
          {frame.labels.total} · {note}
        </p>
      )}
    </ChartFrame>
  );
}

type MixProps = BreakdownProps<StackedBarPanelData> & {
  /** Localized scope of the capped read. Never used as an overall total. */
  basisLabel: string;
};

function Mix({ data, format, basisLabel, shape, ...frame }: MixProps & { shape: "donut" | "stack" }) {
  const uid = useId();
  const { labels, states, title } = frame;
  const rows = data.segments.map((s) => ({
    id: s.id,
    name: s.label,
    tone:
      s.value.state !== "withheld" && s.value.state !== "permission_limited"
        ? labels.tone?.[s.tone]
        : undefined,
    text: valueText(s.value, format, states),
  }));
  const series = data.segments.flatMap(({ value }) =>
    value.state === "ok" && readable(value) && value.value >= 0 ? [value.value] : [],
  );
  const complete = data.basis.kind === "complete";
  const obscured = data.segments.some(({ value }) => value.state === "withheld");
  // No normalization of partial or hidden data into a misleading complete
  // circle. Never print a row limit as a total, including in the table.
  const count = series.reduce((sum, n) => sum + n, 0);
  const draw =
    rows.length <= 5 &&
    series.length === rows.length &&
    count > 0 &&
    data.total.state === "ok" &&
    readable(data.total) &&
    data.total.value > 0 &&
    // Tolerate floating-point addition noise, never a missing category.
    Math.abs(count - data.total.value) <= Number.EPSILON * data.total.value * series.length;
  const total =
    complete && (!obscured || !readable(data.total)) ? valueText(data.total, format, states) : undefined;
  const scope = !complete && !obscured ? basisLabel : undefined;
  const arcs = draw ? donutArcs(series, { size: 160, thickness: 24 }) : [];

  const pattern = (i: number) => `url(#${uid}-slice-${i})`;
  const drawing = (marker: (index: number) => Marker) => (
    <div className={shape === "donut" ? "adu-disc" : "adu-stack"}>
      <svg
        viewBox={shape === "donut" ? "-3 -3 166 166" : undefined}
        aria-hidden="true"
        className="adu-shares"
      >
        <defs>
          {arcs.map((_, i) => (
            <pattern key={i} id={`${uid}-slice-${i}`} width="8" height="8" patternUnits="userSpaceOnUse">
              <rect width="8" height="8" className={i % 2 === 0 ? "adu-violet" : "adu-ink"} />
              {i === 1 && <path className="adu-hatch" d="M-1 7L1 9M0 0L8 8M7 -1L9 1" />}
              {i === 2 && <circle className="adu-dot" cx="4" cy="4" r="1.6" />}
              {i === 3 && <path className="adu-hatch" d="M0 4H8M4 0V8" />}
              {i === 4 && <path className="adu-hatch" d="M0 4H8" />}
            </pattern>
          ))}
        </defs>
        {arcs.map((arc, i) => {
          if (!arc.fraction) return null;
          const { selected, ...events } = marker(i);
          const props = { ...events, "data-adu-piece": i, "data-active": selected };
          if (shape === "stack") {
            const start = arcs.slice(0, i).reduce((offset, entry) => offset + entry.fraction, 0);
            return (
              <rect
                key={i}
                {...props}
                fill={pattern(i)}
                x={`${100 * start}%`}
                width={`${100 * arc.fraction}%`}
                y="11"
                height="22"
              />
            );
          }
          return arc.full ? (
            <circle
              key={i}
              {...props}
              cx="80"
              cy="80"
              r="68"
              fill="none"
              stroke={pattern(i)}
              strokeWidth="24"
            />
          ) : (
            <path key={i} {...props} d={arc.d} fill={pattern(i)} />
          );
        })}
      </svg>
      {shape === "donut" && total && (
        <span className="adu-centre adu-mix-total">
          <strong>
            <bdi>{total}</bdi>
          </strong>
          {labels.total}
        </span>
      )}
    </div>
  );
  const footer = total ? (
    <tr>
      <th scope="row">{labels.total}</th>
      <td>
        <bdi>{total}</bdi>
      </td>
    </tr>
  ) : scope ? (
    <tr>
      <td colSpan={2}>{scope}</td>
    </tr>
  ) : undefined;
  return (
    <ChartFrame {...frame} table={breakdownTable(frame, rows, footer)}>
      {scope && <p className="adu-row-note">{scope}</p>}
      {rows.length > 0 && !draw && <p className="adu-row-note">{labels.tableOnly ?? labels.table}</p>}
      {total && (!draw || shape === "stack") && (
        <p>
          {labels.total} ·{" "}
          <strong>
            <bdi>{total}</bdi>
          </strong>
        </p>
      )}
      {rows.length ? (
        <RowPicker
          rows={rows}
          title={title}
          drawing={draw ? drawing : () => null}
          mark={(i) =>
            draw && (
              <svg width="18" height="18" aria-hidden="true">
                <rect width="18" height="18" rx="4" fill={pattern(i)} />
              </svg>
            )
          }
        />
      ) : (
        <p>{labels.empty}</p>
      )}
    </ChartFrame>
  );
}

export function StackedBar(props: MixProps) {
  return <Mix {...props} shape="stack" />;
}

export function DonutChart(props: MixProps) {
  return <Mix {...props} shape="donut" />;
}
