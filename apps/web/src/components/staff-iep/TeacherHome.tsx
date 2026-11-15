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
import {
  STAFF_LINK,
  STAFF_PRIMARY_BUTTON,
  StaffChip,
  StaffPage,
  StaffPageHeader,
  StaffSection,
  StaffStateBlock,
} from "@/components/staff-iep/ui/StaffPage";
import { Freshness } from "@/components/iep-canonical/Freshness";
import { WorkQueueTile } from "@/components/iep-canonical/WorkQueueTile";
import { StaffKpiGrid } from "./StaffHomeChrome";

export function TeacherHome() {
  const t = useTranslations("staffIep.homes.teacher");
  const tCommon = useTranslations("common");
  const r = useResult(() => api.listStudentsForTeacher(), []);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (r.status === "success") setFetchedAt(Date.now());
  }, [r.status, r.data]);

  if (r.status === "loading") {
    return (
      <StaffPage>
        <StaffPageHeader title={t("title")} purpose={t("queueSubtitle")} />
        <StaffStateBlock kind="loading" title={t("title")} body={t("queueSubtitle")} />
      </StaffPage>
    );
  }
  if (r.status === "error") {
    // The honest state keeps the page's identity visible.
    return (
      <StaffPage width="default">
        <StaffPageHeader title={t("title")} purpose={t("queueSubtitle")} />
        <StaffStateBlock kind="unavailable" title={t("loadErrorTitle")} body={tCommon("states.errorBody")} retryLabel={tCommon("actions.tryAgain")} onRetry={r.reload} />
      </StaffPage>
    );
  }

  const roster = r.data ?? [];
  const withIep = roster.filter((s) => s.hasIep);
  const withoutIep = roster.filter((s) => !s.hasIep);
  const flagged = roster.filter((s) => s.flag != null);

  return (
    <StaffPage>
      <StaffPageHeader
        title={t("title")}
        purpose={t("subtitle", { iep: withIep.length, roster: roster.length })}
        meta={<Freshness fetchedAt={fetchedAt} onRefresh={r.reload} />}
        actions={<Link href="/teacher/iep" className={STAFF_PRIMARY_BUTTON}>{t("fullCaseloadLink")}</Link>}
      />

      <StaffSection bodyClassName="min-w-0">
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
      </StaffSection>

      <StaffSection id="staff-teacher-queue" headingId="staff-teacher-queue-heading" title={t("queueTitle")} description={t("queueSubtitle")} bodyClassName="min-w-0">
        {roster.length === 0 ? (
          <StaffStateBlock kind="empty" testId="staff-teacher-roster-empty" title={t("emptyTitle")} body={t("emptyBody")} />
        ) : withIep.length === 0 ? (
          <StaffStateBlock kind="empty" compact title={t("noIepTitle")} body={t("noIepBody")} />
        ) : (
          <ul className="flex min-w-0 flex-col gap-2">
            {withIep.map((s) => (
              <RosterRow key={s.id} student={s} cta={t("openIep")} href={`/learners/${encodeURIComponent(s.id)}/iep`} />
            ))}
          </ul>
        )}
      </StaffSection>

      {withoutIep.length > 0 && (
        <StaffSection id="staff-teacher-start" headingId="staff-teacher-start-heading" title={t("startTitle")} description={t("startSubtitle")} bodyClassName="min-w-0">
          <ul className="flex min-w-0 flex-col gap-2">
            {withoutIep.map((s) => (
              <RosterRow
                key={s.id}
                student={s}
                cta={t("startOrImport")}
                href={`/learners/${encodeURIComponent(s.id)}/iep/create`}
              />
            ))}
          </ul>
        </StaffSection>
      )}

      <p className="text-xs text-muted-strong">
        <Link
          href="/teacher/implementation"
          className={STAFF_LINK}
        >
          {t("implementationLink")}
        </Link>{" "}
        {t("implementationNote")}
      </p>
      <p className="text-xs text-muted-strong">
        <Link href="/teacher/iep" className={STAFF_LINK}>{t("fullCaseloadLink")}</Link>{" "}
        {t("fullCaseloadNote")}
      </p>

    </StaffPage>
  );
}

function RosterRow({ student, cta, href }: { student: RosterStudent; cta: string; href: string }) {
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-3 rounded-card border border-default bg-card p-4">
      <span
        className="grid size-[34px] shrink-0 place-items-center rounded-full text-xs font-extrabold text-white"
        style={{ background: `color-mix(in srgb, ${student.avatarColor} 35%, #000 65%)` }}
        aria-hidden
      >
        {student.initials}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold text-ink">{student.name}</div>
        <div className="text-xs text-muted-strong">{student.focus}</div>
        {student.flag && (
          <div className="mt-1">
            <StaffChip tone={student.flag.tone === "warn" ? "warning" : "neutral"}>
            {student.flag.note}
            </StaffChip>
          </div>
        )}
      </div>
      <Link
        href={href}
        className={STAFF_PRIMARY_BUTTON}
      >
        {cta}
      </Link>
    </li>
  );
}
