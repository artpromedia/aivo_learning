import * as React from "react";
import { RequestInbox } from "@mobile/preparation/RequestInbox";
import { ResultState } from "@mobile/components/mobile-staff-caregiver";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, WORKSPACE, SPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Conversation, RosterStudent, TeacherRosterEntry } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { getCompleteRoleTaskFeed } from "@mobile/lib/roleTaskPagination";
import { countOfKind, hasKind, unreadableFeed, type RoleTask } from "@aivo/role-tasks";
import { useTranslations } from "@mobile/i18n";

import { MobileButton, MobileCard } from "@mobile/components/mobile-foundation";
import { RosterList } from "@mobile/components/RoleBits";
import { HomeContextHeader, HomeMobileSection, HomeSkeleton, PrimaryActionCard, PriorityInbox } from "@mobile/components/home/HomeKit";
import { resolveTeacherPrimary, sourceState, type HomeTask } from "@/components/home/contract";
import { presentTeacherPrimary } from "@/components/home/presenters";
import { resolveTaskAction } from "@/components/home/task-actions";
import { navIntent } from "@mobile/routeParity";
import { LxCapabilityLinks } from "@mobile/components/learning-experience/CapabilityLinks";
import { KRubricReviewNative } from "@mobile/components/kindergarten/KRubricReviewNative";
import { decideKReview, toKRubricReviewItem } from "@/lib/api/k-review";
import { DirArrow } from "@mobile/components/DirArrow";

/** Teacher home / class roster — REAL: listStudentsForTeacher → LearnerDetail.
 *  On the roster (students) view, "Add learner" opens the provisioning screen
 *  (api.provisionLearner) — single entry point, mirroring the web Students page.
 *
 *  The home view is the board-1i recomposition (context header → L1 primary
 *  action → L2 priority inbox → class snapshot); the KPI strip retired with
 *  the legacy home in the W6 cleanup (doc 06) — decision chips, not vanity
 *  numbers. The roster stays in the Students tab below. */
export function TeacherHome() {
  const { screen, setScreen, setDetail, navigate } = useApp();
  const t = useTranslations("mobile.pages.teacherHome");
  const th = useTranslations("teacher.home");
  const hc = useTranslations("home.common");
  const stateT = useTranslations("mobile.states");
  // The signed-in teacher is resolved from the Bearer token server-side; no id is passed.
  const students = useData<RosterStudent[]>(() => api.listStudentsForTeacher(), [], []);
  // Web parity (teacher/students): alongside the roster we read the enrollment
  // entries so the roster shows how each learner reached this class (district vs
  // parent invite). Surface a one-line source breakdown on the roster view.
  const roster = useData<TeacherRosterEntry[]>(() => api.listTeacherRoster(), [], []);
  // Unread family messages feed the primary-action ladder and the priority
  // inbox (web TeacherHomeV2 performs the same read).
  const convos = useData<Conversation[]>(() => api.listConversations(), [], []);
  const domainReviews = useData<{ reviews: api.DomainReviewQueueItem[] }>(
    () => api.listDomainReviews(),
    [],
    { reviews: [] },
  );
  /**
   * GL-F08: the real task feed. The grading-queue rung used to receive a
   * fabricated `0` because nothing produced it.
   */
  const taskFeed = useData<api.RoleTaskFeed>(
    () => getCompleteRoleTaskFeed("teacher"),
    [],
    unreadableFeed("teacher", "not loaded yet"),
  );
  const openTask = (task: RoleTask) => {
    const action = resolveTaskAction(task);
    if (action.status !== "ok") return;
    // Route-intent contract (audit check 7): the CTA's canonical path is
    // restated here from the literal templates the teacher feed's two
    // destinations instantiate (ROLE_TASK_ACTION_DESTINATIONS.submission /
    // .teacherAccess via createRoleTaskAction). Both hand off to the web
    // (native screen "web-handoff"), so the resolver's params carry only
    // { path, learnerId }; the record ids are re-read from the same validated
    // task fields resolveTaskAction used (status "ok" guarantees them),
    // making these strings byte-identical to action.href.
    const raw = (task.actions.find((c) => c.primary) ?? task.actions[0])?.native?.params ?? {};
    const idOk = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v);
    const learner = encodeURIComponent(task.learnerId ?? "");
    let href = action.href;
    if (action.actionId === "open_submission") {
      href = `/teacher/quizzes/${encodeURIComponent(raw.quizId ?? "")}/submissions/${encodeURIComponent(task.subjectId ?? "")}?learner=${learner}`;
    } else if (action.actionId === "open_access") {
      href = `/teacher/access?learner=${learner}&grant=${encodeURIComponent(idOk(raw.grantId) ? raw.grantId : task.subjectId ?? "")}`;
    }
    navigate(action.native.screen, {
      intent: navIntent({
        canonicalPath: href,
        role: "teacher",
        screen: action.native.screen,
        params: action.native.params,
        query: action.native.query,
      }),
    });
  };
  const rosterView = screen === "students";
  const sourceCounts = (roster.data ?? []).reduce<Record<string, number>>((acc, e) => {
    acc[e.source] = (acc[e.source] ?? 0) + 1;
    return acc;
  }, {});
  const sourceLabel: Record<string, string> = { classroom: t("sourceDistrict"), parent_invite: t("sourceParentInvite"), both: t("sourceDistrictParent") };
  const rosterSummary = Object.entries(sourceCounts).map(([src, n]) => `${n} ${sourceLabel[src] ?? src}`).join(" · ");
  const open = (st: RosterStudent) => { setDetail({ kind: "learner", id: st.id, title: st.name }); setScreen("learner-detail"); };
  // Stamp of the last successful roster read — ages honestly instead of
  // claiming "just now" forever (web parity).
  const rosterReadAt = React.useMemo(
    () =>
      students.status === "success"
        ? new Date()
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [students.status, students.data],
  );

  if (!rosterView) {
    // Known flag kinds render the catalog translation; unknown kinds fall back
    // to the server-provided tag/note (same rule as web TeacherHomeV2).
    const flagCopy = (flag: NonNullable<RosterStudent["flag"]>) => {
      const known = flag.kind === "not_started" || flag.kind === "low_mastery";
      return known
        ? { tag: th(`flags.${flag.kind}.tag`), note: th(`flags.${flag.kind}.note`) }
        : { tag: flag.tag, note: flag.note };
    };

    const header = (
      <HomeContextHeader
        greeting={t("welcomeBack")}
        workspace
        // Freshness only reflects the roster read: fresh on success,
        // unavailable on failure — never a badge beside data that isn't there.
        // No class switcher: no multi-class read exists (one context only).
        freshness={
          students.status === "success"
            ? { readAt: rosterReadAt }
            : students.status === "error"
              ? { unavailable: true }
              : undefined
        }
      />
    );

    if (students.status === "loading") {
      return (
        <View style={{ backgroundColor: WORKSPACE.canvas }}>
          {header}
          <HomeSkeleton />
        </View>
      );
    }

    const list = students.data ?? [];
    const flagged = list.filter((st) => st.flag);
    const warn = flagged.filter((st) => st.flag!.tone === "warn");
    const unread = (convos.data ?? []).filter((c) => c.unread > 0 && !c.archived);
    const iepCount = list.filter((st) => st.hasIep).length;

    const feed = taskFeed.data ?? null;
    const firstDomainReview = firstPendingDomainReview(domainReviews.data?.reviews ?? []);
    const primaryKind = resolveTeacherPrimary({
      rosterError: students.status === "error",
      /**
       * GL-F08: the REAL grading queue — submissions on this teacher's own
       * quizzes that are submitted and ungraded. This was a fabricated `0`,
       * which both hid the rung AND asserted there was nothing to grade.
       * Undefined when the read fails, so a failure is not "no work".
       */
      reviewQueueCount: feed ? countOfKind(feed, "grading_due") : undefined,
      supportIntervention: warn.length > 0,
      unreadFamilyMessages: unread.length > 0,
      /**
       * class_starting_soon has NO producer: no schedule source carries
       * start times. The feed says so explicitly and this stays undefined.
       */
      classStartingSoon: feed ? hasKind(feed, "class_starting_soon") : undefined,
    });
    const primaryPresentation = presentTeacherPrimary(primaryKind, feed);

    if (primaryKind === "rosterError") {
      // The roster is the page-critical read: an honest retry card, never
      // empty KPI or roster shells rendered from a failure.
      return (
        <View style={{ backgroundColor: WORKSPACE.canvas }}>
          {header}
          <PrimaryActionCard workspace flat icon="shield" title={th("errorTitle")} ctaLabel={hc("tryAgain")} onAct={students.reload} />
        </View>
      );
    }

    if (list.length === 0) {
      // No-class guidance (board 1i): header + ONE guidance card with Add learner action.
      return (
        <View style={{ backgroundColor: WORKSPACE.canvas }}>
          {header}
          <MobileCard style={s.workspaceCard}>
            <Text style={s.guideTitle}>{t("noClassTitle")}</Text>
            <Text style={s.guideBody}>{t("noClassBody")}</Text>
            <View style={{ marginTop: SPACE.md }}>
              <MobileButton
                label={t("addLearner")}
                icon="students"
                onPress={() => setScreen("provision")}
                testID="teacher-home-empty-add-learner"
              />
            </View>
          </MobileCard>
        </View>
      );
    }

    let primary: React.ReactNode;
    if (primaryKind === "reviewQueue" && primaryPresentation.task) {
      const action = primaryPresentation.action;
      const label = th(primaryPresentation.task.labelKey, {
        ...(primaryPresentation.task.labelParams ?? {}),
        learner: primaryPresentation.task.learnerName ?? t("nameUnavailable"),
      });
      primary = (
        <PrimaryActionCard
          workspace
          flat
          icon="reports"
          title={label}
          why={primaryPresentation.task.learnerName ?? undefined}
          ctaLabel={action?.status === "ok" ? t("inboxOpen") : hc("taskCannotOpenYet")}
          disabled={action?.status !== "ok"}
          onAct={() => openTask(primaryPresentation.task!)}
        />
      );
    } else if (primaryKind === "supportIntervention" && warn[0]) {
      const stu = warn[0];
      const { tag, note } = flagCopy(stu.flag!);
      primary = (
        <PrimaryActionCard
          workspace
          flat
          icon="shield"
          title={`${stu.name} · ${tag}`}
          why={note}
          ctaLabel={t("supportCta")}
          onAct={() => navigate("students")}
        />
      );
    } else if (primaryKind === "familyMessage" && unread[0]) {
      primary = (
        <PrimaryActionCard
          workspace
          flat
          icon="messages"
          title={t("messageTitle", { name: unread[0].name })}
          why={unread[0].preview}
          ctaLabel={t("messageCta")}
          onAct={() => navigate("messages")}
        />
      );
    } else {
      primary = (
        <PrimaryActionCard
          workspace
          flat
          icon="home"
          title={t("myClass")}
          ctaLabel={th("openStudents")}
          onAct={() => navigate("students")}
        />
      );
    }
    const kReviewRow = firstPendingKSummativeReview(domainReviews.data?.reviews ?? []);
    const kReview = kReviewRow ? toKRubricReviewItem(kReviewRow) : null;
    if (kReviewRow && kReview) {
      // K3: a Kindergarten summative is checked HERE against its rubric —
      // no web hand-off. A decision refreshes the queue so the next row
      // (or the class card) takes the slot.
      primary = (
        <MobileCard style={s.workspaceCard} testID="teacher-home-k-review">
          <KRubricReviewNative
            review={kReview}
            onDecide={async (scores, decision) => {
              const r = await decideKReview(kReviewRow.responseId, scores, decision);
              if (r.ok || r.status === 409) domainReviews.reload();
              return r;
            }}
          />
        </MobileCard>
      );
    } else if (firstDomainReview) {
      const reviewPath = `/teacher/review-queue?${new URLSearchParams({
        learner: firstDomainReview.learnerId,
        reviewId: firstDomainReview.reviewId,
      }).toString()}`;
      primary = (
        <PrimaryActionCard
          workspace
          flat
          icon="reports"
          title={th("primary.domainReview.title", {
            learner: firstDomainReview.learnerName ?? t("nameUnavailable"),
            domain: firstDomainReview.domain ?? th("primary.domainReview.defaultDomain"),
          })}
          ctaLabel={th("primary.domainReview.cta")}
          onAct={() => navigate("web-handoff", {
            intent: navIntent({
              canonicalPath: reviewPath,
              role: "teacher",
              screen: "web-handoff",
              params: { path: reviewPath },
            }),
          })}
        />
      );
    } else {
      primary = (
        <PrimaryActionCard
          workspace
          flat
          icon="home"
          title={t("myClass")}
          ctaLabel={th("openStudents")}
          onAct={() => navigate("students")}
        />
      );
    }

    // L2 — real task sources only; anything promoted to L1 is not repeated.
    const promotedStudentId = undefined;
    const promotedConvoId = undefined;
    const tasks: HomeTask[] = [
      ...(feed?.tasks ?? []).map((task): HomeTask => {
        const action = resolveTaskAction(task);
        return {
          id: task.id,
          taskKind: task.kind,
          taskAction: action,
          roleTask: task,
          category: task.kind === "access_exception" ? "intervention" : "due",
          icon: task.kind === "access_exception" ? "shield" : "reports",
          title: th(task.labelKey, {
            ...(task.labelParams ?? {}),
            learner: task.learnerName ?? t("nameUnavailable"),
          }),
          actionLabel: action.status === "ok" ? t("inboxOpen") : hc("taskCannotOpenYet"),
          disabled: action.status !== "ok",
          disabledMessage: action.status !== "ok" ? hc("taskCannotOpenYet") : undefined,
        };
      }),
      ...flagged
        .filter((st) => st.id !== promotedStudentId && st.flag!.tone !== "ok")
        .map((st): HomeTask => {
          const { tag, note } = flagCopy(st.flag!);
          return {
            id: `flag:${st.id}`,
            category: "intervention",
            icon: st.flag!.tone === "warn" ? "shield" : "learners",
            title: `${st.name} · ${tag}`,
            // Freshness only when the server actually provided a label.
            context: st.lastActive ? `${note} · ${st.lastActive}` : note,
            actionLabel: t("inboxOpen"),
            screen: "students",
          };
        }),
      ...unread
        .filter((c) => c.id !== promotedConvoId)
        .map((c): HomeTask => ({
          id: `msg:${c.id}`,
          category: "communication",
          icon: "messages",
          title: t("messageTitle", { name: c.name }),
          context: c.preview,
          actionLabel: t("inboxReply"),
          screen: "messages",
        })),
    ];

    return (
      <View style={{ backgroundColor: WORKSPACE.canvas }}>
        {header}
        <LxCapabilityLinks variant="teacher" />
        {primary}
        <HomeMobileSection>
          <RequestInbox />
          <PriorityInbox
            tasks={tasks}
            workspace
            flat
            coverage={taskFeed.data?.coverage}
            pending={sourceState(taskFeed) === "pending"}
            degraded={sourceState(taskFeed) === "failed" || sourceState(taskFeed) === "denied"
              ? { message: stateT("errorBody"), onRetry: taskFeed.reload }
              : undefined}
            visibleCount={2}
            onOpenTask={(task) => {
              if (task.roleTask) openTask(task.roleTask);
              else if (task.screen) navigate(task.screen);
            }}
          />
        </HomeMobileSection>
        {/* Class snapshot: one line of real counts from the roster read only
            (students + IEP workload) with the IEP workspace link. */}
        <HomeMobileSection>
          <MobileCard style={s.workspaceCard}>
            <View style={s.snapRow}>
              <Text style={s.snapLine} numberOfLines={2}>
                {t("snapshotStudents", { count: list.length })} · {t("snapshotIeps", { count: iepCount })}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t("iepLink")} onPress={() => navigate("iep")} hitSlop={8}>
                <Text style={s.snapLink}>{t("iepLink")}{" "}<DirArrow dir="forward" /></Text>
              </Pressable>
            </View>
          </MobileCard>
        </HomeMobileSection>
        {/* G5c: no class-schedule read exists — a "Today's teaching" section
            would be fabricated, so it does not exist here. */}
      </View>
    );
  }

  // Roster (Students tab) — the home view above always returns.
  return (
    <View>
      <Text style={s.title}>{t("myClass")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {rosterSummary ? <Text style={s.strip}>{rosterSummary}</Text> : null}
      <View style={{ marginBottom: SPACE.md }}>
        <MobileButton label={t("addLearner")} icon="students" onPress={() => setScreen("provision")} />
      </View>
      <ResultState<RosterStudent[]> r={students} isEmpty={(d) => !d || d.length === 0}>
        {(list) => <RosterList students={list} onOpen={open} />}
      </ResultState>
    </View>
  );
}

export function firstPendingDomainReview(
  reviews: readonly api.DomainReviewQueueItem[],
): api.DomainReviewQueueItem | undefined {
  return reviews.find((review) => review.status === "pending");
}

/** The first pending K summative (K3) — the row the teacher home checks natively. */
export function firstPendingKSummativeReview(
  reviews: readonly api.DomainReviewQueueItem[],
): api.DomainReviewQueueItem | undefined {
  return reviews.find((review) => review.status === "pending" && toKRubricReviewItem(review) !== null);
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 14, color: C.muted, marginBottom: SPACE.md },
  strip: { fontSize: 12, color: C.primary, fontWeight: "700", marginTop: -8, marginBottom: 12 },
  // Home recomposition (board 1i)
  guideTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: WORKSPACE.ink },
  guideBody: { fontSize: 12, color: WORKSPACE.muted, marginTop: 4, lineHeight: 19, fontFamily: FONT.adultRegular },
  workspaceCard: { backgroundColor: WORKSPACE.card, borderColor: WORKSPACE.border, borderRadius: WORKSPACE.radiusCard },
  snapRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  snapLine: { flex: 1, minWidth: 0, fontFamily: FONT.adultBold, fontSize: 12, color: WORKSPACE.ink },
  snapLink: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: WORKSPACE.primary },
});
