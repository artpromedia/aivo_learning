import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../ApprovedType";
import Svg, { Line, Rect, Text as SvgText } from "react-native-svg";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import { BandActionButton, BandStatusNative, BandStepperNative, useBandStatus, type BandRendererNativeProps } from "./bandNativeUi";
import { C, FONT, RADIUS } from "@mobile/theme";

export function BalanceAlgebraNative({ scene, tutor, awaitingNext, ladder, t, sound }: BandRendererNativeProps) {
  const activity = scene.bandActivity?.kind === "balance" ? scene.bandActivity : null;
  const startLeft = activity?.leftUnits ?? 3;
  const startRight = activity?.rightUnits ?? 7;
  const [removed, setRemoved] = React.useState(0);
  const { message, setStatus, check, checking } = useBandStatus(scene, ladder, t);
  const left = startLeft - removed;
  const right = startRight - removed;
  const locked = ladder.resolved || ladder.pending || awaitingNext || checking;
  const removeStep = (value: number) => {
    const next = Math.max(0, Math.min(startLeft, value));
    if (next === removed) return;
    setRemoved(next);
    const remainingLeft = startLeft - next;
    const remainingRight = startRight - next;
    setStatus(remainingLeft === 0 ? t("xAlone", { value: remainingRight }) : t("balanceReads", { left: remainingLeft, right: remainingRight }));
    sound.cue("snap");
  };

  return (
    <View style={styles.card}>
      <BandStatusNative>{message}</BandStatusNative>
      <Svg width="100%" height={180} viewBox="0 0 320 180" accessibilityLabel={t("balanceReads", { left, right })}>
        <Line x1={160} y1={42} x2={160} y2={148} stroke={C.ink2} strokeWidth={8} />
        <Line x1={60} y1={84} x2={260} y2={84} stroke={C.ink2} strokeWidth={8} />
        <Line x1={86} y1={85} x2={75} y2={126} stroke={C.muted} strokeWidth={3} />
        <Line x1={234} y1={85} x2={245} y2={126} stroke={C.muted} strokeWidth={3} />
        <Line x1={45} y1={127} x2={105} y2={127} stroke={C.muted} strokeWidth={5} />
        <Line x1={215} y1={127} x2={275} y2={127} stroke={C.muted} strokeWidth={5} />
        <SvgText x={160} y={35} fill={C.primary} fontSize={24} fontWeight="bold" textAnchor="middle">x</SvgText>
        {Array.from({ length: left }, (_, index) => <Rect key={`l${index}`} x={54 + (index % 4) * 22} y={102 - Math.floor(index / 4) * 22} width={18} height={18} rx={4} fill={tutor.color} />)}
        {Array.from({ length: right }, (_, index) => <Rect key={`r${index}`} x={216 + (index % 4) * 22} y={102 - Math.floor(index / 4) * 22} width={18} height={18} rx={4} fill={C.amber} />)}
      </Svg>
      <Text style={styles.equation}>{t("balanceReads", { left, right })}</Text>
      <BandStepperNative
        testID="band-adjuster-balance"
        label={t("a11yRemoveOne")}
        value={removed}
        min={0}
        max={startLeft}
        step={1}
        valueText={t("balanceReads", { left, right })}
        onChange={removeStep}
        decrementLabel={t("a11yRemoveStep", { n: Math.max(0, removed - 1), dir: t("dirDown") })}
        incrementLabel={t("a11yRemoveStep", { n: removed + 1, dir: t("dirUp") })}
        color={tutor.color}
      />
      <BandActionButton
        testID="band-check"
        label={t("confirmX", { value: right })}
        tutor={tutor}
        disabled={locked || left !== 0}
        onPress={() => void check({ values: { x: right } } as SceneResponse, scene.oops ?? t("notYet"))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: "stretch", backgroundColor: C.card, borderColor: C.border, borderRadius: RADIUS.lg, borderWidth: 1, gap: 12, maxWidth: "100%", padding: 16 },
  equation: { color: C.ink, fontFamily: FONT.heading, fontSize: 16, fontWeight: "800", lineHeight: 22, textAlign: "center" },
});
