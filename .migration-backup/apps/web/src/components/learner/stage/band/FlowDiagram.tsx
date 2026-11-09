"use client";
import * as React from "react";
import { Button, Options, Surface, useP7, type P7Props } from "./p7Shared";

export function FlowDiagram(props: P7Props) {
  const ui = useP7(props);
  const [path, setPath] = React.useState<string[]>([]);
  const [pick, setPick] = React.useState("");
  const a = props.scene.bandActivity;
  if (a?.kind !== "flow") return null;
  const label = (id: string) => a.nodes.find(n => n.id === id)?.label ?? id;
  const last = path.at(-1);
  const choices = a.task === "pickEdge" ? a.edges.map(e => ({ id: `${e.from}>${e.to}`, label: `${label(e.from)} → ${label(e.to)}${e.label ? `: ${e.label}` : ""}` })) : a.nodes.filter(n => !last || a.task !== "path" || a.edges.some(e => e.from === last && e.to === n.id || !e.directed && e.to === last && e.from === n.id)).map(n => ({ id: n.id, label: n.label, glyph: n.glyph }));
  return <Surface props={props} status={ui.status} tried={ui.tried}>
    {a.prompt && <p>{a.prompt}</p>}<ul aria-label={ui.t("connections")}>{a.edges.map((e, i) => <li key={i}>{label(e.from)} {e.directed ? "→" : "↔"} {label(e.to)} {e.label}</li>)}</ul>
    <Options props={props} label={ui.t("chooseNode")} options={choices} selected={[pick]} onSelect={o => { if (a.task === "path") { setPath(p => [...p, o.id]); ui.setStatus(ui.t("pathState", { value: [...path, o.id].map(label).join(" → ") })); } else { setPick(o.id); ui.setStatus(o.label); } }} />
    {a.task === "path" && <><p>{ui.t("pathState", { value: path.map(label).join(" → ") })}</p><Button register={props.register} disabled={!path.length} onClick={() => setPath(p => p.slice(0, -1))}>{ui.t("undo")}</Button></>}
    <Button className="p7-primary" register={props.register} disabled={a.task === "path" ? !path.length : !pick} onClick={() => void ui.submit(a.task === "path" ? { path } : { assigned: { pick } })}>{ui.t("check")}</Button>
  </Surface>;
}
