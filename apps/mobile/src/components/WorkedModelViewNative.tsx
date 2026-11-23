import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./ApprovedType";
import Svg, { Circle, Path, Rect, Text as SvgText } from "react-native-svg";
import type { WireModelState, WorkedModel } from "@aivo/lesson-shell/client";
import { useTranslations } from "@mobile/i18n";
import { ART, C, FONT, RADIUS } from "@mobile/theme";

const SKIN = {
  plain: { fill: ART.slate50, stroke: ART.slate700 },
  cargo_panel: { fill: ART.slate200, stroke: ART.slate800 },
  orange: { fill: ART.orange200, stroke: ART.orange800 },
  apple: { fill: ART.amber100, stroke: ART.amber800 },
} as const;

function sectorPath(cx: number, cy: number, radius: number, from: number, to: number): string {
  const a0 = (from - 0.25) * 2 * Math.PI;
  const a1 = (to - 0.25) * 2 * Math.PI;
  const x0 = cx + radius * Math.cos(a0);
  const y0 = cy + radius * Math.sin(a0);
  const x1 = cx + radius * Math.cos(a1);
  const y1 = cy + radius * Math.sin(a1);
  return `M ${cx} ${cy} L ${x0} ${y0} A ${radius} ${radius} 0 ${to - from > 0.5 ? 1 : 0} 1 ${x1} ${y1} Z`;
}

function ModelPictureNative({ state, art, highlight, staticEquivalent }: { state: WireModelState; art: WorkedModel["skin"]["art"]; highlight: string; staticEquivalent: string }) {
  const skin = SKIN[art] ?? SKIN.plain;
  const parts = state.parts ?? [1];
  const shaded = new Set(state.shaded);
  let offset = 0;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={staticEquivalent} style={styles.picture}>
      <Svg width={320} height={state.label ? 138 : 120} viewBox="0 0 320 140">
        {state.shape === "bar" ? parts.map((part, index) => {
          const x = 10 + offset * 300;
          const width = part * 300;
          offset += part;
          return <Rect key={index} testID={`worked-model-part-${index}`} x={x} y={18} width={width} height={64} fill={shaded.has(index) ? highlight : skin.fill} stroke={skin.stroke} strokeWidth={2.5} />;
        }) : state.parts === null ? (
          <Circle testID="worked-model-part-0" cx={160} cy={70} r={52} fill={skin.fill} stroke={skin.stroke} strokeWidth={2.5} />
        ) : parts.map((part, index) => {
          const from = offset;
          offset += part;
          return <Path key={index} testID={`worked-model-part-${index}`} d={sectorPath(160, 70, 52, from, offset)} fill={shaded.has(index) ? highlight : skin.fill} stroke={skin.stroke} strokeWidth={2.5} />;
        })}
        {state.label ? <SvgText x={160} y={128} textAnchor="middle" fontSize={22} fontWeight="800" fill={C.ink}>{state.label}</SvgText> : null}
      </Svg>
    </View>
  );
}

export function WorkedModelViewNative({
  model,
  tutorColor = C.primary,
  largeText = false,
}: {
  model: WorkedModel;
  tutorColor?: string;
  largeText?: boolean;
}) {
  const t = useTranslations("learner.lesson");
  const [index, setIndex] = React.useState(0);
  if (model.mode === "stimulus") {
    return (
      <View style={styles.stimuli} testID="worked-model-stimulus">
        {model.beats.map((beat) => (
          <View key={beat.id} style={styles.stimulus}>
            <ModelPictureNative state={beat.state} art={model.skin.art} highlight={tutorColor} staticEquivalent={beat.staticEquivalent} />
            {beat.tag ? <Text style={styles.tag}>{t("modelPicture", { tag: beat.tag })}</Text> : null}
          </View>
        ))}
      </View>
    );
  }
  const beat = model.beats[Math.min(index, model.beats.length - 1)]!;
  return (
    <View style={styles.card} testID="worked-model">
      <Text style={styles.meta} testID="model-step">{t("modelStep", { current: index + 1, total: model.beats.length })}</Text>
      <ModelPictureNative state={beat.state} art={model.skin.art} highlight={tutorColor} staticEquivalent={beat.staticEquivalent} />
      <Text style={[styles.caption, largeText && styles.large]} accessibilityLiveRegion="polite">{beat.caption}</Text>
      <Text style={[styles.body, largeText && styles.large]}>{beat.narration}</Text>
      <Text style={styles.why}>{t("modelWhy")} {beat.why}</Text>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" testID="worked-model-back" disabled={index === 0} onPress={() => setIndex((value) => Math.max(0, value - 1))} style={[styles.button, index === 0 && styles.disabled]}>
          <Text style={styles.buttonText}>{t("modelBack")}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" testID="worked-model-next" disabled={index >= model.beats.length - 1} onPress={() => setIndex((value) => Math.min(model.beats.length - 1, value + 1))} style={[styles.button, index >= model.beats.length - 1 && styles.disabled]}>
          <Text style={styles.buttonText}>{t("modelNext")}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" testID="worked-model-replay" onPress={() => setIndex(0)} style={styles.button}>
          <Text style={styles.buttonText}>{t("modelReplay")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, padding: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg },
  picture: { alignItems: "center", width: "100%" },
  stimuli: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  stimulus: { alignItems: "center", maxWidth: "100%" },
  meta: { color: C.muted, fontSize: 13, fontWeight: "800" },
  caption: { color: C.ink, fontFamily: FONT.heading, fontSize: 18, fontWeight: "800" },
  body: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, fontWeight: "600" },
  large: { fontSize: 20, lineHeight: 30 },
  why: { color: C.muted, fontSize: 14, fontWeight: "700" },
  tag: { color: C.ink, fontFamily: FONT.heading, fontSize: 14, fontWeight: "800" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderWidth: 2, borderColor: C.primary, borderRadius: RADIUS.md, backgroundColor: "#fff" },
  buttonText: { color: C.primary, fontFamily: FONT.heading, fontSize: 14, fontWeight: "800" },
  disabled: { opacity: 0.45 },
});
