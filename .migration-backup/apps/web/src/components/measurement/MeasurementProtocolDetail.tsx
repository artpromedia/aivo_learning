"use client";

import * as React from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { MeasurementExport } from "@/lib/api/measurement";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";

const ENUM_LABELS: Record<string, Record<string, string>> = {
  status: {
    draft: "statuses.draft",
    active: "statuses.active",
    amended: "statuses.amended",
    closed: "statuses.closed",
  },
  stage: {
    eligible: "measurementStages.eligible",
    invited: "measurementStages.invited",
    consented: "measurementStages.consented",
    enrolled: "measurementStages.enrolled",
    activated: "measurementStages.activated",
    assessed: "measurementStages.assessed",
    retained: "measurementStages.retained",
  },
  exit: {
    withdrawn: "measurementExits.withdrawn",
    excluded: "measurementExits.excluded",
    lost_to_follow_up: "measurementExits.lostToFollowUp",
  },
  role: {
    independent_reviewer: "reviewerRoles.independentReviewer",
    analyst: "reviewerRoles.analyst",
    data_steward: "reviewerRoles.dataSteward",
  },
  reviewerRole: {
    independent_reviewer: "reviewerRoles.independentReviewer",
    analyst: "reviewerRoles.analyst",
    data_steward: "reviewerRoles.dataSteward",
  },
  evidenceClass: {
    independent: "independent",
    supported: "supported",
    barrier: "accessBarrier",
    unassessed: "notAssessed",
  },
};

function fieldLabel(
  value: string,
  t: (key: string) => string,
  labels: (key: string) => string,
) {
  const rootEnumKey = ENUM_LABELS.stage[value] ?? ENUM_LABELS.exit[value] ??
    ENUM_LABELS.status[value] ?? ENUM_LABELS.role[value] ?? ENUM_LABELS.reviewerRole[value];
  if (rootEnumKey) return labels(rootEnumKey);
  const measurementEnumKey = ENUM_LABELS.evidenceClass[value];
  if (measurementEnumKey) return t(measurementEnumKey);
  if (value === "operational_pilot") return t("operationalPilot");
  if (value === "research_study") return t("researchStudy");
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function renderData(
  value: unknown,
  t: (key: string) => string,
  labels: (key: string) => string,
  format: ReturnType<typeof useFormatter>,
  field?: string,
): React.ReactNode {
  if (value === null || value === undefined) return <>{t("notReported")}</>;
  if (value === "suppressed") return <>{labels("suppressed")}</>;
  if (value === "unknown") return <>{labels("unknownValue")}</>;
  if (value === "insufficient_evidence" || value === "insufficient evidence") return <>{t("insufficientEvidence")}</>;
  if (typeof value === "string") {
    if (field && ENUM_LABELS[field]) {
      const enumKey = ENUM_LABELS[field][value];
      if (!enumKey) return <>{labels("other")}</>;
      return <>{field === "status" || field === "stage" || field === "exit" || field === "role" || field === "reviewerRole"
        ? labels(enumKey)
        : t(enumKey)}</>;
    }
    if (field === "purpose") {
      return <>{value === "operational_pilot"
        ? t("operationalPilot")
        : value === "research_study" ? t("researchStudy") : labels("other")}</>;
    }
    if (field?.endsWith("At") && !Number.isNaN(Date.parse(value))) {
      return <time dateTime={value}>{format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" })}</time>;
    }
    return <>{value}</>;
  }
  if (typeof value === "number") return <>{value}</>;
  if (typeof value === "boolean") return <>{value ? labels("yes") : labels("no")}</>;
  if (Array.isArray(value)) {
    return (
      <ul className="space-y-2">
        {value.map((item, index) => <li key={index} className="rounded-md bg-surface p-3">{renderData(item, t, labels, format)}</li>)}
      </ul>
    );
  }
  if (typeof value === "object") {
    return (
      <dl className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
        {Object.entries(value).map(([key, item]) => (
          <div key={key}>
            <dt className="font-semibold text-muted">{fieldLabel(key, t, labels)}</dt>
            <dd className="break-words text-ink-2">
              {key === "invited" && item === "unknown"
                // Invitations can happen outside AIVO — the funnel says so
                // instead of guessing a count from tracked participants.
                ? t("invitedUntracked")
                : renderData(item, t, labels, format, key)}
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  return <>{String(value)}</>;
}

function DataSection({ title, value }: {
  title: string;
  value: unknown;
}) {
  const t = useTranslations("measurement");
  const labels = useTranslations("productSuccessLabels");
  const format = useFormatter();
  return (
    <section className="rounded-md border border-default bg-card p-4 sm:p-5">
      <h2 className="mb-3 font-heading text-lg font-bold text-ink">{title}</h2>
      <div className="rounded-md bg-surface p-4 text-sm leading-relaxed text-ink-2">{renderData(value, t, labels, format)}</div>
    </section>
  );
}

function MeasurementExports({
  protocolId,
  exports,
}: {
  protocolId: string;
  exports: Array<{ id: string; exportVersion: number; protocolVersion: number; digest: string; createdAt: string }>;
}) {
  const t = useTranslations("measurement");
  const exportIds = exports.map((item) => item.id).join("|");
  const exportResult = useResult<MeasurementExport[]>(
    async () => {
      if (exports.length === 0) return { status: "success", data: [] };
      const responses = await Promise.all(exports.map((item) => api.getMeasurementProtocolExport(protocolId, item.id)));
      const failed = responses.find((response) => response.status === "error");
      if (failed?.status === "error") {
        return {
          status: "error",
          error: failed.error ?? { code: "SVC_UNKNOWN", message: "The aggregate export is unavailable." },
        };
      }
      return {
        status: "success",
        data: responses.flatMap((response) =>
          response.status === "success" && response.data ? [response.data] : [],
        ),
      };
    },
    [protocolId, exportIds],
    { enabled: exports.length > 0 },
  );

  if (exports.length === 0) return <p className="text-sm text-muted">{t("noExports")}</p>;
  if (exportResult.status === "loading") return <Loading label={t("loading")} card={false} />;
  if (exportResult.status === "error" || !exportResult.data) {
    return <p role="alert" className="text-sm text-muted">{t("protocolUnavailable")}</p>;
  }
  return (
    <div className="space-y-4">
      {exportResult.data.map((item) => (
        <React.Fragment key={item.id}>
          {item.results.length > 0 ? (
            <DataSection title={`${t("results")} · ${item.exportVersion}`} value={item.results} />
          ) : (
            <p className="text-sm text-muted">{t("noResults")}</p>
          )}
          <DataSection
            title={t("insufficientEvidence")}
            value={item.completeness.insufficientExposure}
          />
        </React.Fragment>
      ))}
    </div>
  );
}

export function MeasurementProtocolDetail({ protocolId }: { protocolId: string }) {
  const t = useTranslations("measurement");
  const labels = useTranslations("productSuccessLabels");
  const result = useResult(() => api.getMeasurementProtocol(protocolId), [protocolId]);
  const data = result.status === "success" ? result.data : undefined;

  if (result.status === "loading") {
    return (
      <main className="space-y-5">
        <h1 className="font-heading text-2xl font-bold text-ink">{t("protocols")}</h1>
        <Loading label={t("loading")} />
      </main>
    );
  }
  if (result.status === "error" || !data) {
    const message =
      result.error?.code === "SVC_403" || result.error?.code === "FORBIDDEN"
        ? t("protocolForbidden")
        : result.error?.code === "SVC_404" || result.error?.code === "PROTOCOL_NOT_FOUND"
          ? t("protocolNotFound")
          : t("protocolUnavailable");
    return (
      <main className="space-y-4">
        <Link href="/admin/district/measurement" className="rounded-sm text-sm font-bold text-action hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">{t("backToProtocols")}</Link>
        <h1 className="font-heading text-2xl font-bold text-ink">{t("protocols")}</h1>
        <div role="alert" className="rounded-md border border-journey-status-failure-border bg-journey-status-failure-bg p-4 text-sm text-journey-status-failure-fg">{message}</div>
        <button
          type="button"
          onClick={result.reload}
          className="min-h-11 rounded-sm border border-default px-4 text-sm font-bold text-ink hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          {t("reloadLatest")}
        </button>
      </main>
    );
  }

  const { protocol, amendments, reviewerAssignments, exports, denominators } = data;
  return (
    <main className="space-y-5">
      <header className="space-y-2">
        <Link href="/admin/district/measurement" className="rounded-sm text-sm font-bold text-action hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">{t("backToProtocols")}</Link>
        <h1 className="font-heading text-2xl font-bold text-ink">{protocol.title}</h1>
        <dl className="grid gap-x-6 gap-y-2 rounded-md border border-default bg-card p-4 text-sm sm:grid-cols-2 sm:p-5">
          <div><dt className="font-semibold text-muted">{t("purpose")}</dt><dd className="font-bold text-ink">{protocol.purpose === "operational_pilot"
            ? t("operationalPilot")
            : protocol.purpose === "research_study" ? t("researchStudy") : labels("other")}</dd></div>
          <div><dt className="font-semibold text-muted">{t("status")}</dt><dd className="font-bold text-ink">{labels(ENUM_LABELS.status[protocol.status] ?? "other")}</dd></div>
          <div><dt className="font-semibold text-muted">{t("version")}</dt><dd className="font-bold text-ink">{protocol.version}</dd></div>
        </dl>
      </header>

      <DataSection title={t("amendments")} value={amendments} />
      <DataSection title={t("reviewerAssignments")} value={reviewerAssignments} />
      <DataSection title={t("cohortFunnel")} value={denominators} />
      <section className="rounded-md border border-default bg-card p-4 sm:p-5">
        <h2 className="mb-3 font-heading text-lg font-bold text-ink">{t("exports")}</h2>
        {exports.length > 0 && <DataSection title={t("exports")} value={exports} />}
        <MeasurementExports protocolId={protocolId} exports={exports} />
      </section>
    </main>
  );
}
