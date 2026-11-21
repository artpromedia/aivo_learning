import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../ApprovedType";
import Svg, { Circle, Line, Text as SvgText } from "react-native-svg";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import { BandActionButton, BandNumberInput, BandStatusNative, BandStepperNative, clampNumber, coordinateStep, formatCoordinate, safeNumber, useBandStatus, type BandRendererNativeProps } from "./bandNativeUi";
import { C, FONT, RADIUS } from "@mobile/theme";

export function CoordinatePlaneNative({ scene, tutor, awaitingNext, ladder, t, sound }: BandRendererNativeProps) {
  const activity = scene.bandActivity?.kind === "coordplot" ? scene.bandActivity : null;
  const given = activity?.given ?? [[2, 1], [6, 1], [6, 4]];
  const xs = given.map(([x]) => x);
  const ys = given.map(([, y]) => y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const stepX = coordinateStep(xs);
  const stepY = coordinateStep(ys);
  const [x, setX] = React.useState(minX);
  const [y, setY] = React.useState(minY);
  const [xText, setXText] = React.useState(formatCoordinate(minX));
  const [yText, setYText] = React.useState(formatCoordinate(minY));
  const [areaText, setAreaText] = React.useState("");
  const { message, check, checking } = useBandStatus(scene, ladder, t);
  const locked = ladder.resolved || ladder.pending || awaitingNext || checking;
  const xNumber = safeNumber(xText);
  const yNumber = safeNumber(yText);
  const area = safeNumber(areaText);
  const valid = xNumber !== null && yNumber !== null && area !== null;
  const rangeX = Math.max(stepX, maxX - minX);
  const rangeY = Math.max(stepY, maxY - minY);
  const px = (value: number) => 24 + ((value - minX) / rangeX) * 192;
  const py = (value: number) => 24 + ((maxY - value) / rangeY) * 192;
  const updateX = (value: number) => {
    const next = clampNumber(value, minX, maxX, stepX);
    setX(next); setXText(formatCoordinate(next)); sound.cue("tap");
  };
  const updateY = (value: number) => {
    const next = clampNumber(value, minY, maxY, stepY);
    setY(next); setYText(formatCoordinate(next)); sound.cue("tap");
  };
  const coordinateLabel = t("a11yGridPoint", { x: formatCoordinate(x), y: formatCoordinate(y) });

  return (
    <View style={styles.card}>
      <BandStatusNative>{message}</BandStatusNative>
      <Svg width="100%" height={240} viewBox="0 0 240 240" accessibilityLabel={t("a11yGrid")}>
        {Array.from({ length: 9 }, (_, index) => (
          <React.Fragment key={index}>
            <Line x1={24 + index * 24} y1={24} x2={24 + index * 24} y2={216} stroke={C.border} strokeWidth={1} />
            <Line x1={24} y1={24 + index * 24} x2={216} y2={24 + index * 24} stroke={C.border} strokeWidth={1} />
          </React.Fragment>
        ))}
        {given.map(([gx, gy], index) => (
          <React.Fragment key={index}>
            <Circle cx={px(gx)} cy={py(gy)} r={7} fill={tutor.color} />
            <SvgText x={px(gx) + 9} y={py(gy) - 8} fill={C.ink2} fontSize={11}>{`(${formatCoordinate(gx)}, ${formatCoordinate(gy)})`}</SvgText>
          </React.Fragment>
        ))}
        <Circle cx={px(x)} cy={py(y)} r={9} fill={C.amber} stroke={C.white} strokeWidth={2} />
      </Svg>
      <BandStepperNative
        testID="band-adjuster-coordinate-x"
        label={t("a11yGridPoint", { x: formatCoordinate(x), y: formatCoordinate(y) })}
        value={x}
        min={minX}
        max={maxX}
        step={stepX}
        valueText={`x = ${formatCoordinate(x)}`}
        onChange={updateX}
        decrementLabel={t("a11yGridPoint", { x: formatCoordinate(Math.max(minX, x - stepX)), y: formatCoordinate(y) })}
        incrementLabel={t("a11yGridPoint", { x: formatCoordinate(Math.min(maxX, x + stepX)), y: formatCoordinate(y) })}
        color={tutor.color}
      />
      <BandNumberInput testID="band-coordinate-x-input" label={coordinateLabel} value={xText} decimal signed={minX < 0} onChangeText={(text) => {
        setXText(text);
        const parsed = safeNumber(text);
        if (parsed !== null) setX(clampNumber(parsed, minX, maxX, stepX));
      }} />
      <BandStepperNative
        testID="band-adjuster-coordinate-y"
        label={t("a11yGridPoint", { x: formatCoordinate(x), y: formatCoordinate(y) })}
        value={y}
        min={minY}
        max={maxY}
        step={stepY}
        valueText={`y = ${formatCoordinate(y)}`}
        onChange={updateY}
        decrementLabel={t("a11yGridPoint", { x: formatCoordinate(x), y: formatCoordinate(Math.max(minY, y - stepY)) })}
        incrementLabel={t("a11yGridPoint", { x: formatCoordinate(x), y: formatCoordinate(Math.min(maxY, y + stepY)) })}
        color={tutor.color}
      />
      <BandNumberInput testID="band-coordinate-y-input" label={coordinateLabel} value={yText} decimal signed={minY < 0} onChangeText={(text) => {
        setYText(text);
        const parsed = safeNumber(text);
        if (parsed !== null) setY(clampNumber(parsed, minY, maxY, stepY));
      }} />
      <Text style={styles.label} testID="band-coordinate-area-label">{t("areaQuestion")}</Text>
      <BandNumberInput testID="band-coordinate-area-input" label={t("areaQuestion")} value={areaText} decimal onChangeText={setAreaText} />
      <BandActionButton
        testID="band-check"
        label={t("check")}
        tutor={tutor}
        disabled={locked || !valid}
        onPress={() => void check({ values: { x, y, area: area! } } as SceneResponse, scene.oops ?? t("missArea"))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: "stretch", backgroundColor: C.card, borderColor: C.border, borderRadius: RADIUS.lg, borderWidth: 1, gap: 12, maxWidth: "100%", padding: 16 },
  label: { color: C.ink2, fontFamily: FONT.heading, fontSize: 14, fontWeight: "800", textAlign: "center" },
});
