import * as React from "react";
import { useTranslations } from "@mobile/i18n";
import { View, StyleSheet, Animated, Easing, type LayoutChangeEvent } from "react-native";
import { Text } from "./ApprovedType";
import Svg, { Defs, RadialGradient, LinearGradient, Stop, Path, Circle, Line, G } from "react-native-svg";
import { C, FONT, ART, RADIUS, SPACE, colorWithAlpha } from "@mobile/theme";
import type { ProfileCategory } from "@/lib/brain-clone";

/**
 * BrainCloneVisual (mobile) — the Aivo Main Brain (left, stable and softly lit) synthesizes and
 * personalizes [Name]'s Learning Brain (right), which starts as a dim outline and gains colour,
 * connections and lit evidence regions as each REAL category arrives (docs/brain-clone-experience.md).
 * Motion is RN Animated on the native driver (opacity / translate only): region cross-fades, a slow
 * glow on the main brain and a left→right transfer stream that runs only while `transferring`.
 * Reduced motion renders the same frame with no loops (cross-fades only). The SVG is decorative;
 * meaning lives in the captions and live-region narration rendered by the screen.
 */

const CATEGORY_COLOR: Record<ProfileCategory, string> = {
  strengths: C.amber,
  interests: ART.pink400,
  academic_starting_points: C.infoAccentStrong,
  communication: C.primaryLight,
  accessibility: C.cyanAccent,
  sensory_support: C.tealDot,
  attention_pacing: C.indigo,
  motivation: C.pink,
  accommodations: C.green,
  curriculum_context: C.infoAccentSky,
  tutor_strategies: ART.purple500,
};
const ALL_CATEGORIES = Object.keys(CATEGORY_COLOR) as ProfileCategory[];

const VB_W = 320;
const VB_H = 160;
/** lucide `brain` outline (24×24), scaled into each hemisphere box. */
const BRAIN_PATH =
  "M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18ZM12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18ZM15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4";
const SCALE = 4.4;
const LEFT = { x: 18, y: 22 };
const RIGHT = { x: 196, y: 22 };
const STREAM = { x1: 128, x2: 192, y: 80 };

/** Fixed node positions inside the learner brain (viewBox units), one per evidence category. */
const NODE_POS: Array<[number, number]> = [
  [226, 52], [250, 44], [274, 52], [214, 76], [238, 70], [262, 70], [286, 76], [222, 100], [248, 96], [274, 100], [250, 120],
];
const EDGES: Array<[number, number]> = [
  [0, 1], [1, 2], [0, 4], [1, 4], [1, 5], [2, 5], [3, 4], [4, 5], [5, 6], [3, 7], [4, 8], [5, 8], [6, 9], [7, 8], [8, 9], [8, 10],
];

function hsl(h: number, s: number, l: number): string {
  return `hsl(${((h % 360) + 360) % 360}, ${s}%, ${l}%)`;
}

function useFade(target: number, reducedMotion: boolean, duration = 700) {
  const v = React.useRef(new Animated.Value(target)).current;
  React.useEffect(() => {
    const a = Animated.timing(v, {
      toValue: target,
      duration: reducedMotion ? 250 : duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
  }, [target, reducedMotion, duration, v]);
  return v;
}

function RegionLayer({ index, color, lit, reducedMotion }: { index: number; color: string; lit: boolean; reducedMotion: boolean }) {
  const o = useFade(lit ? 1 : 0, reducedMotion, 900);
  const [x, y] = NODE_POS[index] ?? NODE_POS[0];
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: o }]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${VB_W} ${VB_H}`}>
        <Circle cx={x} cy={y} r={11} fill={color} opacity={0.18} />
        <Circle cx={x} cy={y} r={5.5} fill={color} />
      </Svg>
    </Animated.View>
  );
}

function TransferParticles({ width, running, color }: { width: number; running: boolean; color: string }) {
  const progress = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (!running) {
      progress.stopAnimation();
      progress.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(progress, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [running, progress]);
  if (!running || width <= 0) return null;
  const k = width / VB_W;
  const span = (STREAM.x2 - STREAM.x1) * k;
  const size = 7;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {[0, 1 / 3, 2 / 3].map((offset) => {
        const phase = Animated.modulo(Animated.add(progress, offset), 1);
        return (
          <Animated.View
            key={offset}
            style={{
              position: "absolute",
              left: STREAM.x1 * k - size / 2,
              top: STREAM.y * k * (VB_W / VB_W) - size / 2,
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: color,
              opacity: phase.interpolate({ inputRange: [0, 0.15, 0.85, 1], outputRange: [0, 0.9, 0.9, 0] }),
              transform: [{ translateX: phase.interpolate({ inputRange: [0, 1], outputRange: [0, span] }) }],
            }}
          />
        );
      })}
    </View>
  );
}

export function BrainCloneVisual({
  learnerFirstName,
  primaryHue,
  accentHue,
  revealRatio,
  revealedRegions,
  transferring = false,
  reducedMotion = false,
}: {
  learnerFirstName: string;
  primaryHue: number;
  accentHue: number;
  revealRatio: number;
  revealedRegions: ProfileCategory[];
  /** True only while a transfer is genuinely under way (live in-flight, or an unpaused replay). */
  transferring?: boolean;
  reducedMotion?: boolean;
}) {
  const t = useTranslations("mobile.components.brainClone");
  const ratio = Math.max(0, Math.min(1, revealRatio));
  const revealed = new Set(revealedRegions);
  const [width, setWidth] = React.useState(0);
  const learnerColour = hsl(primaryHue, 62, 46);
  const learnerSoft = hsl(primaryHue, 70, 86);
  const colourLayer = useFade(ratio, reducedMotion, 900);

  const glow = React.useRef(new Animated.Value(0.85)).current;
  React.useEffect(() => {
    if (reducedMotion) {
      glow.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0.85, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reducedMotion, glow]);

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const litIdx = ALL_CATEGORIES.map((c, i) => (revealed.has(c) ? i : -1)).filter((i) => i >= 0);
  const litSet = new Set(litIdx);
  const brainT = (o: { x: number; y: number }) => `translate(${o.x} ${o.y}) scale(${SCALE})`;

  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="brain-clone-visual"
    >
      <View style={st.stage} onLayout={onLayout}>
        {/* Base frame: stable main brain + dim learner outline + stream rail. */}
        <Svg width="100%" height="100%" viewBox={`0 0 ${VB_W} ${VB_H}`}>
          <Defs>
            <RadialGradient id="bcMainGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={C.amber} stopOpacity={0.32} />
              <Stop offset="100%" stopColor={C.amber} stopOpacity={0} />
            </RadialGradient>
            <LinearGradient id="bcRail" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0%" stopColor={C.actionBg} stopOpacity={0.5} />
              <Stop offset="100%" stopColor={learnerColour} stopOpacity={0.5} />
            </LinearGradient>
          </Defs>
          <Circle cx={71} cy={80} r={62} fill="url(#bcMainGlow)" />
          <G transform={brainT(LEFT)}>
            <Path d={BRAIN_PATH} fill={colorWithAlpha(C.amber, 0.14)} stroke={C.actionBg} strokeWidth={1.75 / SCALE * 1.6} strokeLinecap="round" strokeLinejoin="round" />
          </G>
          <Line x1={STREAM.x1} y1={STREAM.y} x2={STREAM.x2} y2={STREAM.y} stroke="url(#bcRail)" strokeWidth={2} strokeDasharray="3 5" strokeLinecap="round" />
          <Path d={`M${STREAM.x2 - 2} ${STREAM.y} l-8 -5 v10 z`} fill={learnerColour} opacity={0.7} />
          <G transform={brainT(RIGHT)}>
            <Path d={BRAIN_PATH} fill="none" stroke={C.strokeMuted} strokeWidth={1.4 / SCALE * 1.6} strokeDasharray="0.6 0.5" strokeLinecap="round" strokeLinejoin="round" />
          </G>
          {NODE_POS.map(([x, y], i) => (
            <Circle key={i} cx={x} cy={y} r={2.4} fill={C.strokeMuted} opacity={0.45} />
          ))}
        </Svg>

        {/* Main-brain soft light (slow, < 1 Hz). */}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: glow }]}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${VB_W} ${VB_H}`}>
            <G transform={brainT(LEFT)}>
              <Path d={BRAIN_PATH} fill="none" stroke={C.amber} strokeOpacity={0.55} strokeWidth={3 / SCALE * 1.6} strokeLinecap="round" strokeLinejoin="round" />
            </G>
          </Svg>
        </Animated.View>

        {/* Learner colour: cross-fades in with each revealed stage. */}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: colourLayer }]}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${VB_W} ${VB_H}`}>
            <G transform={brainT(RIGHT)}>
              <Path d={BRAIN_PATH} fill={learnerSoft} fillOpacity={0.55} stroke={learnerColour} strokeWidth={1.75 / SCALE * 1.6} strokeLinecap="round" strokeLinejoin="round" />
            </G>
            {EDGES.filter(([a, b]) => litSet.has(a) && litSet.has(b)).map(([a, b]) => (
              <Line key={`${a}-${b}`} x1={NODE_POS[a][0]} y1={NODE_POS[a][1]} x2={NODE_POS[b][0]} y2={NODE_POS[b][1]} stroke={learnerColour} strokeOpacity={0.55} strokeWidth={1.4} />
            ))}
          </Svg>
        </Animated.View>

        {ALL_CATEGORIES.map((cat, i) => (
          <RegionLayer key={cat} index={i} color={CATEGORY_COLOR[cat]} lit={revealed.has(cat)} reducedMotion={reducedMotion} />
        ))}

        <TransferParticles width={width} running={transferring && !reducedMotion} color={hsl(accentHue, 70, 45)} />
      </View>

      {/* Labels — meaning is in text, not colour (copy law: never "copies"). */}
      <View style={st.labels}>
        <View style={st.labelCol}>
          <Text style={st.labelTitle}>{t("mainBrain")}</Text>
          <Text style={st.labelSub}>{t("mainBrainSub")}</Text>
        </View>
        <View style={st.labelCol}>
          <Text style={st.labelTitle}>{t("learnerBrain", { name: learnerFirstName })}</Text>
          <Text style={st.labelSub}>{ratio >= 0.98 ? t("personalizedDistinct") : t("becomingPersonalized")}</Text>
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  stage: { width: "100%", aspectRatio: VB_W / VB_H, borderRadius: RADIUS.panel, backgroundColor: C.warmSoftBg, overflow: "hidden" },
  labels: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginTop: SPACE.sm, gap: SPACE.sm },
  labelCol: { flex: 1, alignItems: "center" },
  labelTitle: { fontFamily: FONT.heading, fontSize: 14, color: C.slateInk, textAlign: "center" },
  labelSub: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.slateInk2, textAlign: "center" },
});

export { CATEGORY_COLOR };
