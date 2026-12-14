"use client";

import { useId, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { areaPath, linePath, linePoints, niceCeil } from "@aivo/admin-contracts/chart-geometry";
import {
  markerIndices,
  observedSegments,
  tickIndices,
  validateTrendSeries,
} from "@aivo/admin-contracts/chart-series";
import type { DashboardValue, KpiSeries, TrendPanelData } from "@aivo/admin-contracts/dashboard";
import { ChartFrame } from "./ChartFrame";
import type { ChartFrameProps, ChartLabels, StateLabels, ValueFormatter } from "./types";
import { readable, valueText } from "./values";
import "./shared.css";
import "./TimeSeries.css";

export interface TrendChartProps extends ChartFrameProps {
  data: TrendPanelData;
  /** Localized, compact UTC bucket labels. Never format a timestamp in this component. */
  dates: readonly string[];
  format: ValueFormatter;
}

export interface SparklineProps {
  series: KpiSeries;
  title: string;
  dates: readonly string[];
  format: ValueFormatter;
  labels: ChartLabels;
  states: StateLabels;
}

interface Track {
  label: string;
  values: (number | null)[];
  text: string[];
}

function track(
  label: string,
  points: DashboardValue[],
  format: ValueFormatter,
  states: StateLabels,
): Track {
  return {
    label,
    values: points.map((point) => (readable(point) ? point.value : null)),
    text: points.map((point) => valueText(point, format, states)),
  };
}

function alignment(
  data: Pick<KpiSeries, "labels" | "granularity">,
  dates: readonly string[],
  tracks: Track[],
) {
  if (dates.length !== data.labels.length) return "invalid";
  const result = validateTrendSeries(
    { labels: data.labels, series: tracks },
    { dayKeys: "iso", contiguousDays: data.granularity === "day", nonNegative: false },
  );
  if (result.ok) return "dense";
  // A gap between valid daily buckets does not make the source unreadable.
  // Preserve each actual dated observation, but never draw over missing days.
  return result.issues.every((issue) => issue.code === "non_contiguous_days") ? "sparse" : "invalid";
}

interface SeriesView {
  title: string;
  dates: readonly string[];
  tracks: Track[];
  labels: ChartLabels;
}

function ObservationTable({ title, dates, tracks, labels }: SeriesView) {
  return (
    <table>
      <caption>{title}</caption>
      <thead>
        <tr>
          <th scope="col">{labels.date}</th>
          {tracks.map(({ label }, i) => (
            <th scope="col" key={i}>
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {dates.map((date, i) => (
          <tr key={i}>
            <th scope="row">
              <bdi>{date}</bdi>
            </th>
            {tracks.map(({ text }, j) => (
              <td key={j}>
                <bdi>{text[i]}</bdi>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const dashes = [undefined, "7 5", "2 4", "9 4 2 4"] as const;

function Marker({ series }: { series: number }) {
  switch (series % dashes.length) {
    case 1:
      return <rect x="-4" y="-4" width="8" height="8" />;
    case 2:
      return <path d="M 0 -5 L 5 4 L -5 4 Z" />;
    case 3:
      return <path d="M 0 -5 L 5 0 L 0 5 L -5 0 Z" />;
    default:
      return <circle r="4" />;
  }
}

function LegendKey({ series }: { series: number }) {
  return (
    <svg width="28" height="14" viewBox="0 0 28 14" aria-hidden="true" className="adu-ts-key">
      <path
        d="M 0 7 H 28"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeDasharray={dashes[series % dashes.length]}
      />
      <g fill="currentColor" transform="translate(14 7)">
        <Marker series={series} />
      </g>
    </svg>
  );
}

interface Drawing {
  traceRef: RefObject<SVGSVGElement | null>;
  tracks: Track[];
  selected: number;
  emphasized: number;
  area: boolean;
  mini: boolean;
  max: number;
  min: number;
}

function Traces({ traceRef, tracks, selected, emphasized, area, mini, max, min }: Drawing) {
  const box = { width: 100, height: 100, min, max };
  // Position every date first. Filtering out gaps must never bring two dates closer together.
  const columns = linePoints(
    tracks[0].values.map((_, i) => i),
    { width: 100, height: 100 },
  );
  const baseline = linePoints([0], box)[0].y;
  return (
    <svg ref={traceRef} className="adu-ts-traces" width="100%" height="100%" aria-hidden="true">
      {tracks.map(({ values }, series) => {
        const markers = new Set(markerIndices(values, mini ? 0 : 10));
        markers.add(selected);
        return (
          <g key={series} data-track={series % dashes.length} data-emphasis={series === emphasized}>
            {observedSegments(values).map(({ start, end }) => {
              const observed = values.slice(start, end + 1).filter((v): v is number => v !== null);
              const points = linePoints(observed, box).map(({ y }, i) => ({
                x: columns[start + i].x,
                y,
              }));
              return (
                <g key={start}>
                  {points.length > 1 && (
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%">
                      {area && series === 0 && (
                        <path className="adu-ts-area" d={areaPath(points, baseline)} />
                      )}
                      <path
                        className="adu-ts-line"
                        d={linePath(points)}
                        strokeDasharray={dashes[series % dashes.length]}
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                  )}
                  {points.map(
                    ({ x, y }, i) =>
                      markers.has(start + i) && (
                        <svg
                          key={i}
                          x={x + "%"}
                          y={y + "%"}
                          width="14"
                          height="14"
                          viewBox="-7 -7 14 14"
                          transform="translate(-7 -7)"
                          className="adu-ts-marker"
                          data-selected={start + i === selected}
                        >
                          <Marker series={series} />
                        </svg>
                      ),
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
      {!mini && (
        <line
          x1={columns[selected].x + "%"}
          x2={columns[selected].x + "%"}
          y1="0"
          y2="100%"
          className="adu-ts-guide"
        />
      )}
    </svg>
  );
}

/** Labels sit on their actual dates, even when the thinned ticks skip unequal numbers of days. */
function DateAxis({ dates }: { dates: readonly string[] }) {
  const positions = linePoints(
    dates.map((_, i) => i),
    { width: 100, height: 100 },
  );
  return (
    <div className="adu-ts-axis" dir="ltr" aria-hidden="true">
      {[3, 4, 6].map((count) => {
        const ticks = tickIndices(dates.length, count);
        return (
          <div key={count} data-ticks={count}>
            {ticks.map((index, i) => {
              const x = positions[index].x;
              const prev = i ? x - positions[ticks[i - 1]].x : 100;
              const next = i + 1 < ticks.length ? positions[ticks[i + 1]].x - x : 100;
              const width = Math.min(prev, next) * (ticks.length === 2 ? 0.47 : 0.64);
              return (
                <span key={index} style={{ insetInlineStart: x + "%", maxInlineSize: width + "%" }}>
                  <bdi>{dates[index]}</bdi>
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

interface PlotProps extends SeriesView {
  mini?: boolean;
  area?: boolean;
  format: ValueFormatter;
}

function Plot({ dates, tracks, title, labels, area = false, mini = false, format }: PlotProps) {
  const id = useId();
  const traceRef = useRef<SVGSVGElement>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const [emphasis, setEmphasis] = useState(-1);
  const [expanded, setExpanded] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const values = tracks.flatMap((track) => track.values.filter((v): v is number => v !== null));
  const last = dates.length - 1;
  const latest = tracks.reduce(
    (index, { values }) =>
      values.reduce<number>((best, v, i) => (v === null ? best : Math.max(i, best)), index),
    -1,
  );
  const selected = Math.max(0, Math.min(last, preview ?? picked ?? latest));
  const active = emphasis < tracks.length ? emphasis : -1;
  if (!values.length) {
    return (
      <p role="status">
        {tracks.map(({ label, text }, i) => (
          <span key={i}>
            {label} · {[...new Set(text)].join(" · ")}{" "}
          </span>
        ))}
      </p>
    );
  }
  const min = mini ? Math.min(...values) : Math.min(0, ...values);
  const max = mini ? Math.max(...values) : niceCeil(Math.max(...values));
  const highlighted = active < 0 ? tracks : [tracks[active]];
  const reading = [
    dates[selected],
    ...highlighted.map(({ label, text }) => label + " " + text[selected]),
  ].join(" · ");

  function column(event: PointerEvent<HTMLElement>) {
    // The sparkline is inset inside its touch target. Snap against the actual
    // drawing and clamp taps in the padding to the nearest endpoint.
    const plot = traceRef.current?.getBoundingClientRect();
    const { left, width } = plot?.width ? plot : event.currentTarget.getBoundingClientRect();
    return width
      ? Math.max(0, Math.min(last, Math.round((last * (event.clientX - left)) / width)))
      : selected;
  }

  // Both plots share a single keyboard stop. Keep time chronological in every locale.
  const input = {
    id,
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (event.pointerType !== "touch") {
        setPreview(column(event));
        setInspecting(true);
      }
    },
    onPointerLeave() {
      setPreview(null);
    },
    onPointerDown(event: PointerEvent<HTMLElement>) {
      setPicked(column(event));
      setPreview(null);
      setInspecting(true);
    },
    onFocus() {
      setInspecting(true);
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      switch (event.key) {
        case "ArrowRight":
          setPicked(Math.min(last, selected + 1));
          break;
        case "ArrowLeft":
          setPicked(Math.max(0, selected - 1));
          break;
        case "Home":
          setPicked(0);
          break;
        case "End":
          setPicked(last);
          break;
        case "ArrowUp":
        case "ArrowDown": {
          if (tracks.length === 1) return;
          // Cycle through all series (-1), then each series individually.
          const next = active + (event.key === "ArrowDown" ? 1 : -1);
          setEmphasis(next < -1 ? tracks.length - 1 : next >= tracks.length ? -1 : next);
          setPicked(selected);
          break;
        }
        case "Escape":
          setExpanded(false);
          setPicked(null);
          setEmphasis(-1);
          break;
        default:
          return;
      }
      event.preventDefault();
      setPreview(null);
      setInspecting(event.key !== "Escape");
    },
  };
  const drawing = (
    <Traces {...{ traceRef, tracks, selected, emphasized: active, mini, area, min, max }} />
  );
  if (mini) {
    return (
      <div
        className="adu-base adu-spark"
        data-open={expanded}
        onPointerLeave={(event) => {
          if (picked === null && !event.currentTarget.contains(document.activeElement))
            setInspecting(false);
        }}
      >
        <button
          type="button"
          {...input}
          aria-label={title + " · " + labels.table}
          aria-expanded={expanded}
          aria-controls={id + "-table"}
          onBlur={() => {
            if (picked === null) setInspecting(false);
          }}
          onClick={() => setExpanded(!expanded)}
        >
          {drawing}
        </button>
        <output
          htmlFor={id}
          role="status"
          aria-live="polite"
          aria-atomic="true"
          aria-hidden={!inspecting && !expanded}
        >
          <bdi>{dates[selected]}</bdi> <bdi>{tracks[0].text[selected]}</bdi>
        </output>
        <div id={id + "-table"} hidden={!expanded}>
          <ObservationTable {...{ dates, tracks, title, labels }} />
        </div>
      </div>
    );
  }

  return (
    <div className="adu-trend">
      <output
        htmlFor={id}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="adu-ts-readout"
      >
        <strong>
          <bdi>{dates[selected]}</bdi>
        </strong>
        {tracks.map(({ label, text }, i) => (
          <span key={i} data-track={i % dashes.length} data-emphasis={active === i}>
            <LegendKey series={i} /> {label}{" "}
            <b>
              <bdi>{text[selected]}</bdi>
            </b>
          </span>
        ))}
      </output>
      <div className="adu-ts-grid">
        <div className="adu-ts-scale" aria-hidden="true">
          {[max, (min + max) / 2, min].map((value, i) => (
            <bdi key={i}>{format(value)}</bdi>
          ))}
        </div>
        <div
          className="adu-ts-plot"
          {...input}
          tabIndex={0}
          role="slider"
          dir="ltr"
          aria-label={title}
          aria-valuemin={1}
          aria-valuemax={dates.length}
          aria-valuenow={selected + 1}
          aria-valuetext={reading}
        >
          {drawing}
        </div>
        <DateAxis dates={dates} />
      </div>
    </div>
  );
}

export function TrendChart({ data, dates, format, ...frame }: TrendChartProps) {
  const { title, labels, states } = frame;
  const tracks = data.series.map((s) =>
    track(
      [s.label, labels.direction?.[s.direction]].filter(Boolean).join(" · "),
      s.points,
      format,
      states,
    ),
  );
  const view = { title, dates, tracks, labels };
  const layout = alignment(data, dates, tracks);
  const valid = layout !== "invalid";
  const tableOnly = layout === "sparse" || tracks.length > dashes.length;
  const empty = !dates.length || !tracks.length;
  const status = <p role="status">{valid ? labels.empty : states.unavailable}</p>;
  return (
    <ChartFrame {...frame} table={valid && !empty ? <ObservationTable {...view} /> : status}>
      {!valid || empty ? (
        status
      ) : tableOnly ? (
        <p role="status">{labels.tableOnly ?? labels.table}</p>
      ) : (
        <Plot {...view} area={data.variant === "area"} format={format} />
      )}
    </ChartFrame>
  );
}

export function Sparkline({ series, dates, format, title, labels, states }: SparklineProps) {
  const tracks = [track(title, series.points, format, states)];
  if (alignment(series, dates, tracks) !== "dense" || !tracks[0].values.some((v) => v !== null))
    return null;
  return <Plot {...{ title, dates, format, labels, tracks }} mini />;
}
