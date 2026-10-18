"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useResult } from "@/lib/api/useResult";
import * as api from "@/lib/api";
import type {
  CorrectionAffectedRef,
  CorrectionCoverage,
  CorrectionIncident,
  CorrectionIncidentKind,
  CorrectionIncidentStatus,
  CorrectionImpactCountKey,
  CorrectionJobKind,
  CorrectionJobStatus,
} from "@/lib/contracts/corrections";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { Card } from "@/components/primitives/Card";

const dateTimeOptions = { dateStyle: "medium", timeStyle: "short" } as const;

function isForbidden(error?: { code?: string }) {
  return error?.code === "SVC_403";
}

function useCorrectionLabels() {
  const t = useTranslations("admin.districtCorrections");
  const incidentKind: Record<CorrectionIncidentKind, string> = {
    content_version: t("labels.incidentKind.content_version"),
    generated_script: t("labels.incidentKind.generated_script"),
    rubric_version: t("labels.incidentKind.rubric_version"),
    scorer_version: t("labels.incidentKind.scorer_version"),
  };
  const incidentStatus: Record<CorrectionIncidentStatus, string> = {
    identified: t("labels.incidentStatus.identified"),
    impact_previewed: t("labels.incidentStatus.impact_previewed"),
    quarantined: t("labels.incidentStatus.quarantined"),
    correcting: t("labels.incidentStatus.correcting"),
    recomputing: t("labels.incidentStatus.recomputing"),
    reconciling: t("labels.incidentStatus.reconciling"),
    closed: t("labels.incidentStatus.closed"),
    cancelled: t("labels.incidentStatus.cancelled"),
  };
  const jobKind: Record<CorrectionJobKind, string> = {
    impact_scan: t("labels.jobKind.impact_scan"),
    quarantine_fanout: t("labels.jobKind.quarantine_fanout"),
    recompute: t("labels.jobKind.recompute"),
    reconcile: t("labels.jobKind.reconcile"),
  };
  const jobStatus: Record<CorrectionJobStatus, string> = {
    pending: t("labels.jobStatus.pending"),
    running: t("labels.jobStatus.running"),
    completed: t("labels.jobStatus.completed"),
    failed: t("labels.jobStatus.failed"),
    dead_letter: t("labels.jobStatus.dead_letter"),
  };
  const impactCount: Record<CorrectionImpactCountKey, string> = {
    knownAffected: t("labels.impactCount.knownAffected"),
    uncertainLineage: t("labels.impactCount.uncertainLineage"),
    alreadyCorrected: t("labels.impactCount.alreadyCorrected"),
    unaffected: t("labels.impactCount.unaffected"),
    learners: t("labels.impactCount.learners"),
    tenants: t("labels.impactCount.tenants"),
  };
  const coverage: Record<CorrectionCoverage, string> = {
    complete: t("labels.coverage.complete"),
    partial: t("labels.coverage.partial"),
  };

  return { t, incidentKind, incidentStatus, jobKind, jobStatus, impactCount, coverage, other: t("other") };
}

type CorrectionLabels = ReturnType<typeof useCorrectionLabels>;
type DateFormatter = ReturnType<typeof useFormatter>;
type LabelMap = Record<string, string>;

function label(value: string, labels: LabelMap, other: string): string {
  return labels[value] ?? other;
}

function formattedDate(format: DateFormatter, value: string): string {
  return format.dateTime(new Date(value), dateTimeOptions);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function scopeValue(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value;
  if (Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "string")) {
    return value.join(", ");
  }
  return null;
}

const scopeValueByKind: Record<CorrectionIncidentKind, keyof CorrectionAffectedRef> = {
  content_version: "contentVersion",
  generated_script: "generatedScriptId",
  rubric_version: "rubricVersion",
  scorer_version: "scorerVersion",
};

const knownScopeFields: Array<keyof CorrectionAffectedRef> = [
  "contentVersion",
  "generatedScriptId",
  "rubricVersion",
  "scorerVersion",
  "templateId",
  "subject",
  "itemIds",
  "skillIds",
];

function describeScope(value: unknown, fallbackKind: string, labels: CorrectionLabels): string {
  const scope = asRecord(value);
  if (!scope) return "—";
  const kind = typeof scope.kind === "string" ? scope.kind : fallbackKind;
  const affectedRef = asRecord(scope.affectedRef) ?? scope;
  const knownKind = Object.prototype.hasOwnProperty.call(labels.incidentKind, kind);
  const preferredField = knownKind ? scopeValueByKind[kind as CorrectionIncidentKind] : null;
  const fields = preferredField
    ? [preferredField, ...knownScopeFields.filter((field) => field !== preferredField)]
    : knownScopeFields;
  let valueText: string | null = null;
  for (const field of fields) {
    valueText = scopeValue(affectedRef[field]);
    if (valueText) break;
  }
  if (!knownKind && !valueText) return "—";
  const kindLabel = label(kind, labels.incidentKind, labels.other);
  return valueText ? `${kindLabel}: ${valueText}` : kindLabel;
}

function StatusCard({ children }: { children: string }) {
  return <p role="status" className="rounded-xl border border-subtle bg-white p-5 text-sm text-muted">{children}</p>;
}

function IncidentSummary({
  incident,
  labels,
  format,
}: {
  incident: CorrectionIncident;
  labels: CorrectionLabels;
  format: DateFormatter;
}) {
  const { t } = labels;
  return (
    <Link href={`/admin/district/corrections/${encodeURIComponent(incident.id)}`} className="block rounded-xl border border-subtle bg-white p-4 hover:border-primary">
      <div className="flex flex-wrap justify-between gap-2">
        <strong className="text-ink">{label(incident.kind, labels.incidentKind, labels.other)}</strong>
        <span className="rounded-full bg-surface px-2 py-1 text-xs font-semibold">
          {label(incident.status, labels.incidentStatus, labels.other)}
        </span>
      </div>
      <p className="mt-2 text-sm text-muted">{t("scope")}: {describeScope(incident.affectedRef, incident.kind, labels)}</p>
      <p className="mt-1 text-xs text-muted-faint">{formattedDate(format, incident.createdAt)}</p>
    </Link>
  );
}

export function DistrictCorrectionsList() {
  const labels = useCorrectionLabels();
  const format = useFormatter();
  const { t } = labels;
  const list = useResult(() => api.listCorrectionIncidents(), []);

  if (list.status === "loading") return <main className="mx-auto max-w-5xl p-6"><Loading label={t("loading")} /></main>;
  if (list.status === "error" || !list.data) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        {isForbidden(list.error)
          ? <StatusCard>{t("forbidden")}</StatusCard>
          : <ErrorState title={t("unavailable")} onRetry={list.reload} retryLabel={t("retry")} />}
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-5xl space-y-4 p-6">
      <header><h1 className="text-2xl font-extrabold text-ink">{t("title")}</h1><p className="mt-1 text-sm text-muted">{t("managedByPlatform")}</p></header>
      {list.data.incidents.length === 0
        ? <StatusCard>{t("empty")}</StatusCard>
        : <div className="space-y-3">{list.data.incidents.map((incident) => (
            <IncidentSummary key={incident.id} incident={incident} labels={labels} format={format} />
          ))}</div>}
    </main>
  );
}

export function DistrictCorrectionDetail({ incidentId }: { incidentId: string }) {
  const labels = useCorrectionLabels();
  const format = useFormatter();
  const { t } = labels;
  const detail = useResult(() => api.getCorrectionIncident(incidentId), [incidentId]);

  if (detail.status === "loading") return <main className="mx-auto max-w-5xl p-6"><Loading label={t("loading")} /></main>;
  if (detail.status === "error" || !detail.data) {
    return (
      <main className="mx-auto max-w-5xl space-y-4 p-6">
        <Link href="/admin/district/corrections" className="text-sm font-semibold text-primary">{t("back")}</Link>
        {isForbidden(detail.error)
          ? <StatusCard>{t("forbidden")}</StatusCard>
          : detail.error?.code === "SVC_404"
            ? <StatusCard>{t("notFound")}</StatusCard>
            : <ErrorState title={t("unavailable")} onRetry={detail.reload} retryLabel={t("retry")} />}
      </main>
    );
  }

  const { incident, impact, adjudications, jobs } = detail.data;
  return (
    <main className="mx-auto max-w-5xl space-y-4 p-6">
      <Link href="/admin/district/corrections" className="text-sm font-semibold text-primary">{t("back")}</Link>
      <header>
        <h1 className="text-2xl font-extrabold text-ink">{label(incident.kind, labels.incidentKind, labels.other)}</h1>
        <p className="mt-1 text-sm text-muted">{t("managedByPlatform")}</p>
      </header>
      <Card padding="md"><dl className="grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted">{t("status")}</dt>
          <dd className="font-semibold">{label(incident.status, labels.incidentStatus, labels.other)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t("scope")}</dt>
          <dd>{describeScope(impact?.scope ?? incident.affectedRef, incident.kind, labels)}</dd>
        </div>
        <div><dt className="text-xs text-muted">{t("reason")}</dt><dd>{incident.reason}</dd></div>
        <div>
          <dt className="text-xs text-muted">{t("servingWindow")}</dt>
          <dd>{formattedDate(format, incident.servingWindow.start)} — {incident.servingWindow.end ? formattedDate(format, incident.servingWindow.end) : "—"}</dd>
        </div>
      </dl></Card>
      <Card padding="md">
        <h2 className="font-bold">{t("impact")}</h2>
        {impact
          ? <dl className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">{t("coverage")}</dt>
                <dd>{label(impact.coverage, labels.coverage, labels.other)}</dd>
              </div>
              {Object.entries(impact.counts).map(([key, value]) => (
                <div key={key}>
                  <dt className="text-xs text-muted">{label(key, labels.impactCount, labels.other)}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          : <p className="mt-2 text-sm text-muted">{t("noImpact")}</p>}
        <p className="mt-3 text-sm text-muted">{t("adjudications", { total: adjudications.total, delivered: adjudications.delivered })}</p>
      </Card>
      <Card padding="md">
        <h2 className="font-bold">{t("jobs")}</h2>
        {jobs.length
          ? <ul className="mt-3 space-y-2">{jobs.map((job) => (
              <li key={job.id} className="flex justify-between border-b border-subtle py-2 text-sm">
                <span>{label(job.kind, labels.jobKind, labels.other)} · {job.runNo}</span>
                <span>{label(job.status, labels.jobStatus, labels.other)}</span>
              </li>
            ))}</ul>
          : <p className="mt-2 text-sm text-muted">{t("noJobs")}</p>}
      </Card>
    </main>
  );
}
