import * as React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../../ApprovedType";
import Svg, { Circle, Line, Text as SvgText } from "react-native-svg";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import { BandActionButton, BandStatusNative, BandStepperNative, useBandStatus, type BandRendererNativeProps } from "./bandNativeUi";
import { C, FONT, RADIUS } from "@mobile/theme";

export function FractionLineNative({ scene, tutor, awaitingNext, ladder, t, sound }: BandRendererNativeProps) {
  const activity = scene.bandActivity?.kind === "fracline" ? scene.bandActivity : null;
  const denominator = activity?.denominator ?? 4;
  const numerator = activity?.numerator ?? 1;
  // An equivalence item names the fraction in its own denominator while the
  // line is cut into `denominator` parts (see scene-spec `fracline`).
  const shownDenominator = activity?.displayDenominator ?? denominator;
  const [selected, setSelected] = React.useState(0);
  const { message, check, checking } = useBandStatus(scene, ladder, t);
  const locked = ladder.resolved || ladder.pending || awaitingNext || checking;
  const width = Math.max(240, denominator * 46 + 32);
  const xAt = (index: number) => 16 + index * ((width - 32) / denominator);
  const wrongMessage = scene.oops ?? t("missTick", { index: selected, total: denominator });

  return (
    <View style={styles.card}>
      <BandStatusNative>{message}</BandStatusNative>
      <Text style={styles.prompt}>{t("placeFraction")}</Text>
      <Text accessibilityRole="text" style={styles.fraction}>{`${numerator}/${shownDenominator}`}</Text>
      <ScrollView horizontal contentContainerStyle={styles.lineScroll} accessibilityLabel={t("a11yLine", { total: denominator })}>
        <Svg width={width} height={86} accessibilityLabel={t("a11yLine", { total: denominator })}>
          <Line x1={xAt(0)} y1={34} x2={xAt(denominator)} y2={34} stroke={C.primary} strokeWidth={4} />
          {Array.from({ length: denominator + 1 }, (_, index) => (
            <React.Fragment key={index}>
              <Line x1={xAt(index)} y1={20} x2={xAt(index)} y2={51} stroke={C.ink2} strokeWidth={2} />
              <SvgText x={xAt(index)} y={74} fill={C.ink2} fontSize={15} textAnchor="middle">{String(index)}</SvgText>
            </React.Fragment>
          ))}
          <Circle cx={xAt(selected)} cy={34} r={9} fill={tutor.color} stroke={C.white} strokeWidth={2} />
        </Svg>
      </ScrollView>
      <BandStepperNative
        testID="band-adjuster-fracline"
        label={t("a11yLine", { total: denominator })}
        value={selected}
        min={0}
        max={denominator}
        step={1}
        valueText={`${selected}/${denominator}`}
        onChange={(value) => { setSelected(value); sound.cue("tap"); }}
        decrementLabel={t("a11yTick", { index: Math.max(0, selected - 1), total: denominator })}
        incrementLabel={t("a11yTick", { index: Math.min(denominator, selected + 1), total: denominator })}
        color={tutor.color}
      />
      <BandActionButton
        testID="band-check"
        label={t("check")}
        tutor={tutor}
        disabled={locked}
        onPress={() => void check({ value: selected } as SceneResponse, wrongMessage)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderColor: C.border, borderRadius: RADIUS.lg, borderWidth: 1, gap: 12, maxWidth: "100%", padding: 16 },
  prompt: { color: C.ink, fontFamily: FONT.heading, fontSize: 17, fontWeight: "800", lineHeight: 24, textAlign: "center" },
  fraction: { color: C.primary, fontFamily: FONT.heading, fontSize: 24, fontWeight: "900", textAlign: "center" },
  lineScroll: { alignItems: "center", justifyContent: "center", minWidth: "100%" },
});
