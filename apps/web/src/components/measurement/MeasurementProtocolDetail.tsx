"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { MeasurementExport } from "@/lib/api/measurement";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";

function literalData(value: unknown, insufficientEvidence: string): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (item === "suppressed") return "suppressed";
    if (item === "insufficient_evidence" || item === "insufficient evidence") return insufficientEvidence;
    return item;
  }, 2);
}

function DataSection({
  title,
  value,
  insufficientEvidence,
}: {
  title: string;
  value: unknown;
  insufficientEvidence: string;
}) {
  return (
    <section className="rounded-2xl border border-default bg-card p-5 shadow-card">
      <h2 className="mb-3 font-heading text-lg font-bold text-ink">{title}</h2>
      <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-surface p-4 text-xs leading-relaxed text-ink-2">
        {literalData(value, insufficientEvidence)}
      </pre>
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
            <DataSection
              title={`${t("results")} · ${item.exportVersion}`}
              value={item.results}
              insufficientEvidence={t("insufficientEvidence")}
            />
          ) : (
            <p className="text-sm text-muted">{t("noResults")}</p>
          )}
          <DataSection
            title={t("insufficientEvidence")}
            value={item.completeness.insufficientExposure}
            insufficientEvidence={t("insufficientEvidence")}
          />
        </React.Fragment>
      ))}
    </div>
  );
}

export function MeasurementProtocolDetail({ protocolId }: { protocolId: string }) {
  const t = useTranslations("measurement");
  const result = useResult(() => api.getMeasurementProtocol(protocolId), [protocolId]);
  const data = result.status === "success" ? result.data : undefined;

  if (result.status === "loading") return <Loading label={t("loading")} />;
  if (result.status === "error" || !data) {
    const message =
      result.error?.code === "SVC_403" || result.error?.code === "FORBIDDEN"
        ? t("protocolForbidden")
        : result.error?.code === "SVC_404" || result.error?.code === "PROTOCOL_NOT_FOUND"
          ? t("protocolNotFound")
          : t("protocolUnavailable");
    return (
      <main className="space-y-4">
        <Link href="/admin/district/measurement" className="text-sm font-bold text-primary">{t("backToProtocols")}</Link>
        <div role="alert" className="rounded-xl border border-error/30 bg-error/5 p-4 text-sm text-error">{message}</div>
        <button
          type="button"
          onClick={result.reload}
          className="min-h-11 rounded-lg border border-default px-4 text-sm font-bold text-ink"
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
        <Link href="/admin/district/measurement" className="text-sm font-bold text-primary">{t("backToProtocols")}</Link>
        <h1 className="font-heading text-[28px] font-bold text-ink">{protocol.title}</h1>
        <dl className="grid gap-x-6 gap-y-2 rounded-2xl border border-default bg-card p-5 text-sm sm:grid-cols-2">
          <div><dt className="font-semibold text-muted">{t("purpose")}</dt><dd className="font-bold text-ink">{t(protocol.purpose === "operational_pilot" ? "operationalPilot" : "researchStudy")}</dd></div>
          <div><dt className="font-semibold text-muted">{t("status")}</dt><dd className="font-bold text-ink">{t(protocol.status)}</dd></div>
          <div><dt className="font-semibold text-muted">{t("version")}</dt><dd className="font-bold text-ink">{protocol.version}</dd></div>
        </dl>
      </header>

      <DataSection title={t("amendments")} value={amendments} insufficientEvidence={t("insufficientEvidence")} />
      <DataSection title={t("reviewerAssignments")} value={reviewerAssignments} insufficientEvidence={t("insufficientEvidence")} />
      <DataSection title={t("cohortFunnel")} value={denominators} insufficientEvidence={t("insufficientEvidence")} />
      <section className="rounded-2xl border border-default bg-card p-5 shadow-card">
        <h2 className="mb-3 font-heading text-lg font-bold text-ink">{t("exports")}</h2>
        {exports.length > 0 && <DataSection title={t("exports")} value={exports} insufficientEvidence={t("insufficientEvidence")} />}
        <MeasurementExports protocolId={protocolId} exports={exports} />
      </section>
    </main>
  );
}
