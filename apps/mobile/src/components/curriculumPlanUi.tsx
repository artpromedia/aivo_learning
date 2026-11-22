import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";

/**
 * Shared primitives for the parent "this week" cards (handoff 5d) and the
 * weekly-plan recovery section (5e). Tokens only — no raw colours; every
 * status is a dot plus text, and every control is at least 48dp.
 */
export type ChipTone = "success" | "primary" | "warn" | "neutral";

const TONE: Record<ChipTone, { bg: string; ink: string; dot: string }> = {
  success: { bg: C.successWash, ink: C.successInkDeep, dot: C.successAccent },
  primary: { bg: C.primaryWash, ink: C.primary, dot: C.primary },
  warn: { bg: C.warnWash, ink: C.warnInk, dot: C.warnAccent },
  neutral: { bg: C.slateSurface, ink: C.slateInk2, dot: C.slateMuted },
};

export function StatusChip({ tone, label, testID }: { tone: ChipTone; label: string; testID?: string }) {
  const st = TONE[tone];
  return (
    <View style={[p.chip, { backgroundColor: st.bg }]} accessibilityRole="text" testID={testID}>
      <View style={[p.chipDot, { backgroundColor: st.dot }]} />
      <Text style={[p.chipText, { color: st.ink }]}>{label}</Text>
    </View>
  );
}

export function PlanButton({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  busy = false,
  accessibilityLabel,
  testID,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "text" | "danger";
  disabled?: boolean;
  busy?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const blocked = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: blocked, busy }}
      disabled={blocked}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        p.btn,
        variant === "primary" && p.btnPrimary,
        variant === "secondary" && p.btnSecondary,
        variant === "danger" && p.btnDanger,
        variant === "text" && p.btnText,
        pressed && p.pressed,
        blocked && p.disabled,
      ]}
    >
      <Text
        style={[
          p.btnLabel,
          variant === "primary" || variant === "danger" ? p.btnLabelOnFill : null,
          variant === "secondary" ? p.btnLabelSecondary : null,
          variant === "text" ? p.btnLabelText : null,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Warn / success notice. `blocking` announces as an alert; otherwise polite. */
export function PlanNotice({
  text,
  warn = false,
  blocking = false,
  testID,
}: {
  text: string;
  warn?: boolean;
  blocking?: boolean;
  testID?: string;
}) {
  return (
    <View
      style={[p.notice, warn && p.noticeWarn]}
      accessibilityLiveRegion={blocking ? "assertive" : "polite"}
      accessibilityRole={blocking ? "alert" : undefined}
      testID={testID}
    >
      <Text style={[p.noticeText, warn && p.noticeWarnText]}>{text}</Text>
    </View>
  );
}

/** `YYYY-MM-DD` (or an ISO timestamp) → a short local-calendar label. A
 *  date-only value is read as a calendar day, never shifted by timezone. */
export function shortDate(locale: string, value: string | null | undefined): string | null {
  if (!value) return null;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = dateOnly
    ? new Date(Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      ...(dateOnly ? { timeZone: "UTC" } : {}),
    }).format(date);
  } catch {
    return dateOnly ? value : date.toDateString();
  }
}

/** A real calendar day in `YYYY-MM-DD`, or null. */
export function parseDay(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d
    ? value.trim()
    : null;
}

/** Today on the device calendar, `YYYY-MM-DD`. */
export function todayDay(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const p = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
    alignSelf: "flex-start",
    flexShrink: 1,
  },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { fontFamily: FONT.adultExtraBold, fontSize: 12, flexShrink: 1 },
  btn: {
    minHeight: TARGET.min,
    minWidth: TARGET.min,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  btnPrimary: { backgroundColor: C.primary },
  btnSecondary: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card },
  btnDanger: { backgroundColor: C.dangerInk },
  btnText: { paddingHorizontal: SPACE.xs, alignItems: "flex-start" },
  btnLabel: { fontFamily: FONT.adultExtraBold, fontSize: 14, textAlign: "center" },
  btnLabelOnFill: { color: C.white },
  btnLabelSecondary: { color: C.ink2 },
  btnLabelText: { color: C.primary },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.55 },
  notice: {
    backgroundColor: C.successWash,
    borderWidth: 1,
    borderColor: C.successBorder,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm,
  },
  noticeWarn: { backgroundColor: C.warnWash, borderColor: C.warnBorderSand },
  noticeText: { color: C.successInkDeep, fontFamily: FONT.adultBold, fontSize: 13, lineHeight: 18 },
  noticeWarnText: { color: C.warnInk },
  kicker: {
    fontSize: 11,
    color: C.muted,
    fontFamily: FONT.adultExtraBold,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: SPACE.xs,
  },
  headRow: { flexDirection: "row", alignItems: "center", gap: SPACE.sm, flexWrap: "wrap" },
  subjName: { fontFamily: FONT.adultExtraBold, fontSize: 15, color: C.ink },
  title: { fontFamily: FONT.adultExtraBold, fontSize: 15, color: C.ink, lineHeight: 21 },
  body: { fontSize: 13, color: C.ink2, fontFamily: FONT.adult, lineHeight: 19, marginTop: SPACE.xs },
  meta: { fontSize: 12, color: C.muted, fontFamily: FONT.adult, lineHeight: 17, marginTop: SPACE.xs },
  unitTitle: { fontSize: 13.5, color: C.ink, fontFamily: FONT.adultBold, marginTop: SPACE.sm },
  objRow: { flexDirection: "row", gap: SPACE.xs, marginTop: 3 },
  objBullet: { fontSize: 12.5, color: C.muted, fontFamily: FONT.adult, lineHeight: 17 },
  objText: { fontSize: 12.5, color: C.ink2, fontFamily: FONT.adult, lineHeight: 17, flex: 1 },
  reason: {
    fontSize: 12.5,
    color: C.ink2,
    fontFamily: FONT.adult,
    lineHeight: 18,
    marginTop: SPACE.sm,
    paddingBottom: SPACE.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.divider,
  },
  warnCard: { borderWidth: 1, borderColor: C.warnBorder, backgroundColor: C.warnWash },
  warnBorderCard: { borderWidth: 1, borderColor: C.warnBorder },
  dashedCard: { borderWidth: 1, borderStyle: "dashed", borderColor: C.border },
  actions: { gap: SPACE.sm, marginTop: SPACE.md },
  textActions: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.lg, rowGap: SPACE.xs },
  fieldLabel: { fontFamily: FONT.adultExtraBold, fontSize: 13, color: C.ink2, marginTop: SPACE.md, marginBottom: SPACE.xs },
  fieldHint: { fontSize: 12, color: C.muted, fontFamily: FONT.adult, marginBottom: SPACE.xs },
  input: {
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACE.md,
    minHeight: TARGET.min,
    fontSize: 14.5,
    color: C.ink,
    fontFamily: FONT.adultBold,
  },
  multiline: { minHeight: 96, paddingTop: SPACE.sm, textAlignVertical: "top" },
  fieldError: { fontSize: 12.5, color: C.dangerInk, fontFamily: FONT.adultBold, marginTop: SPACE.xs },
  option: {
    minHeight: TARGET.min,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    borderRadius: RADIUS.md,
    padding: SPACE.md,
  },
  optionTitle: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.primary },
  subjectChip: {
    minHeight: TARGET.min,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACE.md,
  },
  subjectChipActive: { backgroundColor: C.primary, borderColor: C.primary },
  subjectChipText: { fontFamily: FONT.adultExtraBold, fontSize: 12.5, color: C.ink2 },
  subjectChipTextActive: { color: C.white },
  row: {
    minHeight: TARGET.min,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACE.sm,
  },
});
