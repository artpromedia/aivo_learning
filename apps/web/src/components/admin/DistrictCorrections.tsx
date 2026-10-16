"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useResult } from "@/lib/api/useResult";
import * as api from "@/lib/api";
import type { CorrectionIncident } from "@/lib/contracts/corrections";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { Card } from "@/components/primitives/Card";

function isForbidden(error?: { code?: string }) {
  return error?.code === "SVC_403";
}

function readable(value: unknown): string {
  if (value == null) return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function IncidentSummary({ incident }: { incident: CorrectionIncident }) {
  const t = useTranslations("admin.districtCorrections");
  return (
    <Link href={`/admin/district/corrections/${encodeURIComponent(incident.id)}`} className="block rounded-xl border border-subtle bg-white p-4 hover:border-primary">
      <div className="flex flex-wrap justify-between gap-2">
        <strong className="text-ink">{incident.kind}</strong>
        <span className="rounded-full bg-surface px-2 py-1 text-xs font-semibold">{incident.status}</span>
      </div>
      <p className="mt-2 text-sm text-muted">{t("scope")}: {readable(incident.affectedRef)}</p>
      <p className="mt-1 text-xs text-muted-faint">{new Date(incident.createdAt).toLocaleString()}</p>
    </Link>
  );
}

export function DistrictCorrections({ incidentId }: { incidentId?: string }) {
  const t = useTranslations("admin.districtCorrections");
  const list = useResult(() => api.listCorrectionIncidents(), []);
  const detail = useResult(() => incidentId ? api.getCorrectionIncident(incidentId) : Promise.resolve({ status: "loading" as const }), [incidentId]);

  if (incidentId) {
    if (detail.status === "loading") return <main className="mx-auto max-w-5xl p-6"><Loading label={t("loading")} /></main>;
    if (detail.status === "error" || !detail.data) return (
      <main className="mx-auto max-w-5xl space-y-4 p-6">
        <Link href="/admin/district/corrections" className="text-sm font-semibold text-primary">{t("back")}</Link>
        {isForbidden(detail.error) ? <p role="status" className="rounded-xl border border-subtle bg-white p-5 text-sm text-muted">{t("forbidden")}</p>
          : detail.error?.code === "SVC_404" ? <p role="status" className="rounded-xl border border-subtle bg-white p-5 text-sm text-muted">{t("notFound")}</p>
            : <ErrorState title={t("unavailable")} onRetry={detail.reload} retryLabel={t("retry")} />}
      </main>
    );
    const { incident, impact, adjudications, jobs } = detail.data;
    return (
      <main className="mx-auto max-w-5xl space-y-4 p-6">
        <Link href="/admin/district/corrections" className="text-sm font-semibold text-primary">{t("back")}</Link>
        <header><h1 className="text-2xl font-extrabold text-ink">{incident.kind}</h1><p className="mt-1 text-sm text-muted">{t("managedByPlatform")}</p></header>
        <Card padding="md"><dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="text-xs text-muted">{t("status")}</dt><dd className="font-semibold">{incident.status}</dd></div>
          <div><dt className="text-xs text-muted">{t("scope")}</dt><dd>{readable(impact?.scope ?? incident.affectedRef)}</dd></div>
          <div><dt className="text-xs text-muted">{t("reason")}</dt><dd>{incident.reason}</dd></div>
          <div><dt className="text-xs text-muted">{t("servingWindow")}</dt><dd>{incident.servingWindow.start} — {incident.servingWindow.end ?? "—"}</dd></div>
        </dl></Card>
        <Card padding="md"><h2 className="font-bold">{t("impact")}</h2>
          {impact ? <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            <div><dt className="text-xs text-muted">{t("coverage")}</dt><dd>{readable(impact.coverage)}</dd></div>
            {Object.entries(impact.counts).map(([key, value]) => <div key={key}><dt className="text-xs text-muted">{key}</dt><dd>{value}</dd></div>)}
          </dl> : <p className="mt-2 text-sm text-muted">{t("noImpact")}</p>}
          <p className="mt-3 text-sm text-muted">{t("adjudications", { total: adjudications.total, delivered: adjudications.delivered })}</p>
        </Card>
        <Card padding="md"><h2 className="font-bold">{t("jobs")}</h2>{jobs.length ? <ul className="mt-3 space-y-2">{jobs.map((job) => <li key={job.id} className="flex justify-between border-b border-subtle py-2 text-sm"><span>{job.kind} · {job.runNo}</span><span>{job.status}</span></li>)}</ul> : <p className="mt-2 text-sm text-muted">{t("noJobs")}</p>}</Card>
      </main>
    );
  }

  if (list.status === "loading") return <main className="mx-auto max-w-5xl p-6"><Loading label={t("loading")} /></main>;
  if (list.status === "error" || !list.data) return <main className="mx-auto max-w-5xl p-6">{isForbidden(list.error) ? <p role="status">{t("forbidden")}</p> : <ErrorState title={t("unavailable")} onRetry={list.reload} retryLabel={t("retry")} />}</main>;
  return (
    <main className="mx-auto max-w-5xl space-y-4 p-6">
      <header><h1 className="text-2xl font-extrabold text-ink">{t("title")}</h1><p className="mt-1 text-sm text-muted">{t("managedByPlatform")}</p></header>
      {list.data.incidents.length === 0 ? <p role="status" className="rounded-xl border border-subtle bg-white p-5 text-sm text-muted">{t("empty")}</p>
        : <div className="space-y-3">{list.data.incidents.map((incident) => <IncidentSummary key={incident.id} incident={incident} />)}</div>}
    </main>
  );
}
