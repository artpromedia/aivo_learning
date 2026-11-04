import * as React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Line, Text as SvgText } from "react-native-svg";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import { BandActionButton, BandNumberInput, BandStatusNative, BandStepperNative, clampNumber, safeNumber, useBandStatus, type BandRendererNativeProps } from "./bandNativeUi";
import { C, RADIUS } from "@mobile/theme";
import { MathBandActivityNative } from "./MathWorkbenchNative";

const LIMIT = 9;
const RANGE = 6;

export function FunctionGrapherNative(props: BandRendererNativeProps) {
  const activity=props.scene.bandActivity;
  if(activity?.kind === "funcgraph" && activity.family === "quadratic") return <MathBandActivityNative {...props} scene={{...props.scene,bandActivity:{kind:"mathlab",model:{mode:"function",family:"quadratic",points:activity.points},calculator:"not-allowed",precision:3}}} ladder={{...props.ladder,landed:(response,options)=>{
    const {a=1,b=1,h=0,k=0}=response.values??{};
    return props.ladder.landed({values:{a:a*b*b,b:-2*a*b*b*h,c:a*b*b*h*h+k}},options);
  }}} />;
  return <LinearFunctionGrapherNative {...props} />;
}

function LinearFunctionGrapherNative({ scene, tutor, awaitingNext, ladder, t, sound }: BandRendererNativeProps) {
  const activity = scene.bandActivity?.kind === "funcgraph" ? scene.bandActivity : null;
  const points = activity?.points ?? [[1, 1], [3, 5]];
  const [m, setM] = React.useState(1);
  const [b, setB] = React.useState(0);
  const [mText, setMText] = React.useState("1");
  const [bText, setBText] = React.useState("0");
  const { message, check, checking } = useBandStatus(scene, ladder, t);
  const locked = ladder.resolved || ladder.pending || awaitingNext || checking;
  const valid = safeNumber(mText) !== null && safeNumber(bText) !== null;
  const px = (x: number) => 20 + ((x + RANGE) / (RANGE * 2)) * 220;
  const py = (y: number) => 20 + ((RANGE - y) / (RANGE * 2)) * 220;
  const equation = `y = ${m}x ${b < 0 ? "−" : "+"} ${Math.abs(b)}`;
  const updateM = (value: number) => { const next = clampNumber(value, -LIMIT, LIMIT); setM(next); setMText(String(next)); sound.cue("tap"); };
  const updateB = (value: number) => { const next = clampNumber(value, -LIMIT, LIMIT); setB(next); setBText(String(next)); sound.cue("tap"); };

  return (
    <View style={styles.card}>
      <BandStatusNative>{message}</BandStatusNative>
      <Svg width="100%" height={260} viewBox="0 0 260 260" accessibilityLabel={equation}>
        {Array.from({ length: RANGE * 2 + 1 }, (_, index) => {
          const value = index - RANGE;
          return <React.Fragment key={value}>
            <Line x1={px(-RANGE)} y1={py(value)} x2={px(RANGE)} y2={py(value)} stroke={value === 0 ? C.muted : C.border} strokeWidth={value === 0 ? 2 : 1} />
            <Line x1={px(value)} y1={py(-RANGE)} x2={px(value)} y2={py(RANGE)} stroke={value === 0 ? C.muted : C.border} strokeWidth={value === 0 ? 2 : 1} />
          </React.Fragment>;
        })}
        <Line x1={px(-RANGE)} y1={py(m * -RANGE + b)} x2={px(RANGE)} y2={py(m * RANGE + b)} stroke={tutor.color} strokeWidth={4} />
        {points.map(([x, y], index) => <Circle key={index} cx={px(x)} cy={py(y)} r={8} fill={C.amber} stroke={C.white} strokeWidth={2} />)}
        <SvgText x={130} y={250} fill={C.ink2} fontSize={14} fontWeight="bold" textAnchor="middle">{equation}</SvgText>
      </Svg>
      <BandStepperNative
        testID="band-adjuster-function-slope"
        label={t("slopeLabel")}
        value={m}
        min={-LIMIT}
        max={LIMIT}
        step={1}
        valueText={`m = ${m}`}
        onChange={updateM}
        decrementLabel={t("a11ySlopeDown")}
        incrementLabel={t("a11ySlopeUp")}
        color={tutor.color}
      />
      <BandNumberInput testID="band-function-slope-input" label={t("slopeLabel")} value={mText} signed onChangeText={(text) => {
        setMText(text);
        const value = safeNumber(text);
        if (value !== null) setM(clampNumber(value, -LIMIT, LIMIT));
      }} />
      <BandStepperNative
        testID="band-adjuster-function-intercept"
        label={t("interceptLabel")}
        value={b}
        min={-LIMIT}
        max={LIMIT}
        step={1}
        valueText={`b = ${b}`}
        onChange={updateB}
        decrementLabel={t("a11yInterceptDown")}
        incrementLabel={t("a11yInterceptUp")}
        color={tutor.color}
      />
      <BandNumberInput testID="band-function-intercept-input" label={t("interceptLabel")} value={bText} signed onChangeText={(text) => {
        setBText(text);
        const value = safeNumber(text);
        if (value !== null) setB(clampNumber(value, -LIMIT, LIMIT));
      }} />
      <BandActionButton
        testID="band-check"
        label={t("check")}
        tutor={tutor}
        disabled={locked || !valid}
        onPress={() => void check({ values: { m, b } } as SceneResponse, scene.oops ?? t("missLine"))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: "stretch", backgroundColor: C.card, borderColor: C.border, borderRadius: RADIUS.lg, borderWidth: 1, gap: 12, maxWidth: "100%", padding: 16 },
});
