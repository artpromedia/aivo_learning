import React from "react";
import Svg, { Circle, Ellipse, Line, Path, Polygon, Polyline, Rect, Text } from "react-native-svg";
import { formatSceneCoordinate, sceneGeometryForState, type SceneShape } from "@aivo/lesson-shell/client";
import { useTranslations } from "@mobile/i18n";
import { ART } from "@mobile/theme";
import type { BatchTwoSceneKind } from "./types";

type Props = { kind: BatchTwoSceneKind; state: unknown; mini?: boolean };
function pointList(shape: Extract<SceneShape, { type: "polygon" | "polyline" }>) {
  return shape.points.map(({ x, y }) => `${formatSceneCoordinate(x)},${formatSceneCoordinate(y)}`).join(" ");
}

export function SceneGeometryNative({ kind, state, mini = false }: Props) {
  const t = useTranslations("learner.lesson.teaching");
  const geometry = sceneGeometryForState(kind, state, { mini });
  return (
    <Svg viewBox="0 0 320 180" width="100%" height={mini ? 112 : 180} testID={`${kind.replaceAll("_", "-")}-scene`} accessibilityRole="image" accessibilityLabel={t("sceneWorkspace", { kind: kind.replaceAll("_", " "), focus: geometry.focus })}>
      {geometry.shapes.map((shape, index) => {
        const key = shape.id ?? `shape-${index}`;
        if (shape.type === "line") return <Line key={key} testID={shape.id} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} stroke={shape.stroke ?? ART.slate700} strokeWidth={shape.width ?? 1} strokeDasharray={shape.dash} />;
        if (shape.type === "rect") return <Rect key={key} testID={shape.id} x={shape.x} y={shape.y} width={shape.width} height={shape.height} fill={shape.fill ?? "none"} stroke={shape.stroke ?? "none"} strokeWidth={shape.strokeWidth ?? 1} />;
        if (shape.type === "circle") return <Circle key={key} testID={shape.id} cx={shape.cx} cy={shape.cy} r={shape.r} fill={shape.fill ?? "none"} stroke={shape.stroke ?? "none"} strokeWidth={shape.strokeWidth ?? 1} />;
        if (shape.type === "ellipse") return <Ellipse key={key} testID={shape.id} cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} fill={shape.fill ?? "none"} stroke={shape.stroke ?? "none"} strokeWidth={shape.strokeWidth ?? 1} />;
        if (shape.type === "path") return <Path key={key} testID={shape.id} d={shape.d} fill={shape.fill ?? "none"} stroke={shape.stroke ?? "none"} strokeWidth={shape.strokeWidth ?? 1} />;
        const pts = pointList(shape);
        return shape.type === "polygon"
          ? <Polygon key={key} testID={shape.id} points={pts} fill={shape.fill ?? "none"} stroke={shape.stroke ?? "none"} strokeWidth={shape.strokeWidth ?? 1} />
          : <Polyline key={key} testID={shape.id} points={pts} fill={shape.fill ?? "none"} stroke={shape.stroke ?? "none"} strokeWidth={shape.strokeWidth ?? 1} />;
      })}
      {geometry.ticks.map((tick, index) => <Text key={`tick-${tick.axis}-${tick.value}-${index}`} x={tick.x} y={tick.y} fontSize={tick.fontSize} textAnchor={tick.anchor} fill={ART.slate500}>{tick.value}</Text>)}
      {geometry.labels.map((item) => <Text key={item.id} x={item.x} y={item.y} fontSize={item.fontSize} textAnchor={item.anchor} fill={item.color}>{item.text}</Text>)}
    </Svg>
  );
}
