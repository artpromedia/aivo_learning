"use client";
import * as React from "react";
import { contentTransform, normalizedPoint, capPoints, type InkDraft, type InputMode, type StagePoint } from "@aivo/stage-runtime/learner";
import { bindPointerInput } from "./pointerInput";
import styles from "./SpatialWorkspace.module.css";

export interface StageInkLayerProps {
  draft: InkDraft; enabled: boolean; mode: InputMode; label: string;
  onStart(id: string): void;
  onEnd(id: string, stroke: InkDraft["strokes"][number] | null): void;
}
const pathData = (points: readonly StagePoint[]) => points.map((p, i) => `${i ? "L" : "M"}${p.x * 1280},${p.y * 800}`).join(" ");
export function StageInkLayer(props: StageInkLayerProps) {
  const ref = React.useRef<SVGSVGElement>(null);
  const live = React.useRef<SVGPathElement>(null);
  const latest = React.useRef(props); latest.current = props;
  const adapter = React.useRef<ReturnType<typeof bindPointerInput> | null>(null);
  React.useEffect(() => {
    const svg = ref.current!;
    let points: StagePoint[] = [], id = "", pointer: InkDraft["strokes"][number]["pointer"] = "unknown";
    let bounds = contentTransform(svg.getBoundingClientRect());
    const binding = bindPointerInput(svg, {
      enabled: () => latest.current.enabled,
      start(sample) {
        id = crypto.randomUUID(); pointer = sample.pointer; bounds = contentTransform(svg.getBoundingClientRect());
        points = [{ ...normalizedPoint(sample.x, sample.y, bounds), tMs: sample.tMs, pressure: sample.pressure }];
        latest.current.onStart(id); live.current?.setAttribute("d", pathData(points)); return true;
      },
      frame(samples) {
        points.push(...samples.map((s) => ({ ...normalizedPoint(s.x, s.y, bounds), tMs: s.tMs, pressure: s.pressure })));
        if (points.length > 1024) points = capPoints(points);
        live.current?.setAttribute("d", pathData(points));
      },
      end(_sample, cancelled) {
        latest.current.onEnd(id, cancelled ? null : { strokeId: id, pointer, points: capPoints(points) });
        points = []; live.current?.setAttribute("d", "");
      },
    });
    adapter.current = binding; binding.setMode(latest.current.mode);
    return () => { binding.dispose(); adapter.current = null; };
  }, []);
  React.useEffect(() => { adapter.current?.setMode(props.mode); }, [props.mode]);
  React.useEffect(() => { if (!props.enabled) adapter.current?.cancel(); }, [props.enabled]);
  return <svg ref={ref} className={styles.ink} data-enabled={props.enabled} viewBox="0 0 1280 800" preserveAspectRatio="xMidYMid meet" role="img" aria-label={props.label}>
    {props.draft.strokes.map((s) => s.points.length === 1 ? <circle key={s.strokeId} cx={s.points[0].x * 1280} cy={s.points[0].y * 800} r={3} fill="currentColor" /> : <path key={s.strokeId} d={pathData(s.points)} fill="none" stroke="currentColor" strokeWidth={s.pointer === "unknown" ? 3 : 4} strokeLinecap="round" strokeLinejoin="round" />)}
    <path ref={live} fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}
