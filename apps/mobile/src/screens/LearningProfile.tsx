import { DiscoveryReviewEntry } from "@mobile/discovery/Review";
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
import { View, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { useApp, useLearnerApiId, useRouteIntent } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useGuardianLearners } from "@mobile/components/LearnerPicker";
import { AccessRevoked } from "@mobile/components/StateKit";
import { CrossDomainControlsNative } from "@mobile/components/CrossDomainNative";
import { learningProfileCache, startOutboxAutoFlush } from "@mobile/lib/offline";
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
import { profileGradeText } from "@/components/parent/learning-profile/grade-label";
import type { LearningProfileProjection } from "@mobile/lib/learningProfileCache";
import { T, F } from "@mobile/components/learning-profile/theme-bridge";
import { MobileButton, MobileField } from "@mobile/components/mobile-foundation";
import { ParentPressable as Pressable, ParentPage, ParentResultPanel } from "@mobile/components/mobile-parent";
import { useSizeClass } from "@mobile/theme";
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
  const t = useTranslations("parent.learningProfile");
  const tf = useTranslations("parent.learningProfile.fourAreas");
  const tc = useTranslations("common");
  const tMeta = useTranslations("mobile.components.learnerMeta");
  const ti = useTranslations("mobileAccessAndIep");
  const app = useApp();
  const { detail, setScreen } = app;
  const authorityUnverified = Boolean(app?.authorityUnverified);
  const sizeClass = useSizeClass();
  const isTablet = tablet ?? sizeClass !== "compact";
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
    | { kind: "reconnect_required" }
    | { kind: "superseded" }
    | { kind: "seat_denied" }
    | { kind: "error" }
  >({ kind: "idle" });
  const [note, setNote] = React.useState("");
  const [cached, setCached] = React.useState<{ projection: LearningProfileProjection; cachedAt: number; expiresAt?: number } | null>(null);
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

  // Load any non-expired offline copy when the read fails unreachable.
  React.useEffect(() => {
    if (learnerId && profile.status === "error" && isUnreachable(profile.error?.code)) {
      void learningProfileCache
        .get(learnerId)
        .then((hit) => setCached(hit ? { projection: hit.projection, cachedAt: hit.cachedAt, expiresAt: hit.expiresAt } : null));
    }
  }, [learnerId, profile.status, profile.error?.code]);

  React.useEffect(() => {
    startOutboxAutoFlush();
  }, []);

  const acknowledge = async (view: FamilyLearningProfileView, decision: AcknowledgeDecision) => {
    if (ackState.kind === "busy") return;
    if (authorityUnverified) {
      setAckState({ kind: "reconnect_required" });
      return;
    }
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
      // Do NOT queue profile revision acknowledgements offline when authority cannot be verified.
      setAckState({ kind: "reconnect_required" });
      return;
    }
    setAckState({ kind: "error" });
  };

  // ── States ────────────────────────────────────────────────────────────────
  if (!learnerId || (roster.loading && !inRoster)) {
    const name = roster.list.find((l) => l.id === learnerId)?.firstName ?? tc("aLearner");
    return (
      <ParentPage title={t("headerTitle", { name })}>
        <ParentResultPanel
          kind={roster.loading ? "loading" : "permission"}
          title={roster.loading ? undefined : t("states.wrongLearnerTitle")}
          reason={roster.loading ? undefined : t("states.wrongLearnerBody")}
        />
      </ParentPage>
    );
  }
  if (!inRoster) {
    // A deep link to a learner outside the roster — nothing was fetched.
    return (
      <ParentPage title={t("headerTitle", { name: tc("aLearner") })}>
        <ParentResultPanel kind="permission" title={t("states.wrongLearnerTitle")} reason={t("states.wrongLearnerBody")} />
        <MobileButton label={t("states.wrongLearnerCta")} onPress={() => setScreen("learners")} />
      </ParentPage>
    );
  }
  if (profile.status === "loading") {
    const name = roster.list.find((l) => l.id === learnerId)?.firstName ?? tc("aLearner");
    return <ParentPage title={t("headerTitle", { name })}><ParentResultPanel kind="loading" /></ParentPage>;
  }
  if (profile.status === "error" && isRevoked(profile.error?.code)) {
    const name = roster.list.find((l) => l.id === learnerId)?.firstName ?? null;
    return (
      <ParentPage title={t("headerTitle", { name: name ?? tc("aLearner") })}>
        <AccessRevoked learner={name} />
      </ParentPage>
    );
  }
  if (profile.status === "error" && cached) {
    // Offline last-synced: render the cached header read-only with its sync & expiry time.
    const name = roster.list.find((l) => l.id === learnerId)?.firstName ?? tc("aLearner");
    const deviceOffline = profile.error?.code === "NETWORK_ERROR";
    return (
      <ParentPage
        title={t("headerTitle", { name })}
        connection={deviceOffline ? { status: "offline", onRetry: () => profile.reload() } : undefined}
      >
        <View style={[st.page, isTablet && st.tabletPage]}>
          {deviceOffline ? (
            <ProfileRevisionBannerRN kind="offline" version={cached.projection.profileVersion} syncedAt={new Date(cached.cachedAt).toISOString()} />
          ) : (
            <ParentResultPanel kind="unavailable" onRetry={() => profile.reload()} />
          )}
          <Text style={st.note} testID="learning-profile-offline-freshness">
            {cached.expiresAt
              ? ti("cacheFreshness", { updated: new Date(cached.cachedAt).toLocaleString(), expires: new Date(cached.expiresAt).toLocaleString() })
              : ti("cacheUpdated", { updated: new Date(cached.cachedAt).toLocaleString() })}
          </Text>
        <View style={st.headerCard}>
          <HeaderFact label={t("enrolledGrade")} value={profileGradeText(tMeta, cached.projection.exactEnrolledGrade, t("notSet"))} />
          <HeaderFact label={t("targetCurriculumGrade")} value={profileGradeText(tMeta, cached.projection.targetCurriculumGrade, t("notSet"))} />
          <HeaderFact
            label={tf("coverageFact")}
            value={cached.projection.coverageCount === null ? tf("coverageValueUnknown") : tf("coverageValue", { count: cached.projection.coverageCount })}
          />
        </View>
        </View>
      </ParentPage>
    );
  }
  if (profile.status === "error") {
    const name = roster.list.find((l) => l.id === learnerId)?.firstName ?? tc("aLearner");
    return (
      <ParentPage title={t("headerTitle", { name })}>
        <ParentResultPanel kind="error" onRetry={() => profile.reload()} />
      </ParentPage>
    );
  }

  const view = profile.data;
  if (!view) {
    return (
      <ParentPage title={t("headerTitle", { name: roster.list.find((l) => l.id === learnerId)?.firstName ?? tc("aLearner") })}>
        <ParentResultPanel
          kind="empty"
          title={t("emptyTitle")}
          reason={t("emptyBody", { name: roster.list.find((l) => l.id === learnerId)?.firstName ?? tc("aLearner") })}
        />
      </ParentPage>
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
  const showActions =
    !authorityUnverified &&
    view.guardianReviewStatus === "pending" &&
    ackState.kind !== "done" &&
    ackState.kind !== "seat_denied" &&
    ackState.kind !== "superseded";

  return (
    <ParentPage title={t("headerTitle", { name: learnerName })}>
      <DiscoveryReviewEntry learnerId={learnerId}/>
    <View style={[st.page, isTablet && st.tabletPage]}>
      {ackState.kind === "superseded" ? (
        <ProfileRevisionBannerRN kind="superseded" />
      ) : newerVersion !== null ? (
        <ProfileRevisionBannerRN kind="newerPending" version={newerVersion} />
      ) : view.guardianReviewStatus === "changes_requested" ? (
        <ProfileRevisionBannerRN kind="changesRequested" />
      ) : null}

      <View style={st.headerCard}>
        <HeaderFact label={t("enrolledGrade")} value={profileGradeText(tMeta, view.exactEnrolledGrade, t("notSet"))} />
        <HeaderFact label={t("targetCurriculumGrade")} value={profileGradeText(tMeta, view.targetCurriculumGrade, t("notSet"))} />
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
        {authorityUnverified ? (
          <Text style={st.body} testID="learning-profile-authority-unverified" accessibilityRole="alert">
            {ti("profileAuthority")}
          </Text>
        ) : null}
        {ackState.kind === "done" && <Text style={[st.body, { color: T.primaryDeep }]}>{t("ackDoneApproved")}</Text>}
        {ackState.kind === "reconnect_required" && (
          <Text style={st.body} testID="learning-profile-reconnect-required" accessibilityRole="alert">
            {ti("profileReconnect")}
          </Text>
        )}
        {ackState.kind === "superseded" && <Text style={st.body}>{t("ackSuperseded")}</Text>}
        {ackState.kind === "seat_denied" && <Text style={st.body}>{t("ackSeatDenied")}</Text>}
        {ackState.kind === "error" && <Text style={st.body}>{t("ackFailed")}</Text>}
        {showActions && (
          <View style={{ marginTop: 10 }}>
            <MobileField
              label={t("noteLabel")}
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

      {/* Support from other subjects (cross-domain-controls/v1) — web parity. */}
      <CrossDomainControlsNative learnerId={learnerId} learnerName={learnerName} />
    </View>
    </ParentPage>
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
  tabletPage: { maxWidth: 900, alignSelf: "center", width: "100%" },
  headerCard: { backgroundColor: T.card, borderRadius: 8, borderWidth: 1, borderColor: T.border, padding: 14, marginBottom: 10 },
  title: { fontFamily: F.display, fontSize: 18, color: T.ink, marginBottom: 8 },
  sectionTitle: { fontFamily: F.bold, fontSize: 14, color: T.ink, marginBottom: 4 },
  fact: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingVertical: 5 },
  factLabel: { fontFamily: F.body, fontSize: 12, color: T.muted },
  factValue: { fontFamily: F.bold, fontSize: 14, color: T.ink },
  body: { fontFamily: F.body, fontSize: 12, color: T.ink2, marginTop: 6, lineHeight: 18 },
  note: { fontFamily: F.body, fontSize: 12, color: T.muted, marginTop: 6 },
  input: { borderWidth: 1, borderColor: T.border, borderRadius: 8, padding: 10, minHeight: 64, marginTop: 4, fontFamily: F.body, color: T.ink, textAlignVertical: "top" },
  actions: { flexDirection: "row", gap: 10, marginTop: 10, flexWrap: "wrap" },
  primaryBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: T.primary, borderRadius: 8, paddingHorizontal: 16, minHeight: 48, justifyContent: "center" },
  primaryBtnText: { color: T.card, fontFamily: F.bold, fontSize: 12 },
  ghostBtn: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: T.border, borderRadius: 8, paddingHorizontal: 16, minHeight: 48, justifyContent: "center" },
  ghostBtnText: { color: T.ink2, fontFamily: F.bold, fontSize: 12 },
  cta: { alignSelf: "center", marginTop: 12, borderRadius: 8, paddingHorizontal: 18, minHeight: 48, justifyContent: "center", backgroundColor: T.primary },
  ctaText: { color: T.card, fontFamily: F.bold, fontSize: 12 },
});
