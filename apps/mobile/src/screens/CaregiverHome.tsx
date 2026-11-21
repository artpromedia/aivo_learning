import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS, ART, SPACE, WARM_CHROME } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, LearnerEngagement } from "@mobile/shared";
import type { ActivityEvent, Conversation, HomeworkAssignment, Session } from "@/lib/contracts/types";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { present, useData } from "@mobile/useData";
import { getCompleteRoleTaskFeed } from "@mobile/lib/roleTaskPagination";
import { hasKind, hasUnreadableKinds, unreadableFeed, type RoleTask } from "@aivo/role-tasks";
import { MobileCard, MobileState } from "@mobile/components/mobile-foundation";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";

import { getCaregiverEffective, hasPermission, listCaregiverLearners, type CaregiverLearnerRef } from "@mobile/caregiverScope";
import type { EffectivePermissionResult } from "@/lib/contracts/learner-permissions";
import type { Result } from "@/lib/contracts/types";
import { AccessRestrictedState, HomeContextHeader, HomeSectionHeader, HomeSkeleton, PartialDataState, PrimaryActionCard, PriorityInbox } from "@mobile/components/home/HomeKit";
import { isOpenHomework, resolveCaregiverPrimary, sourceState, type HomeTask } from "@/components/home/contract";
import { presentCaregiverPrimary } from "@/components/home/presenters";
import { resolveTaskAction, type ResolvedTaskAction } from "@/components/home/task-actions";
import { navIntent } from "@mobile/routeParity";

/** Local calendar-day check for the "shared update today" ladder input (same
 *  client-side comparison web CaregiverHomeV2 performs). */
const isToday = (iso: string) => {
  const d = new Date(iso);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
};

/** The cheer buttons. `key` resolves the caregiver-facing label AND the message
 *  body that is sent, so the family receives it in the caregiver's language
 *  rather than the English literal this used to hardcode. */
const CHEERS = [
  { key: "cheerGreatJob", bg: C.warnWashAmber },
  { key: "cheerKeepGoing", bg: ART.indigo100 },
  { key: "cheerSoProud", bg: ART.pink100 },
  { key: "cheerLoveYou", bg: C.dangerWashStrong },
];

export function CaregiverHome(_props: { tablet?: boolean }) {
  const tc = useTranslations("common");
  const errorText = useErrorText();
  const tx = useTranslations("mobile.caregiverExtras");
  const t = useTranslations("mobile.pages.caregiverHome");
  // Shared web catalog keys (caregiver.home.*) — e.g. the no-thread cheer copy.
  const tch = useTranslations("caregiver.home");
  const hc = useTranslations("home.common");
  const { navigate, activeLearnerId, setActiveLearnerId } = useApp();
  const [allLearners, setAllLearners] = React.useState(false);
  const openResolvedTask = (action: ResolvedTaskAction) => {
    if (action.status !== "ok") return;
    // Route-intent contract (audit check 7): the CTA's canonical path is
    // restated here from the literal templates the caregiver feed's three
    // destinations instantiate (ROLE_TASK_ACTION_DESTINATIONS via
    // createRoleTaskAction) — byte-identical to action.href, but statically
    // auditable against the caregiver parity table. Every id below was
    // already validated by resolveTaskAction (status "ok" guarantees it).
    const p = action.native.params;
    let href = action.href;
    if (action.actionId === "respond_observation") {
      href = `/caregiver/observations/respond/${encodeURIComponent(p.requestId ?? "")}?learner=${encodeURIComponent(p.learnerId ?? "")}`;
    } else if (action.actionId === "open_assignment") {
      href = `/caregiver/assignments?learner=${encodeURIComponent(p.learnerId ?? "")}&assignment=${encodeURIComponent(p.assignmentId ?? "")}`;
    } else if (action.actionId === "open_schedule") {
      href = `/caregiver/sessions?learner=${encodeURIComponent(p.learnerId ?? "")}&session=${encodeURIComponent(p.sessionId ?? "")}`;
    }
    navigate(action.native.screen, {
      intent: navIntent({
        canonicalPath: href,
        role: "caregiver",
        screen: action.native.screen,
        params: action.native.params,
        query: action.native.query,
      }),
    });
  };
  const openTask = (task: RoleTask) => openResolvedTask(resolveTaskAction(task));
  const caregiverId = useSessionUserId();
  // CGV-01: a caregiver's learners come from their ACCEPTED access grants —
  // the same resolver web's CaregiverScope uses — never from a parent-style
  // roster read. The grant list is re-fetched on every mount, so a revoked or
  // suspended grant disappears at the next read (no client-cached authority).
  const grantRefs = useData<CaregiverLearnerRef[]>(() => listCaregiverLearners(), [caregiverId], []);
  const list = grantRefs.data ?? [];
  // The pick lives in the APP context (the same activeLearnerId every other
  // caregiver surface reads through useGuardianLearners) — a home-local
  // useState meant the home's explicit pick evaporated on the very next
  // screen and Progress/Assignments/Reports each asked again (nightly 525,
  // caregiver-restricted-section: Reports stuck on "Choose a learner" after
  // the home pick). Guarded by grant membership so a stale id from an
  // earlier session or a revoked grant can never scope a read.
  const activeId = activeLearnerId && list.some((l) => l.learnerId === activeLearnerId) ? activeLearnerId : null;
  const setActiveId = setActiveLearnerId;
  // Canonical selection policy (same as useGuardianLearners): an explicit
  // choice wins; a SINGLE grant auto-selects; MULTIPLE grants with no explicit
  // choice select NOTHING — the switcher above the fold forces a deliberate
  // pick, so no cross-learner read is ever implicit (PR3-P1-07). An empty
  // grant list renders the honest ask-the-family empty state below.
  const learnerId = activeId ?? (list.length === 1 ? list[0].learnerId : null);
  const mustChoose = !activeId && list.length > 1;
  // CGV-03: per-learner sections render only what this caregiver's grants
  // allow — the same permission keys web's PermissionGuarded checks.
  const effective = useData<EffectivePermissionResult | null>(
    () => (learnerId ? getCaregiverEffective(learnerId) : Promise.resolve({ status: "success" as const, data: null })),
    [learnerId],
    null,
  );
  const can = (key: string) => hasPermission(effective.data ?? undefined, key);
  const withLearner = <T,>(fetcher: (id: string) => Promise<Result<T>>, empty: T) =>
    learnerId ? fetcher(learnerId) : Promise.resolve({ status: "success" as const, data: empty });
  const learner = useData<Learner | undefined>(() => withLearner((id) => api.getLearner(id), undefined), [learnerId], undefined);
  /**
   * GL-F08: the real task feed. `observationRequested` was a hardcoded
   * `false`; the feed states openly that nothing produces that kind.
   */
  const tasks = useData<api.RoleTaskFeed>(
    () => allLearners ? getCompleteRoleTaskFeed("caregiver") : learnerId ? getCompleteRoleTaskFeed("caregiver", learnerId) : present(unreadableFeed("caregiver", "learner_not_selected")),
    [learnerId, allLearners],
    unreadableFeed("caregiver", "not loaded yet"),
  );
  const engagement = useData<LearnerEngagement>(() => withLearner((id) => api.getLearnerEngagement(id), undefined as never), [learnerId], undefined as never);
  const activity = useData<ActivityEvent[]>(() => withLearner((id) => api.getActivityFeed(id), []), [learnerId], []);
  /**
   * GL-F07: threads for the ACTIVE LEARNER, filtered server-side.
   *
   * This used to fetch every thread the caregiver belongs to and then send
   * to `conversations.data?.[0]` — the most recently active one, whoever it
   * was about — while the banner named the selected learner. A caregiver
   * with several learners could send to a different valid thread than the
   * one reported back.
   */
  const conversations = useData<Conversation[]>(
    () => grantRefs.status === "success" ? (learnerId ? api.listConversations(learnerId) : api.listConversations()) : Promise.resolve({ status: "success" as const, data: [] as Conversation[] }),
    [grantRefs.status, learnerId],
    [],
  );
  const learnerThreads = React.useMemo(
    () => (conversations.data ?? []).filter((c) => c.learnerId === learnerId),
    [conversations.data, learnerId],
  );
  const [chosenThreadId, setChosenThreadId] = React.useState<string | null>(null);

  // A thread chosen for a previous learner is not a destination for this one.
  React.useEffect(() => {
    setChosenThreadId((current) =>
      current && learnerThreads.some((c) => c.id === current) ? current : null,
    );
  }, [learnerId, learnerThreads]);

  /**
   * Exactly one thread → that is the destination. More than one → the
   * caregiver chooses; guessing is the defect.
   */
  const destination =
    learnerThreads.length === 1
      ? learnerThreads[0]
      : (learnerThreads.find((c) => c.id === chosenThreadId) ?? null);
  // Shared-support parity with web CaregiverHomeV2: homework and sessions
  // drive the primary-action ladder; goals/reports live in their tabs.
  const homework = useData<HomeworkAssignment[]>(() => withLearner((id) => api.listHomework(id), []), [learnerId], []);
  const sessions = useData<Session[]>(() => withLearner((id) => api.listSessions(id), []), [learnerId], []);
  const [sent, setSent] = React.useState<Set<string>>(new Set());
  const [sending, setSending] = React.useState<Set<string>>(new Set());
  const cheerInFlight = React.useRef(new Set<string>());
  const [banner, setBanner] = React.useState<{ message: string; tone: "success" | "warning" | "error" } | null>(null);
  const timers = React.useRef<ReturnType<typeof setTimeout>[]>([]);

  React.useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  const name = learner.data?.firstName ?? tc("aLearner");
  const e = engagement.data;

  const cheer = async (label: string) => {
    if (sent.has(label) || !destination || !learnerId) return;
    if (learnerThreads.length === 0) {
      // Localized via the SAME catalog key web's cheer flow uses — this used
      // to be a hardcoded English literal.
      setBanner({ message: tch("cheerNoThread"), tone: "warning" });
      return;
    }
    if (!destination) {
      setBanner({ message: tch("cheerChooseThread"), tone: "warning" });
      return;
    }
    // Captured BEFORE the await: if the active learner changes mid-flight,
    // the banner must name who actually received it.
    const sentTo = destination.name;
    const capturedLearnerId = learnerId;
    const capturedThreadId = destination.id;
    const requestKey = `${capturedLearnerId}:${capturedThreadId}`;
    if (cheerInFlight.current.has(requestKey)) return;
    cheerInFlight.current.add(requestKey);
    setSending((current) => new Set(current).add(requestKey));
    setBanner(null);
    try {
      const res = await api.sendMessage(capturedThreadId, label, capturedLearnerId);
      if (res.status === "success") {
        setSent((s) => new Set(s).add(label));
        setBanner({ message: tch("cheerSentTo", { thread: sentTo }), tone: "success" });
        timers.current.push(setTimeout(() => setSent((s) => { const n = new Set(s); n.delete(label); return n; }), 2000));
      } else {
        setBanner({
          message: res.error?.code === "learner_mismatch"
            ? tch("cheerLearnerMismatch")
            : (errorText(res.error, t("sendFailed"))),
          tone: "error",
        });
      }
    } catch {
      setBanner({ message: errorText(null, t("sendFailed")), tone: "error" });
    } finally {
      cheerInFlight.current.delete(requestKey);
      setSending((current) => { const next = new Set(current); next.delete(requestKey); return next; });
    }
  };

  // Board 1k: a permission-aware SUPPORT view, not a smaller parent
  // dashboard (the legacy banner+KPI home retired in the W6 cleanup). The
  // grant policy above is untouched: explicit pick when >1 grant, no
  // learner-scoped read before the pick (withLearner guard).
  const canProgress = can("caregiver.progress.view");
  const canAssignments = can("caregiver.assignments.view");
  const canSchedule = can("caregiver.schedule.view");
  const canReports = can("caregiver.reports.view");
  const canMessage = can("caregiver.message.teacher") || can("caregiver.message.therapist");
  const permsReady = effective.status === "success" && !!effective.data;

  const scopeLabels = [
    canProgress ? t("scope.progress") : null,
    canAssignments ? t("scope.assignments") : null,
    canSchedule ? t("scope.schedule") : null,
    canReports ? t("scope.reports") : null,
  ].filter((v): v is string => v !== null);

  // "Today's shared assignment to support" (doc 08): only OPEN assignments
  // created today drive the rung — never COMPLETED/FAILED or last week's.
  const hwList = (homework.data ?? []).filter(
    (a) => isOpenHomework(a.status) && isToday(a.createdAt),
  );
  const nextSession = (sessions.data ?? [])
    .filter((ss) => new Date(ss.startsAt).getTime() >= Date.now())
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0];
  const todaysUpdate = (activity.data ?? []).find((u) => isToday(u.occurredAt));

  const taskFeed = tasks.data ?? null;
  const primaryKind = resolveCaregiverPrimary({
    /**
     * GL-F08: observation_requested has NO producer anywhere in the platform
     * — nothing writes a caregiver observation REQUEST. The feed reports
     * that explicitly and this stays UNDEFINED, rather than the hardcoded
     * `false` that said the same thing while hiding the gap.
     */
    observationRequested: taskFeed ? hasKind(taskFeed, "observation_requested") : undefined,
    sharedAssignmentToday: canAssignments
      ? (taskFeed ? hasKind(taskFeed, "shared_assignment_today") : hwList.length > 0)
      : false,
    upcomingSession: canSchedule
      ? (taskFeed ? hasKind(taskFeed, "upcoming_session") : !!nextSession)
      : false,
    unreadSharedUpdate: canProgress && !!todaysUpdate,
  });
  const primaryPresentation = presentCaregiverPrimary(primaryKind, taskFeed);
  const primaryTask = primaryPresentation.task;
  const primaryAction = primaryPresentation.action;

  const primary =
    // R19: observation_requested HAS a producer now (role_task_requests) —
    // the top rung of the ladder finally reaches, and it lands on the task
    // respond flow rather than a generic tab.
    primaryKind === "observationRequested" ? (
      <PrimaryActionCard
        flat
        icon="notes"
        title={t("primaryObservationTitle", { name: primaryTask?.learnerName ?? name })}
        why={t("primaryObservationWhy")}
        ctaLabel={primaryAction?.status === "ok" ? t("primaryObservationCta") : hc("taskCannotOpenYet")}
        disabled={primaryAction?.status !== "ok"}
        onAct={() => primaryTask && openTask(primaryTask)}
      />
    ) : primaryKind === "sharedAssignment" && primaryTask ? (
      <PrimaryActionCard
        flat
        icon="resources"
        title={t("primaryAssignmentTitle", { name: primaryTask.learnerName ?? name })}
        why={tch(primaryTask.labelKey, {
          ...(primaryTask.labelParams ?? {}),
          learner: primaryTask.learnerName ?? name,
        })}
        ctaLabel={primaryAction?.status === "ok" ? t("primaryAssignmentCta") : hc("taskCannotOpenYet")}
        disabled={primaryAction?.status !== "ok"}
        onAct={() => openTask(primaryTask)}
      />
    ) : primaryKind === "upcomingSession" && primaryTask ? (
      <PrimaryActionCard
        flat
        icon="calendar"
        title={t("primarySessionTitle", { name: primaryTask.learnerName ?? name })}
        why={tch(primaryTask.labelKey, {
          ...(primaryTask.labelParams ?? {}),
          learner: primaryTask.learnerName ?? name,
        })}
        ctaLabel={primaryAction?.status === "ok" ? t("primarySessionCta") : hc("taskCannotOpenYet")}
        disabled={primaryAction?.status !== "ok"}
        onAct={() => openTask(primaryTask)}
      />
    ) : primaryKind === "sharedUpdate" && todaysUpdate ? (
      <PrimaryActionCard
        flat
        icon="progress"
        title={t("primaryUpdateTitle", { name })}
        why={todaysUpdate.text}
        ctaLabel={t("primaryUpdateCta")}
        onAct={() => navigate("progress")}
      />
    ) : (
      <PrimaryActionCard
        flat
        icon="messages"
        title={t("primaryCheerTitle", { name })}
        why={t("primaryCheerWhy")}
        ctaLabel={t("primaryCheerCta")}
        onAct={() => navigate("messages")}
      />
    );

  const taskRows: HomeTask[] = (taskFeed?.tasks ?? []).map((task) => {
    const action = resolveTaskAction(task);
    const learnerName = task.learnerName ?? tc("aLearner");
    return {
      id: task.id,
      taskKind: task.kind,
      taskAction: action,
      roleTask: task,
      category: "due",
      icon: task.kind === "observation_requested" ? "notes" : task.kind === "upcoming_session" ? "calendar" : "resources",
      title: tch(task.labelKey, { ...(task.labelParams ?? {}), learner: learnerName }),
      context: allLearners || task.learnerId !== learnerId ? hc("forLearner", { name: learnerName }) : learnerName,
      actionLabel: action.status === "ok" ? hc("openTask") : hc("taskCannotOpenYet"),
      disabled: action.status !== "ok",
      disabledMessage: action.status !== "ok" ? hc("taskCannotOpenYet") : undefined,
    };
  });

  if (grantRefs.status === "error") return <MobileState kind="unavailable" onRetry={grantRefs.reload} />;

  return (
    <View>
      <HomeContextHeader greeting={t("hi")} />

      {/* Grant chips: the existing explicit-pick mechanism (PR3-P1-07). */}
      {list.length > 1 ? (
        <View style={s.switchRow} accessibilityRole="tablist">
          {list.map((l) => (
            <LearnerChip
              key={l.learnerId}
              learnerId={l.learnerId}
              active={l.learnerId === learnerId}
              onPress={() => setActiveId(l.learnerId)}
            />
          ))}
        </View>
      ) : null}

      {banner ? (
        <View
          style={[s.banner, WARM_CHROME && s.bannerRow, WARM_CHROME && bannerTones[banner.tone].container]}
          accessibilityLiveRegion="polite"
        >
          {WARM_CHROME ? (
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Icon name={bannerTones[banner.tone].icon} color={bannerTones[banner.tone].color} size={16} />
            </View>
          ) : null}
          <Text style={[s.bannerText, WARM_CHROME && { color: bannerTones[banner.tone].color, flexShrink: 1, fontWeight: "normal", fontFamily: WARM_CHROME.bodyFont }]}>{banner.message}</Text>
        </View>
      ) : null}

      {/* No ACCEPTED grants → the honest ask-the-family state. */}
      {grantRefs.status === "success" && list.length === 0 ? (
        <MobileCard style={{ marginTop: SPACE.xs }}>
          <Text style={s.cardHead}>{tx("noneSharedTitle")}</Text>
          <Text style={s.cardSub}>{tx("noneSharedBody")}</Text>
        </MobileCard>
      ) : null}

      {/* Multiple grants, none chosen: force the explicit pick — nothing
          learner-scoped mounts until the caregiver selects. */}
      {mustChoose ? (
        <MobileCard style={{ marginTop: SPACE.xs }}>
          <Text style={s.cardHead}>{tx("chooseLearnerTitle")}</Text>
          <Text style={s.cardSub}>{tx("chooseLearnerBody")}</Text>
        </MobileCard>
      ) : null}

      {grantRefs.status === "loading" || (learnerId && effective.status === "loading") ? <HomeSkeleton /> : null}

      {/* The effective-permission read failed: an honest degraded state with
          retry — never a guessed scope and never silently empty. */}
      {learnerId && effective.status === "error" ? (
        <PartialDataState message={t("accessUnavailable")} onRetry={effective.reload} />
      ) : null}

      {learnerId && permsReady ? (
        <>
          {/* Scope chip (audit C1): ONE quiet pill naming what IS shared,
              built from the REAL granted keys — the permanent amber banner
              is gone (this screen models no suspended/revoked state; a
              revoked grant simply disappears from the grant list). */}
          {scopeLabels.length > 0 ? (
            <View style={s.scopeChip} accessibilityRole="text">
              <Text style={s.scopeChipText}>{t("scope.summary", { list: scopeLabels.join(" · ") })}</Text>
            </View>
          ) : null}

          {primary}

          {/* Week summary — narrative from REAL engagement fields only.
              Replaces the legacy zero-defaulted KPI grid (audit C2): a
              failed read degrades in place, never renders `?? 0`. */}
          {canProgress ? (
            <MobileCard style={{ marginTop: 14 }}>
              <HomeSectionHeader title={t("weekTitle")} />
              {engagement.status === "loading" ? (
                <MobileState kind="loading" />
              ) : engagement.status === "success" && e ? (
                <Text style={s.weekNarrative}>
                  {t("weekNarrative", { name, days: e.week.filter((d) => d.active).length })}
                </Text>
              ) : (
                <PartialDataState message={t("weekUnavailable")} onRetry={engagement.reload} />
              )}
              {/* Recent shared updates — the history the legacy home listed;
                  renders only real rows (a failed read shows nothing extra,
                  the narrative/degraded state above stays authoritative). */}
              {(activity.data ?? []).slice(0, 3).map((u) => (
                <View key={u.id} style={s.recentUpdateRow}>
                  <Text style={s.recentUpdateText} numberOfLines={2}>
                    {u.text}
                  </Text>
                  <Text style={s.recentUpdateWhen}>{new Date(u.occurredAt).toLocaleString()}</Text>
                </View>
              ))}
            </MobileCard>
          ) : null}

          {/* Upcoming session row — only when permitted, one exists, and it
              was not already promoted to L1. */}
          {canSchedule && nextSession && primaryKind !== "upcomingSession" ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${nextSession.title} — ${new Date(nextSession.startsAt).toLocaleString()}`}
              onPress={() => navigate("sessions")}
              style={({ pressed }) => [s.upcomingRow, pressed && { opacity: 0.9 }]}
            >
              <View style={s.upcomingContent}>
                <Icon name="calendar" size={16} color={C.primary} />
                <Text style={s.upcomingText}>{nextSession.title} — {new Date(nextSession.startsAt).toLocaleString()}</Text>
              </View>
            </Pressable>
          ) : null}

          {/* Cheers: exactly TWO chips on the recomposed home; same real
              send mechanics (listConversations → sendMessage). */}
          {canMessage ? (
            <MobileCard style={{ marginTop: 14 }}>
              <Text style={s.cardHead}>{t("sendEncouragement")}</Text>
              <Text style={s.cardSub}>{t("encouragementSub")}</Text>

              {/* GL-F07: the destination is VISIBLE before sending. */}
              {learnerThreads.length === 0 ? (
                <Text style={s.cardSub}>{tch("cheerNoThread")}</Text>
              ) : learnerThreads.length === 1 ? (
                <Text style={s.destination}>
                  {tch("cheerSendingTo", { thread: learnerThreads[0].name })}
                </Text>
              ) : (
                <View>
                  <Text style={s.destinationLabel}>{tch("cheerChooseThreadLabel")}</Text>
                  <View style={s.threadRow}>
                    {/* No pre-selection: choosing one FOR the caregiver is how
                        a cheer reached the wrong thread in the first place. */}
                    {learnerThreads.map((c) => {
                      const active = c.id === chosenThreadId;
                      return (
                        <Pressable
                          key={c.id}
                          onPress={() => setChosenThreadId(c.id)}
                          style={[s.threadChip, active && s.threadChipActive]}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: active }}
                        >
                          <Text style={[s.threadChipText, active && s.threadChipTextActive]}>
                            {c.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              <View style={s.cheers}>
                {CHEERS.slice(0, 2).map((c) => {
                  const label = t(c.key);
                  const isSent = sent.has(label);
                  const requestKey = learnerId && destination ? `${learnerId}:${destination.id}` : "";
                  const isSending = Boolean(requestKey && sending.has(requestKey));
                  const blocked = isSent || isSending || !destination;
                  return (
                    <Pressable
                      key={c.key}
                      onPress={() => void cheer(label)}
                      disabled={blocked}
                      style={[s.cheer, { backgroundColor: c.bg }, blocked && s.cheerSent]}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: blocked, busy: isSending }}
                      accessibilityLabel={isSent ? t("cheerSentA11y", { label }) : t("cheerSendA11y", { label })}
                    >
                      <Text style={s.cheerText}>{isSent ? t("sent") : isSending ? tch("cheerSending") : label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </MobileCard>
          ) : null}

          {/* Restricted modules are ABSENT (board 1m) — at most this ONE
              consolidated row, which never enumerates what is hidden. */}
          {!(canProgress && canAssignments && canSchedule && canReports) ? (
            <View style={{ marginTop: 14 }}>
              <AccessRestrictedState message={t("restrictedMessage")} detail={t("restrictedDetail")} />
            </View>
          ) : null}
        </>
      ) : null}
      <View style={{ marginTop: SPACE.lg }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={s.cardHead}>{tch("tasksAcrossAllLearners")}</Text>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: allLearners }} onPress={() => setAllLearners((value) => !value)}>
            <Text style={s.scopeChipText}>{allLearners ? t("activeLearner") : t("allLearners")}</Text>
          </Pressable>
        </View>
        <PriorityInbox
          flat
          tasks={taskRows}
          coverage={taskFeed?.coverage}
          pending={sourceState(tasks) === "pending"}
          promotedTaskId={primaryTask?.id}
          onOpenTask={(task) => {
            if (task.roleTask) openTask(task.roleTask);
            else if (task.screen) navigate(task.screen);
          }}
          degraded={
            sourceState(tasks) === "failed" || sourceState(tasks) === "denied" || (taskFeed ? hasUnreadableKinds(taskFeed) : false)
              ? { message: t("tasksUnavailable"), onRetry: tasks.reload }
              : undefined
          }
        />
      </View>
      {/* The recomposed home is a short stack: reports, IEP goals and the
          notifications note live in their tabs / More — not here. The IEP
          advisory composer (observations + acknowledgement) lives on the
          Goals surface (CaregiverExtras → CaregiverGoals), mirroring web
          caregiver/goals. Recent shared updates render inside the week card
          above. */}
    </View>
);
}

/** Learner-switch chip that resolves its own display name (grants carry only
 *  ids; the name read is re-authorized server-side like every learner read). */
function LearnerChip({ learnerId, active, onPress }: { learnerId: string; active: boolean; onPress: () => void }) {
  const tc = useTranslations("common");
  const learner = useData<Learner | undefined>(() => api.getLearner(learnerId), [learnerId], undefined);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={[s.switchChip, active && s.switchChipActive]}
      // Contract id: the chip's label is a server-resolved first name, so the
      // E2E pick of the canonical learner goes by id, never by copy.
      testID={`caregiver-learner-${learnerId}`}
    >
      <Text style={[s.switchChipText, active && s.switchChipTextActive]}>
        {learner.data?.firstName ?? tc("aLearner")}
      </Text>
    </Pressable>
  );

}

const bannerTones = {
  success: { container: { backgroundColor: C.successWash, borderColor: C.successBorder }, color: C.successInkDeepest, icon: "check" },
  warning: { container: { backgroundColor: C.warnWashAmber, borderColor: C.warnInkDeep }, color: C.warnInkDeep, icon: "sessions" },
  error: { container: { backgroundColor: C.dangerWash, borderColor: C.dangerBorder }, color: C.dangerInkDeep, icon: "shield" },
};

const s = StyleSheet.create({
  switchRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, marginBottom: 14 },
  switchChip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: SPACE.sm },
  switchChipActive: { borderColor: C.primary, backgroundColor: C.primaryWash2 },
  switchChipText: { fontWeight: "800", fontSize: 14, color: C.muted },
  switchChipTextActive: { color: C.primary },
  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 14 },
  cardHead: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink },
  cardSub: { fontSize: 14, color: C.muted, marginTop: 2, marginBottom: 10, fontFamily: FONT.adultRegular },
  cheers: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cheer: { flexGrow: 1, flexBasis: "45%", alignItems: "center", justifyContent: "center", borderRadius: RADIUS.md, paddingVertical: 14 },
  cheerSent: { opacity: 0.65 },
  destination: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.muted, marginBottom: SPACE.sm },
  destinationLabel: {
    fontFamily: FONT.bodyBold,
    fontSize: 12,
    letterSpacing: 0.6,
    color: C.muted,
    marginBottom: 6,
  },
  threadRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, marginBottom: 10 },
  threadChip: {
    paddingHorizontal: SPACE.md,
    // 44 minimum: a mis-tap here sends a message to the wrong recipient.
    minHeight: 44,
    justifyContent: "center",
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
  },
  threadChipActive: { backgroundColor: C.primaryWash, borderColor: C.primary },
  threadChipText: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.muted },
  threadChipTextActive: { color: C.primaryDeep },
  cheerText: { fontWeight: "800", fontSize: 14, color: C.ink2 },
  // Home recomposition (board 1k)
  scopeChip: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 13, paddingVertical: SPACE.sm, marginBottom: SPACE.md },
  scopeChipText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink2 },
  weekNarrative: { fontFamily: FONT.adultRegular, fontSize: 14, color: C.ink2, lineHeight: 19 },
  recentUpdateRow: { borderTopWidth: 1, borderTopColor: C.divider, paddingTop: 9, marginTop: 9 },
  recentUpdateText: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink2 },
  recentUpdateWhen: { fontSize: 12, color: C.muted, marginTop: 1 },
  upcomingRow: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 13, paddingVertical: SPACE.md, marginTop: 14, minHeight: 48, justifyContent: "center" },
  upcomingText: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink },
  upcomingContent: { flexDirection: "row", alignItems: "center", gap: SPACE.sm },
});
