"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";

const PROTOCOL_STATUS_LABELS: Record<string, string> = {
  draft: "statuses.draft",
  active: "statuses.active",
  amended: "statuses.amended",
  closed: "statuses.closed",
};

export function MeasurementProtocolList() {
  const t = useTranslations("measurement");
  const labels = useTranslations("productSuccessLabels");
  const [status, setStatus] = React.useState<api.MeasurementProtocolStatus | "">("");
  const [purpose, setPurpose] = React.useState<api.MeasurementProtocolPurpose | "">("");
  const result = useResult(
    () =>
      api.getMeasurementProtocols({
        status: status || undefined,
        purpose: purpose || undefined,
      }),
    [status, purpose],
  );
  const protocols = result.status === "success" ? result.data?.protocols : undefined;

  return (
    <main className="space-y-5">
      <header>
        <h1 className="font-heading text-2xl font-bold text-ink">{t("districtTitle")}</h1>
        <p className="mt-1 text-sm text-ink-2">{t("listDescription")}</p>
      </header>

      <section className="rounded-md border border-default bg-card p-4 sm:p-5">
        <h2 className="mb-4 font-heading text-lg font-bold text-ink">{t("protocols")}</h2>
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold text-ink-2">
            {t("status")}
            <select
              aria-label={t("status")}
              className="min-h-11 rounded-sm border border-default bg-surface px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              value={status}
              onChange={(event) => setStatus(event.target.value as typeof status)}
            >
              <option value="">{t("allStatuses")}</option>
              {(["draft", "active", "amended", "closed"] as const).map((value) => (
                <option key={value} value={value}>{t(value)}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold text-ink-2">
            {t("purpose")}
            <select
              aria-label={t("purpose")}
              className="min-h-11 rounded-sm border border-default bg-surface px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              value={purpose}
              onChange={(event) => setPurpose(event.target.value as typeof purpose)}
            >
              <option value="">{t("allPurposes")}</option>
              <option value="operational_pilot">{t("operationalPilot")}</option>
              <option value="research_study">{t("researchStudy")}</option>
            </select>
          </label>
        </div>

        {result.status === "loading" && <Loading label={t("loading")} card={false} />}
        {(result.status === "error" || (result.status === "success" && !protocols)) && (
          <div role="alert" className="space-y-3 rounded-md border border-journey-status-failure-border bg-journey-status-failure-bg p-4">
            <p className="text-sm text-journey-status-failure-fg">
              {result.error?.code === "SVC_403" || result.error?.code === "FORBIDDEN"
                ? t("protocolForbidden")
                : t("protocolUnavailable")}
            </p>
            <button
              type="button"
              onClick={result.reload}
              className="min-h-11 rounded-sm border border-default px-4 text-sm font-bold text-ink hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              {t("reloadLatest")}
            </button>
          </div>
        )}
        {result.status === "success" && protocols?.length === 0 && (
          <p className="rounded-md bg-surface p-4 text-sm text-muted">{t("emptyList")}</p>
        )}
        {result.status === "success" && protocols && protocols.length > 0 && (
          <ul className="divide-y divide-default">
            {protocols.map((protocol) => (
              <li key={protocol.id} className="py-3 first:pt-0 last:pb-0">
                <Link
                  href={`/admin/district/measurement/${encodeURIComponent(protocol.id)}`}
                  className="flex min-h-11 flex-wrap items-center justify-between gap-3 rounded-sm border-b border-default py-3 text-ink hover:text-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action last:border-b-0"
                >
                  <span className="font-bold">{protocol.title}</span>
                  <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>{protocol.purpose === "operational_pilot"
                      ? t("operationalPilot")
                      : protocol.purpose === "research_study" ? t("researchStudy") : labels("other")}</span>
                    <span>{labels(PROTOCOL_STATUS_LABELS[protocol.status] ?? "other")}</span>
                    <span>{t("participants")}: {protocol.participantCount}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
