"use client";
import * as React from "react";
import { algorithmTrace } from "@aivo/content-pack/scene-client";
import { Preview } from "./p7Preview";
import { Button, Questions, Surface, useP7, type P7Props } from "./p7Shared";

export function AlgoViz(props: P7Props) {
  const ui = useP7(props);
  const [assigned, setAssigned] = React.useState<Record<string, string | number>>({});
  const a = props.scene.bandActivity;
  if (a?.kind !== "algoviz") return null;
  const frames = algorithmTrace(a);
  return <Surface props={props} status={ui.status} tried={ui.tried}>
    <Preview register={props.register} reducedMotion={props.prefersReducedMotion} frames={frames.map((f, i) => <div key={i}><p>{ui.t("frame", { value: i })}</p><ol dir="ltr" className="flex flex-wrap gap-2">{f.array.map((value, j) => <li key={j} className="border border-border-default p-2" style={{ background: f.compare?.includes(j) || f.swap?.includes(j) ? "var(--brand-wash)" : "var(--card)" }}>{j}: {value} {f.compare?.includes(j) && ui.t("comparing")} {f.swap?.includes(j) && ui.t("swapping")} {f.found === j && ui.t("found")}</li>)}</ol>{f.mid !== undefined && <p>{ui.t("midpoint", { value: f.mid })}</p>}</div>)} />
    <div dir="ltr"><Questions props={props} questions={a.questions.map(q => ({ ...q, help: ui.t("frame", { value: q.at }) }))} assigned={assigned} setAssigned={setAssigned} choices={q => q.type === "pickPair" ? a.values.flatMap((_, i) => a.values.slice(i + 1).map((__, offset) => ({ id: `${i},${i + offset + 1}`, label: `${i}, ${i + offset + 1}` }))) : a.values.map((v, i) => ({ id: String(i), value: i, label: `${i}: ${v}` }))} /></div>
    <Button className="p7-primary" register={props.register} disabled={a.questions.some(q => assigned[q.id] === undefined)} onClick={() => void ui.submit({ assigned })}>{ui.t("check")}</Button>
  </Surface>;
}
