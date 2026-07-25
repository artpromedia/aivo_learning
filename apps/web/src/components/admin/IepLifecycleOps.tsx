"use client";

/**
 * IEP lifecycle operations (ADR 0010, Phase 14) — the oversight block on the
 * district IEP page. Renders REAL tenant-scoped aggregates from
 * GET /api/iep/admin/analytics: the lifecycle funnel, generation health,
 * readiness, approvals/signatures, the recommendation pipeline, workflow
 * durations, and an alert queue for stalled operations. Aggregates only —
 * child-level records stay behind the relationship-scoped routes (banner shown
 * to platform admins).
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import type { Result } from "@/lib/contracts/types";

interface Analytics {
  countsByLifecycleState: Record<string, number>;
  readiness: { learnersTracked: number; ready: number; blocked: number; avgReadinessPct: number };
  generation: { queued: number; running: number; succeeded: number; failed: number; deadLetter: number; avgLatencyMs: number };
  signatures: { validSignatures: number; voidedSignatures: number; awaitingSigners: number };
  recommendations: Record<string, number>;
  recommendationsByMateriality: Record<string, number>;
  reviews: { overdue: number; dueIn30Days: number };
  workflow: { avgDaysEvidenceToDraft: number | null; avgDaysDraftToActive: number | null };
  notifications: { pending: number; delivered: number; failed: number };
  tasks: { open: number; completed: number };
  sagas: { completed: number; awaiting: number; failed: number; compensated: number };
}

/** Funnel display order + glyphs — the canonical lifecycle vocabulary. */
const FUNNEL: Array<{ key: string; glyph: string }> = [
  { key: "evidence_collecting", glyph: "◔" },
  { key: "ready_for_generation", glyph: "◔" },
  { key: "generating", glyph: "◐" },
  { key: "generation_failed", glyph: "⚠" },
  { key: "draft", glyph: "◑" },
  { key: "team_review", glyph: "◕" },
  { key: "changes_requested", glyph: "✎" },
  { key: "approval_pending", glyph: "◕" },
  { key: "signature_pending", glyph: "✍" },
  { key: "approved", glyph: "✓" },
  { key: "active", glyph: "●" },
  { key: "amendment_proposed", glyph: "✦" },
  { key: "amendment_review", glyph: "✦" },
  { key: "superseded", glyph: "▣" },
  { key: "archived", glyph: "▣" },
];

const stateLabel = (key: string) => key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export function IepLifecycleOps({ isPlatformAdmin }: { isPlatformAdmin?: boolean }) {
  const t = useTranslations("admin.iepOps");
  const tc = useTranslations("common");
  const res = useResult(() => api.getIepAdminAnalytics() as unknown as Promise<Result<Analytics>>, []);

  if (res.status === "loading") return <Loading label={tc("states.loading")} />;
  if (res.status === "error") {
    return <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }
  const a = res.data;
  if (!a) return null;

  const maxCount = Math.max(1, ...FUNNEL.map((f) => a.countsByLifecycleState[f.key] ?? 0));
  const recoOpen = a.recommendations.open ?? 0;
  const recoApplied = a.recommendations.applied ?? 0;

  const alerts: Array<{ key: string; label: string; count: number; href: string }> = [
    { key: "deadLetter", label: t("alertGenerationDeadLetter"), count: a.generation.deadLetter, href: "#" },
    { key: "sagaFailed", label: t("alertSagaFailed"), count: a.sagas.failed + a.sagas.compensated, href: "#" },
    { key: "notifyFailed", label: t("alertNotificationsFailed"), count: a.notifications.failed, href: "#" },
    { key: "overdue", label: t("alertReviewsOverdue"), count: a.reviews.overdue, href: "#" },
    { key: "blocked", label: t("alertReadinessBlocked"), count: a.readiness.blocked, href: "#" },
  ].filter((x) => x.count > 0);

  const kpi = (label: string, value: string | number, tone: "neutral" | "amber" | "red" | "green" = "neutral") => (
    <div key={label} className="rounded-[16px] border border-default bg-card p-[18px]">
      <div className="text-xs font-extrabold text-muted">{label}</div>
      <div
        className={cn(
          "mt-1 font-heading text-[26px] font-bold",
          tone === "amber" ? "text-amber-600" : tone === "red" ? "text-red-600" : tone === "green" ? "text-emerald-600" : "text-ink",
        )}
      >
        {value}
      </div>
    </div>
  );

  return (
    <div className="mt-6">
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <div>
          <div className="font-heading text-base font-bold text-ink">{t("title")}</div>
          <p className="text-sm text-muted-faint">{t("sub")}</p>
        </div>
        <Link
          href="/iep/recommendations"
          className="rounded-full border border-default px-3.5 py-2 text-xs font-extrabold text-ink hover:bg-well"
        >
          {t("openRecommendations")}
        </Link>
      </div>

      {isPlatformAdmin && (
        <div className="mb-4 rounded-[14px] border border-primary-border bg-primary-tint px-4 py-3 text-[13px] text-ink" role="note">
          {t("platformPrivacyBanner")}
        </div>
      )}

      {alerts.length > 0 && (
        <div className="mb-4 rounded-[16px] border border-red-200 bg-red-50 p-4" role="alert">
          <div className="mb-2 text-xs font-extrabold text-red-700">{t("alertsTitle")}</div>
          <ul className="space-y-1.5">
            {alerts.map((alert) => (
              <li key={alert.key} className="flex items-center gap-2 text-[13px] text-red-800">
                <span aria-hidden>⚠</span>
                <span className="font-bold">{alert.count.toLocaleString()}</span>
                <span>{alert.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {kpi(t("kpiReadiness"), `${a.readiness.avgReadinessPct}%`, a.readiness.blocked > 0 ? "amber" : "green")}
        {kpi(t("kpiGeneration"), `${a.generation.succeeded}/${a.generation.succeeded + a.generation.failed + a.generation.deadLetter}`, a.generation.deadLetter > 0 ? "red" : "neutral")}
        {kpi(t("kpiRecommendationsOpen"), recoOpen, recoOpen > 0 ? "amber" : "neutral")}
        {kpi(t("kpiRecommendationsApplied"), recoApplied, "green")}
        {kpi(t("kpiSignaturesAwaiting"), a.signatures.awaitingSigners, a.signatures.awaitingSigners > 0 ? "amber" : "neutral")}
        {kpi(t("kpiDueSoon"), a.reviews.dueIn30Days, a.reviews.dueIn30Days > 0 ? "amber" : "neutral")}
        {kpi(
          t("kpiEvidenceToDraft"),
          a.workflow.avgDaysEvidenceToDraft === null ? "—" : `${a.workflow.avgDaysEvidenceToDraft}d`,
        )}
        {kpi(
          t("kpiDraftToActive"),
          a.workflow.avgDaysDraftToActive === null ? "—" : `${a.workflow.avgDaysDraftToActive}d`,
        )}
      </div>

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3.5 font-heading text-base font-bold text-ink">{t("funnelTitle")}</div>
        <ul className="space-y-2">
          {FUNNEL.map((stage) => {
            const count = a.countsByLifecycleState[stage.key] ?? 0;
            return (
              <li key={stage.key} className="grid grid-cols-[180px_1fr_44px] items-center gap-3 text-[13px]">
                <span className="flex items-center gap-1.5 font-bold text-ink">
                  <span aria-hidden>{stage.glyph}</span>
                  {stateLabel(stage.key)}
                </span>
                <div className="h-2.5 overflow-hidden rounded-full bg-well" aria-hidden>
                  <div
                    className={cn(
                      "h-full rounded-full",
                      stage.key === "generation_failed" ? "bg-red-400" : stage.key === "active" ? "bg-emerald-500" : "bg-primary",
                    )}
                    style={{ width: `${Math.round((count / maxCount) * 100)}%` }}
                  />
                </div>
                <span className="text-right font-extrabold text-muted">{count.toLocaleString()}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-muted-faint">
          {t("materialityNote", {
            material: a.recommendationsByMateriality.material ?? 0,
            minor: a.recommendationsByMateriality.minor ?? 0,
          })}
        </p>
      </div>
    </div>
  );
}
