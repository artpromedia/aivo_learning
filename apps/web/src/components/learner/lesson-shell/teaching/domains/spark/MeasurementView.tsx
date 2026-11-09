"use client";
import * as React from "react";
import { useTranslations } from "next-intl";

export interface MeasurementState {
  view: "instrument" | "table" | "convert" | "best_tool" | "graph"; gradeBand: string; title: string; source: string; unit: string; quantity: string;
  instrument: { type: string; min: number; max: number; majorStep: number; minorPerMajor: number; value: number; start: number; unit: string };
  datasets: { name: string; values: (number | null)[] }[];
  conversion: { value: number; from: string; to: string };
  derived: { reading: string; tickReading: string; pointer: number; startPosition: number; toolName: string; convertedReading: string;
    ticks: { value: number; label: string; major: boolean; position: number }[];
    rows: { name: string; count: number; mean: number; range: number; median: number; mad: number; outliers: number[] }[] };
}
export function MeasurementView({ state, task = false }: { state: MeasurementState; task?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark"), i = state.instrument, d = state.derived;
  const horizontal = i.type === "ruler", y = 140 - d.pointer * 110;
  const info = t("scaleInfo", { tool: d.toolName, min: i.min, max: i.max, unit: i.unit, spaces: i.minorPerMajor });
  return <figure className="min-w-0 space-y-3 rounded-lg border border-slate-300 p-3" data-testid="spark-measurement">
    <figcaption className="font-bold">{state.title} · {t(`${state.source}Data`)}</figcaption>
    {state.view === "instrument" ? <>
      <svg viewBox="0 0 360 180" className="w-full" role="img" aria-label={info} data-testid="measurement-instrument">
        <title>{info}</title>
        {horizontal ? <>
          <line x1="20" x2="340" y1="90" y2="90" stroke="currentColor" />
          {d.ticks.map(tick => <g key={tick.value} data-testid="measurement-tick"><line x1={20 + tick.position * 320} x2={20 + tick.position * 320} y1="90" y2={tick.major ? 115 : 103} stroke="currentColor" /><text x={20 + tick.position * 320} y="135" fontSize="12" textAnchor="middle">{tick.label}</text></g>)}
          <line x1={20 + d.startPosition * 320} x2={20 + d.pointer * 320} y1="65" y2="65" stroke="currentColor" strokeWidth="8" />
          <line x1={20 + d.pointer * 320} x2={20 + d.pointer * 320} y1="55" y2="90" stroke="currentColor" strokeDasharray="3 2" />
        </> : <>
          <rect x="110" y="20" width="60" height="130" fill="none" stroke="currentColor" />
          {d.ticks.map(tick => <g key={tick.value} data-testid="measurement-tick"><line x1="170" x2={tick.major ? 190 : 180} y1={140 - tick.position * 110} y2={140 - tick.position * 110} stroke="currentColor" /><text x="200" y={144 - tick.position * 110} fontSize="11">{tick.label}</text></g>)}
          {i.type === "cylinder" ? <path d={`M 112 ${y - 8} Q 140 ${y + 8} 168 ${y - 8}`} fill="none" stroke="currentColor" strokeWidth="2" /> : <line x1="112" x2="168" y1={y} y2={y} stroke="currentColor" strokeWidth="4" />}
        </>}
        <text x="20" y="170" fontSize="14">{i.unit}</text>
      </svg>
      <p>{info}</p>
      <p>{t("markerInfo", { start: i.start, value: i.value, unit: i.unit })}</p>
      {!task && <p>{t("reading")}: {d.reading} · {t("tickSize")}: {d.tickReading}</p>}
    </> : state.view === "convert" ? <p>{t("conversion")}: {state.conversion.value} {state.conversion.from} → {state.conversion.to}{!task && ` = ${d.convertedReading}`}</p> : state.view === "best_tool" ? <p>{state.quantity} ({i.unit})</p> : <>
      <table className="w-full table-fixed text-sm"><caption>{state.quantity} ({state.unit})</caption><thead><tr><th scope="col">{t("dataSet")}</th><th scope="col">{t(state.gradeBand === "prek2" ? "tries" : "trial")}</th>{!task && state.gradeBand !== "prek2" && <><th scope="col">{t(state.gradeBand === "35" ? "average" : "mean")}</th><th scope="col">{t("range")}</th></>}</tr></thead>
        <tbody>{state.datasets.map((row, j) => <tr key={row.name}><th scope="row" className="break-words">{row.name}</th><td>{row.values.map(v => v === null ? t("missingReading") : String(v)).join(", ")}</td>{!task && state.gradeBand !== "prek2" && <><td>{d.rows[j]!.mean.toFixed(1)}</td><td>{d.rows[j]!.range}</td></>}</tr>)}</tbody>
      </table>
      {state.view === "graph" && <svg viewBox="0 0 360 150" role="img" aria-label={t("meanGraph")}>{d.rows.map((row, j) => <g key={row.name}><rect x="20" y={j * 45 + 10} width={Math.max(0, row.mean) / Math.max(1, ...d.rows.map(r => r.mean)) * 250} height="18" fill="currentColor" /><text x="20" y={j * 45 + 42} fontSize="10">{row.name}{!task && ` · ${row.mean.toFixed(1)} ${state.unit}`}</text></g>)}</svg>}
      <p>{state.gradeBand !== "prek2" && t("outlierRule")}</p>
    </>}
  </figure>;
}
