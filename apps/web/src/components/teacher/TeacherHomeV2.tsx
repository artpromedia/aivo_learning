"use client";

/**
 * Teacher home — Role Home Framework recomposition (board 1d, docs 03/06).
 * Renders behind `homeFramework.w4`; the legacy TeacherHome stays intact for
 * rollback.
 *
 * Composition: context header (greeting + date + freshness; no class switcher
 * — no multi-class read exists) → L1 PrimaryActionCard resolved by the doc-06
 * ladder → L2 PriorityInbox (flagged learners + unread family messages) →
 * L3 "learners to check in on" list + class snapshot → L4 quick actions with
 * the syllabus-matched caption. Every visible value maps to doc 12; gaps fall
 * to safe states:
 *   · G3a grading/review queue — no read exists, the reviewQueue rung never
 *     fires (reviewQueueCount stays undefined).
 *   · G5c class schedule / assignments-due — no read exists, so there is NO
 *     "Today's teaching" section at all and classStartingSoon never fires.
 *   · G3c snapshot distribution buckets — the distribution bar is absent
 *     until the server computes it; only the real IEP-workload and roster
 *     lines render.
 * The 4-KPI strip is retired: getTeacherKpis is not called here.
 */

import * as React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { RosterStudent } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { TUTORS } from "@/lib/tutors";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives/Button";
import {
  CompactEmptyState,
  HomeContextHeader,
  HomeSectionHeader,
  HomeSkeleton,
  PrimaryActionCard,
  PriorityInbox,
  RoleHomeShell,
  RoleQuickActions,
  resolveTeacherPrimary,
  type HomeTask,
} from "@/components/home";
import { InviteParentModal } from "./InviteParentModal";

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

const FLAG_TONE_TEXT: Record<string, string> = {
  warn: "text-amber-700",
  info: "text-sky-600",
  ok: "text-emerald-600",
};

export function TeacherHomeV2({ name }: { name: string }) {
  const t = useTranslations("teacher.home");
  const tc = useTranslations("common");
  const th = useTranslations("home.common");
  const locale = useLocale();

  // The roster is the page-critical read; everything else degrades in place.
  const roster = useResult(() => api.listStudentsForTeacher(), []);
  const syllabus = useResult(() => api.listSyllabusUploads(), []);
  const convos = useResult(() => api.listConversations(), []);
  const attn = useResult(() => api.getTeacherAttentionCount(), []);
  const [inviteOpen, setInviteOpen] = React.useState(false);

  if (roster.status === "loading") return <HomeSkeleton label={th("loadingHome")} />;

  const rosterOk = roster.status === "success";
  const students = roster.data ?? [];
  const dateLine = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());

  const header = (
    <HomeContextHeader
      greeting={t("greeting", { name })}
      dateLine={dateLine}
      // Freshness only when the roster actually landed — never beside a failure.
      freshness={rosterOk ? { justNow: true } : undefined}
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
          <section className="rounded-[22px] border border-default bg-card p-6 shadow-card">
            <h2 className="font-heading text-[19px] font-bold text-ink">{t("noClass.title")}</h2>
            <p className="mt-1.5 max-w-prose text-[13.5px] leading-relaxed text-muted">
              {rosterOk ? t("noClass.emptyBody") : t("noClass.body")}
            </p>
            {!rosterOk && (
              <Button shape="rounded" size="sm" className="mt-4" onClick={roster.reload}>
                {tc("actions.tryAgain")}
              </Button>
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

  const primaryKind = resolveTeacherPrimary({
    rosterError: false, // a failed roster read is handled above by the guidance card
    // G3a: no grading/review-queue read exists — the reviewQueue rung stays dormant.
    reviewQueueCount: undefined,
    supportIntervention: warnStudents.length > 0,
    // No teacher-side IEP-task or recommendation reads exist yet — safe false.
    unreadFamilyMessages: unread.length > 0,
    // G5c: no class-schedule read exists — classStartingSoon cannot fire.
    classStartingSoon: false,
  });

  const primary = (() => {
    const common = { role: "teacher", actionType: primaryKind } as const;
    if (primaryKind === "supportIntervention" && warnStudents[0]) {
      const s = warnStudents[0];
      return (
        <PrimaryActionCard
          {...common}
          icon="⚠️"
          title={t("primary.support.title", { name: s.name })}
          why={flagText(t, s.flag!).note}
          ctaLabel={t("primary.support.cta")}
          href="/teacher/students"
        />
      );
    }
    if (primaryKind === "familyMessage" && unread[0]) {
      return (
        <PrimaryActionCard
          {...common}
          icon="💬"
          title={t("primary.message.title", { name: unread[0].name })}
          why={unread[0].preview}
          ctaLabel={t("primary.message.cta")}
          href="/teacher/messages"
        />
      );
    }
    return (
      <PrimaryActionCard
        {...common}
        icon="🧭"
        title={t("primary.snapshot.title")}
        why={t("primary.snapshot.why")}
        ctaLabel={t("primary.snapshot.cta")}
        href="/teacher/students"
      />
    );
  })();

  // L2 — real task sources only. Anything promoted to L1 is not repeated.
  const promotedStudentId =
    primaryKind === "supportIntervention" ? warnStudents[0]?.id : undefined;
  const promotedConvoId = primaryKind === "familyMessage" ? unread[0]?.id : undefined;

  const inboxTasks: HomeTask[] = [
    ...flagged
      .filter((s) => s.id !== promotedStudentId && s.flag!.tone !== "ok")
      .map((s): HomeTask => {
        const { tag, note } = flagText(t, s.flag!);
        return {
          id: `flag:${s.id}`,
          category: "intervention",
          icon: s.flag!.tone === "warn" ? "⚠️" : "👀",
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
          category: "communication",
          icon: "💬",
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
        inbox={<PriorityInbox role="teacher" tasks={inboxTasks} allTasksHref="/teacher/students" />}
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
                      <span className="rounded-pill bg-amber-50 px-2 py-0.5 text-[11px] font-extrabold text-amber-700">
                        {t("attention.count", { count: attn.data!.count })}
                      </span>
                    )}
                    <Link
                      href="/teacher/students"
                      className="text-[13px] font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {t("attention.allStudents", { count: students.length })} →
                    </Link>
                  </span>
                }
              />
              {flagged.length === 0 ? (
                <CompactEmptyState message={t("attention.allClear")} icon="✅" />
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {flagged.slice(0, 5).map((s) => (
                    <AttentionRow key={s.id} student={s} />
                  ))}
                </ul>
              )}
            </section>

            {/* L3b — class snapshot. G3c: the mastery-distribution bar is
                intentionally absent — no server-computed buckets exist yet and
                the bar must never be derived client-side from per-student
                masteryPct. Only the real IEP workload + roster lines render. */}
            <section
              aria-label={t("snapshot.title")}
              className="rounded-[18px] border border-default bg-card p-5 shadow-card"
            >
              <HomeSectionHeader title={t("snapshot.title")} />
              <div className="flex flex-col gap-2 text-[13.5px] text-ink">
                <p>
                  <span aria-hidden>📋 </span>
                  {t("snapshot.iepLine", { active: iepCount })}{" "}
                  <Link
                    href="/teacher/iep"
                    className="font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {t("snapshot.iepWorkspace")} →
                  </Link>
                </p>
                <p>
                  <span aria-hidden>🧑‍🏫 </span>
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
                { id: "assignment", label: t("createAssignment"), href: "/teacher/assignments", icon: "✏️" },
                { id: "syllabus", label: t("uploadSyllabus"), href: "/teacher/syllabus", icon: "📤" },
                { id: "messageFamily", label: t("messageFamily"), href: "/teacher/messages", icon: "💬" },
                { id: "inviteParent", label: t("inviteParent"), onClick: () => setInviteOpen(true), icon: "👤" },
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

/**
 * One check-in row: avatar · name · reason (tag + note together — the reason
 * is never a bare badge, doc 13) · server-provided freshness · one action.
 */
function AttentionRow({ student }: { student: RosterStudent }) {
  const t = useTranslations("teacher.home");
  const { tag, note } = flagText(t, student.flag!);
  return (
    <li className="flex items-center gap-3.5 rounded-[16px] border border-default bg-card px-4 py-3 shadow-card">
      <span
        aria-hidden
        className="grid size-[38px] shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white"
        style={{ background: student.avatarColor }}
      >
        {student.initials}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13.5px] font-extrabold text-ink">{student.name}</div>
        <p className="mt-0.5 truncate text-[12.5px] text-muted">
          <span className={cn("font-extrabold", FLAG_TONE_TEXT[student.flag!.tone])}>{tag}</span>
          {" · "}
          {note}
          {student.lastActive ? ` · ${t("attention.updated", { when: student.lastActive })}` : null}
        </p>
      </div>
      <Link
        href="/teacher/students"
        className="inline-flex min-h-[44px] shrink-0 items-center rounded-[10px] border-[1.5px] border-primary-light/60 bg-card px-3.5 text-[13px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label={`${t("attention.planSupport")}: ${student.name}`}
      >
        {t("attention.planSupport")}
      </Link>
    </li>
  );
}
