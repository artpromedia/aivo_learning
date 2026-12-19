"use client";

import { useTranslations } from "next-intl";
import { formatSceneCoordinate, sceneGeometryForState, type SceneShape } from "@aivo/lesson-shell/client";
import type { BatchTwoSceneKind, BatchTwoSceneProps } from "./sceneTypes";

type Props = BatchTwoSceneProps & { kind: BatchTwoSceneKind };

function points(shape: Extract<SceneShape, { type: "polygon" | "polyline" }>) {
  return shape.points.map(({ x, y }) => `${formatSceneCoordinate(x)},${formatSceneCoordinate(y)}`).join(" ");
}

export function SceneGeometryView({ kind, state, mini = false }: Props) {
  const geometry = sceneGeometryForState(kind, state, { mini });
  const t = useTranslations("learner.lesson.teaching.mathScene");
  const ariaLabel = t("models.workspaceFor", { kind: kind.replaceAll("_", " "), focus: geometry.focus });
  return (
    <svg viewBox="0 0 320 180" role="img" aria-label={ariaLabel} data-testid={`${kind.replaceAll("_", "-")}-scene`} className={`h-auto w-full ${mini ? "max-h-28" : ""}`}>
      {geometry.shapes.map((shape, index) => {
        const key = shape.id ?? `shape-${index}`;
        if (shape.type === "line") return <line key={key} data-testid={shape.id} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} stroke={shape.stroke ?? "var(--teaching-scene-slate-700)"} strokeWidth={shape.width ?? 1} strokeDasharray={shape.dash} />;
        if (shape.type === "rect") return <rect key={key} data-testid={shape.id} x={shape.x} y={shape.y} width={shape.width} height={shape.height} fill={shape.fill ?? "none"} stroke={shape.stroke ?? "none"} strokeWidth={shape.strokeWidth ?? 1} />;
        if (shape.type === "circle") return <circle key={key} data-testid={shape.id} cx={shape.cx} cy={shape.cy} r={shape.r} fill={shape.fill ?? "none"} stroke={shape.stroke ?? "none"} strokeWidth={shape.strokeWidth ?? 1} />;
        if (shape.type === "ellipse") return <ellipse key={key} data-testid={shape.id} cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} fill={shape.fill ?? "none"} stroke={shape.stroke ?? "none"} strokeWidth={shape.strokeWidth ?? 1} />;
        if (shape.type === "path") return <path key={key} data-testid={shape.id} d={shape.d} fill={shape.fill ?? "none"} stroke={shape.stroke ?? "none"} strokeWidth={shape.strokeWidth ?? 1} />;
        const pointList = points(shape);
        return shape.type === "polygon"
          ? <polygon key={key} data-testid={shape.id} points={pointList} fill={shape.fill ?? "none"} stroke={shape.stroke ?? "none"} strokeWidth={shape.strokeWidth ?? 1} />
          : <polyline key={key} data-testid={shape.id} points={pointList} fill={shape.fill ?? "none"} stroke={shape.stroke ?? "none"} strokeWidth={shape.strokeWidth ?? 1} />;
      })}
      {geometry.ticks.map((tick, index) => <text key={`tick-${tick.axis}-${tick.value}-${index}`} x={tick.x} y={tick.y} fontSize={tick.fontSize} textAnchor={tick.anchor} fill="var(--teaching-scene-slate-500)">{tick.value}</text>)}
      {geometry.labels.map((item) => <text key={item.id} x={item.x} y={item.y} fontSize={item.fontSize} textAnchor={item.anchor} fill={item.color}>{item.text}</text>)}
    </svg>
  );
}
