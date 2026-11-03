"use client";

import * as React from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { DistrictSettings } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { gridStateFrom, statValue } from "@/lib/admin-dashboard/grid-state";
import { IepLifecycleOps } from "@/components/admin/IepLifecycleOps";

const titleCase = (s: string | null) =>
  s ? s.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "—";

function fmtDate(s: string | null): string {
  if (!s) return "—";
  const d = new Date(s);
  return isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

/** Review status relative to today: overdue (past), due (≤30d out), or ok. */
type ReviewStatus = "overdue" | "due" | "ok";
function reviewStatus(reviewDate: string | null): ReviewStatus {
  if (!reviewDate) return "ok";
  const d = new Date(reviewDate);
  if (isNaN(d.getTime())) return "ok";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = d.getTime();
  if (day < today) return "overdue";
  if (day <= today + 30 * 24 * 60 * 60 * 1000) return "due";
  return "ok";
}

/**
 * Per-learner drill-down gate (design §7 — off by default for District),
 * resolved exactly as the district roster does
 * (app/admin/district/learners/page.tsx): the `perLearnerDrilldown` boolean in
 * the district feature-override row. Absent, loading or unreadable all fail
 * CLOSED — the compliance rows still render, the per-learner deep link does
 * not.
 */
const PER_LEARNER_DRILLDOWN_KEY = "perLearnerDrilldown";
function perLearnerDrilldownEnabled(d: DistrictSettings): boolean {
  const f = d.features.find((x) => x.key === PER_LEARNER_DRILLDOWN_KEY);
  if (f) return f.enabled;
  const raw = d.featureOverrides?.[PER_LEARNER_DRILLDOWN_KEY];
  return raw === true || raw === "true";
}

/**
 * District IEP & Compliance — real, tenant-scoped compliance counts
 * (GET /api/district/iep/summary) over a learners-with-IEPs roster
 * (GET /api/district/iep/learners), sorted by review date so the most
 * urgent reviews surface first. Overdue / due-soon are computed against
 * today's date and badged inline.
 */
export default function DistrictIepPage() {
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const locale = useLocale();
  const sum = useResult(() => api.getDistrictIepSummary(), []);
  const lrn = useResult(() => api.getDistrictIepLearners(), []);
  const ev = useResult(() => api.getDistrictIepEvaluations(), []);
  // Tenant privacy setting — links render only once drill-down is KNOWN on.
  const settingsRes = useResult(() => api.getDistrictSettings(), []);
  const drilldown =
    settingsRes.status === "success" && !!settingsRes.data && perLearnerDrilldownEnabled(settingsRes.data);
  const settingsPending = settingsRes.status === "loading";

  const s = sum.status === "success" ? sum.data : undefined;
  const learners = lrn.status === "success" ? lrn.data?.iepLearners ?? [] : [];
  const evals = ev.status === "success" ? ev.data?.evaluations ?? [] : [];
  const numberFormat = new Intl.NumberFormat(locale);
  const learnerState = gridStateFrom(lrn, (data) => ({
    rows: data.iepLearners.map((row) => ({ ...row, id: row.iepId })),
  }));
  const evaluationState = gridStateFrom(ev, (data) => ({ rows: data.evaluations }));
  const learnerColumns: AdminGridColumn<(typeof learners)[number] & { id: string }>[] = [
    {
      key: "learner",
      label: t("learnerCol"),
      cell: (row) => <LearnerName id={row.learnerId} name={row.learnerName} drilldown={drilldown} />,
      cardRole: "title",
    },
    { key: "grade", label: t("grade"), cell: (row) => row.gradeLevel ?? t("notRecorded") },
    { key: "status", label: tcol("status"), cell: (row) => titleCase(row.status) },
    { key: "disability", label: t("disability"), cell: (row) => titleCase(row.disabilityCategory) },
    { key: "placement", label: t("placement"), cell: (row) => titleCase(row.placement) },
    {
      key: "reviewDate",
      label: t("reviewDate"),
      cell: (row) => {
        const review = reviewStatus(row.reviewDate);
        return (
          <span className="flex items-center gap-2">
            {fmtDate(row.reviewDate)}
            {review === "overdue" ? (
              <span className="rounded-chip bg-red-50 px-2 py-0.5 text-xs font-extrabold text-red-700">{t("overdueBadge")}</span>
            ) : review === "due" ? (
              <span className="rounded-chip bg-amber-50 px-2 py-0.5 text-xs font-extrabold text-amber-700">{t("dueSoonBadge")}</span>
            ) : null}
          </span>
        );
      },
    },
  ];
  const evaluationColumns: AdminGridColumn<(typeof evals)[number]>[] = [
    {
      key: "learner",
      label: t("learnerCol"),
      cell: (row) => <LearnerName id={row.learnerId} name={row.learnerName} drilldown={drilldown} />,
      cardRole: "title",
    },
    { key: "grade", label: t("grade"), cell: (row) => row.gradeLevel ?? t("notRecorded") },
    { key: "status", label: tcol("status"), cell: (row) => titleCase(row.status) },
    { key: "submitted", label: t("submitted"), cell: (row) => fmtDate(row.submittedAt ?? row.createdAt) },
  ];

  return (
    <div>
      <AdminPageHeader title={t("iepTitle")} description={t("iepSub")} />

      {/* Honest drill-down notice — compliance rows stay, per-learner links are closed. */}
      {!settingsPending && !drilldown && (
        <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-default bg-surface px-4 py-3">
          <Lock className="mt-0.5 size-4 shrink-0 text-muted-faint" aria-hidden />
          <p className="text-sm text-muted-strong">
            {t("drilldownOffNote")}{" "}
            <Link
              href="/admin/district/settings"
              className="font-bold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              {t("drilldownOpenSettings")}
            </Link>
          </p>
        </div>
      )}

      <AdminStatStrip
        sourceId="district-iep-summary"
        items={[
          { id: "active", label: t("activeIeps"), value: s ? statValue(s.active, numberFormat) : null },
          { id: "due", label: t("dueIn30"), value: s ? statValue(s.reviewsDueIn30Days, numberFormat) : null },
          { id: "overdue", label: t("overdueReviews"), value: s ? statValue(s.overdue, numberFormat) : null, tone: "danger" },
          { id: "evaluations", label: t("evalsInProgress"), value: s ? statValue(s.evaluationsInProgress, numberFormat) : null },
          { id: "drafts", label: t("drafts"), value: s ? statValue(s.drafts, numberFormat) : null },
          { id: "signatures", label: t("awaitingSignatures"), value: s ? statValue(s.awaitingSignatures, numberFormat) : null, tone: "warn" },
          { id: "finalised", label: t("finalisedThisMonth"), value: s ? statValue(s.finalisedThisMonth, numberFormat) : null, tone: "ok" },
        ]}
      />

      {/* ADR 0010 — lifecycle pipeline, generation health, recommendations, alerts */}
      <IepLifecycleOps />

      {/* learners with IEPs, soonest review first */}
      <AdminDataGrid
        heading={t("iepLearnersTitle")}
        columns={learnerColumns}
        state={learnerState}
        rowName={(row) => row.learnerName}
        onRetry={lrn.reload}
        emptyTitle={t("iepLearnersTitle")}
        emptyBody={t("noIeps")}
      />

      {/* evaluations in progress — the pipeline that precedes an IEP */}
      <div className="mt-5">
        <AdminDataGrid
          heading={t("evaluationsTitle")}
          columns={evaluationColumns}
          state={evaluationState}
          rowName={(row) => row.learnerName}
          onRetry={ev.reload}
          emptyTitle={t("evaluationsTitle")}
          emptyBody={t("noEvaluations")}
        />
      </div>
    </div>
  );
}

/**
 * Learner name cell. The row itself is unchanged when drill-down is off — the
 * compliance list is aggregate work either way — only the per-learner deep
 * link is withheld.
 */
function LearnerName({ id, name, drilldown }: { id: string; name: string; drilldown: boolean }) {
  if (!drilldown) return <span className="truncate text-sm font-extrabold text-ink">{name}</span>;
  return (
    <Link
      href={`/admin/district/learners/${id}`}
      className="truncate text-sm font-extrabold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
    >
      {name}
    </Link>
  );
}
