import * as React from "react";
import { Text, View } from "react-native";
import Svg, { Rect, Ellipse, Line, Path } from "react-native-svg";
import { useTranslations } from "@mobile/i18n";
import { C, FONT } from "@mobile/theme";

export interface WorkshopState {
  studio: "drawing" | "painting" | "collage" | "printing"; title: string;
  visual: { label: string; notes: string[]; marks: { type: string; x: number; y: number; w: number; h: number; fill: string; stroke: string; width: number; path: string }[] }[];
  notes: string[]; derived: unknown;
}
export function MuseWorkshopView({ state, large }: { state: WorkshopState; large: boolean }) {
  const s = useTranslations("learner.lesson.teaching.domains.muse"), body = { color: C.ink, fontFamily: FONT.body, fontSize: large ? 22 : 18 };
  return <View testID={"muse-" + state.studio} style={{ borderWidth: 2, borderColor: C.ink, padding: 12, gap: 12 }}>
    <Text style={body} accessibilityRole="header">{s(state.studio + "Studio")}: {state.title}</Text>
    <Text style={body}>{s("screenPlan")}</Text>
    {state.visual.map((p, i) => <View key={i} testID="muse-source-panel" style={{ gap: 8 }}>
      <Text style={body} accessibilityRole="header">{p.label}</Text>
      {p.marks.length > 0 && <View accessible accessibilityRole="image" accessibilityLabel={[p.label, ...p.notes].join(". ")}>
        <Svg testID="muse-workshop-panel" viewBox="0 0 240 210" width="100%" height={245}>
          {p.marks.map((m, j) => {
            const attrs = { fill: m.fill, stroke: m.stroke, strokeWidth: m.width };
            return m.type === "rect" ? <Rect key={j} x={m.x} y={m.y} width={m.w} height={m.h} {...attrs} /> :
              m.type === "ellipse" ? <Ellipse key={j} cx={m.x + m.w / 2} cy={m.y + m.h / 2} rx={m.w / 2} ry={m.h / 2} {...attrs} /> :
              m.type === "line" ? <Line key={j} x1={m.x} y1={m.y} x2={m.w} y2={m.h} {...attrs} /> : <Path key={j} d={m.path} {...attrs} />;
          })}
        </Svg>
      </View>}
      {p.notes.map((note, j) => <Text key={j} style={body}>{note}</Text>)}
    </View>)}
    {state.notes.map((note, i) => <Text key={i} style={body}>{note}</Text>)}
  </View>;
}
