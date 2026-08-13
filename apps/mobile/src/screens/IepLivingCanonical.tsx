import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { Card, Pill } from "@mobile/components/ui";
import { EmptyState, OfflineBanner, StaleChip } from "@mobile/components/StateKit";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import type { CanonicalLearnerOverview, GoalProgressSnapshotWire } from "@mobile/lib/api/iepCanonical";
import { VERSION_BANNER_META, GOAL_PROGRESS_META, visualText } from "@mobile/lib/iepCanonicalTokens";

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
export function IepLivingCanonical({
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
  const { detail, setScreen } = useApp();
  const learnerName = detail?.kind === "learner" ? detail.title : null;

  const rendered = overview.renderedVersion;
  const successor = rendered
    ? overview.versions.find((v) => v.amendmentOfVersionId === rendered.id)?.versionNumber ?? null
    : null;
  const staleMinutes = offline && dataAsOfMs ? Math.max(0, Math.round((Date.now() - dataAsOfMs) / 60000)) : null;

  return (
    <View>
      <Pressable onPress={() => setScreen("iep")} accessibilityRole="button" accessibilityLabel={t("back")} style={s.backRow}>
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.slateMuted} /></View>
        <Text style={s.backText}>{t("back")}</Text>
      </Pressable>

      <Text style={s.title} numberOfLines={1}>{learnerName ? `${learnerName} · IEP` : "IEP overview"}</Text>
      <Text style={s.eyebrow}>Canonical record</Text>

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
          <Text style={s.neutralBannerText}>No version has been created for this plan yet.</Text>
        </View>
      )}

      <Text style={s.sectionHead}>Goals</Text>
      {rendered && rendered.goals.length > 0 ? (
        <View style={{ gap: 10, marginBottom: 16 }}>
          {rendered.goals.map((g) => <GoalRow key={g.id} statement={g.statement} domain={g.domain} progress={g.progress} />)}
        </View>
      ) : (
        <EmptyState title="No goals recorded" body="Goals for this version will appear here once they're authored." />
      )}

      <Text style={s.sectionHead}>Services</Text>
      {rendered && rendered.servicePrescriptions.length > 0 ? (
        <Card style={{ marginBottom: 16 }}>
          <View style={s.tableHeadRow}>
            <Text style={[s.tableHeadCell, { flex: 1.4 }]}>Service</Text>
            <Text style={[s.tableHeadCell, { flex: 1 }]}>Frequency</Text>
            <Text style={[s.tableHeadCell, { flex: 1.6 }]}>Delivery ledger</Text>
          </View>
          {rendered.servicePrescriptions.map((sp) => (
            <View key={sp.id} style={s.tableRow}>
              <View style={{ flex: 1.4, minWidth: 0 }}>
                <Text style={s.itemTitle} numberOfLines={2}>{sp.serviceType}</Text>
                <Text style={s.mutedNote}>{sp.sessionMinutes} min/session</Text>
              </View>
              <Text style={[s.bodyText, { flex: 1 }]}>{sp.frequency.count}× / {sp.frequency.period}</Text>
              <Text style={[s.mutedNote, { flex: 1.6 }]}>delivery ledger unavailable — not exposed to this overview yet</Text>
            </View>
          ))}
        </Card>
      ) : (
        <EmptyState title="No services prescribed" body="Prescribed services for this version will appear here." />
      )}

      <View style={s.infoCard}>
        <Icon name="notes" size={16} color={C.blue} />
        <Text style={s.infoText}>Editing this plan — goals, services, present levels — happens on a desktop or laptop at aivolearning.com. This screen is read-only.</Text>
      </View>
    </View>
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
  const meta = VERSION_BANNER_META[state] ?? VERSION_BANNER_META.historical;
  const isDraft = state === "draft";
  const isHistorical = state === "historical" || state === "superseded" || state === "voided";
  return (
    <View style={[s.versionBanner, { backgroundColor: meta.bg, borderColor: meta.text }, isDraft && s.versionBannerDashed]} accessibilityRole="text">
      <Text style={[s.versionBannerLabel, { color: meta.text }]}>{visualText(meta)} — Version {versionNumber}</Text>
      {isDraft ? (
        <Text style={[s.versionBannerNote, { color: meta.text }]}>
          Draft amendment — the changes shown here are proposed and are not yet part of the legal record.
        </Text>
      ) : null}
      {isHistorical ? (
        <Text style={[s.versionBannerNote, { color: meta.text }]}>
          {successorVersionNumber != null ? `Superseded by Version ${successorVersionNumber}.` : "Superseded — successor version is unavailable in this view."}
        </Text>
      ) : null}
    </View>
  );
}

function GoalRow({ statement, domain, progress }: { statement: string; domain: string; progress: GoalProgressSnapshotWire | null }) {
  const meta = progress ? (GOAL_PROGRESS_META[progress.status] ?? GOAL_PROGRESS_META.insufficient_data) : GOAL_PROGRESS_META.insufficient_data;
  const insufficient = !progress || progress.status === "insufficient_data";
  return (
    <Card>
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
            Not enough observations yet to compute a trend for this goal. No status is inferred from a partial record — this is a data gap, not a score of zero.
            {progress?.sufficiency ? ` ${progress.sufficiency}` : ""}
          </Text>
        </View>
      ) : (
        <View style={{ marginTop: 10, gap: 4 }}>
          <KvRow k="Independent" v={progress?.currentLevel.independent ? `${progress.currentLevel.independent.value} as of ${progress.currentLevel.independent.asOf}` : "no independent observations yet"} />
          <KvRow k="Supported" v={progress?.currentLevel.supported ? `${progress.currentLevel.supported.value} as of ${progress.currentLevel.supported.asOf}` : "no supported observations yet"} />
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
  backText: { fontWeight: "800", fontSize: 12.5, color: C.slateMuted },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 20, color: C.ink },
  eyebrow: { fontSize: 11, fontWeight: "800", color: C.muted, textTransform: "uppercase", letterSpacing: 0.5, marginTop: 2, marginBottom: 12 },
  eyebrowSmall: { fontSize: 10.5, fontWeight: "800", color: C.muted, textTransform: "uppercase", letterSpacing: 0.4 },
  neutralBanner: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 16 },
  neutralBannerText: { fontSize: 13, fontWeight: "700", color: C.muted },
  versionBanner: { borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 16 },
  versionBannerDashed: { borderStyle: "dashed" },
  versionBannerLabel: { fontSize: 13, fontWeight: "800" },
  versionBannerNote: { fontSize: 12.5, fontWeight: "700", marginTop: 4, lineHeight: 18 },
  sectionHead: { fontWeight: "800", fontSize: 14, color: C.ink, marginBottom: 8 },
  rowBetween: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  goalStatement: { fontSize: 14, fontWeight: "700", color: C.ink, marginTop: 2 },
  insufficientNote: { marginTop: 10, borderWidth: 1, borderStyle: "dashed", borderColor: C.warnBorder, backgroundColor: C.warnWashCream, borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 10 },
  insufficientText: { fontSize: 12.5, fontWeight: "600", lineHeight: 18 },
  mutedNote: { fontSize: 12, color: C.muted, lineHeight: 17 },
  bodyText: { fontSize: 13, color: C.ink2, fontWeight: "600" },
  itemTitle: { fontWeight: "800", fontSize: 13.5, color: C.ink },
  kvRow: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  kvKey: { fontSize: 12, color: C.muted, fontWeight: "700" },
  kvVal: { fontSize: 12, color: C.ink, fontWeight: "700", flexShrink: 1, textAlign: "right" },
  tableHeadRow: { flexDirection: "row", gap: 8, paddingBottom: 8, marginBottom: 6, borderBottomWidth: 1, borderBottomColor: C.divider },
  tableHeadCell: { fontSize: 10.5, fontWeight: "800", color: C.muted, textTransform: "uppercase", letterSpacing: 0.3 },
  tableRow: { flexDirection: "row", gap: 8, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.divider },
  infoCard: { flexDirection: "row", alignItems: "flex-start", gap: 10, backgroundColor: C.infoWash, borderWidth: 1, borderColor: C.infoWashStrong, borderRadius: RADIUS.lg, padding: 14, marginTop: 4 },
  infoText: { flex: 1, color: C.infoInkDeep, fontSize: 12.5, lineHeight: 18, fontWeight: "600" },
});
