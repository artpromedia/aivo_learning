import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import Svg, { G, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

export interface MeasurementState {
  view: "instrument" | "table" | "convert" | "best_tool" | "graph"; gradeBand: string; title: string; source: string; unit: string; quantity: string;
  instrument: { type: string; min: number; max: number; majorStep: number; minorPerMajor: number; value: number; start: number; unit: string };
  datasets: { name: string; values: (number | null)[] }[];
  conversion: { value: number; from: string; to: string };
  derived: { reading: string; tickReading: string; pointer: number; startPosition: number; toolName: string; convertedReading: string;
    ticks: { value: number; label: string; major: boolean; position: number }[];
    rows: { name: string; count: number; mean: number; range: number; median: number; mad: number; outliers: number[] }[] };
}
export function MeasurementViewNative({ state, task = false, large = false }: { state: MeasurementState; task?: boolean; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark"), i = state.instrument, d = state.derived;
  const text = [styles.text, large && styles.large], horizontal = i.type === "ruler", y = 140 - d.pointer * 110;
  const info = t("scaleInfo", { tool: d.toolName, min: i.min, max: i.max, unit: i.unit, spaces: i.minorPerMajor });
  return <View style={styles.card} testID="spark-measurement">
    <Text style={text} accessibilityRole="header">{state.title} · {t(`${state.source}Data`)}</Text>
    {state.view === "instrument" ? <>
      <Svg viewBox="0 0 360 180" width="100%" height={200} accessibilityRole="image" accessibilityLabel={info} testID="measurement-instrument">
        {horizontal ? <>
          <Line x1="20" x2="340" y1="90" y2="90" stroke={C.ink} />
          {d.ticks.map(tick => <G key={tick.value} testID="measurement-tick"><Line x1={20 + tick.position * 320} x2={20 + tick.position * 320} y1="90" y2={tick.major ? 115 : 103} stroke={C.ink} /><SvgText x={20 + tick.position * 320} y="135" fill={C.ink} fontSize="12" textAnchor="middle">{tick.label}</SvgText></G>)}
          <Line x1={20 + d.startPosition * 320} x2={20 + d.pointer * 320} y1="65" y2="65" stroke={C.ink} strokeWidth="8" />
          <Line x1={20 + d.pointer * 320} x2={20 + d.pointer * 320} y1="55" y2="90" stroke={C.ink} strokeDasharray="3 2" />
        </> : <>
          <Rect x="110" y="20" width="60" height="130" fill="none" stroke={C.ink} />
          {d.ticks.map(tick => <G key={tick.value} testID="measurement-tick"><Line x1="170" x2={tick.major ? 190 : 180} y1={140 - tick.position * 110} y2={140 - tick.position * 110} stroke={C.ink} /><SvgText x="200" y={144 - tick.position * 110} fill={C.ink} fontSize="11">{tick.label}</SvgText></G>)}
          {i.type === "cylinder" ? <Path d={`M 112 ${y - 8} Q 140 ${y + 8} 168 ${y - 8}`} fill="none" stroke={C.ink} strokeWidth="2" /> : <Line x1="112" x2="168" y1={y} y2={y} stroke={C.ink} strokeWidth="4" />}
        </>}
        <SvgText x="20" y="170" fill={C.ink} fontSize="14">{i.unit}</SvgText>
      </Svg>
      <Text style={text}>{info}</Text>
      <Text style={text}>{t("markerInfo", { start: i.start, value: i.value, unit: i.unit })}</Text>
      {!task && <Text style={text}>{t("reading")}: {d.reading} · {t("tickSize")}: {d.tickReading}</Text>}
    </> : state.view === "convert" ? <Text style={text}>{t("conversion")}: {state.conversion.value} {state.conversion.from} → {state.conversion.to}{!task && ` = ${d.convertedReading}`}</Text> : state.view === "best_tool" ? <Text style={text}>{state.quantity} ({i.unit})</Text> : <>
      <Text style={text}>{state.quantity} ({state.unit})</Text>
      {state.datasets.map((row, j) => <View key={row.name} style={styles.card}><Text style={text} accessibilityRole="header">{row.name}</Text><Text style={text}>{t(state.gradeBand === "prek2" ? "tries" : "trial")}: {row.values.map(v => v === null ? t("missingReading") : String(v)).join(", ")}</Text>{!task && state.gradeBand !== "prek2" && <><Text style={text}>{t(state.gradeBand === "35" ? "average" : "mean")}: {d.rows[j]!.mean.toFixed(1)} {state.unit}</Text><Text style={text}>{t("range")}: {d.rows[j]!.range} {state.unit}</Text></>}</View>)}
      {state.view === "graph" && <Svg viewBox="0 0 360 150" width="100%" height={180} accessibilityRole="image" accessibilityLabel={t("meanGraph")}>{d.rows.map((row, j) => <G key={row.name}><Rect x="20" y={j * 45 + 10} width={Math.max(0, row.mean) / Math.max(1, ...d.rows.map(r => r.mean)) * 250} height="18" fill={C.ink} /><SvgText x="20" y={j * 45 + 42} fill={C.ink} fontSize="10">{row.name}{!task && ` · ${row.mean.toFixed(1)} ${state.unit}`}</SvgText></G>)}</Svg>}
      <Text style={text}>{state.gradeBand !== "prek2" && t("outlierRule")}</Text>
    </>}
  </View>;
}
const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12, gap: 10, backgroundColor: C.bg },
  text: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, flexShrink: 1 },
  large: { fontSize: 20, lineHeight: 30 },
});
