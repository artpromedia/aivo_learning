import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { GradientButton } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";
import type { BaselineReadiness, BaselineReadinessEntry } from "@/lib/api";
import {
  ASSESSMENT_STATUSES,
  bannerStateFor,
  blockingOrgSource,
  syncDisplayFor,
  unmetRequiredCount,
} from "@/lib/readiness/model";
import {
  READINESS_BANNER_KEYS,
  orgLabelKeyFor,
  requirementChipMetaFor,
} from "@mobile/lib/readinessDisplay";

/**
 * Native halves of the web readiness components (design doc 05; ADR 0014):
 * RequirementChip, EvidenceStateBadge and the 5-state ReadinessBanner. Same
 * rule as the web: everything renders from the CANONICAL readiness projection
 * and its enums via the SHARED view-model — these components never compute
 * their own readiness and never override canStart/canFinalize. All copy comes
 * from the parent.readiness catalog the web renders, so the two surfaces can
 * never disagree about what a state is called.
 */

const KNOWN_STATUSES = new Set<string>(ASSESSMENT_STATUSES);

const dateLabel = (iso: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(iso));

/** 🔒 system | ★ parent | 🏛 org requirement chip, with the due-date second line. */
export function RequirementChip({
  entry,
  required,
}: {
  entry: Pick<BaselineReadinessEntry, "source" | "dueAt" | "completionStatus">;
  required: boolean;
}) {
  const t = useTranslations("parent.readiness");
  const meta = requirementChipMetaFor(entry, required);
  const label = meta.orgLabelKey ? t(meta.labelKey, { org: t(meta.orgLabelKey) }) : t(meta.labelKey);
  const waived = entry.completionStatus === "waived";
  const tone = waived
    ? { borderColor: C.border, backgroundColor: C.slateSurface, color: C.muted }
    : !required
      ? { borderColor: C.border, backgroundColor: C.slateSurface, color: C.ink2 }
      : meta.glyph === "★"
        ? { borderColor: C.primaryBorderSoft, backgroundColor: C.primaryWash2, color: C.primaryDeep }
        : meta.glyph === "🏛"
          ? { borderColor: C.dangerBorderSoft, backgroundColor: C.dangerWash, color: C.dangerInk }
          : { borderColor: C.slateBorder, backgroundColor: C.slateSurface, color: C.slateInk2 };
  return (
    <View style={{ alignItems: "flex-start", gap: 2 }}>
      <View style={[s.chip, { borderColor: tone.borderColor, backgroundColor: tone.backgroundColor }]}>
        <Text style={s.chipGlyph} accessibilityElementsHidden importantForAccessibility="no">{meta.glyph}</Text>
        <Text style={[s.chipLabel, { color: tone.color }]}>{label}</Text>
      </View>
      {meta.showDue && entry.dueAt ? (
        <Text style={s.due}>{t("gates.dueBy", { date: dateLabel(entry.dueAt) })}</Text>
      ) : null}
    </View>
  );
}

/**
 * Canonical evidence state line (doc 04 truth ladder): 'Confirmed — counted ✓'
 * vs 'Submitted — syncing' vs the member-status enum label. Enums only; an
 * unknown server status renders raw rather than guessed.
 */
export function EvidenceStateBadge({ entry }: { entry: BaselineReadinessEntry }) {
  const t = useTranslations("parent.readiness");
  const sync = syncDisplayFor(entry);
  if (sync === "confirmed") {
    return <Text style={[s.evidence, { color: C.successInkGreen }]}>✓ {t("evidence.confirmedCounted")}</Text>;
  }
  if (sync === "syncing") {
    return (
      <View style={{ gap: 1 }}>
        <Text style={[s.evidence, { color: C.warnInk }]}>{t("evidence.submittedSyncing")}</Text>
        <Text style={s.evidenceNote}>{t("evidence.submittedSyncingNote")}</Text>
      </View>
    );
  }
  if (sync === "sync_failed") {
    return <Text style={[s.evidence, { color: C.warnInkStrong }]}>{t("evidence.syncFailed")}</Text>;
  }
  const label = KNOWN_STATUSES.has(entry.assessmentStatus)
    ? t(`memberStatus.${entry.assessmentStatus}`)
    : entry.assessmentStatus;
  return <Text style={[s.evidence, { color: C.muted }]}>{label}</Text>;
}

const BANNER_TONE: Record<string, { bg: string; border: string; ink: string }> = {
  ready: { bg: C.successWash, border: C.successBorder, ink: C.successInkDeep },
  ready_optional_pending: { bg: C.tealWash, border: C.successBorderTint, ink: C.successInkDeep },
  waiting_for_required_inputs: { bg: C.warnWashAmber, border: C.warnBorderTan, ink: C.warnInkDeep },
  needs_parent_decision: { bg: C.warnWashPeach, border: C.warnBorderPeach, ink: C.warnInkStrong },
  blocked_by_policy: { bg: C.dangerWash, border: C.dangerBorderSoft, ink: C.dangerInkDeep },
};

const BANNER_GLYPH: Record<string, string> = {
  ready: "✅",
  ready_optional_pending: "✨",
  waiting_for_required_inputs: "⏳",
  needs_parent_decision: "🤝",
  blocked_by_policy: "🏛",
};

/**
 * The 5-state banner (board 1a/1d): canonical status, upgraded to
 * blocked_by_policy when an unmet REQUIRED entry is org-sourced (the shared
 * resolver decides — parents can't clear those rows, so the banner must not
 * pretend a parent action exists). The Ready CTA renders only when the server
 * says canStart.
 */
export function ReadinessBanner({
  readiness,
  learnerName,
  onStartBaseline,
  testID,
}: {
  readiness: BaselineReadiness;
  learnerName: string;
  onStartBaseline?: () => void;
  testID?: string;
}) {
  const t = useTranslations("parent.readiness");
  const state = bannerStateFor(readiness);
  const keys = READINESS_BANNER_KEYS[state];
  const tone = BANNER_TONE[state];
  const org = blockingOrgSource(readiness);
  const orgLabel = t(orgLabelKeyFor(org ?? "district"));
  const params = { learner: learnerName, n: unmetRequiredCount(readiness), org: orgLabel };
  const showStart =
    (state === "ready" || state === "ready_optional_pending") && readiness.canStart && Boolean(onStartBaseline);
  return (
    <View
      accessibilityRole="summary"
      style={[s.banner, { backgroundColor: tone.bg, borderColor: tone.border }]}
    >
      <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
        <Text style={s.bannerGlyph} accessibilityElementsHidden importantForAccessibility="no">
          {BANNER_GLYPH[state]}
        </Text>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.bannerTitle, { color: tone.ink }]}>{t(keys.titleKey, params)}</Text>
          <Text style={[s.bannerBody, { color: tone.ink }]}>{t(keys.bodyKey, params)}</Text>
        </View>
      </View>
      {showStart ? (
        <View style={{ marginTop: 12 }}>
          <GradientButton testID={testID} label={t("banner.readyCta")} onPress={onStartBaseline} />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  chipGlyph: { fontSize: 11 },
  chipLabel: { fontFamily: FONT.adultExtraBold, fontSize: 11.5, fontWeight: "800" },
  due: { fontSize: 11, fontWeight: "700", color: C.muted },
  evidence: { fontFamily: FONT.adultExtraBold, fontSize: 12, fontWeight: "800" },
  evidenceNote: { fontSize: 11, fontWeight: "600", color: C.muted },
  banner: { borderWidth: 1, borderRadius: RADIUS.lg, padding: 16 },
  bannerGlyph: { fontSize: 22, marginTop: 1 },
  bannerTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 17 },
  bannerBody: { fontSize: 13, lineHeight: 19, marginTop: 3, opacity: 0.92, fontFamily: FONT.adultRegular },
});
