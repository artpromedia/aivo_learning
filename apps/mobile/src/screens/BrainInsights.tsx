import * as React from "react";
import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type {
  MainBrainFinding,
  MasteryEvidenceRow,
} from "@/lib/api/main-brain";
import {
  listAdaptationExplainability,
  type AdaptationExplainabilityEvent,
} from "@/lib/api/adaptive-learning";
import { getAdaptationExplanation, type AdaptationExplanation } from "@/lib/api/explanations";
import { useApp, useLearnerApiId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { Loading, ErrorState, EmptyState } from "@mobile/components/StateKit";
import { Card, Tag } from "@mobile/components/ui";
import { navIntent } from "@mobile/routeParity";
import { ObjectivePinSection } from "@mobile/components/objectivePins";
import { RepresentationExplanationPanel } from "@mobile/components/RepresentationExplanationPanel";
import {
  confidenceLabelKey,
  freshnessLabelKey,
  latestExplainabilitySessionId,
} from "@mobile/lib/brainProfileControl";

/**
 * Main Brain insights for one learner (design handoff MB-11 — the mobile
 * twin of the web FindingsFeed + SkillEvidenceTable). Renders the SAME
 * server-projected wires the web panels read: BD-01 findings (the server
 * projects ONE audience-appropriate explanation per relationship — nothing
 * is re-derived here) and BD-02 immutable mastery evidence. Honest states
 * only: no findings ≠ "no concerns"; a metric the shell didn't capture
 * renders as a dash, never zero; provenance (model + policy versions) is
 * always visible.
 *
 * Latest adaptation receipt (design AIVO-TR-005, adult register — the mobile
 * twin of the web AdaptationReceipt): the most recent session that recorded a
 * decision renders the shared AdaptationExplanation contract — the adult
 * explanation with closed-library reason codes, text-label confidence,
 * evidence freshness, uncertainty when recorded, and the pins to the exact
 * persisted revisions. Parents get the "this doesn't look right" pathway into the
 * governed correction flow (a review request, never a direct edit).
 */

const SEVERITY_TONE: Record<MainBrainFinding["severity"], "ok" | "warn" | "info"> = {
  info: "info",
  notice: "info",
  warning: "warn",
  critical: "warn",
};

/** fresh <24h / aging <7d / stale ≥7d — same thresholds as the web kit. */
function freshnessOf(newestIso: string | null): "fresh" | "aging" | "stale" | null {
  if (!newestIso) return null;
  const ageH = (Date.now() - new Date(newestIso).getTime()) / 3_600_000;
  if (!Number.isFinite(ageH)) return null;
  if (ageH < 24) return "fresh";
  if (ageH < 24 * 7) return "aging";
  return "stale";
}

function confidenceTier(c: number): "confHigh" | "confModerate" | "confEarly" {
  if (c >= 0.8) return "confHigh";
  if (c >= 0.55) return "confModerate";
  return "confEarly";
}

/** "—" for values the lesson shell did not capture — never a fabricated zero. */
function dash(v: number | string | null | undefined): string {
  return v === null || v === undefined || v === "" ? "—" : String(v);
}

function FindingRow({ finding }: { finding: MainBrainFinding }) {
  const t = useTranslations("mobile.pages.brainInsights");
  const typeLabels = useTranslations("brain.findings.types");
  const period =
    finding.windowStart && finding.windowEnd
      ? `${finding.windowStart.slice(0, 10)} → ${finding.windowEnd.slice(0, 10)}`
      : null;
  return (
    <View style={st.finding}>
      <View style={st.findingHead}>
        <Tag label={typeLabels(finding.findingType)} tone={SEVERITY_TONE[finding.severity]} />
        <Text style={st.subject}>{finding.subjectKey}</Text>
      </View>
      <Text style={st.explanation}>{finding.explanation}</Text>
      <View style={st.metaRow}>
        {period ? <Text style={st.meta}>{t("period", { period })}</Text> : null}
        <Text style={st.meta}>{t(confidenceTier(finding.confidence))}</Text>
        {finding.status === "resolved" && finding.resolvedReason ? (
          <Text style={st.meta}>{t("resolved", { reason: finding.resolvedReason })}</Text>
        ) : null}
      </View>
      <Text style={st.provenance}>
        {t("provenance", { model: finding.modelVersion, policy: finding.policyVersion })}
      </Text>
    </View>
  );
}

function EvidenceRow({ row }: { row: MasteryEvidenceRow }) {
  const t = useTranslations("mobile.pages.brainInsights");
  return (
    <View style={st.evidence}>
      <View style={st.evidenceHead}>
        <Text style={st.skill} numberOfLines={1}>
          {row.skillId}
        </Text>
        {row.isBridgeSkill ? <Tag label={t("bridge")} tone="info" /> : null}
        <Tag label={row.outcome.replace(/_/g, " ")} />
      </View>
      <View style={st.evidenceGrid}>
        <Text style={st.cell}>{t("correctOf", { correct: row.correct, attempted: row.attempted })}</Text>
        <Text style={st.cell}>{t("supportRung", { level: row.supportLevel })}</Text>
        <Text style={st.cell}>{t("hints", { hints: dash(row.hintsUsed) })}</Text>
        <Text style={st.cell}>{t("input", { mode: dash(row.inputMode) })}</Text>
        <Text style={st.cell}>
          {row.profileVersion === null ? "—" : `v${row.profileVersion}`}
        </Text>
      </View>
    </View>
  );
}

/**
 * The latest session's adaptation receipt (AIVO-TR-005 adult register).
 * Renders the decision when present and reports representation availability.
 */
function AdaptationReceiptCard({ learnerId }: { learnerId: string }) {
  const events = useData<AdaptationExplainabilityEvent[]>(
    () => listAdaptationExplainability(learnerId),
    [learnerId],
    [],
  );
  const latestSessionId =
    events.status === "success" ? latestExplainabilitySessionId(events.data ?? []) : null;

  const [receiptState, setReceiptState] = React.useState<{ key: string; receipt: AdaptationExplanation | null } | null>(null);
  const receiptKey = JSON.stringify([learnerId, latestSessionId]);
  React.useEffect(() => {
    let alive = true;
    if (learnerId && latestSessionId) {
      void getAdaptationExplanation(learnerId, latestSessionId).then((r) => {
        if (!alive) return;
        setReceiptState({ key: receiptKey, receipt: r.status === "success" ? r.data ?? null : null });
      }).catch(() => { if (alive) setReceiptState({ key: receiptKey, receipt: null }); });
    }
    return () => {
      alive = false;
    };
  }, [learnerId, latestSessionId, receiptKey]);

  if (!latestSessionId || receiptState?.key !== receiptKey) return null;
  return <><AdaptationReceipt learnerId={learnerId} receipt={receiptState.receipt} /><RepresentationExplanationPanel value={receiptState.receipt?.representations ?? null} /></>;
}

function AdaptationReceipt({ learnerId, receipt }: { learnerId: string; receipt: AdaptationExplanation | null }) {
  const tr = useTranslations("parent.adaptationExplainability");
  const { role, navigate } = useApp();
  if (!receipt) return null;
  const confidenceKey = confidenceLabelKey(receipt.confidence);
  const freshnessKey = freshnessLabelKey(receipt.freshness);

  // "This doesn't look right" routes into the governed correction flow — the
  // parent-only Virtual Brain Control Center (a review request, never an edit).
  const openBrainProfile = () =>
    navigate("brain-profile", {
      detail: { kind: "learner", id: learnerId, title: "" },
      intent: navIntent({
        canonicalPath: `/parent/learners/${learnerId}/brain-profile`,
        role: "parent",
        screen: "brain-profile",
        params: { learnerId },
        parentDestination: "brain",
      }),
    });

  return (
    <Card style={st.section}>
      <Text style={st.sectionTitle}>{tr("receiptTitle")}</Text>
      <Text style={st.receiptBody}>{receipt.adultExplanation}</Text>
      <View style={st.receiptChips}>
        {receipt.reasonCodes.map((code) => (
          <View key={code} style={st.reasonChip}>
            <Text style={st.reasonChipText}>{code}</Text>
          </View>
        ))}
        {confidenceKey ? <Tag label={tr(confidenceKey)} tone="info" /> : null}
        {freshnessKey ? (
          <Tag label={tr(freshnessKey)} tone={receipt.freshness === "fresh" ? "ok" : "warn"} />
        ) : null}
      </View>
      {receipt.uncertainty ? <Text style={st.receiptUncertainty}>{receipt.uncertainty}</Text> : null}
      <Text style={st.receiptPins}>
        {tr("receiptPins", {
          profile: receipt.profileRevision ?? tr("receiptPinUnknown"),
          model: receipt.modelVersion ?? tr("receiptPinUnknown"),
          target: receipt.curriculumTarget ?? tr("receiptPinUnknown"),
        })}
      </Text>
      {role === "parent" ? (
        <Pressable onPress={openBrainProfile} accessibilityRole="button" style={st.dispute}>
          <Text style={st.disputeText}>{tr("receiptDispute")}</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

export function BrainInsights({ tablet, embedded }: { tablet?: boolean; embedded?: boolean }) {
  void tablet;
  const t = useTranslations("mobile.pages.brainInsights");
  const { detail, role } = useApp();
  const learnerApiId = useLearnerApiId();
  const learnerId = detail?.kind === "learner" ? detail.id : (learnerApiId ?? "");
  const learnerName = detail?.kind === "learner" ? detail.title : null;

  const [includeResolved, setIncludeResolved] = React.useState(false);
  const findings = useData<MainBrainFinding[]>(
    () => api.listFindings(learnerId, includeResolved ? "all" : "open"),
    [learnerId, includeResolved],
    [],
  );
  const evidence = useData<MasteryEvidenceRow[]>(
    () => api.listMasteryEvidence(learnerId, { limit: 30 }),
    [learnerId],
    [],
  );

  if (!learnerId) {
    return <EmptyState title={t("pickTitle")} body={t("pickBody")} />;
  }
  if (findings.status === "loading" || evidence.status === "loading") return <Loading />;
  if (findings.status === "error") return <ErrorState onRetry={findings.reload} />;

  // useResult's data is optional until a success lands; default to an empty
  // list so an absent read renders the designed honest state, never a crash.
  const findingRows = findings.data ?? [];
  const rows = evidence.status === "success" ? (evidence.data ?? []) : [];
  const freshness = freshnessOf(rows[0]?.createdAt ?? null);
  const body = (
    <View style={st.stack}>
      {!embedded ? (
        <View style={st.header}>
          <Text style={st.title}>{learnerName ? t("titleFor", { name: learnerName }) : t("title")}</Text>
          <Text style={st.subtitle}>{t("subtitle")}</Text>
        </View>
      ) : null}

      <Card style={st.section}>
        <View style={st.sectionHead}>
          <Text style={st.sectionTitle}>{t("findingsTitle")}</Text>
          {freshness ? <Tag label={t(`freshness_${freshness}`)} tone={freshness === "fresh" ? "ok" : "warn"} /> : null}
        </View>
        {findingRows.length === 0 ? (
          // Honest state: absence of findings is absence of EVIDENCE for a
          // finding, never a "no concerns" claim (design handoff F1 kit).
          <View style={st.honest}>
            <Text style={st.honestTitle}>{t("noFindingsTitle")}</Text>
            <Text style={st.honestBody}>{t("noFindingsBody")}</Text>
          </View>
        ) : (
          findingRows.map((f) => <FindingRow key={f.id} finding={f} />)
        )}
        <Pressable
          onPress={() => setIncludeResolved((v) => !v)}
          accessibilityRole="button"
          style={st.toggle}
        >
          <Text style={st.toggleText}>
            {includeResolved ? t("hideResolved") : t("showResolved")}
          </Text>
        </Pressable>
      </Card>

      <Card style={st.section}>
        <Text style={st.sectionTitle}>{t("evidenceTitle")}</Text>
        {rows.length === 0 ? (
          <View style={st.honest}>
            <Text style={st.honestTitle}>{t("noEvidenceTitle")}</Text>
            <Text style={st.honestBody}>{t("noEvidenceBody")}</Text>
          </View>
        ) : (
          rows.map((r) => <EvidenceRow key={r.id} row={r} />)
        )}
      </Card>

      {/* Admin 3 teacher objective pins — the web adaptive page's same
          ObjectivePinSection; server enforces curriculum.pin authority. */}
      {role === "teacher" ? <ObjectivePinSection learnerId={learnerId} /> : null}

      {/* Latest adaptation receipt and representation report. */}
      <AdaptationReceiptCard learnerId={learnerId} />
    </View>
  );

  if (embedded) return body;
  return <ScrollView contentContainerStyle={st.scroll}>{body}</ScrollView>;
}

const st = StyleSheet.create({
  scroll: { padding: 14, paddingBottom: 40 },
  stack: { gap: 12 },
  header: { gap: 2 },
  title: { fontFamily: FONT.adultBold, fontSize: 19, color: C.ink },
  subtitle: { fontFamily: FONT.adult, fontSize: 12.5, color: C.muted },
  section: { padding: 14, gap: 10 },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { fontFamily: FONT.adultBold, fontSize: 13, color: C.muted, textTransform: "uppercase", letterSpacing: 0.4 },
  finding: { gap: 5, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.slateBorder, paddingTop: 10 },
  findingHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  subject: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted, textTransform: "capitalize" },
  explanation: { fontFamily: FONT.adult, fontSize: 14, color: C.ink, lineHeight: 20 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  meta: { fontFamily: FONT.adult, fontSize: 11.5, color: C.muted },
  provenance: { fontFamily: FONT.adult, fontSize: 10.5, color: C.muted, opacity: 0.8 },
  honest: { backgroundColor: C.slateSurface, borderRadius: RADIUS.lg, padding: 12, gap: 3 },
  honestTitle: { fontFamily: FONT.adultBold, fontSize: 13.5, color: C.ink },
  honestBody: { fontFamily: FONT.adult, fontSize: 12.5, color: C.muted, lineHeight: 18 },
  toggle: { alignSelf: "flex-start", paddingVertical: 6 },
  toggleText: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.primaryDeep },
  evidence: { gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.slateBorder, paddingTop: 10 },
  evidenceHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  skill: { flex: 1, fontFamily: FONT.adultBold, fontSize: 13, color: C.ink },
  evidenceGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cell: { fontFamily: FONT.adult, fontSize: 11.5, color: C.muted },
  receiptBody: { fontFamily: FONT.adult, fontSize: 14, color: C.ink, lineHeight: 20 },
  receiptChips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  reasonChip: { backgroundColor: C.primaryWash, borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 3 },
  reasonChipText: { fontSize: 10.5, fontWeight: "700", color: C.primaryDeep, fontVariant: ["tabular-nums"] },
  receiptUncertainty: { fontFamily: FONT.adult, fontSize: 12.5, color: C.muted, lineHeight: 18 },
  receiptPins: { fontFamily: FONT.adult, fontSize: 10.5, color: C.muted, opacity: 0.8 },
  dispute: { alignSelf: "flex-start", paddingVertical: 6 },
  disputeText: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.primaryDeep },
});
