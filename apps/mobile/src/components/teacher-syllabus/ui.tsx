/**
 * Shared primitives for the native curriculum workspace (TeacherSyllabus and
 * the review sub-views beside it): the dot + text status chip and the style
 * values the handoff names (banner, quote, small buttons, comparison rows).
 */
import * as React from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Text } from "../ApprovedType";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";

export type Tone = "success" | "teal" | "info" | "warning" | "primary" | "error" | "neutral";

export const TONE_STYLE: Record<Tone, { bg: string; ink: string; dot: string }> = {
  success: { bg: C.successWash, ink: C.successInkDeep, dot: C.successAccent },
  teal: { bg: C.tealWash, ink: C.teal, dot: C.tealDot },
  info: { bg: C.infoWash, ink: C.infoInk, dot: C.infoAccent },
  warning: { bg: C.warnWash, ink: C.warnInk, dot: C.warnAccent },
  primary: { bg: C.primaryWash, ink: C.primary, dot: C.primary },
  error: { bg: C.dangerWash, ink: C.dangerInk, dot: C.dangerAccent },
  neutral: { bg: C.slateSurface, ink: C.slateInk2, dot: C.slateMuted },
};

/** Status is never colour-only: every chip is a dot plus its words. */
export function Chip({ tone, label, testID }: { tone: Tone; label: string; testID?: string }) {
  const st = TONE_STYLE[tone];
  return (
    <View style={[rs.chip, { backgroundColor: st.bg }]} accessibilityRole="text" testID={testID}>
      <View style={[rs.chipDot, { backgroundColor: st.dot }]} />
      <Text style={[rs.chipText, { color: st.ink }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** Anchors, standard codes and revision numbers stay left-to-right in every locale. */
export const MONO = Platform.OS === "ios" ? "Menlo" : "monospace";

export const rs = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: SPACE.xs, borderRadius: RADIUS.chip, paddingHorizontal: SPACE.sm, paddingVertical: 5, alignSelf: "flex-start" },
  chipDot: { width: 6, height: 6, borderRadius: RADIUS.chip },
  chipText: { fontFamily: FONT.adultExtraBold, fontSize: 12, flexShrink: 1 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: SPACE.sm },
  cardHead: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink, marginBottom: SPACE.xs },
  kicker: { fontSize: 12, color: C.muted, fontFamily: FONT.adultExtraBold, letterSpacing: 0.4 },
  body: { fontSize: 14, color: C.ink2, fontFamily: FONT.adult, lineHeight: 19 },
  meta: { fontSize: 12, color: C.muted, marginTop: 6, fontFamily: FONT.adult, lineHeight: 17 },
  mono: { fontFamily: MONO, fontSize: 12, color: C.muted, writingDirection: "ltr" },
  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11 },
  bannerText: { color: C.successInkDeep, fontFamily: FONT.adultBold, fontSize: 14, lineHeight: 18 },
  bannerWarn: { backgroundColor: C.warnWash, borderColor: C.warnBorderSand },
  bannerWarnText: { color: C.warnInk },
  quote: { borderLeftWidth: 3, borderLeftColor: C.primaryBorderLight, backgroundColor: C.slateSurface, borderRadius: RADIUS.sm, paddingHorizontal: SPACE.md, paddingVertical: 9, marginTop: 10 },
  quoteHighlight: { borderLeftColor: C.primary, backgroundColor: C.primaryWash },
  quoteText: { fontSize: 14, color: C.ink2, fontFamily: FONT.adult, lineHeight: 20 },
  actionRow: { flexDirection: "row", gap: 10, marginTop: SPACE.md, flexWrap: "wrap", alignItems: "center" },
  smallBtn: { borderRadius: RADIUS.md, backgroundColor: C.primary, paddingHorizontal: 14, paddingVertical: 9, minHeight: TARGET.min, justifyContent: "center" },
  smallBtnText: { color: C.white, fontFamily: FONT.adultExtraBold, fontSize: 12 },
  smallBtnGhost: { borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, paddingHorizontal: 14, paddingVertical: 9, minHeight: TARGET.min, justifyContent: "center" },
  smallBtnGhostText: { color: C.ink2, fontFamily: FONT.adultExtraBold, fontSize: 12 },
  smallBtnDanger: { backgroundColor: C.dangerInk },
  btnDisabled: { opacity: 0.55 },
  backLink: { minHeight: TARGET.min, justifyContent: "center", alignSelf: "flex-start" },
  backText: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.muted },
  // Conflict comparison list (5b): bordered rows, changed text marked.
  compareList: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, marginTop: SPACE.sm, overflow: "hidden" },
  compareRow: { paddingHorizontal: SPACE.md, paddingVertical: 10, gap: SPACE.xs },
  compareDivider: { borderTopWidth: 1, borderTopColor: C.divider },
  compareTitle: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink },
  compareLine: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.sm },
  compareWho: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.muted, minWidth: 56, paddingTop: 2 },
  compareValue: { flex: 1, minWidth: 0, fontFamily: FONT.adult, fontSize: 14, lineHeight: 19, color: C.ink2, backgroundColor: C.primaryWash, borderRadius: RADIUS.sm, paddingHorizontal: 6, paddingVertical: 2 },
  // Counted row in the web-handoff card (5c).
  countRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm, paddingVertical: SPACE.sm },
  countLabel: { flex: 1, minWidth: 0, fontFamily: FONT.adultBold, fontSize: 14, color: C.ink2 },
  // "See where this came from" row inside a goal box (5a → 5c).
  sourceRow: { minHeight: TARGET.min, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm, marginTop: SPACE.sm, borderTopWidth: 1, borderTopColor: C.divider, paddingTop: SPACE.xs },
  sourceRowText: { flexShrink: 1, fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.primary },
  chevron: { fontFamily: FONT.adultExtraBold, fontSize: 16, color: C.muted },
  hint: { fontSize: 12, color: C.muted, fontFamily: FONT.adultBold, lineHeight: 17, marginTop: SPACE.xs, textAlign: "center" },
});
