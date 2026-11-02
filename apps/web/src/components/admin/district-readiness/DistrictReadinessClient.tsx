"use client";

/**
 * District Readiness Center (syllabus-sync S2).
 *
 * Per instructional connection: the 12-row server-computed readiness
 * rollup (every row a REAL check — provider auth, capabilities, mappings,
 * calendar, published curriculum, sync freshness, review backlog,
 * resolver health, outbox, rollout, kill switch, program flags) and the
 * per-course convergence table, plus the district calendar ICS/CSV import
 * card (server-parsed, published through the shared scope-calendar plane). "Reconnect" (OAuth, in the integrations console) and
 * "Retry sync" (job) stay distinct actions; retry-failed re-triggers ONLY
 * error-state cursors. Nothing here is derived client-side — states come
 * back in the shared state-matrix vocabulary.
 */
import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Circle, CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import {
  getConnectionConvergence,
  getConnectionReadiness,
  retryFailedSync,
  type ConnectionReadiness,
  type ConvergenceCourseRow,
} from "@/lib/api/classroom-sync";
import { Button } from "@/components/primitives/Button";
import { Card } from "@/components/primitives/Card";
import { useToast } from "@/components/primitives/Toast";
import { DataStateBoundary } from "@/components/curriculum-truth/DataStateBoundary";
import { StatusBadge } from "@/components/curriculum-truth/StatusBadge";
import { isStateCode, type StateCode } from "@/components/curriculum-truth/states";
import { CalendarImportCard } from "./CalendarImportCard";
import { cn } from "@/lib/cn";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";

/** Server states outside the shared vocabulary (READY, BACKLOG, unknown…)
 *  render as plain text chips — never invented codes, never color-only. */
function RowState({ state }: { state: string }) {
  if (isStateCode(state)) return <StatusBadge state={state as StateCode} size="sm" />;
  const ok = state === "READY" || state === "READY_PUBLISHED_CURRICULUM";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-chip border px-2 py-0.5 text-xs font-extrabold",
        ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : state === "unknown"
            ? "border-slate-200 bg-slate-100 text-slate-600"
            : "border-amber-200 bg-amber-50 text-amber-800",
      )}
    >
      {ok ? (
        <CircleCheck className="size-3.5" aria-hidden="true" />
      ) : state === "unknown" ? (
        <Circle className="size-3.5" aria-hidden="true" />
      ) : (
        <AlertTriangle className="size-3.5" aria-hidden="true" />
      )}
      {state}
    </span>
  );
}

function ReadinessPanel({ connectionId }: { connectionId: string }) {
  const t = useTranslations("admin.readiness");
  const errorText = useErrorText();
  const { toast } = useToast();
  const readiness = useResult(() => getConnectionReadiness(connectionId), [connectionId]);
  const convergence = useResult(() => getConnectionConvergence(connectionId), [connectionId]);
  const [retrying, setRetrying] = React.useState(false);

  const retry = async () => {
    setRetrying(true);
    const r = await retryFailedSync(connectionId);
    setRetrying(false);
    if (r.status === "success" && r.data) {
      toast(t("retryToast", { retried: r.data.retried.length, skipped: r.data.skipped.length }), { tone: "success" });
      readiness.reload();
    } else {
      toast(errorText(r.error, t("retryFailedToast")), { tone: "error" });
    }
  };

  return (
    <div className="mt-4 flex flex-col gap-4">
      <DataStateBoundary result={readiness} onRetry={readiness.reload} loadingLabel={t("loading")}>
        {(data: ConnectionReadiness) => (
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-bold text-ink">{t("checklistHeading")}</h2>
              <p className="text-sm font-bold text-muted">
                {t("overall", { ready: data.overall.ready, total: data.overall.total })}
                {" · "}
                {t("generatedAt", { time: new Date(data.generatedAt).toLocaleTimeString() })}
              </p>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left">
                <thead>
                  <tr className="text-xs font-extrabold uppercase tracking-wide text-muted">
                    <th className="py-1.5 pr-3">{t("columns.check")}</th>
                    <th className="py-1.5 pr-3">{t("columns.state")}</th>
                    <th className="py-1.5">{t("columns.detail")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.key} className="border-t border-slate-100 align-top">
                      <td className="py-2 pr-3 text-sm font-extrabold text-ink">
                        {t(`checks.${row.key}`)}
                        {row.actionTab && (
                          <Link
                            href={`/admin/district/integrations?connection=${encodeURIComponent(connectionId)}`}
                            className="ml-2 text-xs font-bold text-primary underline-offset-2 hover:underline"
                          >
                            {t("openConsole")}
                          </Link>
                        )}
                      </td>
                      <td className="py-2 pr-3"><RowState state={row.state} /></td>
                      <td className="py-2 text-xs font-semibold text-muted-strong">{row.detail ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Button variant="secondary" size="sm" onClick={retry} disabled={retrying}>
                {retrying ? t("retrying") : t("retryFailed")}
              </Button>
              <Link
                href={`/admin/district/integrations?connection=${encodeURIComponent(connectionId)}`}
                className="inline-flex min-h-[40px] items-center rounded-sm border border-default bg-card px-4 text-sm font-extrabold text-muted-strong hover:bg-surface"
              >
                {t("reconnectHint")}
              </Link>
            </div>
          </Card>
        )}
      </DataStateBoundary>

      <DataStateBoundary
        result={convergence}
        onRetry={convergence.reload}
        loadingLabel={t("loading")}
        isEmpty={(d) => d.courses.length === 0}
        emptyTitle={t("convergence.emptyTitle")}
        emptyBody={t("convergence.emptyBody")}
      >
        {(data) => (
          <Card className="p-5">
            <h2 className="font-heading text-lg font-bold text-ink">{t("convergence.heading")}</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left">
                <thead>
                  <tr className="text-xs font-extrabold uppercase tracking-wide text-muted">
                    <th className="py-1.5 pr-3">{t("convergence.course")}</th>
                    <th className="py-1.5 pr-3">{t("convergence.mapping")}</th>
                    <th className="py-1.5 pr-3">{t("convergence.published")}</th>
                    <th className="py-1.5 pr-3">{t("convergence.reviews")}</th>
                    <th className="py-1.5">{t("convergence.lastDiff")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.courses.map((c: ConvergenceCourseRow) => (
                    <tr key={c.externalCourseId} className="border-t border-slate-100 align-top">
                      <td className="py-2 pr-3 text-sm font-extrabold text-ink">{c.courseName}</td>
                      <td className="py-2 pr-3">
                        {c.mappingStatus === "CONFLICT" ? (
                          <StatusBadge state="MAPPING_CONFLICT" size="sm" />
                        ) : (
                          <span className="text-xs font-bold text-muted-strong">{c.mappingStatus}</span>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-xs font-semibold text-muted-strong">
                        {c.publishedVersionId
                          ? t("convergence.publishedYes")
                          : c.draftVersionId
                            ? t("convergence.draftPending")
                            : "—"}
                      </td>
                      <td className="py-2 pr-3 text-xs font-semibold text-muted-strong">
                        {t("convergence.reviewCounts", {
                          approved: c.counts.approvedFocus,
                          supplemental: c.counts.supplemental,
                          unreviewed: c.counts.unreviewed,
                        })}
                      </td>
                      <td className="py-2 text-xs font-semibold text-muted-strong">{c.diffSummary ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </DataStateBoundary>
    </div>
  );
}

export function DistrictReadinessClient() {
  const t = useTranslations("admin.readiness");
  const integrations = useResult(() => api.getIntegrations(), []);
  const [connectionId, setConnectionId] = React.useState<string | null>(null);

  return (
    <div className="mx-auto max-w-5xl">
      <AdminPageHeader title={t("title")} description={t("subtitle")} />
      <DataStateBoundary result={integrations} onRetry={integrations.reload} loadingLabel={t("loading")}>
        {(data) => {
          const connections = (data.rostering ?? []).filter((r) => r.remoteConnectionId && r.provider);
          if (connections.length === 0) {
            return (
              <div className="mt-4">
                <p className="text-sm font-semibold text-muted-strong">{t("noConnections")}</p>
                <Link href="/admin/district/integrations" className="mt-2 inline-block text-sm font-extrabold text-primary underline-offset-2 hover:underline">
                  {t("goToIntegrations")}
                </Link>
                {/* Calendar import needs no LMS connection — a district can
                    publish its closure calendar before any provider hookup. */}
                <CalendarImportCard />
              </div>
            );
          }
          const active = connectionId ?? connections[0].remoteConnectionId!;
          return (
            <>
              <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label={t("title")}>
                {connections.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={active === c.remoteConnectionId}
                    onClick={() => setConnectionId(c.remoteConnectionId!)}
                    className={cn(
                      "min-h-[44px] rounded-sm border px-4 py-2 text-sm font-extrabold",
                      active === c.remoteConnectionId
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-default bg-card text-muted-strong hover:bg-surface",
                    )}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
              <ReadinessPanel connectionId={active} />
              <CalendarImportCard />
            </>
          );
        }}
      </DataStateBoundary>
    </div>
  );
}
