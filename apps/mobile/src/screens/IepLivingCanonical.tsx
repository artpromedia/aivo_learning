import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { Card, Pill } from "@mobile/components/ui";
import { EmptyState, OfflineBanner, StaleChip } from "@mobile/components/StateKit";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import type { CanonicalLearnerOverview, GoalProgressSnapshotWire } from "@mobile/lib/api/iepCanonical";
import { VERSION_BANNER_META, GOAL_PROGRESS_META, visualText } from "@mobile/lib/iepCanonicalTokens";
import { CanonicalIepRoute } from "@mobile/components/mobile-foundation/CanonicalIepRoute";
import { MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { LessonPracticeCard } from "@mobile/components/iep/LessonPracticeCard";

type CanonicalProps = {
  overview: CanonicalLearnerOverview;
  offline?: boolean;
  dataAsOfMs?: number;
  reload: () => void;
};

export function IepLivingCanonical(props: CanonicalProps | Record<string, never> = {}) {
  return props.overview ? <IepLivingCanonicalContent {...props as CanonicalProps} /> : (
    <CanonicalIepRoute audience="learner" render={(data) => <IepLivingCanonicalContent {...data} overview={data.overview as CanonicalLearnerOverview} />} />
  );
}

/**
 * Native canonical-plane read model for the staff (teacher/therapist) Living
 * IEP screen — design_handoff_iep_agent parity row "Version banner + draft
 * distinction ✓ banner is never collapsed away" and "Goal progress chart +
 * table ✓ table is the mobile default". Mirrors
 * apps/web/src/components/iep-canonical/LearnerOverviewCanonical.tsx's
 * content exactly (same wire types, same worded vocabulary) in RN layout.
 *
 * Read-only by design (matches the web component it ports — authoring a
 * canonical version happens on the desktop-class builder, out of scope
 * here): no edit affordance is ever rendered, online or offline, so there is
 * nothing to disable in the offline case beyond showing the honest banner.
 */
function IepLivingCanonicalContent({
  overview,
  offline = false,
  dataAsOfMs,
  reload,
}: {
  overview: CanonicalLearnerOverview;
  /** True when `overview` is the last-cached snapshot, not a fresh server read. */
  offline?: boolean;
  /** Cache time (ms epoch) — required and only meaningful when `offline`. */
  dataAsOfMs?: number;
  reload: () => void;
}) {
  const t = useTranslations("iep");
  const tc = useTranslations("iep.livingCanonical");
  const { detail, setScreen } = useApp();
  const learnerName = detail?.kind === "learner" ? detail.title : null;

  const rendered = overview.renderedVersion;
  const successor = rendered
    ? overview.versions.find((v) => v.amendmentOfVersionId === rendered.id)?.versionNumber ?? null
    : null;
  const staleMinutes = offline && dataAsOfMs ? Math.max(0, Math.round((Date.now() - dataAsOfMs) / 60000)) : null;

  return (
    <MobileThemeProvider tone="learner">
    <View testID="iep-living-canonical-root">
      <Pressable onPress={() => setScreen("iep")} accessibilityRole="button" accessibilityLabel={t("back")} style={s.backRow}>
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.slateMuted} /></View>
        <Text style={s.backText}>{t("back")}</Text>
      </Pressable>

      <Text style={s.title} numberOfLines={1}>{learnerName ? tc("titleWithName", { name: learnerName }) : tc("titleFallback")}</Text>
      <Text style={s.eyebrow}>{tc("eyebrow")}</Text>

      {offline ? (
        <View style={{ gap: 8, marginBottom: 12 }}>
          <OfflineBanner />
          {staleMinutes != null ? <StaleChip minutes={staleMinutes} onRefresh={reload} /> : null}
        </View>
      ) : null}

      {rendered ? (
        <VersionBanner
          state={rendered.state}
          versionNumber={rendered.versionNumber}
          successorVersionNumber={successor}
        />
      ) : (
        <View style={s.neutralBanner} accessibilityRole="text">
          <Text style={s.neutralBannerText}>{tc("noVersion")}</Text>
        </View>
      )}

      <Text style={s.sectionHead}>{tc("goalsHeading")}</Text>
      {rendered && rendered.goals.length > 0 ? (
        <View style={{ gap: 10, marginBottom: 16 }}>
          {rendered.goals.map((g) => (
            <View key={g.id} style={s.goalGroup}>
              <GoalRow id={g.id} statement={g.statement} domain={g.domain} progress={g.progress} />
              {!offline ? <LessonPracticeCard goalId={g.id} /> : null}
            </View>
          ))}
        </View>
      ) : (
        <EmptyState title={tc("noGoalsTitle")} body={tc("noGoalsBody")} />
      )}

      <Text style={s.sectionHead}>{tc("servicesHeading")}</Text>
      {rendered && rendered.servicePrescriptions.length > 0 ? (
        <Card style={{ marginBottom: 16 }}>
          <View style={s.tableHeadRow}>
            <Text style={[s.tableHeadCell, { flex: 1.4 }]}>{tc("columnService")}</Text>
            <Text style={[s.tableHeadCell, { flex: 1 }]}>{tc("columnFrequency")}</Text>
            <Text style={[s.tableHeadCell, { flex: 1.6 }]}>{tc("columnDeliveryLedger")}</Text>
          </View>
          {rendered.servicePrescriptions.map((sp) => (
            <View key={sp.id} style={s.tableRow}>
              <View style={{ flex: 1.4, minWidth: 0 }}>
                <Text style={s.itemTitle} numberOfLines={2}>{sp.serviceType}</Text>
                <Text style={s.mutedNote}>{tc("minPerSession", { minutes: sp.sessionMinutes })}</Text>
              </View>
              <Text style={[s.bodyText, { flex: 1 }]}>{tc("frequencyValue", { count: sp.frequency.count, period: sp.frequency.period })}</Text>
              <Text style={[s.mutedNote, { flex: 1.6 }]}>{tc("deliveryLedgerUnavailable")}</Text>
            </View>
          ))}
        </Card>
      ) : (
        <EmptyState title={tc("noServicesTitle")} body={tc("noServicesBody")} />
      )}

      <View style={s.infoCard}>
        <Icon name="notes" size={16} color={C.blue} />
        <Text style={s.infoText}>{tc("editingNote")}</Text>
      </View>
    </View>
    </MobileThemeProvider>
  );
}

function VersionBanner({
  state,
  versionNumber,
  successorVersionNumber,
}: {
  state: string;
  versionNumber: number;
  successorVersionNumber: number | null;
}) {
  const tc = useTranslations("iep.livingCanonical");
  const meta = VERSION_BANNER_META[state] ?? VERSION_BANNER_META.historical;
  const isDraft = state === "draft";
  const isHistorical = state === "historical" || state === "superseded" || state === "voided";
  return (
    <View style={[s.versionBanner, { backgroundColor: meta.bg, borderColor: meta.text }, isDraft && s.versionBannerDashed]} accessibilityRole="text">
      <Text style={[s.versionBannerLabel, { color: meta.text }]}>{tc("versionBannerLabel", { status: visualText(meta), number: versionNumber })}</Text>
      {isDraft ? (
        <Text style={[s.versionBannerNote, { color: meta.text }]}>{tc("draftNote")}</Text>
      ) : null}
      {isHistorical ? (
        <Text style={[s.versionBannerNote, { color: meta.text }]}>
          {successorVersionNumber != null ? tc("supersededByVersion", { number: successorVersionNumber }) : tc("supersededUnavailable")}
        </Text>
      ) : null}
    </View>
  );
}

function GoalRow({ id, statement, domain, progress }: { id: string; statement: string; domain: string; progress: GoalProgressSnapshotWire | null }) {
  const tc = useTranslations("iep.livingCanonical");
  const meta = progress ? (GOAL_PROGRESS_META[progress.status] ?? GOAL_PROGRESS_META.insufficient_data) : GOAL_PROGRESS_META.insufficient_data;
  const insufficient = !progress || progress.status === "insufficient_data";
  return (
    <Card testID={`goal-measured-progress-${id}`}>
      <View style={s.rowBetween}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.eyebrowSmall}>{domain}</Text>
          <Text style={s.goalStatement}>{statement}</Text>
        </View>
        <Pill label={visualText(meta)} color={meta.text} bg={meta.bg} />
      </View>
      {insufficient ? (
        <View style={s.insufficientNote}>
          <Text style={[s.insufficientText, { color: GOAL_PROGRESS_META.insufficient_data.text }]}>
            {tc("insufficientObservations")}
            {progress?.sufficiency ? ` ${progress.sufficiency}` : ""}
          </Text>
        </View>
      ) : (
        <View style={{ marginTop: 10, gap: 4 }}>
          <KvRow k={tc("independentLabel")} v={progress?.currentLevel.independent ? tc("independentValue", { value: progress.currentLevel.independent.value, date: progress.currentLevel.independent.asOf }) : tc("independentNone")} />
          <KvRow k={tc("supportedLabel")} v={progress?.currentLevel.supported ? tc("supportedValue", { value: progress.currentLevel.supported.value, date: progress.currentLevel.supported.asOf }) : tc("supportedNone")} />
          {progress?.sufficiency ? <Text style={s.mutedNote}>{progress.sufficiency}</Text> : null}
        </View>
      )}
    </Card>
  );
}

function KvRow({ k, v }: { k: string; v: string }) {
  return (
    <View style={s.kvRow}>
      <Text style={s.kvKey}>{k}</Text>
      <Text style={s.kvVal} numberOfLines={2}>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  backRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 10, alignSelf: "flex-start" },
  backText: { fontFamily: FONT.adultBold, fontSize: 16, color: C.slateMuted },
  title: { fontFamily: FONT.heading, fontSize: 22, color: C.ink },
  eyebrow: { fontFamily: FONT.adultBold, fontSize: 14, color: C.muted, letterSpacing: 0.5, marginTop: 2, marginBottom: 12 },
  eyebrowSmall: { fontFamily: FONT.adultBold, fontSize: 14, color: C.muted, letterSpacing: 0.4 },
  neutralBanner: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 16 },
  neutralBannerText: { fontFamily: FONT.adultBold, fontSize: 16, color: C.muted },
  versionBanner: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 16 },
  versionBannerDashed: { borderStyle: "dashed" },
  versionBannerLabel: { fontFamily: FONT.adultBold, fontSize: 16 },
  versionBannerNote: { fontFamily: FONT.adult, fontSize: 16, marginTop: 4, lineHeight: 24 },
  sectionHead: { fontFamily: FONT.heading, fontSize: 18, color: C.ink, marginBottom: 8 },
  goalGroup: { gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  goalStatement: { fontFamily: FONT.adultBold, fontSize: 16, color: C.ink, marginTop: 2 },
  insufficientNote: { marginTop: 10, borderWidth: 1, borderStyle: "dashed", borderColor: C.warnBorder, backgroundColor: C.warnWashCream, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
  insufficientText: { fontFamily: FONT.adult, fontSize: 16, lineHeight: 24 },
  mutedNote: { fontFamily: FONT.adultRegular, fontSize: 16, color: C.muted, lineHeight: 24 },
  bodyText: { fontFamily: FONT.adult, fontSize: 16, color: C.ink2 },
  itemTitle: { fontFamily: FONT.adultBold, fontSize: 16, color: C.ink },
  kvRow: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  kvKey: { fontFamily: FONT.adultBold, fontSize: 14, color: C.muted },
  kvVal: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink, flexShrink: 1, textAlign: "right" },
  tableHeadRow: { flexDirection: "row", gap: 8, paddingBottom: 8, marginBottom: 6, borderBottomWidth: 1, borderBottomColor: C.divider },
  tableHeadCell: { fontFamily: FONT.adultBold, fontSize: 14, color: C.muted, letterSpacing: 0.3 },
  tableRow: { flexDirection: "row", gap: 8, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.divider },
  infoCard: { flexDirection: "row", alignItems: "flex-start", gap: 10, backgroundColor: C.infoWash, borderWidth: 1, borderColor: C.infoWashStrong, borderRadius: 8, padding: 14, marginTop: 4 },
  infoText: { flex: 1, fontFamily: FONT.adult, color: C.infoInkDeep, fontSize: 16, lineHeight: 24 },
});
