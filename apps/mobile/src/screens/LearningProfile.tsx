/**
 * LearningProfile — the native twin of the guardian family learning-profile
 * (assessment-svc family-view, WS5; four-area Discovery D01 1e/1f).
 *
 * It renders the SAME server projection the web view does, through the SAME
 * shared wire + model (@/lib/api/family-learning-profile,
 * @/lib/family/learning-profile-model): four areas in fixed order, a band as a
 * range (never exactGradeEquivalent), a point only under a valid artifact,
 * Speech/SEL as the typed "not yet" state until a governed producer exists.
 *
 * Native-specific honesty:
 *   - a deep link to a learner outside the guardian's roster shows the
 *     wrong-learner state and fetches NOTHING (no silent learner swap);
 *   - a 401/403 clears this learner's offline copy and shows the revoked state;
 *   - offline, the last-synced projection is shown read-only with its sync
 *     time, and acknowledge is QUEUED (pinned to the revision) — never sent as
 *     done, and a superseded/seat-denied replay dead-letters, never a silent
 *     success.
 */
import * as React from "react";
import { View, Text, Pressable, ScrollView, TextInput, StyleSheet, AppState } from "react-native";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { useApp, useLearnerApiId, useRouteIntent } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useGuardianLearners } from "@mobile/components/LearnerPicker";
import { Loading, EmptyState, ErrorState, PermissionDenied, AccessRevoked, SyncPendingBadge } from "@mobile/components/StateKit";
import {
  learningProfileCache,
  learningProfileAckOutbox,
  flushLearningProfileAcks,
  startOutboxAutoFlush,
} from "@mobile/lib/offline";
import * as api from "@/lib/api";
import type { Learner } from "@mobile/shared";
import {
  acknowledgeFailure,
  acknowledgeProfileRevision,
  familyViewSections,
  getFamilyLearningProfile,
  parseDiscoveryCoverage,
  type AcknowledgeDecision,
  type FamilyLearningProfileView,
} from "@/lib/api/family-learning-profile";
import { discoveryAreasFor, discoveryCoverageCount, isEvidenceStale, subdomainRows } from "@/lib/family/learning-profile-model";
import { academicPlacementForArea } from "@/lib/family/learning-profile-model";
import type { LearningProfileProjection } from "@mobile/lib/learningProfileCache";
import { T, F, R } from "@mobile/components/learning-profile/theme-bridge";
import {
  CommunicationProfileCardRN,
  DiscoveryBundleProgressRN,
  ProfileRevisionBannerRN,
  SELProfileCardRN,
  SubjectPlacementCardRN,
} from "@mobile/components/learning-profile/LearningProfileCards";

function projectionOf(view: FamilyLearningProfileView): LearningProfileProjection {
  return {
    revisionId: view.revisionId,
    profileVersion: view.profileVersion,
    exactEnrolledGrade: view.exactEnrolledGrade,
    targetCurriculumGrade: view.targetCurriculumGrade,
    coverageCount: discoveryCoverageCount(discoveryAreasFor(view)),
    effectiveAt: view.effectiveAt,
    guardianReviewStatus: view.guardianReviewStatus,
  };
}

/** True when the error means the guardian's grant no longer holds. */
function isRevoked(code: string | undefined): boolean {
  return code === "SVC_403" || code === "SVC_401" || code === "FORBIDDEN";
}
/** True when the service could not be reached (offline or down). */
function isUnreachable(code: string | undefined): boolean {
  return code === "FAMILY_PROFILE_UNAVAILABLE" || code === "SERVICE_UNREACHABLE";
}

export function LearningProfile({ tablet }: { tablet?: boolean }) {
  void tablet;
  const t = useTranslations("parent.learningProfile");
  const tf = useTranslations("parent.learningProfile.fourAreas");
  const tc = useTranslations("common");
  const { detail, setScreen } = useApp();
  const learnerApiId = useLearnerApiId();

  const intent = useRouteIntent("learning-profile");
  const learnerId = intent?.params.learnerId ?? (detail?.kind === "learner" ? detail.id : learnerApiId ?? "");

  const roster = useGuardianLearners();
  const inRoster = roster.list.some((l) => l.id === learnerId);

  // Strict-parity read: the native screen reads the same learner the web page
  // does. It is not used when the learner is off-roster (guarded below).
  const learner = useData<Learner | undefined>(
    () => (learnerId ? api.getLearner(learnerId) : Promise.resolve({ status: "success" as const, data: undefined })),
    [learnerId],
    undefined,
  );
  void learner;

  const profile = useData<FamilyLearningProfileView | null>(
    () => (learnerId && inRoster ? getFamilyLearningProfile(learnerId) : present<FamilyLearningProfileView | null>(null)),
    [learnerId, inRoster],
    null,
  );

  const [ackState, setAckState] = React.useState<
    | { kind: "idle" }
    | { kind: "busy"; decision: AcknowledgeDecision }
    | { kind: "done" }
    | { kind: "queued" }
    | { kind: "superseded" }
    | { kind: "seat_denied" }
    | { kind: "error" }
  >({ kind: "idle" });
  const [note, setNote] = React.useState("");
  const [cached, setCached] = React.useState<{ projection: LearningProfileProjection; cachedAt: number } | null>(null);
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({ math: true, ela: true });

  // Cache the last-synced projection on a successful read; clear it on a 401/403.
  React.useEffect(() => {
    if (!learnerId) return;
    if (profile.status === "success" && profile.data) {
      void learningProfileCache.put({ learnerId, projection: projectionOf(profile.data) });
    } else if (profile.status === "error" && isRevoked(profile.error?.code)) {
      void learningProfileCache.remove(learnerId);
    }
  }, [learnerId, profile.status, profile.data, profile.error?.code]);

  // Load any offline copy when the read fails unreachable.
  React.useEffect(() => {
    if (learnerId && profile.status === "error" && isUnreachable(profile.error?.code)) {
      void learningProfileCache.get(learnerId).then((hit) => setCached(hit ? { projection: hit.projection, cachedAt: hit.cachedAt } : null));
    }
  }, [learnerId, profile.status, profile.error?.code]);

  React.useEffect(() => {
    startOutboxAutoFlush();
  }, []);

  const acknowledge = async (view: FamilyLearningProfileView, decision: AcknowledgeDecision) => {
    if (ackState.kind === "busy") return;
    setAckState({ kind: "busy", decision });
    const r = await acknowledgeProfileRevision(learnerId, view.revisionId, decision, decision === "changes_requested" ? note : undefined);
    if (r.status === "success" && r.data) {
      setAckState({ kind: "done" });
      setNote("");
      profile.reload();
      return;
    }
    const failure = acknowledgeFailure(r);
    if (failure?.kind === "superseded") {
      setAckState({ kind: "superseded" });
      profile.reload();
      return;
    }
    if (failure?.kind === "seat_denied") {
      setAckState({ kind: "seat_denied" });
      return;
    }
    if (r.status === "error" && isUnreachable(r.error?.code)) {
      // Offline: queue the acknowledgement pinned to THIS revision — never sent as done.
      await learningProfileAckOutbox.enqueue({
        learnerId,
        revisionId: view.revisionId,
        profileVersion: view.profileVersion,
        decision,
        note: decision === "changes_requested" ? note : undefined,
      });
      void flushLearningProfileAcks();
      setAckState({ kind: "queued" });
      return;
    }
    setAckState({ kind: "error" });
  };

  // ── States ────────────────────────────────────────────────────────────────
  if (!learnerId || (roster.loading && !inRoster)) {
    return roster.loading ? <Loading /> : <PermissionDenied title={t("states.wrongLearnerTitle")} body={t("states.wrongLearnerBody")} />;
  }
  if (!inRoster) {
    // A deep link to a learner outside the roster — nothing was fetched.
    return (
      <View style={st.page}>
        <PermissionDenied title={t("states.wrongLearnerTitle")} body={t("states.wrongLearnerBody")} />
        <Pressable onPress={() => setScreen("learners")} accessibilityRole="button" style={st.cta}>
          <Text style={st.ctaText}>{t("states.wrongLearnerCta")}</Text>
        </Pressable>
      </View>
    );
  }
  if (profile.status === "loading") return <Loading />;
  if (profile.status === "error" && isRevoked(profile.error?.code)) {
    const name = roster.list.find((l) => l.id === learnerId)?.firstName ?? null;
    return (
      <View style={st.page}>
        <AccessRevoked learner={name} />
      </View>
    );
  }
  if (profile.status === "error" && cached) {
    // Offline last-synced: render the cached header read-only with its sync time.
    return (
      <ScrollView contentContainerStyle={st.page}>
        <ProfileRevisionBannerRN kind="offline" version={cached.projection.profileVersion} syncedAt={new Date(cached.cachedAt).toISOString()} />
        <View style={st.headerCard}>
          <Text style={st.title}>{t("headerTitle", { name: roster.list.find((l) => l.id === learnerId)?.firstName ?? tc("aLearner") })}</Text>
          <HeaderFact label={t("enrolledGrade")} value={cached.projection.exactEnrolledGrade ?? t("notSet")} />
          <HeaderFact label={t("targetCurriculumGrade")} value={cached.projection.targetCurriculumGrade ?? t("notSet")} />
          <HeaderFact
            label={tf("coverageFact")}
            value={cached.projection.coverageCount === null ? tf("coverageValueUnknown") : tf("coverageValue", { count: cached.projection.coverageCount })}
          />
        </View>
      </ScrollView>
    );
  }
  if (profile.status === "error") {
    return <ErrorState onRetry={() => profile.reload()} />;
  }

  const view = profile.data;
  if (!view) {
    return (
      <View style={st.page}>
        <EmptyState title={t("emptyTitle")} body={t("emptyBody", { name: roster.list.find((l) => l.id === learnerId)?.firstName ?? tc("aLearner") })} />
      </View>
    );
  }

  const learnerName = roster.list.find((l) => l.id === learnerId)?.firstName ?? tc("aLearner");
  const areas = discoveryAreasFor(view);
  const byKey = new Map(areas.map((a) => [a.key, a]));
  const sections = familyViewSections(view);
  const discovery = parseDiscoveryCoverage(view.discovery);
  const subs = subdomainRows(view);
  const mathPlacement = academicPlacementForArea(view, "math");
  const coverageCount = discoveryCoverageCount(areas);
  const newerVersion = view.newerRevisions?.newestPending?.profileVersion ?? view.newerPendingRevision?.profileVersion ?? null;
  const showActions = view.guardianReviewStatus === "pending" && ackState.kind !== "done" && ackState.kind !== "queued" && ackState.kind !== "seat_denied" && ackState.kind !== "superseded";

  return (
    <ScrollView contentContainerStyle={st.page}>
      {ackState.kind === "superseded" ? (
        <ProfileRevisionBannerRN kind="superseded" />
      ) : newerVersion !== null ? (
        <ProfileRevisionBannerRN kind="newerPending" version={newerVersion} />
      ) : view.guardianReviewStatus === "changes_requested" ? (
        <ProfileRevisionBannerRN kind="changesRequested" />
      ) : null}

      <View style={st.headerCard}>
        <Text style={st.title}>{t("headerTitle", { name: learnerName })}</Text>
        <HeaderFact label={t("enrolledGrade")} value={view.exactEnrolledGrade ?? t("notSet")} />
        <HeaderFact label={t("targetCurriculumGrade")} value={view.targetCurriculumGrade ?? t("notSet")} />
        <HeaderFact
          label={tf("coverageFact")}
          value={coverageCount === null ? tf("coverageValueUnknown") : tf("coverageValue", { count: coverageCount })}
        />
      </View>

      {discovery && <DiscoveryBundleProgressRN areas={areas} count={coverageCount} />}

      <SubjectPlacementCardRN
        area="math"
        placement={mathPlacement}
        coverage={byKey.get("math")!}
        stale={isEvidenceStale(mathPlacement)}
        expanded={expanded.math ?? false}
        onToggle={() => setExpanded({ ...expanded, math: !expanded.math })}
      />
      <SubjectPlacementCardRN
        area="ela"
        placement={null}
        subdomains={subs}
        coverage={byKey.get("ela")!}
        stale={subs.some((sd) => isEvidenceStale(sd.placement))}
        expanded={expanded.ela ?? false}
        onToggle={() => setExpanded({ ...expanded, ela: !expanded.ela })}
      />
      <CommunicationProfileCardRN profile={sections.communicationProfile} coverage={byKey.get("speech")?.state ?? null} learnerName={learnerName} />
      <SELProfileCardRN profile={sections.selProfile} coverage={byKey.get("sel")?.state ?? null} />

      {/* Acknowledgement — pinned to THIS revision. No level input exists. */}
      <View style={st.headerCard}>
        <Text style={st.sectionTitle}>{t("ackTitle")}</Text>
        <Text style={st.body}>{t("ackBody", { version: view.profileVersion })}</Text>
        {ackState.kind === "done" && <Text style={[st.body, { color: T.primaryDeep }]}>{t("ackDoneApproved")}</Text>}
        {ackState.kind === "queued" && <View style={{ marginTop: 8 }}><SyncPendingBadge /></View>}
        {ackState.kind === "superseded" && <Text style={st.body}>{t("ackSuperseded")}</Text>}
        {ackState.kind === "seat_denied" && <Text style={st.body}>{t("ackSeatDenied")}</Text>}
        {ackState.kind === "error" && <Text style={st.body}>{t("ackFailed")}</Text>}
        {showActions && (
          <View style={{ marginTop: 10 }}>
            <Text style={st.factLabel}>{t("noteLabel")}</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={t("noteHint")}
              maxLength={2000}
              multiline
              style={st.input}
              accessibilityLabel={t("noteLabel")}
            />
            <View style={st.actions}>
              <Pressable onPress={() => void acknowledge(view, "approved")} accessibilityRole="button" style={st.primaryBtn}>
                <Icon name="check" size={15} color={T.card} />
                <Text style={st.primaryBtnText}>{t("ackApprove")}</Text>
              </Pressable>
              <Pressable
                onPress={() => note.trim().length > 0 && void acknowledge(view, "changes_requested")}
                accessibilityRole="button"
                accessibilityState={{ disabled: note.trim().length === 0 }}
                style={[st.ghostBtn, note.trim().length === 0 && { opacity: 0.5 }]}
              >
                <Text style={st.ghostBtnText}>{t("ackRequestChanges")}</Text>
              </Pressable>
            </View>
            <Text style={st.note}>{t("requestChangesNeedsNote")}</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function HeaderFact({ label, value }: { label: string; value: string }) {
  return (
    <View style={st.fact}>
      <Text style={st.factLabel}>{label}</Text>
      <Text style={st.factValue}>{value}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  page: { padding: 16, paddingBottom: 40 },
  headerCard: { backgroundColor: T.card, borderRadius: R.card, borderWidth: 1, borderColor: T.border, padding: 14, marginBottom: 10 },
  title: { fontFamily: F.display, fontSize: 18, color: T.ink, marginBottom: 8 },
  sectionTitle: { fontFamily: F.bold, fontSize: 15, color: T.ink, marginBottom: 4 },
  fact: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingVertical: 5 },
  factLabel: { fontFamily: F.body, fontSize: 12.5, color: T.muted },
  factValue: { fontFamily: F.bold, fontSize: 14.5, color: T.ink },
  body: { fontFamily: F.body, fontSize: 13, color: T.ink2, marginTop: 6, lineHeight: 18 },
  note: { fontFamily: F.body, fontSize: 11.5, color: T.muted, marginTop: 6 },
  input: { borderWidth: 1, borderColor: T.border, borderRadius: R.tile, padding: 10, minHeight: 64, marginTop: 4, fontFamily: F.body, color: T.ink, textAlignVertical: "top" },
  actions: { flexDirection: "row", gap: 10, marginTop: 10, flexWrap: "wrap" },
  primaryBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: T.primary, borderRadius: R.tile, paddingHorizontal: 16, minHeight: 48, justifyContent: "center" },
  primaryBtnText: { color: T.card, fontFamily: F.bold, fontSize: 13 },
  ghostBtn: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: T.border, borderRadius: R.tile, paddingHorizontal: 16, minHeight: 48, justifyContent: "center" },
  ghostBtnText: { color: T.ink2, fontFamily: F.bold, fontSize: 13 },
  cta: { alignSelf: "center", marginTop: 12, borderRadius: R.tile, paddingHorizontal: 18, minHeight: 48, justifyContent: "center", backgroundColor: T.primary },
  ctaText: { color: T.card, fontFamily: F.bold, fontSize: 13 },
});
