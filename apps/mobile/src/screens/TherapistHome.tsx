import * as React from "react";
import { RequestInbox } from "@mobile/preparation/RequestInbox";
import { ResultState } from "@mobile/components/mobile-staff-caregiver";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Conversation, RosterStudent } from "@mobile/shared";
import { useApp, useSessionTenantId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { getCompleteRoleTaskFeed } from "@mobile/lib/roleTaskPagination";
import { countOfKind, hasKind, hasUnreadableKinds, unreadableFeed, type RoleTask } from "@aivo/role-tasks";

import { RosterList } from "@mobile/components/RoleBits";
import { useTranslations } from "@mobile/i18n";
import { CompactEmptyState, HomeContextHeader, HomeMobileSection, HomeSectionHeader, HomeSkeleton, PartialDataState, PrimaryActionCard, PriorityInbox } from "@mobile/components/home/HomeKit";
import { resolveTherapistPrimary, sourceState, type HomeTask } from "@/components/home/contract";
import { presentTherapistPrimary } from "@/components/home/presenters";
import { resolveTaskAction, type ResolvedTaskAction } from "@/components/home/task-actions";
import { navIntent } from "@mobile/routeParity";
import { DirArrow } from "@mobile/components/DirArrow";

/**
 * Therapist home / caseload — REAL: listCaseload → LearnerDetail, plus the
 * today's-sessions schedule (api.listTodaySessions), linking through to the
 * full Sessions screen. Copy for the today card comes from the SAME catalog
 * keys the web dashboard uses (therapist.home.*).
 *
 * The home is the board-1j recomposition (context header → L1 primary action
 * → notes-due row → today's schedule → caseload watchlist); the KPI strip
 * retired with the legacy home in the W6 cleanup (doc 07). The roster stays
 * in the Clients tab. Privacy (doc 07): the home renders NO academic mastery
 * — RosterStudent.masteryPct/masteryLevel are never read on this surface.
 */
export function TherapistHome() {
  const { screen, setScreen, setDetail, navigate } = useApp();
  const t = useTranslations("mobile.pages.therapistHome");
  const th = useTranslations("therapist.home");
  const hc = useTranslations("home.common");
  // Tenant-scoped: real tenant required, never a synthetic "family" (RS-P1-04).
  const tid = useSessionTenantId();
  const caseload = useData<RosterStudent[]>(() => api.listCaseload(tid), [tid], []);
  const today = useData<RosterStudent[]>(() => api.listTodaySessions(tid), [tid], []);
  // The notes-due count and unread family messages feed the primary-action
  // ladder (web TherapistHomeV2 performs the same reads).
  const notesDue = useData<{ count: number }>(() => api.getTherapistNotesDueCount(), [], { count: 0 });
  const convos = useData<Conversation[]>(() => api.listConversations(), [], []);
  /**
   * GL-F08: the real task feed. Four of this home's rungs used to receive
   * hardcoded `false` because nothing produced the tasks behind them.
   */
  const tasks = useData<api.RoleTaskFeed>(
    () => getCompleteRoleTaskFeed("therapist"),
    [],
    unreadableFeed("therapist", "not loaded yet"),
  );
  const openResolvedTask = (action: ResolvedTaskAction) => {
    if (action.status !== "ok") return;
    // Route-intent contract (audit check 7): the CTA's canonical path is
    // restated here from the literal templates the therapist feed's native
    // destinations instantiate (ROLE_TASK_ACTION_DESTINATIONS via
    // createRoleTaskAction) — byte-identical to action.href, but statically
    // auditable against the therapist parity table. Every id below was
    // already validated by resolveTaskAction (status "ok" guarantees it).
    // provide_iep_input has no native destination (web-handoff), so the
    // resolver's own href rides through unchanged.
    const p = action.native.params;
    let href = action.href;
    if (action.actionId === "open_access") {
      href = `/therapist/access?learner=${encodeURIComponent(p.learnerId ?? "")}&grant=${encodeURIComponent(p.grantId ?? "")}`;
    } else if (action.actionId === "open_session") {
      href = `/therapist/sessions?learner=${encodeURIComponent(p.learnerId ?? "")}&session=${encodeURIComponent(p.sessionId ?? "")}`;
    } else if (action.actionId === "write_note") {
      href = `/therapist/notes?learner=${encodeURIComponent(p.learnerId ?? "")}&session=${encodeURIComponent(p.sessionId ?? "")}`;
    } else if (action.actionId === "open_goal") {
      href = `/therapist/goals?learner=${encodeURIComponent(p.learnerId ?? "")}&goal=${encodeURIComponent(p.goalId ?? "")}`;
    }
    navigate(action.native.screen, {
      intent: navIntent({
        canonicalPath: href,
        role: "therapist",
        screen: action.native.screen,
        params: action.native.params,
        query: action.native.query,
      }),
    });
  };
  const openTask = (task: RoleTask) => openResolvedTask(resolveTaskAction(task));
  // The Clients tab shows the caseload roster — the roster itself lives
  // there, not on the home.
  const rosterView = screen === "students" || screen === "clients";
  const open = (st: RosterStudent) => { setDetail({ kind: "learner", id: st.id, title: st.name }); setScreen("learner-detail"); };
  // Stamp of the last successful today-schedule read — ages honestly instead
  // of claiming "just now" forever (web parity).
  const todayReadAt = React.useMemo(
    () =>
      today.status === "success"
        ? new Date()
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [today.status, today.data],
  );

  if (!rosterView) {
    const header = (
      <HomeContextHeader
        greeting={t("welcomeTitle")}
        // Freshness reflects the today-schedule read: fresh on success,
        // unavailable on failure — never a badge beside data that isn't there.
        freshness={
          today.status === "success"
            ? { readAt: todayReadAt }
            : today.status === "error"
              ? { unavailable: true }
              : undefined
        }
      />
    );

    if (today.status === "loading" || caseload.status === "loading") {
      return (
        <View>
          {header}
          <HomeSkeleton />
        </View>
      );
    }

    const todayList = today.data ?? [];
    const unread = (convos.data ?? []).filter((c) => c.unread > 0 && !c.archived);
    // A failed count read is unknown, never an invented zero.
    const notesCountKnown = notesDue.status === "success" && !!notesDue.data;
    const feed = tasks.data ?? null;
    const notesDueCount = notesCountKnown
      ? notesDue.data!.count
      : feed ? countOfKind(feed, "session_note_due") : undefined;
    const primaryKind = resolveTherapistPrimary({
      /**
       * GL-F08: real facts from GET /api/family/tasks. All four of these were
       * hardcoded `false`, so those rungs could never be reached. They stay
       * UNDEFINED when a kind cannot be read, which leaves the rung
       * unreached without claiming there is nothing to do —
       * iepInputRequested has no producer anywhere in the platform and the
       * feed says so explicitly.
       */
      accessException: feed ? hasKind(feed, "access_exception") : undefined,
      sessionWithinHour: feed ? hasKind(feed, "session_within_hour") : undefined,
      notesDueCount: notesDueCount ?? (feed ? countOfKind(feed, "session_note_due") : undefined),
      goalAtReviewThreshold: feed ? hasKind(feed, "goal_review_due") : undefined,
      iepInputRequested: feed ? hasKind(feed, "iep_input_requested") : undefined,
      unreadFamilyMessages: unread.length > 0,
    });
    const primaryPresentation = presentTherapistPrimary(primaryKind, feed);

    let primary: React.ReactNode;
    if (primaryPresentation.task) {
      const action = primaryPresentation.action;
      primary = (
        <PrimaryActionCard
          icon={primaryKind === "accessException" ? "shield" : primaryKind === "nextSession" ? "sessions" : primaryKind === "notesDue" ? "notes" : primaryKind === "goalReview" ? "check" : "reports"}
          title={th(primaryPresentation.task.labelKey, {
            ...(primaryPresentation.task.labelParams ?? {}),
            learner: primaryPresentation.task.learnerName ?? t("thisLearner"),
          })}
          why={primaryPresentation.task.learnerName ?? undefined}
          ctaLabel={action?.status === "ok" ? t("openTask") : hc("taskCannotOpenYet")}
          disabled={action?.status !== "ok"}
          flat
          onAct={() => openTask(primaryPresentation.task!)}
        />
      );
    } else if (primaryKind === "notesDue" && notesDueCount != null && notesDueCount > 0) {
      primary = (
        <PrimaryActionCard
          icon="notes"
          title={t("notesDueTitle", { count: notesDueCount })}
          ctaLabel={t("notesDueCta")}
          flat
          onAct={() => navigate("notes")}
        />
      );
    } else if (primaryKind === "familyMessage" && unread[0]) {
      primary = (
        <PrimaryActionCard
          icon="messages"
          title={t("messageTitle", { name: unread[0].name })}
          why={unread[0].preview}
          ctaLabel={t("messageCta")}
          flat
          onAct={() => navigate("messages")}
        />
      );
    } else if (todayList.length > 0) {
      // Ladder resolved scheduleFocus and sessions exist today: the first
      // today-session is the L1 (time label only when server-provided).
      const first = todayList[0];
      primary = (
        <PrimaryActionCard
          icon="tutor"
          title={`${first.name} · ${first.focus}`}
          why={first.time || undefined}
          ctaLabel={t("startSessionCta")}
          flat
          onAct={() => navigate("sessions")}
        />
      );
    } else {
      // Honest empty default — the web dashboard's real empty copy as the
      // title, never a fabricated agenda.
      primary = (
        <PrimaryActionCard
          icon="calendar"
          title={th("emptyToday")}
          why={t("emptyPrimaryWhy")}
          ctaLabel={t("reviewScheduleCta")}
          flat
          onAct={() => navigate("sessions")}
        />
      );
    }

    const flaggedClients = (caseload.data ?? []).filter((c) => c.flag);
    const taskRows: HomeTask[] = (feed?.tasks ?? []).map((task) => {
      const action = resolveTaskAction(task);
      return {
        id: task.id,
        taskKind: task.kind,
        taskAction: action,
        roleTask: task,
        category: "due",
        icon: task.kind === "access_exception" ? "shield" : task.kind === "goal_review_due" ? "check" : "notes",
        title: th(task.labelKey, {
          ...(task.labelParams ?? {}),
          learner: task.learnerName ?? t("thisLearner"),
        }),
        actionLabel: action.status === "ok" ? t("openTask") : hc("taskCannotOpenYet"),
        disabled: action.status !== "ok",
        disabledMessage: action.status !== "ok" ? hc("taskCannotOpenYet") : undefined,
      };
    });
    return (
      <View>
        {header}
        {primary}
        <HomeMobileSection>
          <RequestInbox />
          <PriorityInbox
            tasks={taskRows}
            coverage={feed?.coverage}
            pending={sourceState(tasks) === "pending"}
            promotedTaskId={primaryPresentation.task?.id}
            flat
            onOpenTask={(task) => {
              if (task.taskAction) openResolvedTask(task.taskAction);
              else if (task.screen) navigate(task.screen);
            }}
            degraded={
              sourceState(tasks) === "failed" || sourceState(tasks) === "denied" || (feed ? hasUnreadableKinds(feed) : false)
                ? { message: t("tasksUnavailable"), onRetry: tasks.reload }
                : undefined
            }
          />
        </HomeMobileSection>
        {/* Notes-due row — only for a REAL server count not already promoted
            to L1; a failed count read renders nothing, never 0. */}
        {notesCountKnown && notesDueCount != null && notesDueCount > 0 && primaryKind !== "notesDue" ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("notesOpenRow", { count: notesDueCount })}
            onPress={() => navigate("notes")}
            style={({ pressed }) => [s.notesRow, pressed && { opacity: 0.9 }]}
          >
            <Text style={s.notesRowText}>{t("notesOpenRow", { count: notesDueCount })}</Text>
            <Text style={s.todayLink}><DirArrow dir="forward" /></Text>
          </Pressable>
        ) : null}

        {/* Today's sessions: first 3 rows (time · name · focus). */}
        <HomeMobileSection>
          <HomeSectionHeader title={th("todayTitle")} actionLabel={th("allSessions")} onAction={() => navigate("sessions")} />
          {today.status === "error" ? (
            <PartialDataState message={t("todayUnavailable")} onRetry={today.reload} />
          ) : todayList.length === 0 ? (
            <CompactEmptyState icon="calendar" message={th("emptyToday")} />
          ) : (
            <View style={{ gap: 8 }}>
              {todayList.slice(0, 3).map((st) => (
                <Pressable key={st.id} onPress={() => open(st)} accessibilityRole="button" accessibilityLabel={st.name} style={s.todayRow}>
                  {st.time ? <Text style={s.todayTime}>{st.time}</Text> : null}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.todayName} numberOfLines={1}>{st.name}</Text>
                    <Text style={s.todayFocus} numberOfLines={1}>{st.focus}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </HomeMobileSection>

        {/* Caseload watchlist: ONLY flagged clients (max 2), reasons are the
            service-scoped flag tag + note — no mastery anywhere (doc 07). The
            full roster lives in the Clients tab. */}
        <HomeMobileSection>
          <HomeSectionHeader title={t("watchlistTitle")} />
          {caseload.status === "error" ? (
            <PartialDataState message={t("caseloadUnavailable")} onRetry={caseload.reload} />
          ) : flaggedClients.length === 0 ? (
            <CompactEmptyState icon="complete" message={t("watchlistClear")} />
          ) : (
            <View style={{ gap: 8 }}>
              {flaggedClients.slice(0, 2).map((st) => (
                <Pressable key={st.id} onPress={() => open(st)} accessibilityRole="button" accessibilityLabel={st.name} style={s.todayRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.todayName} numberOfLines={1}>{st.name}</Text>
                    <Text style={s.todayFocus} numberOfLines={1}>
                      {st.flag!.tag} · {st.flag!.note}{st.lastActive ? ` · ${st.lastActive}` : ""}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
          {caseload.status === "success" ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t("caseloadCaption")} onPress={() => navigate("clients")} hitSlop={8}>
              <Text style={s.caption}>{t("caseloadCaption")}{" "}<DirArrow dir="forward" /></Text>
            </Pressable>
          ) : null}
        </HomeMobileSection>
      </View>
    );
  }

  // Caseload roster (Clients tab) — the home view above always returns.
  return (
    <View>
      <Text style={s.title}>{t("caseloadTitle")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      <ResultState<RosterStudent[]> r={caseload} isEmpty={(d) => !d || d.length === 0}>
        {(list) => <RosterList students={list} onOpen={open} />}
      </ResultState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 14, color: C.muted, marginBottom: SPACE.md },
  // Today's sessions (web therapist.home dashboard parity)
  todayLink: { fontSize: 12, fontWeight: "800", color: C.primary },
  todayRow: { flexDirection: "row", alignItems: "center", gap: SPACE.sm, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 9 },
  todayTime: { width: 52, fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 12, color: C.ink },
  todayName: { fontSize: 14, fontWeight: "800", color: C.ink },
  todayFocus: { fontSize: 12, color: C.muted, fontWeight: "600", marginTop: 1 },
  // Home recomposition (board 1j)
  notesRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 13, paddingVertical: 11, minHeight: 48 },
  notesRowText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink },
  caption: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted, marginTop: 8 },
});
