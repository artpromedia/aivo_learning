import * as React from "react";
import { useTranslations } from "@mobile/i18n";
import { View, Text, StyleSheet } from "react-native";
import Svg, { Defs, RadialGradient, LinearGradient, Stop, Ellipse, Path, Line, Polygon, Circle } from "react-native-svg";
import { C, FONT } from "@mobile/theme";
import type { ProfileCategory } from "@/lib/brain-clone";

/**
 * BrainCloneVisual (mobile) — AIVO Main Brain (left, complete) synthesizes & personalizes
 * [Name]'s Learning Brain (right), which starts dim and gains its own colors + lit domain
 * regions as evidence transfers (prompt §5, §12 — mobile keeps two labeled brains + directional
 * transfer; never a spinner). react-native-svg has no SMIL, so reveal is expressed by re-rendering
 * with a higher `revealRatio` as stages advance — and under reduced motion it simply renders the end
 * state. The SVG is hidden from the screen reader; meaning is carried by the captions + narration.
 */

const CATEGORY_COLOR: Record<ProfileCategory, string> = {
  strengths: "#F59E0B",
  interests: "#F472B6",
  academic_starting_points: "#3B82F6",
  communication: "#8B5CF6",
  accessibility: "#06B6D4",
  sensory_support: "#14B8A6",
  attention_pacing: "#6366F1",
  motivation: "#EC4899",
  accommodations: "#10B981",
  curriculum_context: "#0EA5E9",
  tutor_strategies: "#A855F7",
};
const ALL_CATEGORIES = Object.keys(CATEGORY_COLOR) as ProfileCategory[];

function hsl(h: number, s: number, l: number): string {
  return `hsl(${((h % 360) + 360) % 360}, ${s}%, ${l}%)`;
}

export function BrainCloneVisual({
  learnerFirstName,
  primaryHue,
  accentHue,
  revealRatio,
  revealedRegions,
}: {
  learnerFirstName: string;
  primaryHue: number;
  accentHue: number;
  revealRatio: number;
  revealedRegions: ProfileCategory[];
}) {
  const t = useTranslations("mobile.components.brainClone");
  const ratio = Math.max(0, Math.min(1, revealRatio));
  const revealed = new Set(revealedRegions);
  const learnerFill = hsl(primaryHue, 70, 90 - ratio * 35);
  const learnerStroke = hsl(primaryHue, 75, 55 - ratio * 10);

  return (
    <View
      accessible
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      accessibilityLabel={t("visualA11y", { name: learnerFirstName })}
    >
      <Svg width="100%" height={150} viewBox="0 0 320 150">
        <Defs>
          <RadialGradient id="bcMaster" cx="50%" cy="45%" r="60%">
            <Stop offset="0%" stopColor="#EDE9FE" />
            <Stop offset="100%" stopColor="#C4B5FD" />
          </RadialGradient>
          <LinearGradient id="bcStream" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0%" stopColor={hsl(primaryHue, 80, 70)} stopOpacity={0.15} />
            <Stop offset="100%" stopColor={hsl(accentHue, 85, 60)} stopOpacity={0.9} />
          </LinearGradient>
        </Defs>

        {/* transfer stream (left → right) */}
        <Line
          x1={132}
          y1={75}
          x2={186}
          y2={75}
          stroke="url(#bcStream)"
          strokeWidth={2 + ratio * 3}
          strokeLinecap="round"
          strokeDasharray={ratio < 0.98 ? "5 7" : "0"}
          opacity={0.5 + ratio * 0.5}
        />
        <Polygon points="188,75 176,69 176,81" fill={hsl(accentHue, 85, 58)} opacity={0.6 + ratio * 0.4} />

        {/* master (AIVO) brain — complete, stable, softly lit */}
        <Ellipse cx={84} cy={75} rx={44} ry={36} fill="url(#bcMaster)" stroke="#A78BFA" strokeWidth={2} />
        <Path d="M84 41 V109 M67 54 Q84 75 67 96 M101 54 Q84 75 101 96" stroke="#8B5CF6" strokeWidth={1.5} fill="none" opacity={0.55} />

        {/* learner brain — dim wireframe → personalized + lit domains */}
        <Ellipse
          cx={236}
          cy={75}
          rx={44}
          ry={36}
          fill={learnerFill}
          fillOpacity={0.25 + ratio * 0.6}
          stroke={learnerStroke}
          strokeWidth={2}
          strokeDasharray={ratio < 0.98 ? "3 5" : "0"}
        />
        <Path
          d="M236 41 V109 M219 54 Q236 75 219 96 M253 54 Q236 75 253 96"
          stroke={learnerStroke}
          strokeWidth={1.5}
          fill="none"
          opacity={0.2 + ratio * 0.6}
        />
        {ALL_CATEGORIES.map((cat, i) => {
          const angle = (i / ALL_CATEGORIES.length) * Math.PI * 2 - Math.PI / 2;
          const x = 236 + Math.cos(angle) * 28;
          const y = 75 + Math.sin(angle) * 22;
          const lit = revealed.has(cat);
          return (
            <Circle key={cat} cx={x} cy={y} r={lit ? 5 : 2.5} fill={lit ? CATEGORY_COLOR[cat] : "#CBD5E1"} opacity={lit ? 0.95 : 0.35} />
          );
        })}
      </Svg>

      {/* labels — meaning is in text, not color (copy law doc 11: never "copies") */}
      <View style={st.labels}>
        <View style={st.labelCol}>
          <Text style={st.labelTitle}>{t("mainBrain")}</Text>
          <Text style={st.labelSub}>{t("mainBrainSub")}</Text>
        </View>
        <Text style={st.arrow}>{t("synthesizes")}</Text>
        <View style={st.labelCol}>
          <Text style={st.labelTitle}>{t("learnerBrain", { name: learnerFirstName })}</Text>
          <Text style={st.labelSub}>{ratio >= 0.98 ? t("personalizedDistinct") : t("becomingPersonalized")}</Text>
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  labels: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginTop: 4, gap: 6 },
  labelCol: { flex: 1, alignItems: "center" },
  labelTitle: { fontFamily: FONT.adultBold, fontWeight: "800", fontSize: 11.5, color: C.slateInk, textAlign: "center" },
  labelSub: { fontSize: 10, color: C.slateMuted, textAlign: "center" },
  arrow: { alignSelf: "center", fontSize: 9, fontWeight: "700", color: C.slateMutedLight, maxWidth: 70, textAlign: "center" },
});

export { CATEGORY_COLOR };
