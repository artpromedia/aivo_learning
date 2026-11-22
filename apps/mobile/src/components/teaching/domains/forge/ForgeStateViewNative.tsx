import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from "react-native-svg";
import { useTranslations } from "@mobile/i18n";
import { ART, C, FONT, RADIUS } from "@mobile/theme";
import type { ForgeShape, ForgeState } from "@aivo/lesson-shell/client";

const STROKE: Record<ForgeShape["tone"], string> = { ink: C.ink, muted: ART.slate400, accent: C.blue, good: C.successInkGreen, bad: C.dangerInkDeep };
function Shape({ s }: { s: ForgeShape }) {
  const c = STROKE[s.tone];
  switch (s.t) {
    case "line": return <Line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={c} strokeWidth={3} />;
    case "arrow": return <><Line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={c} strokeWidth={3} /><Circle cx={s.x2} cy={s.y2} r={4} fill={c} /></>;
    case "rect": return <Rect x={s.x} y={s.y} width={s.w} height={s.h} fill="none" stroke={c} strokeWidth={2} rx={3} />;
    case "circle": return <Circle cx={s.cx} cy={s.cy} r={s.r} fill="none" stroke={c} strokeWidth={2} />;
    case "poly": return <Polyline points={s.points.join(" ")} fill="none" stroke={c} strokeWidth={3} />;
    case "text": return <SvgText x={s.x} y={s.y} fill={c} fontSize={12}>{s.s}</SvgText>;
  }
}
/** Draws only what the engine derived: measurement rows and figure primitives. */
export function ForgeStateViewNative({ state, large = false, realize = (x: string) => x }: { state: ForgeState; large?: boolean; realize?: (text: string) => string }) {
  const f = useTranslations("learner.lesson.teaching.domains.forge");
  const text = [styles.text, large && styles.large];
  return <View style={styles.card} testID="forge-state">
    <Text style={[text, styles.bold]} accessibilityRole="header">{realize(state.title)}</Text>
    <View accessible accessibilityRole="image" accessibilityLabel={realize(state.derived.figure.alt)} testID="forge-figure">
      <Svg width="100%" height={180} viewBox="0 0 320 180">{state.derived.figure.shapes.map((s, i) => <Shape key={i} s={s} />)}</Svg>
    </View>
    <View accessibilityLabel={f("measurements")} testID="forge-rows">
      {state.derived.rows.map((r, i) => <View key={i} style={styles.row} testID="forge-row"><Text style={[text, styles.bold, styles.cell]}>{realize(r.label)}</Text><Text style={[text, styles.cell]}>{realize(r.value)}</Text></View>)}
    </View>
    {state.derived.verdict && <Text style={[text, styles.bold]} testID="forge-verdict">{realize(state.derived.verdict)}</Text>}
    {!state.reveal && <Text style={text}>{f("resultsHidden")}</Text>}
  </View>;
}
const styles = StyleSheet.create({
  card: { gap: 8, padding: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, borderBottomWidth: 1, borderColor: C.border, paddingVertical: 4 },
  cell: { flexShrink: 1, minWidth: 120 },
  text: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 20, lineHeight: 30 }, bold: { fontWeight: "700" },
});
