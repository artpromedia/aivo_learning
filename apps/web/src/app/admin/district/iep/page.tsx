"use client";

import * as React from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { DistrictSettings } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { IepLifecycleOps } from "@/components/admin/IepLifecycleOps";

const fmt = (n: number) => n.toLocaleString();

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

const TONE: Record<string, string> = {
  neutral: "text-ink",
  amber: "text-amber-600",
  red: "text-red-600",
  green: "text-emerald-600",
};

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
  const tc = useTranslations("common");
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

  const tiles = s
    ? [
        { label: t("activeIeps"), value: s.active, tone: "neutral" },
        { label: t("dueIn30"), value: s.reviewsDueIn30Days, tone: "amber" },
        { label: t("overdueReviews"), value: s.overdue, tone: "red" },
        { label: t("evalsInProgress"), value: s.evaluationsInProgress, tone: "neutral" },
        { label: t("drafts"), value: s.drafts, tone: "neutral" },
        { label: t("awaitingSignatures"), value: s.awaitingSignatures, tone: "amber" },
        { label: t("finalisedThisMonth"), value: s.finalisedThisMonth, tone: "green" },
      ]
    : [];

  const COLS = "grid min-w-[820px] grid-cols-[1.6fr_0.7fr_1fr_1.2fr_1.1fr_1.1fr] gap-2.5";
  const EVAL_COLS = "grid min-w-[640px] grid-cols-[1.8fr_0.7fr_1fr_1fr] gap-2.5";

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("iepTitle")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("iepSub")}</p>

      {/* Honest drill-down notice — compliance rows stay, per-learner links are closed. */}
      {!settingsPending && !drilldown && (
        <div className="mb-4 flex items-start gap-2.5 rounded-[14px] border border-default bg-surface px-4 py-3">
          <Lock className="mt-0.5 size-4 shrink-0 text-muted-faint" aria-hidden />
          <p className="text-[13px] text-muted-strong">
            {t("drilldownOffNote")}{" "}
            <Link
              href="/admin/district/settings"
              className="font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("drilldownOpenSettings")}
            </Link>
          </p>
        </div>
      )}

      {/* compliance summary tiles */}
      {sum.status === "loading" && <Loading label={tc("states.loading")} />}
      {sum.status === "error" && (
        <ErrorState
          onRetry={sum.reload}
          retryLabel={tc("actions.tryAgain")}
          helpLabel={tc("actions.getHelp")}
        />
      )}
      {s && (
        <div className="mb-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map((tile) => (
            <div key={tile.label} className="rounded-[16px] border border-default bg-card p-[18px]">
              <div className="text-xs font-extrabold text-muted">{tile.label}</div>
              <div className={cn("mt-1 font-heading text-[26px] font-bold", TONE[tile.tone])}>
                {fmt(tile.value)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ADR 0010 — lifecycle pipeline, generation health, recommendations, alerts */}
      <IepLifecycleOps />

      {/* learners with IEPs, soonest review first */}
      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3.5 font-heading text-base font-bold text-ink">{t("iepLearnersTitle")}</div>
        {lrn.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {lrn.status === "error" && (
          <ErrorState
            onRetry={lrn.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {lrn.status === "success" &&
          (learners.length === 0 ? (
            <EmptyState title={t("iepLearnersTitle")} body={t("noIeps")} />
          ) : (
            <div className="overflow-x-auto">
              <div
                className={cn(
                  COLS,
                  "border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint",
                )}
              >
                <span>{t("learnerCol")}</span>
                <span>{t("grade")}</span>
                <span>{tcol("status")}</span>
                <span>{t("disability")}</span>
                <span>{t("placement")}</span>
                <span>{t("reviewDate")}</span>
              </div>
              {learners.map((row) => {
                const rs = reviewStatus(row.reviewDate);
                return (
                  <div key={row.iepId} className={cn(COLS, "items-center border-b border-subtle py-3 last:border-0")}>
                    <LearnerName id={row.learnerId} name={row.learnerName} drilldown={drilldown} />
                    <span className="text-[13px] text-muted-strong">{row.gradeLevel ?? "—"}</span>
                    <span className="text-[13px] text-muted-strong">{titleCase(row.status)}</span>
                    <span className="truncate text-[13px] text-muted-strong">{titleCase(row.disabilityCategory)}</span>
                    <span className="truncate text-[13px] text-muted-strong">{titleCase(row.placement)}</span>
                    <span className="flex items-center gap-2 text-[13px] text-muted-strong">
                      {fmtDate(row.reviewDate)}
                      {rs === "overdue" && (
                        <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-extrabold text-red-700">
                          {t("overdueBadge")}
                        </span>
                      )}
                      {rs === "due" && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-extrabold text-amber-700">
                          {t("dueSoonBadge")}
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
      </div>

      {/* evaluations in progress — the pipeline that precedes an IEP */}
      <div className="mt-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3.5 font-heading text-base font-bold text-ink">{t("evaluationsTitle")}</div>
        {ev.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {ev.status === "error" && (
          <ErrorState
            onRetry={ev.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {ev.status === "success" &&
          (evals.length === 0 ? (
            <EmptyState title={t("evaluationsTitle")} body={t("noEvaluations")} />
          ) : (
            <div className="overflow-x-auto">
              <div
                className={cn(
                  EVAL_COLS,
                  "border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint",
                )}
              >
                <span>{t("learnerCol")}</span>
                <span>{t("grade")}</span>
                <span>{tcol("status")}</span>
                <span>{t("submitted")}</span>
              </div>
              {evals.map((row) => (
                <div key={row.id} className={cn(EVAL_COLS, "items-center border-b border-subtle py-3 last:border-0")}>
                  <LearnerName id={row.learnerId} name={row.learnerName} drilldown={drilldown} />
                  <span className="text-[13px] text-muted-strong">{row.gradeLevel ?? "—"}</span>
                  <span className="text-[13px] text-muted-strong">{titleCase(row.status)}</span>
                  <span className="text-[13px] text-muted-strong">{fmtDate(row.submittedAt ?? row.createdAt)}</span>
                </div>
              ))}
            </div>
          ))}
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
  if (!drilldown) return <span className="truncate text-[13.5px] font-extrabold text-ink">{name}</span>;
  return (
    <Link
      href={`/admin/district/learners/${id}`}
      className="truncate text-[13.5px] font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {name}
    </Link>
  );
}
