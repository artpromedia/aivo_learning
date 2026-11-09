"use client";
import * as React from "react";
import { DataTableChart } from "../kit";
import { Button, Questions, Surface, useP7, type P7Props } from "./p7Shared";

export function DataChartTask(props: P7Props) {
  const ui = useP7(props);
  const [assigned, setAssigned] = React.useState<Record<string, string | number>>({});
  const a = props.scene.bandActivity;
  if (a?.kind !== "datachart") return null;
  const minimum = Math.min(0, ...a.series.flatMap(s => s.points));
  const maximum = Math.max(minimum + 1, ...a.series.flatMap(s => s.points));
  return <Surface props={props} status={ui.status} tried={ui.tried}>
    <p>{a.xLabel} · {a.yLabel} {a.unit}</p>
    {a.chart === "line" && <svg viewBox="0 0 100 100" role="img" aria-label={`${a.xLabel}: ${a.categories.join(", ")}; ${a.yLabel}`} style={{ width: "100%", maxHeight: "var(--register-prek2-target)" }}>
      {a.series.map((s, i) => <polyline key={s.id} fill="none" stroke="var(--ink)" strokeWidth="1" strokeDasharray={i === 0 ? undefined : i === 1 ? "3 2" : "1 2"} points={s.points.map((v, j) => `${5 + j * 90 / (a.categories.length - 1)},${95 - (v - minimum) * 90 / (maximum - minimum)}`).join(" ")}><title>{s.label}: {s.points.join(", ")}</title></polyline>)}
    </svg>}
    {a.series.map(s => <section key={s.id} aria-label={s.label}><h3>{s.label}</h3>{a.chart === "bar" && minimum === 0 ? <DataTableChart register={props.register} rows={a.categories.map((label, i) => ({ label, value: s.points[i] }))} /> : <table><thead><tr><th scope="col">{a.xLabel}</th><th scope="col">{a.yLabel} {a.unit}</th></tr></thead><tbody>{a.categories.map((category, i) => <tr key={category}><th scope="row">{category}</th><td>{s.points[i]}</td></tr>)}</tbody></table>}</section>)}
    <Questions props={props} questions={a.questions} assigned={assigned} setAssigned={setAssigned} choices={() => a.categories.map((label, i) => ({ id: String(i), label, value: i }))} />
    <Button className="p7-primary" register={props.register} disabled={a.questions.some(q => assigned[q.id] === undefined)} onClick={() => void ui.submit({ assigned })}>{ui.t("check")}</Button>
  </Surface>;
}
