"use client";

import { Badge } from "@/components/primitives";
import { StatStrip, ReadOnlyPill } from "@/components/ui/StatStrip";
import { useSectionSource } from "@/components/ui/SectionState";
import { ConfirmDialog, type ConfirmConfig, type ConfirmOutcome } from "@/components/ui/ConfirmDialog";
import { SnapshotGrid, SERVICE_COST_SOURCE } from "@/components/platform-admin-a/SnapshotGrid";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  SERVICE_COST_VALUE_STATUSES,
  type ServiceCostComponent,
  type ServiceCostDetailResponse,
  type ServiceCostPeriod,
  type ServiceCostReadModel,
  type ServiceCostValueStatus,
  getServiceCostPeriod,
  getServiceCostReadModel,
  collectServiceCost,
  addServiceCostComponents,
  collectServiceCostRevenue,
  reconcileServiceCost,
  closeServiceCostPeriod,
  serviceCostErrorMessage,
} from "@/lib/platform-api/service-cost";
import type { Result } from "@/lib/platform-api/types";

const MANUAL_CATEGORIES = ["onboarding", "support", "content_review"] as const;
const MANUAL_STATUSES: readonly ServiceCostValueStatus[] = ["actual", "estimated", "pending", "unavailable"];

export function formatServiceCostMinor(minor: number | null, currency: string, locale: string) {
  if (minor === null || !Number.isFinite(minor)) return null;
  try {
    const formatter = new Intl.NumberFormat(locale, { style: "currency", currency });
    const digits = formatter.resolvedOptions().maximumFractionDigits;
    return formatter.format(minor / (10 ** (digits ?? 2)));
  } catch {
    return `${currency} ${minor}`;
  }
}

export function formatServiceCostAmounts<T extends { valueMinor: number | null; currency: string }>(rows: T[], locale: string) {
  return rows.map((row) => ({
    ...row,
    formattedAmount: formatServiceCostMinor(row.valueMinor, row.currency, locale),
  }));
}

export function serviceCostMarginLabel(
  valueMinor: number | null,
  currency: string,
  locale: string,
  t: (key: string) => string,
) {
  return valueMinor === null ? t("marginNotReady") : formatServiceCostMinor(valueMinor, currency, locale) ?? t("notAvailable");
}

export function serviceCostValueStatusLabel(status: ServiceCostValueStatus, t: (key: string) => string) {
  const labels: Record<ServiceCostValueStatus, string> = {
    actual: t("valueStatuses.actual"),
    estimated: t("valueStatuses.estimated"),
    allocated: t("valueStatuses.allocated"),
    pending: t("valueStatuses.pending"),
    unavailable: t("valueStatuses.unavailable"),
  };
  return labels[status];
}

export function serviceCostPeriodStatusLabel(status: ServiceCostPeriod["status"], t: (key: string) => string) {
  const labels: Record<ServiceCostPeriod["status"], string> = {
    open: t("periodStatuses.open"),
    reconciled: t("periodStatuses.reconciled"),
    closed: t("periodStatuses.closed"),
  };
  return labels[status];
}

export function serviceCostReconciliationStatusLabel(
  status: NonNullable<ServiceCostDetailResponse["reconciliation"]>["status"],
  t: (key: string) => string,
) {
  const labels: Record<NonNullable<ServiceCostDetailResponse["reconciliation"]>["status"], string> = {
    matched: t("reconciliationStatuses.matched"),
    variance: t("reconciliationStatuses.variance"),
    incomplete: t("reconciliationStatuses.incomplete"),
  };
  return labels[status];
}

/** Reason codes billing-svc records on denominators and reconciliation lines (service-cost read model / reconcile). */
const SERVICE_COST_REASON_KEYS: Record<string, string> = {
  denominator_not_computed: "denominatorNotComputed",
  denominator_zero: "denominatorZero",
  cost_incomplete: "costIncomplete",
  no_provider_record: "noProviderRecord",
  provider_record_not_tenant_attributed: "providerRecordNotTenantAttributed",
  cohort_membership_not_declared: "cohortMembershipNotDeclared",
  fx_rate_not_declared: "fxRateNotDeclared",
  ledger_table_missing: "ledgerTableMissing",
};

export function serviceCostReasonLabel(reason: string | null | undefined, t: (key: string) => string) {
  const key = reason ? SERVICE_COST_REASON_KEYS[reason] : undefined;
  return key ? t(`reasons.${key}`) : t("reasons.unknown");
}

export function serviceCostReconciliationLineStatusLabel(
  status: NonNullable<ServiceCostDetailResponse["reconciliation"]>["lines"][number]["status"],
  t: (key: string) => string,
) {
  const labels: Record<NonNullable<ServiceCostDetailResponse["reconciliation"]>["lines"][number]["status"], string> = {
    matched: t("reconciliationLineStatuses.matched"),
    variance: t("reconciliationLineStatuses.variance"),
    ledger_unavailable: t("reconciliationLineStatuses.ledger_unavailable"),
  };
  return labels[status];
}

export function incompletePeriodReasons(
  components: ServiceCostComponent[],
  reconciliation: ServiceCostDetailResponse["reconciliation"],
  t: (key: string) => string,
) {
  const blocked = components
    .filter((component) => component.valueStatus === "pending" || component.valueStatus === "unavailable")
    .map((component) => `${component.componentKey} (${serviceCostValueStatusLabel(component.valueStatus, t)})`);
  if (!reconciliation || reconciliation.status !== "matched") {
    blocked.push(reconciliation ? serviceCostReconciliationStatusLabel(reconciliation.status, t) : t("noReconciliation"));
  }
  return blocked;
}

export function serviceCostMutationFailure(
  response: Result<unknown>,
  components: ServiceCostComponent[],
  reconciliation: ServiceCostDetailResponse["reconciliation"],
  t: (key: string) => string,
) {
  if (response.status !== "error") return null;
  if (response.code === "STALE_VERSION") return { kind: "stale" as const, message: t("stale") };
  if (response.code === "PERIOD_INCOMPLETE") {
    const reasons = incompletePeriodReasons(components, reconciliation, t);
    return { kind: "incomplete" as const, message: `${t("periodIncomplete")}: ${reasons.join(", ")}` };
  }
  if (forbidden(response)) return { kind: "forbidden" as const, message: t("forbidden") };
  return { kind: "error" as const, message: serviceCostErrorMessage(response.code, t) };
}

function forbidden(result: Result<unknown>) {
  return result.status === "error" && (result.code === "FORBIDDEN" || result.error === "HTTP_403");
}

function Value({ amount, currency, locale, t }: {
  amount: number | null;
  currency: string;
  locale: string;
  t: (key: string) => string;
}) {
  const formatted = formatServiceCostMinor(amount, currency, locale);
  return formatted ?? <span>{t("notAvailable")}</span>;
}

export function ServiceCostDetailClient({ periodId, canManage }: { periodId: string; canManage: boolean }) {
  const t = useTranslations("serviceCost");
  const common = useTranslations("platformB.common");
  const locale = useLocale();
  const [detail, setDetail] = useState<ServiceCostDetailResponse | null>(null);
  const [readModel, setReadModel] = useState<ServiceCostReadModel | null>(null);
  const [detailResult, setDetailResult] = useState<Result<ServiceCostDetailResponse> | null>(null);
  const [readResult, setReadResult] = useState<Result<ServiceCostReadModel> | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [stale, setStale] = useState(false);
  const [notice, setNotice] = useState("");
  const [toleranceBps, setToleranceBps] = useState(100);

  const load = useCallback(async () => {
    setLoading(true);
    const [periodRead, modelRead] = await Promise.all([
      getServiceCostPeriod(periodId),
      getServiceCostReadModel(periodId),
    ]);
    const periodResponse: Result<ServiceCostDetailResponse> = periodRead.status === "success" && (!periodRead.data?.period || !Array.isArray(periodRead.data.components) || !Array.isArray(periodRead.data.revenue)) ? { status: "error", error: "invalid_period" } : periodRead;
    const modelResponse: Result<ServiceCostReadModel> = modelRead.status === "success" && (!modelRead.data?.totals || !Array.isArray(modelRead.data.totals.byCategory) || !modelRead.data.perActiveLearner || !modelRead.data.perCompletedValidSession || !modelRead.data.tail || !modelRead.data.source) ? { status: "error", error: "invalid_read_model" } : modelRead;
    setDetailResult(periodResponse);
    setReadResult(modelResponse);
    setDetail((previous) => periodResponse.status === "success" ? periodResponse.data : previous);
    setReadModel((previous) => modelResponse.status === "success" ? modelResponse.data : previous);
    setStale(periodResponse.status !== "success" || modelResponse.status !== "success");
    setLoading(false);
  }, [periodId]);

  useEffect(() => { void load(); }, [load]);

  function beginAction() {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    return true;
  }

  function endAction() {
    busyRef.current = false;
    setBusy(false);
  }

  async function runMutation(call: () => Promise<Result<unknown>>, successKey: string): Promise<ConfirmOutcome> {
    if (!detail || !canManage || stale || loading || !beginAction()) return { status: "failed", message: t("stale") };
    setNotice("");
    const response = await call();
    endAction();
    const failure = serviceCostMutationFailure(response, detail.components, detail.reconciliation, t);
    if (failure) {
      if (failure.kind === "stale") {
        setStale(true);
        setConfirm(null);
      }
      setNotice(failure.message);
      return { status: "failed", message: failure.message };
    }
    if (response.status === "success") {
      setNotice(t(successKey));
      await load();
      return { status: "succeeded" };
    }
    return { status: "failed", message: t("mutationFailed") };
  }

  function review(action: string, call: () => Promise<Result<unknown>>, success: string) {
    if (!detail || stale || busy || loading || !canManage) return;
    setConfirm({ operationKey: action + ":" + periodId, title: t(action), confirmLabel: t(action),
      body: t("confirmScope", { period: detail.period.period, subject: detail.period.subjectKey, version: detail.period.version, currency: detail.period.currency }),
      onConfirm: () => runMutation(call, success),
    });
  }

  async function submitManualComponent(form: FormData) {
    if (!detail || busyRef.current) return;
    const category = String(form.get("category") ?? "");
    const componentKey = String(form.get("componentKey") ?? "").trim();
    const valueStatus = String(form.get("valueStatus") ?? "") as ServiceCostValueStatus;
    const valueRaw = String(form.get("valueMinor") ?? "").trim();
    const reason = String(form.get("reason") ?? "").trim();
    const unknown = valueStatus === "pending" || valueStatus === "unavailable";
    const valueMinor = unknown ? null : Number(valueRaw);
    if (!(MANUAL_CATEGORIES as readonly string[]).includes(category) || !componentKey ||
      !(MANUAL_STATUSES as readonly string[]).includes(valueStatus) ||
      (!unknown && (!Number.isInteger(valueMinor) || valueRaw === "")) ||
      (unknown && !reason) || componentKey.endsWith(":manual_record:required")) {
      setNotice(t("validationComponent"));
      return;
    }
    await runMutation(
      () => addServiceCostComponents(periodId, {
        expectedVersion: detail.period.version,
        components: [{
          category,
          componentKey,
          source: "manual_record",
          valueStatus,
          valueMinor,
          currency: detail.period.currency,
          fxProvenance: null,
          quantity: {},
          provenance: unknown ? { reason } : {},
          allocationPolicyVersion: null,
        }],
      }),
      "componentsAdded",
    );
  }

  useSectionSource(SERVICE_COST_SOURCE + " · period", { kind: "summary", status: loading ? "loading" : detailResult?.status === "error" ? "failed" : "ready", freshness: detailResult?.status === "error" ? "unavailable" : "live" }, load);
  useSectionSource(SERVICE_COST_SOURCE + " · read-model", { kind: "summary", status: loading ? "loading" : readResult?.status === "error" ? "failed" : "ready", freshness: readResult?.status === "error" ? "unavailable" : "live" }, load);

  if (loading && !detail) return <p role="status" className="rounded-xl border border-slate-200 bg-white p-5">{t("loading")}</p>;
  if (!detail) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <p role="alert">{detailResult && forbidden(detailResult) ? t("forbidden") : t("unavailable")}</p>
        <button type="button" className="mt-3 rounded-lg border px-3 py-2 text-sm" onClick={() => void load()}>{t("reload")}</button>
      </div>
    );
  }

  const { period, components, revenue, reconciliation } = detail;
  const periodClosed = period.status === "closed";
  const isPending = components.some((component) => component.valueStatus === "pending" || component.valueStatus === "unavailable") ||
    revenue.some((item) => item.valueStatus === "pending" || item.valueStatus === "unavailable");
  const formatted = (amount: number | null) => <Value amount={amount} currency={period.currency} locale={locale} t={t} />;
  const statusLabel = (status: ServiceCostValueStatus) => serviceCostValueStatusLabel(status, t);

  const costUnavailable = !readModel || !SERVICE_COST_VALUE_STATUSES.every((status) => Number.isFinite(readModel.totals.completeness?.[status])) || readModel.totals.completeness.unavailable > 0 || readModel.totals.costStatus === "unavailable" || components.some((row) => row.valueStatus === "unavailable");
  const estimated = Boolean(readModel && (readModel.totals.completeness?.pending > 0 || components.some((row) => row.valueStatus === "pending" || row.valueStatus === "estimated") || readModel.totals.completeness?.estimated > 0 || readModel.totals.costStatus === "estimated" || readModel.totals.costStatus === "pending"));
  const revenueUnavailable = !readModel || !SERVICE_COST_VALUE_STATUSES.every((status) => Number.isFinite(readModel.totals.revenueCompleteness?.[status])) || readModel.totals.revenueCompleteness.unavailable > 0 || revenue.some((row) => row.valueStatus === "unavailable");
  const money = (amount: number | null | undefined) => formatServiceCostMinor(amount ?? null, period.currency, locale);
  const margin = costUnavailable || revenueUnavailable ? null : readModel?.totals.contributionMarginMinor ?? null;
  const gridRows = components.map((component) => ({ ...component, id: component.componentKey }));
  return (
    <section className="space-y-4">
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {loading && <p role="status">{t("loading")}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <Link href="/platform/billing/service-cost" className="text-sm font-semibold text-aivo-primary hover:underline">{t("backToPeriods")}</Link>
          <h2 className="mt-2 text-lg font-bold">{period.period} · {t(`subjectKinds.${period.subjectKind}`)}: {period.subjectKey}</h2>
          <p className="text-sm text-slate-600"><Badge tone={period.status === "open" ? "info" : "ok"}>{serviceCostPeriodStatusLabel(period.status, t)}</Badge> · {period.currency} · {t("version")} {period.version}</p>
        </div>
        {!canManage && <ReadOnlyPill />}
        {canManage && !periodClosed && (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy || loading || stale} onClick={() => review("collect", () => collectServiceCost(periodId, period.version), "collected")} className="rounded-lg bg-aivo-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? t("pending") : t("collect")}</button>
            <button type="button" disabled={busy || loading || stale} onClick={() => review("collectRevenue", () => collectServiceCostRevenue(periodId, period.version), "revenueCollected")} className="rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50">{t("collectRevenue")}</button>
            <label className="text-xs">{t("toleranceBps")}<input type="number" min="0" max="10000" step="1" value={toleranceBps} onChange={(e) => setToleranceBps(Number(e.target.value))} className="ml-1 w-24 rounded border p-2" /></label>
            <button type="button" disabled={busy || loading || stale || !Number.isInteger(toleranceBps) || toleranceBps < 0 || toleranceBps > 10000} onClick={() => review("reconcile", () => reconcileServiceCost(periodId, period.version, toleranceBps), "reconciled")} className="rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50">{t("reconcile")}</button>
            <button type="button" disabled={busy || loading || stale} onClick={() => review("closePeriod", () => closeServiceCostPeriod(periodId, period.version), "closed")} className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-800 disabled:opacity-50">{t("closePeriod")}</button>
          </div>
        )}
      </div>

      {stale && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm"><span>{t("stale")}</span><button type="button" onClick={() => void load()} className="rounded-lg border border-amber-500 px-3 py-2 font-semibold">{t("reloadLatest")}</button></div>}
      {notice && <p role="status" className="rounded-lg border border-slate-200 bg-white p-3 text-sm">{notice}</p>}
      {isPending && <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">{t("partialData")}</p>}

      {readResult?.status === "error" || !readModel ? (
        <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">{readResult && forbidden(readResult) ? t("forbidden") : t("readModelUnavailable")}</p>
      ) : (
        <>
          <StatStrip sourceId={SERVICE_COST_SOURCE + " · read-model"} items={[
            { label: t("cost"), value: costUnavailable ? null : money(readModel.totals.costMinor), foot: estimated ? t("estimatedTotal") : statusLabel(readModel.totals.costStatus), tone: estimated ? "warn" : "neutral" },
            { label: t("revenue"), value: revenueUnavailable ? null : money(readModel.totals.revenueMinor), foot: t(readModel.totals.revenueCoverage), tone: "ok" },
            { label: t("contributionMargin"), value: money(margin), foot: estimated ? t("estimatedTotal") : t(readModel.totals.revenueCoverage), tone: estimated ? "warn" : "neutral" },
            { label: t("marginPercent"), value: margin !== null && readModel.totals.revenueMinor !== null && readModel.totals.revenueMinor > 0 ? new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(margin / readModel.totals.revenueMinor) : null, foot: estimated ? t("estimatedTotal") : undefined, tone: estimated ? "warn" : "neutral" },
          ]} />
          <div className="grid items-start gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-bold">{t("completeness")}</h3>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-5">{SERVICE_COST_VALUE_STATUSES.map((status) => <Metric key={status} label={statusLabel(status)} value={readModel.totals.completeness?.[status] == null ? t("notAvailable") : String(readModel.totals.completeness[status])} status={t("componentsCount")} />)}</div>
            <p className="mt-3 text-xs text-slate-500">{t("asOf")}: {readModel.asOf}</p>
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-bold">{t("categoriesLabel")}</h3>
            <div tabIndex={0} role="region" aria-label={common("tableRegion")} className="mt-3 overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">{t("category")}</th><th className="p-2">{t("value")}</th><th className="p-2">{t("status")}</th><th className="p-2">{t("components")}</th></tr></thead><tbody>
              {readModel.totals.byCategory.map((row) => <tr key={row.category} className="border-b last:border-0"><td className="p-2">{t(`categories.${row.category}`)}</td><td className="p-2">{row.valueStatus === "unavailable" || row.valueStatus === "pending" ? t("notAvailable") : formatted(row.valueMinor)}</td><td className="p-2">{statusLabel(row.valueStatus)} · {t(row.coverage)}</td><td className="p-2">{row.components}</td></tr>)}
              {readModel.totals.byCategory.length === 0 && <tr><td colSpan={4} className="p-2 text-slate-600">{t("noComponents")}</td></tr>}
            </tbody></table></div>
          </section>
          </div>
          <section className="grid gap-3 md:grid-cols-2">
            {[["perActiveLearner", readModel.perActiveLearner], ["perCompletedValidSession", readModel.perCompletedValidSession]].map(([key, d]) => {
              const denominator = d as ServiceCostReadModel["perActiveLearner"];
              const denominatorReason = denominator.reason ?? null;
              return <article key={key as string} className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="font-bold">{t(key as string)}</h3>
                <p className="mt-2 text-sm">{denominator.definition}</p>
                <p className="text-xs text-slate-500">{t("version")}: {denominator.version}</p>
                <p className="mt-2 text-sm">{t("denominator")}: {denominator.denominator ?? t("notAvailable")}</p>
                <p className="text-sm">{t("value")}: {costUnavailable ? t("notAvailable") : formatted(denominator.valueMinor)} · {statusLabel(costUnavailable ? "unavailable" : denominator.status)}</p>
                {denominatorReason && <p className="text-xs text-slate-500">{t("reason")}: {serviceCostReasonLabel(denominatorReason, t)}</p>}
              </article>;
            })}
          </section>
          <SnapshotGrid sourceId={SERVICE_COST_SOURCE + " · components"} heading={t("components")} rows={gridRows} asOf={detail.asOf}
            emptyTitle={t("noComponents")} emptyBody={t("partialData")}
            columns={[
              { key: "component", label: t("componentKey"), cardRole: "title", cell: (row) => <span className="font-bold">{row.componentKey}</span> },
              { key: "category", label: t("category"), cell: (row) => t("categories." + row.category) },
              { key: "amount", label: t("value"), align: "right", cell: (row) => row.valueStatus === "pending" || row.valueStatus === "unavailable" ? t("notAvailable") : formatServiceCostMinor(row.valueMinor, row.currency, locale) ?? t("notAvailable") },
              { key: "source", label: t("provenance"), cell: (row) => <details><summary className="cursor-pointer text-xs font-semibold">{row.source}</summary><ComponentRow component={row} currency={period.currency} locale={locale} t={t} /></details> },
              { key: "status", label: t("status"), cardRole: "badge", cell: (row) => <Badge tone={row.valueStatus === "actual" ? "ok" : row.valueStatus === "unavailable" ? "danger" : "warn"}>{statusLabel(row.valueStatus)}</Badge> },
            ]} />
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-bold">{t("revenueComponents")}</h3>
            {revenue.length === 0 ? <p className="mt-2 text-sm">{t("noRevenue")}</p> :
              <ul className="mt-3 space-y-2">{formatServiceCostAmounts(revenue, locale).map((item) => <li key={item.componentKey} className="rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap justify-between gap-2"><span>{t(`revenueKinds.${item.kind}`)} · {item.componentKey}</span><span>{item.formattedAmount ?? t("notAvailable")}</span></div>
                <div>{statusLabel(item.valueStatus)} · {item.currency}</div>
                {item.fxProvenance && <pre className="mt-2 overflow-x-auto text-xs">{JSON.stringify(item.fxProvenance)}</pre>}
              </li>)}</ul>}
          </section>
          {canManage && !periodClosed && (
            <details className="rounded-xl border border-slate-200 bg-white p-4">
              <summary className="cursor-pointer font-semibold">{t("addManualComponents")}</summary>
              <form className="mt-3 grid gap-3 md:grid-cols-2" action={async (form) => submitManualComponent(form)}>
                <label className="text-sm">{t("category")}<select name="category" className="mt-1 w-full rounded border p-2">{MANUAL_CATEGORIES.map((category) => <option key={category} value={category}>{t(`categories.${category}`)}</option>)}</select></label>
                <label className="text-sm">{t("componentKey")}<input name="componentKey" required className="mt-1 w-full rounded border p-2" /></label>
                <label className="text-sm">{t("status")}<select name="valueStatus" className="mt-1 w-full rounded border p-2">{MANUAL_STATUSES.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}</select></label>
                <label className="text-sm">{t("valueMinor")}<input name="valueMinor" type="number" step="1" className="mt-1 w-full rounded border p-2" /></label>
                <label className="text-sm md:col-span-2">{t("reason")}<input name="reason" className="mt-1 w-full rounded border p-2" /></label>
                <p className="text-xs text-slate-500 md:col-span-2">{t("manualCurrency")}: {period.currency}</p>
                <button type="submit" disabled={busy || loading || stale} className="rounded-lg bg-aivo-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? t("pending") : t("addComponent")}</button>
              </form>
            </details>
          )}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-bold">{t("reconciliation")}</h3>
            {!reconciliation ? <p className="mt-2 text-sm">{t("noReconciliation")}</p> : <>
              <p className="mt-2 text-sm">{serviceCostReconciliationStatusLabel(reconciliation.status, t)} · {t("run")} {reconciliation.runNo} · {t("toleranceBps")}: {reconciliation.toleranceBps}</p>
              {reconciliation.lines.map((line, index) => {
                const lineReason = line.reason ?? null;
                return <div key={`${line.provider}-${index}`} className="mt-2 rounded-lg border p-3 text-sm">
                  <strong>{line.provider}</strong> · {serviceCostReconciliationLineStatusLabel(line.status, t)}
                  <div>{t("recorded")}: {formatted(line.recordedMinor)} · {t("ledger")}: {formatted(line.ledgerMinor)} · {t("variance")}: {formatted(line.varianceMinor)}</div>
                  {lineReason && <div>{t("reason")}: {serviceCostReasonLabel(lineReason, t)}</div>}
                </div>;
              })}
            </>}
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-bold">{t("provenance")}</h3>
            <p className="mt-2 text-sm">{t("readModelSource")}: {readModel.source.service} · {readModel.source.contract}</p>
            <p className="text-sm">{t("asOf")}: {readModel.asOf}</p>
            <p className="mt-2 text-sm">{t("revenueCompleteness")}: {SERVICE_COST_VALUE_STATUSES.map((status) => `${statusLabel(status)} ${readModel.totals.revenueCompleteness?.[status] ?? t("notAvailable")}`).join(" · ")}</p>
          </section>
        </>
      )}
    </section>
  );
}

function Metric({ label, value, status }: { label: string; value: ReactNode; status: string }) {
  return <article className="rounded-xl border border-slate-200 bg-white p-3">
    <div className="text-xs font-semibold text-slate-500">{label}</div>
    <div className="mt-1 text-lg font-bold">{value}</div>
    <div className="mt-1 text-xs text-slate-600">{status}</div>
  </article>;
}

function ComponentRow({ component, currency, locale, t }: {
  component: ServiceCostComponent;
  currency: string;
  locale: string;
  t: (key: string) => string;
}) {
  const amount = component.valueStatus === "unavailable" || component.valueStatus === "pending" ? t("notAvailable") : formatServiceCostMinor(component.valueMinor, component.currency || currency, locale) ?? t("notAvailable");
  return <article className="rounded-lg border p-3 text-sm">
    <div className="flex flex-wrap justify-between gap-2"><strong>{t(`categories.${component.category}`)} · {component.componentKey}</strong><span>{amount}</span></div>
    <div>{t(`valueStatuses.${component.valueStatus}`)} · {component.currency} · {component.source}</div>
    {component.allocationPolicyVersion !== null && <div>{t("allocationPolicyVersion")}: {component.allocationPolicyVersion}</div>}
    {component.fxProvenance && <div>{t("fxProvenance")}: {component.fxProvenance.from} → {component.fxProvenance.to}, {component.fxProvenance.rate}, {component.fxProvenance.source} ({component.fxProvenance.asOf})</div>}
    {component.provenance && Object.keys(component.provenance).length > 0 && <details className="mt-1"><summary className="cursor-pointer text-xs">{t("provenance")}</summary><pre className="mt-1 overflow-x-auto text-xs">{JSON.stringify(component.provenance, null, 2)}</pre></details>}
  </article>;
}
