import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouteIntent } from "../navigation/useRouteIntent";                 // ← existing hook (see ParentBrainProfile.tsx)
import { ErrorState, Loading, PermissionDenied, SyncPendingBadge } from "../components/StateKit";
import { useSession } from "../lib/session";                                    // ← { grantVersion, learners }
import { useAcknowledgeOutbox } from "../lib/outbox";                           // ← queue used by ParentBrainProfile
import { F, R, T, TARGET, TONE } from "../components/learning-profile/theme-bridge";
import { s } from "../components/learning-profile/strings";
import { useFamilyLearningProfile } from "../components/learning-profile/useFamilyLearningProfile";
import { SubjectPlacementCardRN, type AcademicCardModel, type Precision } from "../components/learning-profile/SubjectPlacementCardRN";
import { CommunicationProfileCardRN, DiscoveryBundleProgressRN, ProfileRevisionBannerRN, SELProfileCardRN } from "../components/learning-profile/ProfileCardsRN";
import type { CoverageState } from "../components/learning-profile/Chips";

/**
 * Native Learning Profile (boards 1e–1g). Deep link: aivo://learners/{learnerId}/learning-profile.
 * The view model below is the same pure logic as apps/web/src/lib/family/learning-profile-model.v2.ts —
 * Session D should import it from a shared package (packages/…) rather than duplicating; kept inline here
 * only so the slice is self-contained.
 */
type Placement = Record<string, unknown> & { subjectKey?: string; calibration?: string; estimate?: { uncertainty?: number; independentCount: number; supportedCount: number }; calibrationArtifact?: { artifactId: string; scope: "test_only" | "production"; approvedAt?: string }; evidence?: { stale?: boolean; assessedAtLabel?: string }; supportedEvidence?: { condition: string }; howUsed?: string };
type View = { profileVersion: number; exactEnrolledGrade?: string | number; targetCurriculumGrade?: string | number; academicPlacements: Placement[]; discovery?: { status: "not_started" | "in_progress" | "paused" | "complete"; pausedAfterSection?: number; resumable: boolean; areas: Array<{ key: string; state: CoverageState; detail?: string }> } | null; communicationProfile?: { dimensions: Array<{ key: string; level: string }>; accessMode: string } | null; selProfile?: { strengths: string[]; skills: Array<{ key: string; description: string | null; conflict?: unknown }>; } | null; guardianReviewStatus?: string; newerPendingRevision?: { profileVersion: number } | null };

const ORDER = ["math", "ela", "speech", "sel"] as const;
function precisionFor(p: Placement | null): Precision {
  if (!p) return { kind: "none" };
  const u = p.estimate?.uncertainty; const a = p.calibrationArtifact; const exact = p.exactGradeEquivalent;
  const artifactOk = !!a?.artifactId && (a.scope === "test_only" || !!a.approvedAt);
  if (p.calibration === "point" && typeof exact === "number" && Number.isFinite(exact) && typeof u === "number" && Number.isFinite(u) && artifactOk) return { kind: "point", value: exact, uncertainty: u, testOnly: a!.scope === "test_only" };
  const band = p.bandLabel; if (typeof band === "string" && band.trim()) return { kind: "band", label: band.trim() };
  return { kind: "none" };
}
const str = (v: unknown, p: Precision): string | null => (typeof v === "string" && v.trim() ? v : typeof v === "number" && p.kind === "point" ? v.toFixed(1) : null);
const find = (v: View, key: string) => v.academicPlacements.find((p) => p.subjectKey === key) ?? null;
const coverage = (v: View, key: string): CoverageState => (v.discovery?.areas.find((a) => a.key === key)?.state ?? "not_started");

function academicModel(v: View, key: "math" | "ela"): AcademicCardModel {
  const p = find(v, key); const pr = precisionFor(p);
  return {
    areaKey: key, coverage: coverage(v, key), coverageLabel: v.discovery?.areas.find((a) => a.key === key)?.detail, stale: p?.evidence?.stale === true, precision: pr,
    supported: p ? str(p.currentSupportedLevel, pr) : null, supportedCondition: p?.supportedEvidence?.condition ?? null, start: p ? str(p.currentInstructionalLevel, { kind: "none" }) : null,
    evidenceLine: p?.estimate ? s("card.evidence", { independent: p.estimate.independentCount, supported: p.estimate.supportedCount, date: p.evidence?.assessedAtLabel ?? "" }) : null,
    howUsed: p?.howUsed ?? null,
    subdomains: key === "ela" ? (["reading", "writing"] as const).map((k) => { const sp = find(v, k); const spr = precisionFor(sp); return { key: k, precision: spr, note: sp?.estimate ? `${sp.estimate.independentCount} items` : null }; }) : undefined,
  };
}

export default function LearningProfileScreen() {
  const intent = useRouteIntent("learning-profile");             // { learnerId, revisionId? }
  const session = useSession();
  const learnerId = intent?.learnerId && session.learners.some((l) => l.id === intent.learnerId) ? intent.learnerId : null;
  const learner = session.learners.find((l) => l.id === learnerId);
  const state = useFamilyLearningProfile(learnerId, session.grantVersion);
  const outbox = useAcknowledgeOutbox();

  if (state.status === "loading") return <Loading label={s("title")} />;
  if (state.status === "wrongLearner") return <PermissionDenied title={s("state.wrongLearnerTitle")} body={s("state.wrongLearnerBody")} cta={s("state.wrongLearnerCta")} onCta={() => intent?.goHome?.()} />;
  if (state.status === "revoked") return <PermissionDenied title={s("state.revokedTitle", { name: learner?.firstName ?? "" })} body={s("state.revokedBody")} cta={s("state.revokedCta")} />;
  if (state.status === "error") return <ErrorState title={s("state.errorTitle")} body={s("state.errorBody")} retryLabel={s("state.retry")} onRetry={state.retry} />;
  if (state.status === "empty") return <ErrorState title={s("state.emptyTitle")} body={s("state.emptyBody", { name: learner?.firstName ?? "" })} />;

  const v = state.view as View;
  const name = learner?.firstName ?? "";
  const rows = ORDER.map((key) => ({ key, state: coverage(v, key), label: v.discovery?.areas.find((a) => a.key === key)?.detail }));
  const queued = outbox.pendingFor?.(learnerId!, v.profileVersion);

  return (
    <ScrollView contentContainerStyle={st.page} accessibilityLabel={s("title")}>
      <Text style={st.h1}>{s("title")}</Text>
      {state.fromCache ? <ProfileRevisionBannerRN kind="offline" version={v.profileVersion} syncedAt={state.syncedAtLabel} /> : null}
      {v.newerPendingRevision ? <ProfileRevisionBannerRN kind="newerPending" version={v.newerPendingRevision.profileVersion} /> : null}
      <Text style={st.meta}>{s("header.enrolled", { grade: String(v.exactEnrolledGrade ?? "—") })} · {s("header.target", { grade: String(v.targetCurriculumGrade ?? "—") })}</Text>

      <DiscoveryBundleProgressRN rows={rows} status={v.discovery?.status ?? "not_started"} pausedAfter={v.discovery?.pausedAfterSection} resumable={!!v.discovery?.resumable} online={!state.fromCache} onResume={() => intent?.openDiscovery?.(learnerId!)} />
      <SubjectPlacementCardRN model={academicModel(v, "math")} />
      <SubjectPlacementCardRN model={academicModel(v, "ela")} initiallyExpanded />
      <CommunicationProfileCardRN coverage={coverage(v, "speech")} model={{ assessed: !!v.communicationProfile, learnerName: name, accessMode: v.communicationProfile?.accessMode ?? "", dims: (v.communicationProfile?.dimensions ?? []).map((d) => ({ label: d.key, value: d.level })) }} />
      <SELProfileCardRN coverage={coverage(v, "sel")} model={{ strengths: v.selProfile?.strengths ?? [], skills: (v.selProfile?.skills ?? []).map((k) => ({ label: k.key, value: k.description, conflict: !!k.conflict })), sourcesLine: null }} />

      <View style={st.actions}>
        <Pressable accessibilityRole="button" style={st.primary} onPress={() => outbox.enqueue({ learnerId: learnerId!, profileVersion: v.profileVersion, decision: "approved" })}>
          <Text style={st.primaryText}>{s("ack.approve", { version: v.profileVersion })}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={st.secondary} onPress={() => intent?.openRequestChanges?.(learnerId!, v.profileVersion)}>
          <Text style={st.secondaryText}>{s("ack.requestChanges")}</Text>
        </Pressable>
        {queued ? <SyncPendingBadge label={s("ack.queued", { version: v.profileVersion })} /> : null}
        <Text style={st.footnote}>{s("ack.note")}</Text>
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  page: { padding: 14, paddingBottom: 40, gap: 12, backgroundColor: T.bg },
  h1: { fontFamily: F.bold, fontSize: 19, color: T.ink },
  meta: { fontFamily: F.body, fontSize: 12, color: T.muted },
  actions: { gap: 8 },
  primary: { minHeight: TARGET, alignItems: "center", justifyContent: "center", borderRadius: R.pill, backgroundColor: T.primary },
  primaryText: { fontFamily: F.bold, fontSize: 14, color: "#FFFFFF" },
  secondary: { minHeight: TARGET, alignItems: "center", justifyContent: "center", borderRadius: R.pill, borderWidth: 1, borderColor: T.border, backgroundColor: T.card },
  secondaryText: { fontFamily: F.bold, fontSize: 14, color: T.ink },
  footnote: { fontFamily: F.body, fontSize: 11.5, lineHeight: 17, color: T.muted, textAlign: "center" },
  offlineTone: { color: TONE.offline.fg },
});
