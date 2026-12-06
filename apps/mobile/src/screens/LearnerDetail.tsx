import { HomeworkReviewButton, TeacherHomeworkReviews } from "@mobile/components/HomeworkOversightReview";
import { HomeworkHelperStatus } from "@mobile/components/HomeworkHelperStatus";
import { DiscoveryReviewEntry } from "@mobile/discovery/Review";
import * as React from "react";
import { Button as PreparationButton } from "@mobile/preparation/Parts";
import { View, ScrollView, Modal, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { C, FONT, TARGET } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, LearnerEngagement, IEP, MasteryMap, BrainProfile, TeamMember, LearnerProgress, StandardAlignmentRow, LessonRun, HomeworkAssignment } from "@mobile/shared";
import type { BrainCloneState, ParentGradebook } from "@/lib/api";
import { listPendingProfileRecommendations, requiresPlacementConsent } from "@/lib/api/recommendation-approvals";
import type { BrainProfileChangeRecord, ReadinessReport } from "@/lib/brain-clone";
import { resolveHomeworkStudioDomain } from "@/components/learner/homework/homeworkStudioModel";
import { useApp, useLearnerApiId, useRouteIntent, useRouteCommand } from "@mobile/AppContext";
import { GuardianPinReset } from "@mobile/screens/GuardianPinReset";
import { navIntent } from "@mobile/routeParity";
import { useData } from "@mobile/useData";
import { OversightCard } from "@mobile/components/OversightCard";
import { AdultStampComposer } from "@mobile/components/learner-stage/AdultStampComposer";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { Avatar, Tag } from "@mobile/components/ui";
import { RecoveryCard } from "@mobile/components/RecoveryCard";
import { CurriculumTab } from "@mobile/components/CurriculumTab";
import { PinGate } from "@mobile/screens/PinGate";
import { Icon } from "@mobile/icons";
import { initialsFor } from "@mobile/presentation";
import { learnerMetaLine } from "@mobile/learnerMeta";
import { MeasurementParticipationCard } from "@mobile/components/MeasurementParticipationCard";
import { DifficultyInbox } from "@mobile/components/DifficultyDecision";
import { LearnerSupportCasesCard } from "@mobile/components/LearnerSupportCasesCard";
import { ParentPressable as Pressable, KpiGrid, KpiTile, ParentResultBoundary, ParentResultPanel, resultState, ParentCard, StatusPill } from "@mobile/components/mobile-parent";
import { MobileConnectionBanner, MobileButton } from "@mobile/components/mobile-foundation";
import { KParentProgressMountNative } from "@mobile/components/kindergarten/KParentProgressMountNative";
import { useArrow } from "@mobile/components/DirArrow";

type TabId = "overview" | "goals" | "progress" | "curriculum" | "brain" | "team" | "homework" | "gradebook";
const TAB_IDS: readonly TabId[] = ["overview", "goals", "progress", "curriculum", "brain", "team", "homework", "gradebook"];
const TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "tabOverview" },
  { id: "goals", label: "tabGoals" },
  { id: "progress", label: "tabProgress" },
  { id: "curriculum", label: "tabCurriculum" },
  { id: "brain", label: "tabBrain" },
  { id: "team", label: "tabTeam" },
  { id: "homework", label: "tabHomework" },
  { id: "gradebook", label: "tabGradebook" },
];
const barColor = (v: number) => (v >= 75 ? C.teal : v >= 60 ? C.blue : v >= 40 ? C.amber : C.pink);
const Bar = ({ v }: { v: number }) => (
  <View style={s.track}><View style={[s.fill, { width: `${v}%`, backgroundColor: barColor(v) }]} /></View>
);
const masteryLabel: Record<string, string> = { new: "masteryNew", building: "masteryBuilding", on_grade: "masteryOnGrade", advanced: "masteryAdvanced" };

/** Parent/teacher learner profile — tabbed, wired to the shared @/lib/api (parity with LearnerProfile.dc.html). */
export function LearnerDetail({ tablet }: { tablet?: boolean }) {
  const arrow = useArrow();
  const { detail, role, setScreen, navigate, currentUser } = useApp();
  const learnerApiId = useLearnerApiId();
  const intent = useRouteIntent("learner-detail");
  const t = useTranslations("mobile.pages.learnerDetail");
  const tMeta = useTranslations("mobile.components.learnerMeta");
  const tr = useTranslations("mobile.recovery");
  const tPrep = useTranslations("mobilePreparation");
  // An intent naming a learner is authoritative (deep link / subview route).
  // Otherwise: learner in context, else the guardian's active learner — so
  // arriving from a restored route or a bare link resolves to the learner the
  // rest of the app is showing. NEVER a hardcoded fallback identity: with no
  // learner at all, the honest pick-a-learner guard renders below.
  const id = intent?.learnerContext ?? detail?.id ?? learnerApiId ?? "";
  // Tripwire (handoff §04.4): a profile opened for a specific learner NEVER
  // renders another learner. `id` derives from the intent first, so this can
  // only fire if the resolution above drifts — fail loudly in dev, not by
  // silently showing the wrong child (the learners[0] failure mode).
  if (__DEV__ && intent?.learnerContext && id !== intent.learnerContext) {
    throw new Error("learner-detail identity mismatch: intent vs rendered learner");
  }
  // Deterministic subview entry (ADR 0021 / P-04, address vs command per
  // handoff §01.2): the ADDRESS seeds the initial tab, so a remount via Back
  // restores the entry's requested subview; the consumed-once COMMAND
  // re-applies it when a NEW delivery arrives (learner-A → learner-B style
  // re-entry) — after that the user tabs freely and no re-render or duplicate
  // delivery ever yanks the tab back.
  // Subview aliases: web workflows that live INSIDE a tab natively. "holiday"
  // (web /parent/learners/[id]/holiday, syllabus-sync S4/S5) enters the
  // curriculum tab, where the holiday plan card + controls render.
  const SUBVIEW_ALIASES: Record<string, TabId> = {
    holiday: "curriculum",
    // Web …/holiday/assistant → the curriculum tab, where the inline
    // HolidayAssistantSection is the native assistant surface.
    "holiday-assistant": "curriculum",
  };
  const requestedTabOf = (i: typeof intent): TabId | null =>
    i?.subview && (TAB_IDS as readonly string[]).includes(i.subview)
      ? (i.subview as TabId)
      : (i?.subview && SUBVIEW_ALIASES[i.subview]) || null;
  const command = useRouteCommand("learner-detail");
  // A subview this screen cannot honor renders the named recovery state — a
  // silent default tab would make a broken link indistinguishable from a
  // working one (handoff §04.3).
  const unsupportedSubview =
    intent?.subview &&
    !(TAB_IDS as readonly string[]).includes(intent.subview) &&
    !SUBVIEW_ALIASES[intent.subview]
      ? intent.subview
      : null;
  const [subviewDismissed, setSubviewDismissed] = React.useState(false);
  const [tab, setTab] = React.useState<TabId>(requestedTabOf(intent) ?? "overview");
  // Deeplink subviews land on LATE tabs (homework is 7 of 8) that sit offscreen
  // in the horizontal bar — reveal the selected tab or the selection is
  // invisible (and unprovable: e2e run 185's multichild flow found no tab node).
  const tabsScroll = React.useRef<ScrollView>(null);
  const tabX = React.useRef<Partial<Record<TabId, number>>>({});
  const revealTab = React.useCallback((which: TabId) => {
    const x = tabX.current[which];
    if (x != null) tabsScroll.current?.scrollTo({ x: Math.max(0, x - 24), animated: false });
  }, []);
  React.useEffect(() => { revealTab(tab); }, [tab, revealTab]);
  React.useEffect(() => {
    if (!command) return;
    setSubviewDismissed(false);
    const requested = requestedTabOf(command);
    if (requested) setTab(requested);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- requestedTabOf is render-stable
  }, [command]);
  const roster = role === "teacher" || role === "therapist" ? "students" : "learners";

  const lr = useData<Learner | undefined>(() => (id ? api.getLearner(id) : Promise.resolve({ status: "success" as const, data: undefined })), [id], undefined);
  const eng = useData<LearnerEngagement>(() => api.getLearnerEngagement(id), [id], undefined as never);
  const iep = useData<IEP>(() => api.getIEPForLearner(id), [id], undefined as never);
  const mas = useData<MasteryMap>(() => api.getMasteryMap(id), [id], undefined as never);
  // Standards & progress monitoring — the real /api/progress/[id] endpoint (shared with web),
  // with the fixture as fallback when no backend is configured.
  const prog = useData<LearnerProgress | null>(() => api.getLearnerProgress(id), [id], null);
  const brain = useData<BrainProfile>(() => api.getBrainProfile(id), [id], undefined as never);
  const team = useData<TeamMember[]>(() => api.listTeamMembers(id), [id], []);
  // Web parity (brain-profile tab): Learning Brain review status + revision + the recorded
  // profile-change feed render on the brain tab — same reads as the web page.
  const brainReadiness = useData<ReadinessReport | null>(() => api.getBrainCloneReadiness(id), [id], null);
  const brainClone = useData<BrainCloneState | null>(() => api.getBrainCloneState(id), [id], null);
  const brainReadinessStatus = brainReadiness.status;
  const brainCloneStatus = brainClone.status;
  const brainChanges = useData<BrainProfileChangeRecord[]>(() => api.listBrainProfileChanges(id), [id], []);
  // REAL parent gradebook (ADR 0021 / P-16): the shared learner-scoped
  // teacher-grade read model — the same api.getParentGradebook the web
  // gradebook tab renders. Never the lesson-run history dressed up as grades.
  const gradebook = useData<ParentGradebook | null>(() => (id ? api.getParentGradebook(id) : Promise.resolve({ status: "success" as const, data: null })), [id], null);

  // Honest guard: reached without a learner in context (bare deep link or a
  // stale detail ref) — ask for a selection instead of showing anyone's data.
  if (!id) {
    return (
      <View>
        <Text style={{ fontFamily: FONT.heading,  fontSize: 22, color: C.ink }}>{t("pickLearnerTitle")}</Text>
        <Text style={{ marginTop: 6, color: C.muted, fontFamily: FONT.adultRegular }}>{t("pickLearnerSub", { roster })}</Text>
        <Pressable onPress={() => setScreen(roster)} accessibilityRole="button" style={{ marginTop: 14, alignSelf: "flex-start", borderRadius: 12, backgroundColor: C.actionBg, paddingHorizontal: 16, paddingVertical: 10 }}>
          <Text style={{ color: C.actionFg, fontFamily: FONT.adultExtraBold }}>{t("chooseLearner")}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    // learner-detail-root carries THIS learner's id as its record attribute —
    // "the right child's profile re-rendered" is an id assertion, never a
    // display-name regex (handoff §04.3).
    <View testID="learner-detail-root" accessibilityValue={{ text: id }}>
      <Pressable onPress={() => setScreen(roster)} style={s.back} accessibilityRole="button">
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.muted} /></View>
        <Text style={s.backText}>{t("back")}</Text>
      </Pressable>

      <ParentResultBoundary<Learner | undefined> result={lr} isEmpty={(d) => !d}>
        {(learner) => {
          // Present name parts only — a single-name learner renders one name,
          // never a trailing space or a literal "undefined" (§05).
          const name = [learner!.firstName, learner!.lastName].filter((p) => p && p.trim()).join(" ");
          return (
            <>
              <View style={s.head}>
                <Avatar text={initialsFor(learner!.firstName, learner!.lastName)} bg={C.actionBg} size={54} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={s.name} numberOfLines={1}>{name}</Text>
                    {learner!.status === "active" ? <StatusPill label={t("active")} tone="ok" /> : null}
                  </View>
                  <Text style={s.meta}>{learnerMetaLine(tMeta, learner!)}</Text>
                </View>
              </View>
              {/* LearnerWork is routed for every adult role in App.tsx; "stages"
                  is a learner-app-only screen and must never be a guardian/staff
                  destination (it previously dead-ended on an empty fallback). */}
              <DiscoveryReviewEntry learnerId={id}/>
              <MobileButton label={`${t("viewWork")}  ${arrow("forward")}`} onPress={() => setScreen("learner-work")} />
              {role === "parent" ? (
                <Pressable
                  onPress={() =>
                    navigate("learner-edit", {
                      detail: { kind: "learner", id, title: name },
                      intent: navIntent({
                        canonicalPath: `/parent/learners/${id}/edit`,
                        role: "parent",
                        screen: "learner-edit",
                        params: { learnerId: id },
                        mode: "edit",
                        parentDestination: "learners",
                      }),
                    })
                  }
                  accessibilityRole="button"
                  style={s.editBtn}
                >
                  <Text style={s.editBtnText}>{t("editProfile")}</Text>
                </Pressable>
              ) : null}

              <ScrollView accessibilityRole="tablist" ref={tabsScroll} horizontal showsHorizontalScrollIndicator={false} style={s.tabsWrap} contentContainerStyle={{ gap: 8, paddingVertical: 14 }}>
                {TABS.map((tb) => (
                  // learner-detail-tab-{subview}: the subview assertion is the
                  // SELECTED state, not the tab's label copy (handoff §04.3).
                  <Pressable
                    key={tb.id}
                    onPress={() => setTab(tb.id)}
                    onLayout={(e) => {
                      tabX.current[tb.id] = e.nativeEvent.layout.x;
                      // First mount: layout arrives AFTER the [tab] effect ran.
                      if (tb.id === tab) revealTab(tb.id);
                    }}
                    testID={`learner-detail-tab-${tb.id}`}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: tab === tb.id }}
                    style={[s.tab, tab === tb.id && s.tabActive]}
                  >
                    <Text style={[s.tabText, tab === tb.id && s.tabTextActive]}>{t(tb.label)}</Text>
                  </Pressable>
                ))}
              </ScrollView>

              {(() => {
                if (unsupportedSubview && !subviewDismissed) {
                  return (
                    <View testID="learner-detail-subview-unsupported">
                      <RecoveryCard
                        kind="not-found"
                        title={tr("notFoundTitle", { recordKind: tr("recordKind.learner") })}
                        body={tr("notFoundBody")}
                        detailLine={intent?.canonicalPath ?? null}
                        actions={[{ label: tr("goBack"), onPress: () => setSubviewDismissed(true) }]}
                      />
                    </View>
                  );
                }
                const main =
                  tab === "overview" ? (
                    <View style={{ gap: 14 }}>
                      {(role === "parent" || role === "teacher") && id ? <PreparationButton label={tPrep("prepareDiscovery")} act={()=>navigate("discovery-preparation",{detail:{kind:"learner",id,title:learner?.firstName??""}})} /> : null}
                      {eng.status === "success" ? (
                        tablet ? <OverviewKpis eng={eng.data} /> :
                          <Overview
                            eng={eng.data}
                            iep={iep.data}
                            iepStatus={iep.status}
                            onRetryIep={iep.reload}
                            brain={brain.data}
                            brainStatus={brain.status}
                            brainError={brain.error}
                            onRetryBrain={brain.reload}
                          />
                      ) : <OptionalReadPanel status={eng.status} error={eng.error} onRetry={eng.reload} />}
                      {/* K4: Kindergarten progress (renders only for a K learner; web parent overview parity). */}
                      {role === "parent" || role === "teacher" ? <KParentProgressMountNative learnerId={id} learnerName={learner!.firstName} /> : null}
                      {role === "teacher" && id ? <DifficultyInbox key={id} learnerId={id} role="teacher" /> : null}
                      {role === "parent" ? <MeasurementParticipationCard learnerId={id} /> : null}
                      {/* RT-26: set or reset this learner's PIN in every flag state. */}
                      {role === "parent" && currentUser && id ? (
                        <View testID="learner-detail-pin">
                          <GuardianPinReset parentId={currentUser.userId} requested={id} defaultOpen={false} />
                        </View>
                      ) : null}
                      {/* RT-04: parents and the learner's therapist see recent Feelings check-ins. The Special Needs route
                          admits a therapist only for a learner on their caseload (an IEP service line they provide). */}
                      {(role === "parent" || role === "therapist") && id ? <RecentFeelingsCard learnerId={id} /> : null}
                      {(role === "parent" || role === "teacher") && detail?.kind === "learner"
                        ? <LearnerSupportCasesCard learnerId={id} />
                        : null}
                      {role === "parent" || role === "teacher" ? <OversightCard learnerId={id} /> : null}
                    </View>
                  ) :
                  tab === "goals" ? (
                    iep.status === "success" ? <Goals iep={iep.data} /> : <OptionalReadPanel status={iep.status} error={iep.error} onRetry={iep.reload} />
                  ) :
                  tab === "progress" ? (
                    <>
                      {role === "parent" || role === "teacher" ? <AdultStampComposer learnerId={id} /> : null}
                      {role === "parent" || role === "teacher" ? <KParentProgressMountNative learnerId={id} learnerName={learner!.firstName} /> : null}
                      {prog.data ? <ProgressStandards prog={prog.data} /> :
                        mas.status === "success" ? <Progress mas={mas.data} /> : <OptionalReadPanel status={mas.status} error={mas.error} onRetry={mas.reload} />}
                      {prog.status === "error" && !prog.data ? <OptionalReadPanel status={prog.status} error={prog.error} onRetry={prog.reload} /> : null}
                      <RecentLessons key={id} learnerId={id} />
                    </>
                  ) :
                  // GEN-ED Curriculum hub (web /parent/learners/[id]/curriculum
                  // parity): same family-svc reads via CurriculumTab.
                  tab === "curriculum" ? <CurriculumTab learnerId={id} name={learner!.firstName} /> :
                  tab === "brain" ? (
                    <View style={{ gap: 14 }}>
                      {role === "teacher" ? <TeacherPlacementConsent key={id} learnerId={id} name={learner!.firstName} /> : null}
                      {brain.status !== "success" ? <OptionalReadPanel status={brain.status} error={brain.error} onRetry={brain.reload} /> : <>
                        {brainReadinessStatus !== "success" ? <OptionalReadPanel status={brainReadinessStatus} error={brainReadiness.error} onRetry={brainReadiness.reload} /> : null}
                        {brainCloneStatus !== "success" ? <OptionalReadPanel status={brainCloneStatus} error={brainClone.error} onRetry={brainClone.reload} /> : null}
                        <Brain
                          brain={brain.data}
                          name={learner!.firstName}
                          readiness={brainReadiness.data}
                          clone={brainClone.data}
                          changes={brainChanges.data ?? []}
                          changesStatus={brainChanges.status}
                          changesError={brainChanges.error}
                          retryChanges={brainChanges.reload}
                          highlightChangeId={intent?.query.change ?? null}
                        />
                      </>}
                    </View>
                  ) :
                  // Homework history + exact-run entry (web /parent/learners/
                  // [id]/homework parity, P-15): learner identity pinned
                  // through the in-place PIN handoff — never the first child.
                  tab === "homework" ? (
                    role === "teacher"
                      ? <TeacherHomeworkReviews key={id} learnerId={id} />
                      : <HomeworkHistory key={id} learnerId={id} learnerName={learner!.firstName} requestedRunId={intent?.query.run ?? null} />
                  ) :
                  // REAL gradebook rows (P-16), same read model as web.
                  tab === "gradebook" ? (
                    gradebook.status !== "success" ? <OptionalReadPanel status={gradebook.status} error={gradebook.error} onRetry={gradebook.reload} /> :
                      <GradebookTab book={gradebook.data ?? null} loading={false} />
                  ) :
                  role === "teacher" ? (
                    <View style={{ gap: 14 }}>
                      <InviteParentCard learnerId={id} name={learner!.firstName} />
                      {team.status === "success" ? <Team team={team.data} name={learner!.firstName} onManage={() => setScreen("care-team")} /> : <OptionalReadPanel status={team.status} error={team.error} onRetry={team.reload} />}
                    </View>
                  ) :
                  team.status === "success" ? <Team team={team.data} name={learner!.firstName} onManage={() => setScreen("care-team")} /> :
                    <OptionalReadPanel status={team.status} error={team.error} onRetry={team.reload} />;
                if (tablet) {
                  return (
                    <View style={{ flexDirection: "row", gap: 16, alignItems: "flex-start" }}>
                      <View style={{ flex: 1.5, minWidth: 0 }}>{main}</View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <RailCards
                      iep={iep.data}
                      brain={brain.data}
                      iepStatus={iep.status}
                      onRetryIep={iep.reload}
                      brainStatus={brain.status}
                      brainError={brain.error}
                      onRetryBrain={brain.reload}
                    />
                  </View>
                    </View>
                  );
                }
                return main;
              })()}
            </>
          );
        }}
      </ParentResultBoundary>
    </View>
  );
}

export function TeacherPlacementConsent({ learnerId, name }: { learnerId: string; name: string }) {
  const roster = useData(() => api.listTeacherRoster(), [], []);
  const recommendations = useData(() => listPendingProfileRecommendations(learnerId), [learnerId], []);
  const learner = roster.status === "success" ? roster.data?.find((row) => row.learnerId === learnerId) : null;
  const pending = recommendations.status === "success" && recommendations.data?.some((rec) =>
    rec.learnerId === learnerId && rec.status === "PENDING" && requiresPlacementConsent(rec));
  if (!pending || !learner || learner.source === "parent_invite") return null;
  return <InviteParentCard learnerId={learnerId} name={name} placement canInvite={learner.parentEmail === null} />;
}

function InviteParentCard({ learnerId, name, placement = false, canInvite = true }: {
  learnerId: string;
  name: string;
  placement?: boolean;
  canInvite?: boolean;
}) {
  const t = useTranslations("mobile.pages.learnerDetail");
  const td = useTranslations("difficultyReview");
  const errorText = useErrorText();
  const [open, setOpen] = React.useState(false);
  const [parentName, setParentName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [banner, setBanner] = React.useState<string | null>(null);
  const inFlight = React.useRef(false);

  const submit = async () => {
    const value = email.trim();
    if (inFlight.current || !canInvite) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setBanner(t("invalidEmail"));
      return;
    }
    setBanner(null);
    inFlight.current = true;
    setBusy(true);
    try {
      const r = await api.inviteParent({
        learnerId,
        parentEmail: value,
        notes: parentName.trim() || undefined,
      });
      if (r.status === "success" && r.data?.sent) {
        setBanner(r.data.emailDelivery === "sent" ? t("inviteSent", { email: value }) : td("inviteDeliveryUnconfirmed"));
        setParentName("");
        setEmail("");
        setOpen(false);
      } else {
        setBanner(errorText(r.error, t("inviteFailed")));
      }
    } catch {
      setBanner(t("inviteFailed"));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <ParentCard>
      <Text style={s.inviteTitle}>{placement ? td("parentConsentNeeded") : t("inviteParentTitle", { name })}</Text>
      <Text style={s.inviteSub}>{placement ? td("parentConsentPlacement") : t("inviteParentSub", { name })}</Text>
      {banner ? <View style={s.inviteBanner} accessibilityLiveRegion="polite"><Text style={s.inviteBannerText}>{banner}</Text></View> : null}
      {canInvite && (!open ? (
        <View style={{ marginTop: 12 }}>
          <MobileButton label={t("inviteParent")} icon="care-team" onPress={() => { setBanner(null); setOpen(true); }} />
        </View>
      ) : (
        <View style={{ marginTop: 12 }}>
          <Text style={s.inviteLabel}>{t("parentNameLabel")}</Text>
          <TextInput value={parentName} onChangeText={setParentName} editable={!busy} placeholder={t("parentNamePlaceholder")} placeholderTextColor={C.muted} style={s.inviteInput} />
          <Text style={[s.inviteLabel, { marginTop: 12 }]}>{t("parentEmailLabel")}</Text>
          <TextInput value={email} onChangeText={setEmail} editable={!busy} accessibilityLabel={t("parentEmailLabel")} placeholder={t("parentEmailPlaceholder")} placeholderTextColor={C.muted} autoCapitalize="none" keyboardType="email-address" style={s.inviteInput} />
          <View style={{ marginTop: 14 }}>
            <MobileButton label={busy ? t("sending") : t("sendInvitation")} disabled={busy} icon="care-team" onPress={submit} />
          </View>
          <Text onPress={busy ? undefined : () => { setOpen(false); setBanner(null); }} style={s.inviteCancel}>{t("cancel")}</Text>
        </View>
      ))}
    </ParentCard>
  );
}

function OverviewKpis({ eng }: { eng?: LearnerEngagement }) {
  const t = useTranslations("mobile.pages.learnerDetail");
  const kpis = [
    { label: t("kpiDayStreak"), value: eng?.currentStreakDays == null ? null : String(eng.currentStreakDays), sub: t("kpiKeepGoing") },
    { label: t("kpiLessonsToday"), value: eng?.lessonsToday == null ? null : String(eng.lessonsToday), sub: t("kpiInProgress") },
    { label: t("kpiTimeToday"), value: eng?.minutesToday == null ? null : `${eng.minutesToday}m`, sub: t("kpiFocused") },
    { label: t("kpiStars"), value: eng?.stars == null ? null : String(eng.stars), sub: t("kpiEarned") },
  ];
  return (
    <KpiGrid>
      {kpis.map((k) => (
        <KpiTile key={k.label} label={k.label} value={k.value} caption={k.sub} />
      ))}
    </KpiGrid>
  );
}

/** Focus areas / what's working / accommodations — inline on phone, a right rail on tablet. */
function RailCards({
  iep,
  brain,
  iepStatus = "success",
  onRetryIep,
  brainStatus = "success",
  brainError,
  onRetryBrain,
}: {
  iep?: IEP;
  brain?: BrainProfile;
  iepStatus?: "loading" | "error" | "success";
  onRetryIep?: () => void;
  brainStatus?: "loading" | "error" | "success";
  brainError?: { code?: string | number; message?: string };
  onRetryBrain: () => void;
}) {
  const t = useTranslations("mobile.pages.learnerDetail");
  const ts = useTranslations("mobile.states");
  const accommodations = iep?.acceptedAccommodations ?? iep?.accommodations;
  const areas = brain?.supportAreas;
  const strengths = brain?.superpowers;
  const brainSection = (values: string[] | undefined, title: string) => {
    if (brainStatus === "loading") return <ParentResultPanel kind="loading" />;
    if (brainStatus === "error") {
      return <OptionalReadPanel status={brainStatus} error={brainError} onRetry={onRetryBrain} />;
    }
    if (!Array.isArray(values)) return <ParentResultPanel kind="unavailable" onRetry={onRetryBrain} />;
    if (values.length === 0) return <ParentResultPanel kind="empty" title={title} reason={ts("emptyBody")} />;
    return values.map((value) => (
      <View key={value} style={s.focusRow}>
        <Text style={s.focusText}>{value}</Text>
      </View>
    ));
  };
  return (
    <View style={{ gap: 14 }}>
      <ParentCard>
        <Text style={s.cardHead}>{t("focusAreas")}</Text>
        {brainSection(areas, t("focusAreas"))}
      </ParentCard>
      <ParentCard>
        <Text style={s.cardHead}>{t("workingWell")}</Text>
        {brainStatus === "success" && Array.isArray(strengths) && strengths.length > 0
          ? strengths.map((strength) => (
            <View key={strength} style={s.checkRow}>
              <Icon name="check" size={14} color={C.teal} strokeWidth={2.6} />
              <Text style={s.focusText}>{strength}</Text>
            </View>
          ))
          : brainSection(strengths, t("workingWell"))}
      </ParentCard>
      <ParentCard>
        <Text style={s.cardHead}>{t("activeAccommodations")}</Text>
        {iepStatus !== "success" || !Array.isArray(accommodations) ? (
          <ParentResultPanel kind={iepStatus === "loading" ? "loading" : "unavailable"} onRetry={onRetryIep} />
        ) : accommodations.length === 0 ? (
          <ParentResultPanel kind="empty" title={t("activeAccommodations")} reason={ts("emptyBody")} />
        ) : (
          <View style={s.chips}>
            {accommodations.map((a) => (
              <View key={a} style={s.chip}><Text style={s.chipText}>{a}</Text></View>
            ))}
          </View>
        )}
      </ParentCard>
    </View>
  );
}

function Overview({
  eng,
  iep,
  iepStatus,
  onRetryIep,
  brain,
  brainStatus,
  brainError,
  onRetryBrain,
}: {
  eng?: LearnerEngagement;
  iep?: IEP;
  iepStatus: "loading" | "error" | "success";
  onRetryIep: () => void;
  brain?: BrainProfile;
  brainStatus: "loading" | "error" | "success";
  brainError?: { code?: string | number; message?: string };
  onRetryBrain: () => void;
}) {
  return (
    <View style={{ gap: 14 }}>
      <OverviewKpis eng={eng} />
      <RailCards
        iep={iep}
        iepStatus={iepStatus}
        onRetryIep={onRetryIep}
        brain={brain}
        brainStatus={brainStatus}
        brainError={brainError}
        onRetryBrain={onRetryBrain}
      />
    </View>
  );
}

function Goals({ iep }: { iep?: IEP }) {
  const t = useTranslations("mobile.pages.learnerDetail");
  const goals = iep?.goals ?? [];
  const active = goals.filter((g) => g.status !== "completed").length;
  const completed = goals.filter((g) => g.status === "completed").length;
  const areas = new Set(goals.map((g) => g.area)).size;
  return (
    <View style={{ gap: 14 }}>
      <ParentCard>
        <Text style={s.cardHead}>{t("iepGlance")}</Text>
        <Text style={s.cardSub}>{t("iepGlanceSub")}</Text>
        <View style={s.glanceRow}>
          {[["6", t("active")], ["2", t("glanceCompleted")], ["4", t("glanceGoalAreas")]].map(([, l], i) => (
            <View key={l} style={s.glance}>
              <Text style={s.glanceNum}>{[active, completed, areas][i]}</Text>
              <Text style={s.glanceLabel}>{l}</Text>
            </View>
          ))}
        </View>
      </ParentCard>
      {goals.map((g) => {
        /*
         * GL-F05 on the mobile twin. The therapist projection stopped sending
         * `progressPct: 0`, `sessionsTotal: 0` and `nextReview: ""` for facts
         * nobody recorded (see IEPGoal in lib/contracts/types.ts), and the web
         * /therapist/goals page was taught to say so. THIS screen still
         * interpolated the raw fields, so a caregiver reading their child's
         * profile saw "null%", a bar drawn to `width: "null%"`, and
         * "3 of null sessions · next review null".
         *
         * An unmeasured goal now renders no percentage and no bar at all, and
         * names why. Same copy as the web page, so the two read alike.
         */
        const pct = g.progressPct;
        const measured = pct !== null;
        const unquantified =
          g.measurement?.kind === "insufficient_evidence" ? g.measurement.recorded : null;
        const staleAfterDays =
          g.measurement?.kind === "stale" ? g.measurement.staleAfterDays : null;
        // Four honest shapes rather than one template with holes in it.
        const sessionsLine =
          g.sessionsTotal !== null
            ? g.nextReview !== null
              ? t("sessionsNext", { done: g.sessionsDone, total: g.sessionsTotal, review: g.nextReview })
              : t("sessionsNoReview", { done: g.sessionsDone, total: g.sessionsTotal })
            : g.nextReview !== null
              ? t("sessionsNoTotal", { done: g.sessionsDone, review: g.nextReview })
              : t("sessionsNoTotalNoReview", { done: g.sessionsDone });
        return (
        <ParentCard key={g.id}>
          <Text style={s.goalTitle}>{g.title}</Text>
          <Text style={s.cardSub}>{g.description}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 10, marginBottom: 6 }}>
            <Text style={measured ? [s.pct, { color: barColor(pct) }] : s.pctUnknown}>
              {measured ? `${pct}%` : t("progressNotMeasured")}
            </Text>
            <Text style={s.evid}>▦ {g.evidenceCount.sessions} · 📄 {g.evidenceCount.docs} · ▶ {g.evidenceCount.media}</Text>
          </View>
          {measured ? <Bar v={pct} /> : null}
          {!measured && unquantified ? (
            // The clinician's own recorded words, shown rather than turned
            // into a number they never wrote.
            <Text style={s.next}>{t("progressRecordedNotQuantified", { recorded: unquantified })}</Text>
          ) : null}
          {staleAfterDays !== null ? (
            <Text style={s.stale}>{t("progressStale", { days: staleAfterDays })}</Text>
          ) : null}
          <Text style={s.next}>{sessionsLine}</Text>
        </ParentCard>
        );
      })}
    </View>
  );
}

function Progress({ mas }: { mas?: MasteryMap }) {
  const t = useTranslations("mobile.pages.learnerDetail");
  if (!mas) return null;
  return (
    <View style={{ gap: 14 }}>
      <ParentCard>
        <Text style={s.cardHead}>{t("overallMastery")}</Text>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10, marginVertical: 6 }}>
          <Text style={s.bigPct}>{mas.overallPct}%</Text>
          <Text style={s.delta}>▲ {t("vsLastPeriod", { delta: mas.deltaPct })}</Text>
        </View>
        <Bar v={mas.overallPct} />
      </ParentCard>
      <ParentCard>
        <Text style={s.cardHead}>{t("masteryBySubject")}</Text>
        {mas.bySubject.map((b, i) => (
          <View key={b.subject} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: C.divider }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 7 }}>
              <Text style={s.subjName}>{b.subject.toUpperCase()} · {t(masteryLabel[b.level])}</Text>
              <Text style={[s.pct, { color: barColor(b.pct) }]}>{b.pct}%</Text>
            </View>
            <Bar v={b.pct} />
          </View>
        ))}
      </ParentCard>
    </View>
  );
}

/** Standards & progress monitoring from the real /api/progress/[id] endpoint (LearnerProgress). */
function ProgressStandards({ prog }: { prog: LearnerProgress }) {
  const t = useTranslations("mobile.pages.learnerDetail");
  const m = prog.monitoring;
  return (
    <View style={{ gap: 14 }}>
      <ParentCard>
        <Text style={s.cardHead}>{t("progressMonitoring")}</Text>
        <Text style={s.cardSub}>{prog.subject} · {prog.framework} · {prog.grade}</Text>
        <View style={s.monRow}>
          <View style={s.monCell}><Text style={s.monValue}>{m.trendSlope}</Text><Text style={s.monLabel}>{m.trendNote}</Text></View>
          <View style={s.monCell}><Text style={s.monValue}>{m.probesCollected}</Text><Text style={s.monLabel}>{m.cadence}</Text></View>
          <View style={s.monCell}><Text style={s.monValue}>{m.decisionRule}</Text><Text style={s.monLabel}>{m.decisionRuleNote}</Text></View>
        </View>
      </ParentCard>
      <ParentCard>
        <Text style={s.cardHead}>{t("standardsMastery")}</Text>
        {prog.standards.map((st: StandardAlignmentRow, i: number) => (
          <View key={st.id} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: C.divider }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 7, flex: 1, minWidth: 0 }}>
                <Text style={s.stdCode}>{st.code}</Text>
                {st.iep ? <Tag label="IEP" tone="info" /> : null}
              </View>
              <Text style={[s.pct, { color: barColor(st.pct) }]}>{st.pct}%</Text>
            </View>
            <Text style={s.stdDesc} numberOfLines={1}>{t("standardDesc", { desc: st.desc, lessons: st.lessons })}</Text>
            <View style={{ marginTop: 7 }}><Bar v={st.pct} /></View>
          </View>
        ))}
      </ParentCard>
    </View>
  );
}

/** Recent lesson history (listLessonRuns) — web parity for the progress view. */
function RecentLessons({ learnerId }: { learnerId: string }) {
  const runs = useData<LessonRun[]>(() => api.listLessonRuns(learnerId), [learnerId], []);
  const t = useTranslations("mobile.pages.learnerDetail");
  if (runs.status !== "success") return <OptionalReadPanel status={runs.status} error={runs.error} onRetry={runs.reload} />;
  const list = runs.data ?? [];
  if (list.length === 0) return null;
  return (
    <ParentCard>
      <Text style={s.cardHead}>{t("recentLessons")}</Text>
      {list.slice(0, 6).map((run, i) => (
        <View key={run.id} style={[s.teamRow, i < Math.min(list.length, 6) - 1 && s.kvDivider]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.teamName} numberOfLines={1}>{run.title}</Text>
            <Text style={s.teamEmail} numberOfLines={1}>{run.subject.toUpperCase()} · {run.status.replace("_", " ")}</Text>
          </View>
          <Tag label={run.status === "completed" ? t("done") : run.status === "in_progress" ? t("active") : t("ready")} tone={run.status === "completed" ? "ok" : run.status === "in_progress" ? "info" : "warn"} />
        </View>
      ))}
    </ParentCard>
  );
}

function Brain({
  brain,
  name,
  readiness,
  clone,
  changes,
  changesStatus,
  changesError,
  retryChanges,
  highlightChangeId,
}: {
  brain?: BrainProfile;
  name: string;
  readiness?: ReadinessReport | null;
  clone?: BrainCloneState | null;
  changes: BrainProfileChangeRecord[];
  changesStatus: "loading" | "error" | "success";
  changesError?: { code?: string | number; message?: string };
  retryChanges: () => void;
  /** ?change=<id> from the brain-profile route — the named change record is
   *  visually highlighted (web highlightChangeId parity). */
  highlightChangeId?: string | null;
}) {
  const { role, detail, setScreen, navigate } = useApp();
  const t = useTranslations("mobile.pages.learnerDetail");
  const tb = useTranslations("mobile.pages.brainCloneWatch");
  const ttabs = useTranslations("parent.learnerProfile.tabs");
  if (!brain) return null;

  // Review-state line composed from existing translated strings (web brain-profile parity):
  // approved / waiting-for-review / synthesizing / inputs-needed, from the durable status.
  const status = readiness?.status;
  const inFlight =
    status != null &&
    ["queued", "collecting_evidence", "validating_evidence", "resolving_conflicts", "identifying_strengths",
      "estimating_starting_points", "selecting_supports", "configuring_tutors", "generating_profile"].includes(status);
  // Web parity (BrainProfileStateLine/BrainProfileSummary): a state CLAIM
  // requires the explicit durable readiness status. A missing/failed
  // readiness read renders NO claim — it must never be upgraded into
  // "approved" via the weaker clone-state fallback (WS7 claim-parity audit).
  const approved = status === "approved" || status === "amended";
  const waiting = status === "review_required";
  const statusLine = approved
    ? tb("brainApproved", { name })
    : waiting
      ? tb("brainReadyReview", { name })
      : inFlight
        ? tb("buildingBrain", { name })
        : status === "awaiting_required_inputs"
          ? tb("thingsNeeded")
          : null;

  return (
    <View style={{ gap: 14 }}>
      {changesStatus !== "success" ? <OptionalReadPanel status={changesStatus} error={changesError} onRetry={retryChanges} /> : null}
      {statusLine && (
        <ParentCard>
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <Text style={s.cardHead}>{statusLine}</Text>
            {clone != null && <Tag label={`v${clone.version}`} />}
          </View>
          {/* recorded profile changes — server-composed summaries of real durable events */}
          {changes.map((c) => (
            <Text
              key={c.id}
              style={[s.brainItem, highlightChangeId === c.id && s.brainItemHighlight]}
              accessibilityLabel={c.summary}
            >
              • {c.summary}
            </Text>
          ))}
        </ParentCard>
      )}
      <MobileButton label={t("watchBrain", { name })} onPress={() => setScreen("brain-clone-watch")} />
      {/* Web parity (LearnerTabs → /parent/learners/[id]/brain-profile): the
          parent's entry into the Virtual Brain Control Center — the governed
          profile rows + field-level corrections (review requests, never edits). */}
      {role === "parent" && detail?.kind === "learner" ? (
        <Pressable
          onPress={() =>
            navigate("brain-profile", {
              detail,
              intent: navIntent({
                canonicalPath: `/parent/learners/${detail.id}/brain-profile`,
                role: "parent",
                screen: "brain-profile",
                params: { learnerId: detail.id },
                parentDestination: "learner-detail",
              }),
            })
          }
          accessibilityRole="button"
          style={s.brainProfileLink}
        >
          <Text style={s.brainProfileLinkText}>{tb("reviewCorrect")}</Text>
        </Pressable>
      ) : null}
      {/* Web parity (LearnerTabs → /parent/learners/[id]/learning-profile): the
          Station J family learning-profile (D01 four-area Discovery). */}
      {role === "parent" && detail?.kind === "learner" ? (
        <Pressable
          onPress={() =>
            navigate("learning-profile", {
              detail,
              intent: navIntent({
                canonicalPath: `/parent/learners/${detail.id}/learning-profile`,
                role: "parent",
                screen: "learning-profile",
                params: { learnerId: detail.id },
                parentDestination: "learner-detail",
              }),
            })
          }
          accessibilityRole="button"
          style={s.brainProfileLink}
        >
          <Text style={s.brainProfileLinkText}>{ttabs("learningProfile")}</Text>
        </Pressable>
      ) : null}
      <View style={s.brainGrid}>
        <View style={[s.brainCol, { backgroundColor: C.successWash, borderColor: C.successBorder }]}>
          <Text style={[s.brainHead, { color: C.teal }]}>✦ {t("superpowers")}</Text>
          {brain.superpowers.map((x) => <Text key={x} style={s.brainItem}>• {x}</Text>)}
        </View>
        <View style={[s.brainCol, { backgroundColor: C.warnWash, borderColor: C.warnBorderSand }]}>
          <Text style={[s.brainHead, { color: C.warnInk }]}>◇ {t("supportAreas")}</Text>
          {brain.supportAreas.map((x) => <Text key={x} style={s.brainItem}>• {x}</Text>)}
        </View>
      </View>
      <ParentCard>
        <Text style={s.cardHead}>{t("howLearns", { name })}</Text>
        <Row k={t("tutorPersona")} v={brain.tutorPersona} />
        <Row k={t("sensory")} v={`${brain.sensory.pattern} · ${brain.sensory.sensitivities.join(", ")}`} />
        <Row k={t("focusWindow")} v={`${brain.attention.focusWindowMin} min · ${brain.attention.breakStyle}`} />
        <Row k={t("bestModalities")} v={brain.modalities.join(", ")} />
        <Row k={t("motivators")} v={brain.motivators.join(", ")} last />
      </ParentCard>
    </View>
  );
}
const Row = ({ k, v, last }: { k: string; v: string; last?: boolean }) => (
  <View style={[s.kvRow, !last && s.kvDivider]}>
    <Text style={s.kvKey}>{k}</Text>
    <Text style={s.kvVal} numberOfLines={2}>{v}</Text>
  </View>
);

/** Family history includes lesson runs as well as uploaded worksheets. */
function HomeworkHistory({ learnerId, learnerName, requestedRunId }: {
  learnerId: string;
  learnerName: string;
  requestedRunId: string | null;
}) {
  const runs = useData<LessonRun[]>(() => api.listLessonRuns(learnerId), [learnerId], []);
  const uploads = useData<HomeworkAssignment[]>(() => api.listHomework(learnerId), [learnerId], []);
  const { role, currentUser, navigate } = useApp();
  return <>
    {/* E2E-02: what the Homework Helper cannot do for this child right now, and what the parent can do. */}
    {role === "parent" && currentUser ? (
      <HomeworkHelperStatus
        parentId={currentUser.userId}
        learnerId={learnerId}
        learnerName={learnerName}
        onOpenPrivacy={() => navigate("privacy")}
      />
    ) : null}
    {uploads.status !== "success" && <OptionalReadPanel status={uploads.status} error={uploads.error} onRetry={uploads.reload} />}
    {runs.status !== "success" && <OptionalReadPanel status={runs.status} error={runs.error} onRetry={runs.reload} />}
    {(uploads.status === "success" || runs.status === "success") &&
      <HomeworkTab runs={runs.data ?? []} uploads={uploads.data ?? []} learnerId={learnerId}
        learnerName={learnerName} requestedRunId={requestedRunId} />}
  </>;
}

/**
 * Homework history (web /parent/learners/[id]/homework parity) with the
 * learner-pinned PIN handoff (P-15): Start/Continue on a run opens PIN entry
 * for EXACTLY this learner — the child the parent is looking at — and a
 * verified PIN flips the device into that learner's session, landing on the
 * run's tutor stage. A wrong or locked PIN surfaces the server's answer;
 * nothing ever falls back to the first learner on the roster.
 */
function HomeworkTab({
  runs,
  uploads,
  learnerId,
  learnerName,
  requestedRunId,
}: {
  runs: LessonRun[];
  uploads: HomeworkAssignment[];
  learnerId: string;
  learnerName: string;
  requestedRunId: string | null;
}) {
  const { role, currentUser, signInLearner, navigate } = useApp();
  const t = useTranslations("mobile.pages.learnerDetail");
  const th = useTranslations("parent.learnerProfile.homework");
  const tHw = useTranslations("learner.lesson.homework");
  const [pinFor, setPinFor] = React.useState<{ kind: "run"; run: LessonRun } | null>(null);
  const [pinError, setPinError] = React.useState<string | null>(null);

  const visibleUploads = uploads.filter((u) => u.status !== "CANCELLED");
  const cta = (status: string) => (status === "completed" ? th("view") : status === "in_progress" ? th("continue") : th("start"));

  const unlock = async (target: { kind: "run"; run: LessonRun }, pin: string) => {
    if (!currentUser) return;
    setPinError(null);
    // Exact learner, never substituted: the PIN is verified server-side for
    // THIS learnerId under THIS parent's account.
    const res = await signInLearner(currentUser.userId, learnerId, pin);
    if (res.ok) {
      // Signed in as the learner: land on the run's context — the tutor stage
      // for an open run; the learner home for a completed one.
      if (target.run.status === "completed") navigate("home", { mode: "reset" });
      else navigate("stage", { stageTutor: target.run.tutorId });
    } else {
      setPinError(t("pinWrong"));
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <ParentCard>
        <Text style={s.cardHead}>{t("tabHomework")}</Text>
        <Text style={s.cardSub} testID="learner-detail-homework-note">{th("note", { name: learnerName })}</Text>
        {visibleUploads.length === 0 && runs.length === 0 ? (
          // Honest empty (Prompt 3 defect 5): when there is genuinely no run,
          // say so — never fabricate a Start CTA — and offer a safe route to
          // available work (the learner's work surface).
          <View testID="learner-detail-homework-empty">
            <Text style={s.cardSub}>{th("empty")}</Text>
            <Pressable
              onPress={() => navigate("learner-work")}
              accessibilityRole="button"
              style={[s.runCta, { alignSelf: "flex-start", marginTop: 8 }]}
            >
              <Text style={s.runCtaText}>{t("viewWork")}</Text>
            </Pressable>
          </View>
        ) : (
          <View>
            {visibleUploads.map((hw, i) => {
              const domain = resolveHomeworkStudioDomain({
                subject: hw.subject,
                detectedSubject: hw.detectedSubject ?? null,
              });
              const titleText = tHw("reviewTitle", { subject: domain.label });
              const subText = tHw("continueItem", { subject: domain.label, count: hw.problemCount });
              const tagLabel =
                hw.status === "COMPLETED" ? t("done") : hw.status === "IN_PROGRESS" ? t("active") : t("ready");
              const tagTone =
                hw.status === "COMPLETED" ? "ok" : hw.status === "IN_PROGRESS" ? "info" : "warn";
              return (
                <View
                  key={hw.id}
                  testID={`learner-detail-uploaded-homework-${hw.id}`}
                  style={[
                    { gap: 8, paddingVertical: 10 },
                    (i < visibleUploads.length - 1 || runs.length > 0) && s.kvDivider,
                  ]}

                >
                  <View style={s.teamRow}><View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.teamName} numberOfLines={1}>{titleText}</Text>
                    <Text style={s.teamEmail} numberOfLines={1}>{subText}</Text>
                  </View>
                  <Tag label={tagLabel} tone={tagTone} /></View>
                  {role === "parent" ? (
                    <HomeworkReviewButton assignmentId={hw.id} />
                  ) : null}
                </View>
              );
            })}
            {runs.map((run, i) => {
              const highlighted = requestedRunId === run.id;
              return (
                <View
                  key={run.id}
                  style={[
                    s.teamRow,
                    i < runs.length - 1 && s.kvDivider,
                    highlighted && s.runHighlight,
                  ]}
                  accessibilityLabel={`${run.title} — ${run.status.replace("_", " ")}`}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.teamName} numberOfLines={1}>{run.title}</Text>
                    <Text style={s.teamEmail} numberOfLines={1}>{run.subject.toUpperCase()} · {run.status.replace("_", " ")}</Text>
                  </View>
                  {role === "parent" ? (
                    <Pressable
                      onPress={() => { setPinError(null); setPinFor({ kind: "run", run }); }}
                      accessibilityRole="button"
                      accessibilityLabel={`${cta(run.status)}: ${run.title}`}
                      testID={run.status === "ready" ? "learner-detail-homework-start" : undefined}
                      style={s.runCta}
                    >
                      <Text style={s.runCtaText}>{cta(run.status)}</Text>
                    </Pressable>
                  ) : (
                    <Tag label={run.status === "completed" ? t("done") : run.status === "in_progress" ? t("active") : t("ready")} tone={run.status === "completed" ? "ok" : run.status === "in_progress" ? "info" : "warn"} />
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ParentCard>
      <Modal visible={pinFor != null} animationType="slide" onRequestClose={() => setPinFor(null)}>
        <View style={{ flex: 1, backgroundColor: C.bg }}>
          {pinFor ? (
            // The PIN gate is pinned to THIS pane's learnerId — a gate opened
            // for a specific learner NEVER falls back to roster order (§04.4).
            <PinGate
              name={learnerName}
              learnerId={learnerId}
              bg={C.actionBg}
              onUnlock={(pin) => void unlock(pinFor, pin)}
              error={pinError ?? undefined}
              onExit={() => { setPinFor(null); setPinError(null); }}
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

/** REAL gradebook rows from the shared learner-scoped read model (P-16). */
function GradebookTab({ book, loading }: { book: ParentGradebook | null; loading: boolean }) {
  const t = useTranslations("parent.learnerProfile.gradebook");
  if (loading) return null;
  const rows = book?.rows ?? [];
  const summary = book?.summary;
  const statusLabel = (st: string) =>
    st === "graded" ? t("graded") : st === "missing" ? t("missing") : st === "not_graded" ? t("notGraded") : t("assigned");
  const tone = (st: string): "ok" | "warn" | "info" => (st === "graded" ? "ok" : st === "missing" ? "warn" : "info");
  return (
    <View style={{ gap: 14 }}>
      <ParentCard>
        <Text style={s.cardHead}>{t("title")}</Text>
        <Text style={s.cardSub}>{t("subtitle")}</Text>
        {summary?.weightedPct != null ? (
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10, marginBottom: 8 }}>
            <Text style={s.bigPct}>{summary.weightedPct}%</Text>
            <Text style={[s.pct, { color: C.actionBg, marginBottom: 7 }]}>{summary.letterGrade}</Text>
          </View>
        ) : null}
        <View style={s.chips}>
          {(summary?.byCategory ?? []).map((c) => (
            <View key={c.name} style={s.chip}>
              <Text style={s.chipText}>{c.name} · {c.avgPct}% · {t("gradedOf", { graded: c.gradedCount, total: c.assignmentCount })}</Text>
            </View>
          ))}
        </View>
      </ParentCard>
      {rows.length === 0 ? (
        <ParentCard><Text style={s.cardSub}>{t("noTeacherGrades")}</Text></ParentCard>
      ) : (
        <ParentCard>
          {rows.map((r, i) => (
            <View key={r.assignmentId} style={[{ paddingVertical: 10 }, i < rows.length - 1 && s.kvDivider]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.teamName} numberOfLines={1}>{r.title}</Text>
                  <Text style={s.teamEmail} numberOfLines={1}>
                    {r.categoryName}
                    {r.dueDate ? ` · ${t("due")} ${new Date(r.dueDate).toLocaleDateString()}` : ""}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end", gap: 3 }}>
                  <Text style={s.teamName}>
                    {r.pointsEarned != null ? `${r.pointsEarned}/${r.maxPoints}` : `—/${r.maxPoints}`}
                    {r.pct != null ? `  ${r.pct}% ${r.letterGrade}` : ""}
                  </Text>
                  <Tag label={statusLabel(r.status)} tone={tone(r.status)} />
                </View>
              </View>
              {r.teacherNotes ? (
                <View style={s.feedbackBox}>
                  <Text style={s.feedbackLabel}>{t("feedback")}</Text>
                  <Text style={s.feedbackText}>{r.teacherNotes}</Text>
                </View>
              ) : null}
            </View>
          ))}
        </ParentCard>
      )}
    </View>
  );
}

function OptionalReadPanel({
  status,
  error,
  onRetry,
}: {
  status: "loading" | "error" | "success";
  error?: { code?: string | number; message?: string };
  onRetry: () => void;
}) {
  if (status === "success") return null;
  const state = resultState({ status, error, reload: onRetry });
  const expiredSession = ["401", "SVC_401"].includes(String(error?.code ?? "").toUpperCase());
      const kind = state.kind === "error" && !expiredSession ? "unavailable" : state.kind ?? "unavailable";
      return (
        <View>
          {state.connection
            ? <MobileConnectionBanner {...state.connection} />
            : <ParentResultPanel kind={kind} onRetry={onRetry} />}
        </View>
      );
}

function Team({ team, name, onManage }: { team?: TeamMember[]; name: string; onManage: () => void }) {
  const t = useTranslations("mobile.pages.learnerDetail");
  const tones: Record<string, "ok" | "warn" | "info"> = { contributed: "ok", accepted: "info", invited: "warn" };
  return (
    <View style={{ gap: 14 }}>
      <ParentCard>
        <Text style={s.cardHead}>{t("careTeam", { name })}</Text>
        <Text style={s.cardSub}>{t("careTeamSub")}</Text>
        {(team ?? []).map((m, i) => (
          <View key={m.id} style={[s.teamRow, i < (team!.length - 1) && s.kvDivider]}>
            <Avatar text={initialsFor(m.name)} size={38} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.teamName} numberOfLines={1}>{m.name}</Text>
              <Text style={s.teamEmail} numberOfLines={1}>{m.email}</Text>
            </View>
            <Tag label={m.status} tone={tones[m.status] ?? "info"} />
          </View>
        ))}
      </ParentCard>
      <MobileButton label={t("manageCareTeam")} onPress={onManage} />
    </View>
  );
}

const s = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 12 },
  backText: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.muted },
  head: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  name: { fontFamily: FONT.heading,  fontSize: 22, color: C.ink },
  meta: { fontSize: 12, color: C.muted, marginTop: 2 },
  tabsWrap: { marginHorizontal: -4 },
  tab: { paddingHorizontal: 15, paddingVertical: 9, borderRadius: 8, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  tabActive: { backgroundColor: C.actionBg, borderColor: C.actionBg },
  tabText: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.muted },
  tabTextActive: { color: C.actionFg },
  inviteTitle: { fontFamily: FONT.heading,  fontSize: 16, color: C.ink },
  inviteSub: { fontSize: 12, color: C.muted, marginTop: 3 },
  inviteLabel: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.ink2, marginBottom: 8 },
  inviteInput: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 14, height: 46, fontSize: 14, color: C.ink, fontFamily: FONT.adultBold },
  inviteBanner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 11, marginTop: 12 },
  inviteBannerText: { color: C.teal, fontFamily: FONT.adultExtraBold, fontSize: 14 },
  inviteCancel: { textAlign: "center", fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.muted, paddingVertical: 12 },
  kpiRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpi: { flexGrow: 1, flexBasis: "47%", backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 13 },
  kpiLabel: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.muted },
  kpiValue: { fontFamily: FONT.heading,  fontSize: 22, color: C.ink, marginTop: 2 },
  kpiSub: { fontSize: 12, color: C.muted, fontFamily: FONT.adultBold },
  cardHead: { fontFamily: FONT.headingMd,  fontSize: 16, color: C.ink, marginBottom: 6 },
  cardSub: { fontSize: 12, color: C.muted, marginBottom: 6, lineHeight: 19, fontFamily: FONT.adultRegular },
  focusRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7 },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 6 },
  focusText: { flex: 1, fontSize: 14, color: C.ink2, fontFamily: FONT.adultBold },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 2 },
  chip: { backgroundColor: C.primaryWash, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { color: C.actionBg, fontFamily: FONT.adultExtraBold, fontSize: 12 },
  glanceRow: { flexDirection: "row", gap: 10, marginTop: 8 },
  glance: { flex: 1, alignItems: "center", backgroundColor: C.primaryWash, borderRadius: 8, paddingVertical: 12 },
  glanceNum: { fontFamily: FONT.heading,  fontSize: 22, color: C.actionBg },
  glanceLabel: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.muted, marginTop: 2 },
  goalTitle: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink, marginBottom: 3 },
  pct: { fontFamily: FONT.adultExtraBold, fontSize: 14 },
  evid: { fontSize: 12, color: C.muted, fontFamily: FONT.adultBold },
  next: { fontSize: 12, color: C.muted, marginTop: 7, fontFamily: FONT.adultBold },
  /** An unmeasured goal states the absence; it never borrows a bar colour. */
  pctUnknown: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted },
  stale: { fontSize: 12, color: C.warnInk, marginTop: 6, fontFamily: FONT.adultBold },
  track: { height: 8, borderRadius: 12, backgroundColor: C.slateBorderSoft, overflow: "hidden" },
  fill: { height: 8, borderRadius: 12 },
  bigPct: { fontFamily: FONT.heading,  fontSize: 32, color: C.ink },
  delta: { fontSize: 12, color: C.teal, fontFamily: FONT.adultExtraBold, marginBottom: 6 },
  subjName: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.ink2 },
  monRow: { flexDirection: "row", gap: 10, marginTop: 10 },
  monCell: { flex: 1, backgroundColor: C.primaryWash, borderRadius: 8, padding: 11 },
  monValue: { fontFamily: FONT.headingMd,  fontSize: 14, color: C.actionBg },
  monLabel: { fontSize: 12, color: C.muted, fontFamily: FONT.adultBold, marginTop: 2 },
  stdCode: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink },
  stdDesc: { fontSize: 12, color: C.muted, fontFamily: FONT.adultBold },
  editBtn: { alignSelf: "flex-start", borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 14, minHeight: TARGET.min, justifyContent: "center", marginTop: 10 },
  editBtnText: { color: C.actionBg, fontFamily: FONT.adultExtraBold, fontSize: 12 },
  runHighlight: { borderWidth: 1.5, borderColor: C.actionBg, borderRadius: 8, paddingHorizontal: 10, marginHorizontal: -10 },
  runCta: { borderWidth: 1, borderColor: C.actionBg, borderRadius: 8, paddingHorizontal: 13, minHeight: 38, justifyContent: "center" },
  runCtaText: { color: C.actionBg, fontFamily: FONT.adultExtraBold, fontSize: 12 },
  feedbackBox: { backgroundColor: C.primaryWash, borderRadius: 8, padding: 10, marginTop: 8 },
  feedbackLabel: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.actionBg },
  feedbackText: { fontSize: 12, color: C.ink2, marginTop: 2, fontFamily: FONT.adultRegular },
  brainGrid: { flexDirection: "row", gap: 12 },
  brainItemHighlight: { backgroundColor: C.warnWash, borderRadius: 6, paddingHorizontal: 4 },
  brainProfileLink: { alignSelf: "flex-start", borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  brainProfileLinkText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.actionBg },
  brainCol: { flex: 1, borderWidth: 1, borderRadius: 8, padding: 13 },
  brainHead: { fontFamily: FONT.adultExtraBold, fontSize: 12, marginBottom: 7 },
  brainItem: { fontSize: 12, color: C.ink2, fontFamily: FONT.adultBold, marginBottom: 4 },
  kvRow: { paddingVertical: 9 },
  kvDivider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  kvKey: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.muted },
  kvVal: { fontSize: 14, color: C.ink2, fontFamily: FONT.adultBold, marginTop: 2 },
  teamRow: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 10 },
  teamName: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink },
  teamEmail: { fontSize: 12, color: C.muted },
});

/** RT-04 (lead addendum): the learner's recent Feelings check-ins, read through the Special Needs route. */
export function RecentFeelingsCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("mobile.pages.learnerDetail");
  const tf = useTranslations("mobile.pages.specialNeeds");
  const r = useData(() => api.getSpecialNeeds(learnerId), [learnerId], null);
  if (r.status !== "success") return null;
  const items = r.data?.recentCheckins ?? [];
  const recheckPending = r.data?.readingMasteryRecheck?.status === "pending";
  return (
    <View testID="learner-detail-feelings" style={{ marginTop: 16 }}>
      {recheckPending && (
        <View
          testID="learner-detail-reading-recheck"
          accessibilityRole="summary"
          style={{
            marginBottom: 12,
            padding: 12,
            borderRadius: 10,
            backgroundColor: C.warnWash,
            borderWidth: 1,
            borderColor: C.warnBorderSand,
          }}
        >
          <Text style={{ fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink }}>
            {t("readingRecheckTitle")}
          </Text>
          <Text style={{ color: C.ink2, fontSize: 13, marginTop: 4 }}>
            {t("readingRecheckBody")}
          </Text>
        </View>
      )}
      <Text style={{ fontFamily: FONT.headingMd, fontSize: 17, color: C.ink }}>{t("feelingsTitle")}</Text>
      {items.length === 0 ? (
        <Text testID="learner-detail-feelings-empty" style={{ color: C.muted, marginTop: 6 }}>{t("feelingsEmpty")}</Text>
      ) : (
        items.map((c) => (
          <View key={`${c.code}-${c.at}`} testID="learner-detail-feeling-row" style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.divider }}>
            <Text style={{ color: C.ink, fontWeight: "700" }}>{tf(`feeling.${c.code}`)}</Text>
            <Text style={{ color: C.muted }}>{new Date(c.at).toLocaleString()}</Text>
          </View>
        ))
      )}
    </View>
  );
}
