import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../ApprovedType";
import Svg, { Circle, Line, Path } from "react-native-svg";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import { BandActionButton, BandNumberInput, BandStatusNative, BandStepperNative, BandStepButton, clampNumber, safeNumber, useBandStatus, type BandRendererNativeProps } from "./bandNativeUi";
import { C, FONT, RADIUS } from "@mobile/theme";

const clampDegrees = (value: number) => Math.round(clampNumber(value, 0, 180));

export function AngleToolNative({ scene, tutor, awaitingNext, ladder, t, sound }: BandRendererNativeProps) {
  const activity = scene.bandActivity?.kind === "angle" ? scene.bandActivity : null;
  const start = clampDegrees(activity?.start ?? 30);
  const [degrees, setDegrees] = React.useState(start);
  const [degreeText, setDegreeText] = React.useState(String(start));
  const { message, check, checking } = useBandStatus(scene, ladder, t);
  const locked = ladder.resolved || ladder.pending || awaitingNext || checking;
  const inputValue = safeNumber(degreeText);
  const update = (value: number) => {
    const next = clampDegrees(value);
    setDegrees(next);
    setDegreeText(String(next));
    sound.cue("tick");
  };
  const adjust = (delta: number) => update(degrees + delta);
  const angleRadians = (180 - degrees) * Math.PI / 180;
  const tipX = 160 + Math.cos(angleRadians) * 112;
  const tipY = 160 - Math.sin(angleRadians) * 112;

  return (
    <View style={styles.card}>
      <BandStatusNative>{message}</BandStatusNative>
      <Svg width="100%" height={220} viewBox="0 0 320 220" accessibilityLabel={t("a11yAngleControls")}>
        <Line x1={160} y1={160} x2={280} y2={160} stroke={C.muted} strokeWidth={5} strokeLinecap="round" />
        <Line x1={160} y1={160} x2={tipX} y2={tipY} stroke={tutor.color} strokeWidth={7} strokeLinecap="round" />
        <Path d={`M 207 160 A 47 47 0 0 0 ${160 + Math.cos(angleRadians) * 47} ${160 - Math.sin(angleRadians) * 47}`} fill="none" stroke={C.amber} strokeWidth={3} />
        <Circle cx={160} cy={160} r={8} fill={C.ink} />
      </Svg>
      <Text style={styles.currentAngle} accessibilityRole="text">{t("a11yDegrees", { degrees })}</Text>
      <BandStepperNative
        testID="band-adjuster-angle"
        label={t("a11yAngleControls")}
        value={degrees}
        min={0}
        max={180}
        step={1}
        valueText={t("a11yDegrees", { degrees })}
        onChange={update}
        decrementLabel={t("turnSmaller", { degrees: 1 })}
        incrementLabel={t("turnBigger", { degrees: 1 })}
        color={tutor.color}
      />
      <View style={styles.row}>
        <BandStepButton testID="band-angle-step-down-5" symbol="−5°" label={t("turnSmaller", { degrees: 5 })} color={tutor.color} onPress={() => adjust(-5)} disabled={locked || degrees === 0} />
        <BandStepButton testID="band-angle-step-up-5" symbol="+5°" label={t("turnBigger", { degrees: 5 })} color={tutor.color} onPress={() => adjust(5)} disabled={locked || degrees === 180} />
      </View>
      <Text style={styles.inputLabel}>{t("a11yDegrees", { degrees })}</Text>
      <BandNumberInput
        testID="band-angle-input"
        label={t("a11yDegrees", { degrees })}
        value={degreeText}
        decimal
        onChangeText={(value) => {
          setDegreeText(value);
          const parsed = safeNumber(value);
          if (parsed !== null) setDegrees(clampDegrees(parsed));
        }}
      />
      <BandActionButton
        testID="band-check"
        label={t("check")}
        tutor={tutor}
        disabled={locked || inputValue === null}
        onPress={() => void check({ value: degrees } as SceneResponse, scene.oops ?? t("notYet"))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: "stretch", backgroundColor: C.card, borderColor: C.border, borderRadius: RADIUS.lg, borderWidth: 1, gap: 12, maxWidth: "100%", padding: 16 },
  currentAngle: { color: C.ink, fontFamily: FONT.heading, fontSize: 18, fontWeight: "900", textAlign: "center" },
  row: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" },
  inputLabel: { color: C.ink2, fontFamily: FONT.heading, fontSize: 14, fontWeight: "800", textAlign: "center" },
});
