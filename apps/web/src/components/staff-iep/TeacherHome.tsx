"use client";

/**
 * `/staff/teacher` — W4 §4.2 teacher role home.
 *
 * COMPOSED OVER the same real read as the teacher IEP caseload at
 * `/teacher/iep`: `api.listStudentsForTeacher()` (family-svc teacher
 * composite — roster + IEP flag + the service's own attention flag). The
 * existing `/teacher/iep` route is untouched and stays the authoring/import
 * workspace; this home recomposes the read under the W4 layout grammar and
 * cross-links it.
 *
 * §4.2 elements that DO NOT ship (no real endpoint — recorded in the
 * implementation report): observation-request counts, per-goal "log probe"
 * fast entry, comment-due queue, and the "next meeting" KPI. No
 * teacher-scoped canonical read exposes any of them today, and this screen
 * never fabricates a count it cannot read.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { RosterStudent } from "@/lib/contracts/types";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { WorkQueueTile } from "@/components/iep-canonical/WorkQueueTile";
import { HomeSkeleton, StaffHomeHeader, StaffKpiGrid, StaffQueueHeader } from "./StaffHomeChrome";

export function TeacherHome() {
  const t = useTranslations("staffIep.homes.teacher");
  const r = useResult(() => api.listStudentsForTeacher(), []);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (r.status === "success") setFetchedAt(Date.now());
  }, [r.status, r.data]);

  if (r.status === "loading") {
    return (
      <div className="mx-auto max-w-[1040px] p-5">
        <HomeSkeleton />
      </div>
    );
  }
  if (r.status === "error") {
    // The honest state keeps the page's identity visible.
    return (
      <div className="mx-auto max-w-lg p-5">
        <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
        <div className="mt-4">
          <ErrorState title={t("loadErrorTitle")} body={r.error?.message} onRetry={r.reload} />
        </div>
      </div>
    );
  }

  const roster = r.data ?? [];
  const withIep = roster.filter((s) => s.hasIep);
  const withoutIep = roster.filter((s) => !s.hasIep);
  const flagged = roster.filter((s) => s.flag != null);

  return (
    <div className="mx-auto flex max-w-[1040px] flex-col gap-5 p-5">
      <StaffHomeHeader
        title={t("title")}
        subtitle={t("subtitle", { iep: withIep.length, roster: roster.length })}
        fetchedAt={fetchedAt}
        onRefresh={r.reload}
      />

      <StaffKpiGrid>
        <WorkQueueTile
          label={t("kpi.withIep")}
          count={withIep.length}
          deepLink="#staff-teacher-queue"
        />
        <WorkQueueTile
          label={t("kpi.flagged")}
          count={flagged.length}
          deepLink="#staff-teacher-queue"
          tone={flagged.length > 0 ? "amber" : "neutral"}
        />
        <WorkQueueTile
          label={t("kpi.withoutIep")}
          count={withoutIep.length}
          deepLink="#staff-teacher-start"
          tone={withoutIep.length > 0 ? "amber" : "neutral"}
        />
        <WorkQueueTile label={t("kpi.roster")} count={roster.length} deepLink="#staff-teacher-queue" />
      </StaffKpiGrid>

      <section aria-labelledby="staff-teacher-queue" className="flex flex-col gap-2.5">
        <StaffQueueHeader id="staff-teacher-queue" title={t("queueTitle")} subtitle={t("queueSubtitle")} />
        {roster.length === 0 ? (
          <EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
        ) : withIep.length === 0 ? (
          <EmptyState variant="compact" title={t("noIepTitle")} body={t("noIepBody")} />
        ) : (
          <ul className="flex flex-col gap-2">
            {withIep.map((s) => (
              <RosterRow key={s.id} student={s} cta={t("openIep")} href={`/learners/${encodeURIComponent(s.id)}/iep`} />
            ))}
          </ul>
        )}
      </section>

      {withoutIep.length > 0 && (
        <section aria-labelledby="staff-teacher-start" className="flex flex-col gap-2.5">
          <StaffQueueHeader id="staff-teacher-start" title={t("startTitle")} subtitle={t("startSubtitle")} />
          <ul className="flex flex-col gap-2">
            {withoutIep.map((s) => (
              <RosterRow
                key={s.id}
                student={s}
                cta={t("startOrImport")}
                href={`/learners/${encodeURIComponent(s.id)}/iep/create`}
              />
            ))}
          </ul>
        </section>
      )}

      <p className="text-[12.5px] text-muted-strong">
        <Link
          href="/teacher/implementation"
          className="font-extrabold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("implementationLink")}
        </Link>{" "}
        {t("implementationNote")}
      </p>

      <p className="text-[12.5px] text-muted-strong">
        <Link
          href="/teacher/iep"
          className="font-extrabold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("fullCaseloadLink")}
        </Link>{" "}
        {t("fullCaseloadNote")}
      </p>
    </div>
  );
}

function RosterRow({ student, cta, href }: { student: RosterStudent; cta: string; href: string }) {
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-[16px] border border-default bg-card p-4">
      <span
        className="grid size-[34px] shrink-0 place-items-center rounded-full text-[12px] font-extrabold text-white"
        style={{ background: student.avatarColor }}
        aria-hidden
      >
        {student.initials}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-extrabold text-ink">{student.name}</div>
        <div className="text-[12px] text-muted">{student.focus}</div>
        {student.flag && (
          <div
            className={
              student.flag.tone === "warn"
                ? "mt-0.5 text-[11.5px] font-bold text-amber-800"
                : "mt-0.5 text-[11.5px] font-semibold text-muted-strong"
            }
          >
            {student.flag.note}
          </div>
        )}
      </div>
      <Link
        href={href}
        className="inline-flex min-h-[40px] items-center rounded-pill bg-primary px-4 text-[12.5px] font-extrabold text-white transition-colors hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {cta}
      </Link>
    </li>
  );
}
