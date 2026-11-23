import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import Svg, { Path } from "react-native-svg";
import { C, FONT, RADIUS } from "@mobile/theme";
import { MobileButton } from "@mobile/components/mobile-foundation";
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

/** Lucide glyph paths keyed by the shared board notation; decorative only. */
const LUCIDE: Record<string, string> = {
  "★": "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z",
  "🔒": "M7 11V7a5 5 0 0 1 10 0v4M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z",
  "🏛": "M10 18v-7M14 18v-7M18 18v-7M6 18v-7M3 22h18M11.12 2.198a2 2 0 0 1 1.76.006l7.866 3.847c.476.233.31.949-.22.949H3.474c-.53 0-.695-.716-.22-.949z",
  check: "M20 6 9 17l-5-5",
  circleCheck: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9 12l2 2 4-4",
  sparkles: "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z",
  hourglass: "M5 22h14M5 2h14M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
};

function Glyph({ name, color, size = 14 }: { name: string; color: string; size?: number }) {
  const d = LUCIDE[name];
  if (!d) return null;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path d={d} stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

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
        <Glyph name={meta.glyph} color={tone.color} size={12} />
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
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Glyph name="check" color={C.successInkGreen} />
        <Text style={[s.evidence, { color: C.successInkGreen }]}>{t("evidence.confirmedCounted")}</Text>
      </View>
    );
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
  ready: "circleCheck",
  ready_optional_pending: "sparkles",
  waiting_for_required_inputs: "hourglass",
  needs_parent_decision: "users",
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
        <View style={s.bannerGlyph}>
          <Glyph name={BANNER_GLYPH[state]} color={tone.ink} size={20} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.bannerTitle, { color: tone.ink }]}>{t(keys.titleKey, params)}</Text>
          <Text style={[s.bannerBody, { color: tone.ink }]}>{t(keys.bodyKey, params)}</Text>
        </View>
      </View>
      {showStart ? (
        <View style={{ marginTop: 12 }}>
          <MobileButton testID={testID} label={t("banner.readyCta")} onPress={() => onStartBaseline?.()} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Guardian-consent blocker (FD-1): shown when the canonical projection carries
 * `required_guardian_consent`, with one action that opens the consent step.
 */
export function GuardianConsentCard({
  learnerName,
  onGiveConsent,
}: {
  learnerName: string;
  onGiveConsent: () => void;
}) {
  const t = useTranslations("parent.readiness.consent");
  return (
    <View style={[s.banner, { backgroundColor: C.card, borderColor: C.warmCardBorder }]} testID="readiness-guardian-consent">
      <Text accessibilityRole="header" style={[s.bannerTitle, { color: C.warmInk }]}>{t("title")}</Text>
      <Text style={[s.bannerBody, { color: C.warmInk }]}>{t("body", { learner: learnerName })}</Text>
      <View style={{ marginTop: 12 }}>
        <MobileButton label={t("cta")} onPress={onGiveConsent} testID="readiness-guardian-consent-cta" />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: RADIUS.chip,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  chipLabel: { fontFamily: FONT.adultExtraBold, fontSize: 12 },
  due: { fontSize: 12, fontFamily: FONT.adultBold, color: C.muted },
  evidence: { fontFamily: FONT.adultExtraBold, fontSize: 12 },
  evidenceNote: { fontSize: 12, fontFamily: FONT.adult, color: C.muted },
  banner: { borderWidth: 1, borderRadius: RADIUS.panel, padding: 18 },
  bannerGlyph: { marginTop: 2 },
  bannerTitle: { fontFamily: FONT.heading, fontSize: 18, lineHeight: 24 },
  bannerBody: { fontSize: 14, lineHeight: 21, marginTop: 4, fontFamily: FONT.adultRegular },
});
