"use client";

/**
 * Teacher home — Role Home Framework recomposition (board 1d, docs 03/06).
 * The only teacher home — the legacy KPI-first composition was retired in
 * the W6 cleanup.
 *
 * Composition: context header (greeting + date + freshness; no class switcher
 * — no multi-class read exists) → L1 PrimaryActionCard resolved by the doc-06
 * ladder → L2 PriorityInbox (flagged learners + unread family messages) →
 * L3 "learners to check in on" list + class snapshot → L4 quick actions with
 * the syllabus-matched caption. Every visible value maps to doc 12; gaps fall
 * to safe states:
 *   · Domain reviews come from listDomainReviews rather than the role task
 *     feed, so they can drive the primary action without fabricating a count.
 *   · G5c class schedule / assignments-due — no read exists, so there is NO
 *     "Today's teaching" section at all and classStartingSoon never fires.
 *   · G3c snapshot distribution buckets — the distribution bar is absent
 *     until the server computes it; only the real IEP-workload and roster
 *     lines render.
 * The 4-KPI strip is retired: getTeacherKpis is not called here.
 */

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ClipboardList,
  Eye,
  MessageSquare,
  PencilLine,
  Presentation,
  ShieldCheck,
  Upload,
  UserPlus,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { RosterStudent } from "@/lib/contracts/types";
import type { DomainReviewQueueItem } from "@/lib/api";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { READ_TIMEOUT_MS } from "@/lib/api/wire/timeout";
import { useRoleTaskFeed } from "@/components/home/useRoleTaskFeed";
import { HomePrimaryAction } from "@/components/home/HomePrimaryAction";
import { TUTORS } from "@/lib/tutors";
import { Button } from "@/components/primitives/Button";
import {
  CaseloadWatchlist,
  ForwardArrow,
  HomeContextHeader,
  HomeSectionHeader,
  HomeSkeleton,
  PrimaryActionCard,
  PriorityInbox,
  RoleHomeShell,
  RoleQuickActions,
  presentTeacherPrimary,
  resolveTeacherPrimary,
  resolveTaskAction,
  type HomeTask,
} from "@/components/home";
import { InviteParentModal } from "./InviteParentModal";
import { sourceState } from "@/components/home/contract";
import { countOfKind, hasKind, hasUnreadableKinds } from "@aivo/role-tasks";
import {
  isLearningExperienceDisabled,
  learningExperienceDisabledEventName,
  type LearningExperienceFeature,
} from "@/lib/learning-experience/feature-disabled";

type TeacherT = ReturnType<typeof useTranslations>;

/**
 * Known flag kinds render the catalog translation; unknown kinds fall back to
 * the server-provided English tag/note rather than a raw key path (same rule
 * as the legacy AttentionRow).
 */
function flagText(
  t: TeacherT,
  flag: NonNullable<RosterStudent["flag"]>,
): { tag: string; note: string } {
  const known = flag.kind === "not_started" || flag.kind === "low_mastery";
  return known
    ? { tag: t(`flags.${flag.kind}.tag`), note: t(`flags.${flag.kind}.note`) }
    : { tag: flag.tag, note: flag.note };
}

export function TeacherHomeV2({ name, classroomLiveSessions = false }: { name: string; classroomLiveSessions?: boolean }) {
  const t = useTranslations("teacher.home");
  const lx = useTranslations("learningExperience");
  const tc = useTranslations("common");
  const th = useTranslations("home.common");
  const locale = useLocale();

  // The roster is the page-critical read; everything else degrades in place.
  const readOptions = { timeoutMs: READ_TIMEOUT_MS };
  const roster = useResult(() => api.listStudentsForTeacher(), [], readOptions);
  const syllabus = useResult(() => api.listSyllabusUploads(), [], readOptions);
  const convos = useResult(() => api.listConversations(), [], readOptions);
  const attn = useResult(() => api.getTeacherAttentionCount(), [], readOptions);
  /**
   * GL-F08: the real task feed. The grading-queue rung used to receive
   * `undefined` on web and a fabricated `0` on mobile because nothing
   * produced it, so it was unreachable.
   */
  const tasks = useRoleTaskFeed("teacher");
  const [domainReviews, setDomainReviews] = React.useState<DomainReviewQueueItem[] | null>(null);
  React.useEffect(() => {
    let active = true;
    void api.listDomainReviews().then((result) => {
      if (active && result.status === "success") {
        setDomainReviews((result.data?.reviews ?? []).filter((review) => review.status === "pending"));
      }
    }).catch(() => {
      if (active) setDomainReviews(null);
    });
    return () => {
      active = false;
    };
  }, []);
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [classroomDisabled, setClassroomDisabled] = React.useState(false);
  React.useEffect(() => {
    const syncStored = () => setClassroomDisabled(isLearningExperienceDisabled("classroom"));
    const onDisabled = (event: Event) => {
      if ((event as CustomEvent<LearningExperienceFeature>).detail === "classroom") setClassroomDisabled(true);
    };
    syncStored();
    const eventName = learningExperienceDisabledEventName();
    window.addEventListener(eventName, onDisabled);
    return () => window.removeEventListener(eventName, onDisabled);
  }, []);

  if (
    roster.status === "loading" ||
    (tasks.status === "loading" && !tasks.data) ||
    (convos.status === "loading" && !convos.data)
  ) {
    return <HomeSkeleton label={th("loadingHome")} />;
  }

  const rosterOk = roster.status === "success";
  const students = roster.data ?? [];
  const dateLine = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());
  const firstDomainReview = domainReviews?.[0];
  const reviewQuery = firstDomainReview
    ? new URLSearchParams({
        learner: firstDomainReview.learnerId,
        reviewId: firstDomainReview.reviewId,
      }).toString()
    : null;
  const reviewTitle = firstDomainReview
    ? t("primary.domainReview.title", {
        learner: firstDomainReview.learnerName ?? tc("nameUnavailable"),
        domain: firstDomainReview.domain ?? t("primary.domainReview.defaultDomain"),
      })
    : null;

  const header = (
    <HomeContextHeader
      greeting={name ? t("greeting", { name }) : t("greetingNoName")}
      dateLine={dateLine}
      // Freshness only when the roster actually landed — never beside a failure.
      freshness={rosterOk ? { serverGeneratedAt: tasks.data?.generatedAt } : undefined}
      // No class switcher: no multi-class read exists yet (one context only).
    />
  );

  // No-class guidance (board 1d): a roster failure or an empty roster renders
  // header + ONE guidance card — never an empty KPI grid or roster shells.
  if (!rosterOk || students.length === 0) {
    return (
      <RoleHomeShell
        role="teacher"
        header={header}
        primary={
          <section className="rounded-panel border border-ws-border bg-ws-panel p-6 sm:p-7">
            <h2 className="font-heading text-lg font-bold text-ink">
              {rosterOk ? reviewTitle ?? t("noClass.title") : t("noClass.loadErrorTitle")}
            </h2>
            <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-muted">
              {rosterOk ? t("noClass.emptyBody") : t("noClass.body")}
            </p>
            {!rosterOk && (
      <Button variant="outline" shape="rounded" size="sm" className="mt-4" onClick={roster.reload}>
                {tc("actions.tryAgain")}
              </Button>
            )}
            {rosterOk && firstDomainReview && reviewQuery ? (
              <HomePrimaryAction href={`/teacher/review-queue?${reviewQuery}`}>
                {t("primary.domainReview.cta")}
              </HomePrimaryAction>
            ) : (
              <HomePrimaryAction href="/teacher/students">{t("openStudents")}</HomePrimaryAction>
            )}
          </section>
        }
      />
    );
  }

  const flagged = students.filter((s) => s.flag);
  const warnStudents = flagged.filter((s) => s.flag!.tone === "warn");
  const unread = (convos.data ?? []).filter((c) => c.unread > 0 && !c.archived);
  const iepCount = students.filter((s) => s.hasIep).length;

  const feed = tasks.data ?? null;
  const primaryKind = resolveTeacherPrimary({
    rosterError: false, // a failed roster read is handled above by the guidance card
    /**
     * GL-F08: the REAL grading queue — submissions on this teacher's own
     * quizzes that are submitted and ungraded. This was `undefined` on web
     * and a fabricated `0` on mobile, so the rung was unreachable. It stays
     * undefined when the read FAILS, which leaves the rung unreached without
     * asserting there is nothing to grade.
     */
    reviewQueueCount: feed ? countOfKind(feed, "grading_due") : undefined,
    supportIntervention: warnStudents.length > 0,
    // No teacher-side IEP-task or recommendation reads exist yet — safe false.
    unreadFamilyMessages: unread.length > 0,
    /**
     * class_starting_soon has NO producer: no schedule source carries start
     * times, so "starting soon" cannot be derived from a fact. The feed
     * reports that explicitly and this stays UNDEFINED rather than false.
     */
    classStartingSoon: feed ? hasKind(feed, "class_starting_soon") : undefined,
  });
  const primaryPresentation = presentTeacherPrimary(primaryKind, feed);
  const taskCoverageComplete = Boolean(
    feed && feed.coverage.length > 0 && !hasUnreadableKinds(feed),
  );
  const tasksDegraded =
    tasks.status === "error" ||
    (feed !== null && !taskCoverageComplete) ||
    convos.status === "error";
  const tasksRetrying = tasks.status === "loading" && feed !== null;
  const primary = firstDomainReview && reviewQuery ? (
    <PrimaryActionCard
      role="teacher"
      actionType="domainReview"
      icon={<ClipboardList className="size-7" aria-hidden />}
      title={reviewTitle ?? t("openStudents")}
      ctaLabel={t("primary.domainReview.cta")}
      href={`/teacher/review-queue?${reviewQuery}`}
    />
  ) : (
    <PrimaryActionCard
      role="teacher"
      actionType="openStudents"
      title={t("openStudents")}
      ctaLabel={t("openStudents")}
      href="/teacher/students"
    />
  );

  // L2 — real task sources only. Anything promoted to L1 is not repeated.
  const promotedStudentId =
    primaryKind === "supportIntervention" ? warnStudents[0]?.id : undefined;
  const promotedConvoId = primaryKind === "familyMessage" ? unread[0]?.id : undefined;

  const inboxTasks: HomeTask[] = [
    /**
     * GL-F08: real tasks with EXACT destinations — the specific submission
     * or the specific access exception, not a role landing page. The inbox
     * previously carried only roster flags and unread messages because
     * nothing else was produced.
     */
    ...(feed?.tasks ?? []).flatMap((task): HomeTask[] => {
      const action = resolveTaskAction(task);
      return [
        {
          id: task.id,
          taskKind: task.kind,
          taskAction: action,
          category: task.kind === "access_exception" ? "intervention" : "due",
          icon:
            task.kind === "access_exception" ? (
              <ShieldCheck className="size-5" aria-hidden />
            ) : (
              <ClipboardList className="size-5" aria-hidden />
            ),
          title: t(task.labelKey, {
            ...(task.labelParams ?? {}),
            learner: task.learnerName ?? tc("nameUnavailable"),
          }),
          actionLabel:
            action.status === "ok" ? t("inbox.open") : th("taskCannotOpenYet"),
          href: action.status === "ok" ? action.href : undefined,
          disabled: action.status !== "ok",
          disabledMessage: action.status !== "ok" ? th("taskCannotOpenYet") : undefined,
        },
      ];
    }),
    ...flagged
      .filter((s) => s.id !== promotedStudentId && s.flag!.tone !== "ok")
      .map((s): HomeTask => {
        const { tag, note } = flagText(t, s.flag!);
        return {
          id: `flag:${s.id}`,
          taskKind: "support_intervention",
          category: "intervention",
          icon:
            s.flag!.tone === "warn" ? (
              <AlertTriangle className="size-5" aria-hidden />
            ) : (
              <Eye className="size-5" aria-hidden />
            ),
          title: `${s.name} · ${tag}`,
          // Freshness renders only when the server actually provided it.
          context: s.lastActive
            ? `${note} · ${t("inbox.updated", { when: s.lastActive })}`
            : note,
          actionLabel: t("inbox.open"),
          href: "/teacher/students",
        };
      }),
    ...unread
      .filter((c) => c.id !== promotedConvoId)
      .slice(0, 3)
      .map(
        (c): HomeTask => ({
          id: `msg:${c.id}`,
          taskKind: "family_message",
          category: "communication",
          icon: <MessageSquare className="size-5" aria-hidden />,
          title: t("inbox.message", { name: c.name }),
          context: c.preview,
          actionLabel: t("inbox.reply"),
          href: "/teacher/messages",
        }),
      ),
  ];

  // Deduped union of matched subjects (subject → tutor via the registry),
  // mirroring the legacy composition but through the catalog key.
  const alignedSubjects = syllabus.status === "success" ? (syllabus.data?.alignedSubjects ?? []) : [];
  const syllabusList = alignedSubjects
    .map((subject) => {
      const tutor = TUTORS.find((tu) => tu.subject === subject);
      return tutor ? `${subject} · ${tutor.name}` : subject;
    })
    .join(", ");

  return (
    <>
      <RoleHomeShell
        role="teacher"
        header={header}
        primary={primary}
        inbox={
        <PriorityInbox
          role="teacher"
          tasks={inboxTasks}
          promotedTaskId={primaryPresentation.task?.id}
          coverage={tasks.data?.coverage}
          sourceStatus={sourceState(tasks)}
            degraded={
              // A home must not render "all caught up" over a failed read.
              tasksDegraded
                ? { message: t("inbox.sourcesUnavailable"), onRetry: () => {
                    if (tasks.status === "error" || (feed !== null && !taskCoverageComplete)) {
                      tasks.reload();
                    }
                    if (convos.status === "error") convos.reload();
                  }, retrying: tasksRetrying }
                : undefined
            }
          />
        }
        story={
          <>
            {/* L3a — learners to check in on (CaseloadWatchlist pattern). */}
            <section aria-label={t("attention.title")}>
              <HomeSectionHeader
                title={t("attention.title")}
                action={
                  <span className="flex items-center gap-2">
                    {/* Server-asserted attention count — errors render nothing, never 0. */}
                    {attn.status === "success" && attn.data != null && attn.data.count > 0 && (
                      <span className="rounded-pill bg-amber-50 px-2 py-0.5 text-xs font-extrabold text-amber-700">
                        {t("attention.count", { count: attn.data!.count })}
                      </span>
                    )}
                    <Link
                      href="/teacher/students"
                      className="text-sm font-extrabold text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      {t("attention.allStudents", { count: students.length })} <ForwardArrow />
                    </Link>
                  </span>
                }
              />
              <CaseloadWatchlist
                emptyMessage={t("attention.allClear")}
                items={flagged.slice(0, 5).map((s) => {
                  const { tag, note } = flagText(t, s.flag!);
                  return {
                    id: s.id,
                    initials: s.initials,
                    avatarColor: s.avatarColor,
                    name: s.name,
                    reasonTag: tag,
                    reasonTone: s.flag!.tone,
                    reasonNote: note,
                    freshnessLabel: s.lastActive
                      ? t("attention.updated", { when: s.lastActive })
                      : undefined,
                    actionLabel: t("attention.planSupport"),
                    actionHref: "/teacher/students",
                  };
                })}
              />
            </section>

            {/* L3b — class snapshot. G3c: the mastery-distribution bar is
                intentionally absent — no server-computed buckets exist yet and
                the bar must never be derived client-side from per-student
                masteryPct. Only the real IEP workload + roster lines render. */}
            <section
              aria-label={t("snapshot.title")}
              className="rounded-ws-card border border-default bg-card p-5 sm:p-6"
            >
              <HomeSectionHeader title={t("snapshot.title")} />
              <div className="flex flex-col gap-2 text-sm text-ink">
                <p>
                  <ClipboardList className="me-1 inline size-4" aria-hidden />
                  {t("snapshot.iepLine", { active: iepCount })}{" "}
                  <Link
                    href="/teacher/iep"
                    className="font-extrabold text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  >
                    {t("snapshot.iepWorkspace")} <ForwardArrow />
                  </Link>
                </p>
                <p>
                  <Presentation className="me-1 inline size-4" aria-hidden />
                  <Link
                    href="/teacher/students"
                    className="font-bold text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {t("snapshot.students", { count: students.length })}
                  </Link>
                </p>
              </div>
            </section>
          </>
        }
        utility={
          <section aria-label={t("quickActions")}>
            <RoleQuickActions
              actions={[
                { id: "assignment", label: t("createAssignment"), href: "/teacher/assignments", icon: <PencilLine className="size-4" aria-hidden /> },
                { id: "syllabus", label: t("uploadSyllabus"), href: "/teacher/syllabus", icon: <Upload className="size-4" aria-hidden /> },
                { id: "messageFamily", label: t("messageFamily"), href: "/teacher/messages", icon: <MessageSquare className="size-4" aria-hidden /> },
                { id: "inviteParent", label: t("inviteParent"), onClick: () => setInviteOpen(true), icon: <UserPlus className="size-4" aria-hidden /> },
                ...(classroomLiveSessions && !classroomDisabled
                ? [{ id: "teachClass", label: lx("entryPoints.teachClass"), href: "/teacher/teach", icon: <Presentation className="size-4" aria-hidden /> }]
                  : []),
              ]}
            />
            {/* Downstream surface of the syllabus pipeline, via the catalog key
                (the legacy home's hardcoded English line, localized). The wire
                exposes only aligned|stored — no processing state exists. */}
            {syllabusList && (
              <p className="mt-2.5 text-xs font-semibold text-muted">
                {t("syllabusMatched", { list: syllabusList })}
              </p>
            )}
          </section>
        }
      />
      <InviteParentModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        students={students}
      />
    </>
  );
}
