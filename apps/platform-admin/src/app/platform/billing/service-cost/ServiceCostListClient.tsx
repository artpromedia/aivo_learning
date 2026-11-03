"use client";

import { Badge } from "@/components/primitives";
import { StatStrip, ReadOnlyPill } from "@/components/ui/StatStrip";
import { useSectionSource } from "@/components/ui/SectionState";
import { SnapshotGrid, SERVICE_COST_SOURCE } from "@/components/platform-admin-a/SnapshotGrid";
import { UnavailablePanel } from "@/components/platform-admin-a/UnavailablePanel";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  SERVICE_COST_ALLOCATION_BASES,
  SERVICE_COST_CATEGORIES,
  SERVICE_COST_SUBJECT_KINDS,
  type ServiceCostPeriod,
  type ServiceCostPeriodListResponse,
  type ServiceCostSubjectKind,
  listServiceCostPeriods,
  createServiceCostPeriod,
  declareServiceCostAllocationPolicy,
  importServiceCostProviderRecord,
  getServiceCostAlerts,
  isValidServiceCostExportDigest,
  serviceCostErrorMessage,
  type ServiceCostProviderRecordInput,
} from "@/lib/platform-api/service-cost";
import type { Result } from "@/lib/platform-api/types";

type Panel = "periods" | "policies" | "providers" | "alerts";
const DEFAULT_ACTIVE_VERSION = "active-learner/1";
const DEFAULT_SESSION_VERSION = "completed-valid-session/1";

function isForbidden(result: Result<unknown>) {
  return result.status === "error" && (result.code === "FORBIDDEN" || result.error === "HTTP_403");
}

function stateError(result: Result<unknown>) {
  return result.status === "error" ? result.error : "";
}

function textField(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

function StatusMessage({ result, t }: { result: Result<unknown>; t: ReturnType<typeof useTranslations> }) {
  if (isForbidden(result)) return <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">{t("forbidden")}</p>;
  if (result.status === "error") return <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm">{t("unavailable")}: {stateError(result)}</p>;
  return null;
}

export function ServiceCostListClient({ canManage }: { canManage: boolean }) {
  const t = useTranslations("serviceCost");
  const [panel, setPanel] = useState<Panel>("periods");
  const [rows, setRows] = useState<ServiceCostPeriod[]>([]);
  const [result, setResult] = useState<Result<ServiceCostPeriodListResponse> | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [notice, setNotice] = useState("");
  const [filters, setFilters] = useState({ period: "", subjectKind: "", subjectKey: "" });
  const [alertPeriod, setAlertPeriod] = useState("");
  const [alerts, setAlerts] = useState<Record<string, unknown>[]>([]);
  const [alertResult, setAlertResult] = useState<Result<{ alerts: Record<string, unknown>[]; asOf: string }> | null>(null);
  const [alertLoading, setAlertLoading] = useState(false);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  const load = useCallback(async (nextFilters?: Partial<typeof filters>) => {
    setLoading(true);
    const activeFilters = nextFilters ?? filtersRef.current;
    const response = await listServiceCostPeriods({
      period: activeFilters.period || undefined,
      subjectKind: activeFilters.subjectKind || undefined,
      subjectKey: activeFilters.subjectKey || undefined,
    });
    const read: Result<ServiceCostPeriodListResponse> = response.status === "success" && (!Array.isArray(response.data?.periods) || !response.data.asOf) ? { status: "error", error: "invalid_period_list" } : response;
    setResult(read);
    setRows(read.status === "success" ? read.data.periods : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load({});
  }, [load]);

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

  async function submitPeriod(form: FormData) {
    if (!beginAction()) return;
    const subjectKind = textField(form, "subjectKind") as ServiceCostSubjectKind;
    const subjectKey = subjectKind === "platform" ? "platform" : textField(form, "subjectKey");
    const period = textField(form, "period");
    const denominators = {
      activeLearner: {
        definition: textField(form, "activeDefinition") || t("defaultActiveDefinition"),
        version: textField(form, "activeVersion") || DEFAULT_ACTIVE_VERSION,
      },
      completedValidSession: {
        definition: textField(form, "sessionDefinition") || t("defaultSessionDefinition"),
        version: textField(form, "sessionVersion") || DEFAULT_SESSION_VERSION,
      },
    };
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || !subjectKey) {
      setNotice(t("validationPeriod"));
      endAction();
      return;
    }
    setNotice("");
    const response = await createServiceCostPeriod({
      period,
      subjectKind,
      subjectKey,
      currency: textField(form, "currency") || "USD",
      allocationPolicyId: textField(form, "allocationPolicyId") || undefined,
      denominators,
    });
    endAction();
    if (response.status === "success") {
      setNotice(t(response.data.replayed ? "periodExists" : "periodCreated"));
      await load();
    } else if (response.status === "error") {
      setNotice(response.error === "HTTP_403" ? t("forbidden") : serviceCostErrorMessage(response.code, t));
    }
  }

  async function submitPolicy(form: FormData) {
    const basis = textField(form, "basis") as (typeof SERVICE_COST_ALLOCATION_BASES)[number];
    const categories = textField(form, "categories").split(",").map((item) => item.trim()).filter(Boolean);
    const shareText = textField(form, "shares");
    let shares: Record<string, number> | undefined;
    if (basis === "declared_share") {
      try {
        shares = JSON.parse(shareText) as Record<string, number>;
      } catch {
        setNotice(t("validationShares"));
        return;
      }
      if (!shares || typeof shares !== "object" || Object.values(shares).some((value) => !Number.isFinite(value) || value < 0 || value > 10_000)) {
        setNotice(t("validationShares"));
        return;
      }
    }
    const version = Number(textField(form, "version"));
    if (!Number.isInteger(version) || version < 1 || !textField(form, "policyKey") || categories.some((c) => !(SERVICE_COST_CATEGORIES as readonly string[]).includes(c))) {
      setNotice(t("validationPolicy"));
      return;
    }
    if (!beginAction()) return;
    const response = await declareServiceCostAllocationPolicy({
      policyKey: textField(form, "policyKey"),
      version,
      rule: { basis, ...(shares ? { shares } : {}), ...(textField(form, "note") ? { note: textField(form, "note") } : {}) },
      categories: categories as (typeof SERVICE_COST_CATEGORIES)[number][],
      effectiveFrom: textField(form, "effectiveFrom"),
      effectiveUntil: textField(form, "effectiveUntil") || null,
    });
    endAction();
    if (response.status === "success") {
      const id = response.data.policy.id;
      setNotice(`${t(response.data.replayed ? "policyExists" : "policyCreated")}${typeof id === "string" ? ` ${t("recordId")}: ${id}` : ""}`);
    } else if (response.status === "error") {
      setNotice(response.error === "HTTP_403" ? t("forbidden") : serviceCostErrorMessage(response.code, t));
    }
  }

  async function submitProvider(form: FormData) {
    let lines: Record<string, unknown>[];
    try {
      const parsed: unknown = JSON.parse(textField(form, "lines"));
      if (!Array.isArray(parsed) || parsed.some((line) => typeof line !== "object" || line === null || Array.isArray(line))) {
        setNotice(t("validationLines"));
        return;
      }
      lines = parsed as Record<string, unknown>[];
    } catch {
      setNotice(t("validationLines"));
      return;
    }
    const totalMinor = Number(textField(form, "totalMinor"));
    const record: ServiceCostProviderRecordInput = {
      provider: textField(form, "provider"),
      period: textField(form, "period"),
      currency: textField(form, "currency"),
      totalMinor,
      lines,
      exportDigest: textField(form, "exportDigest"),
    };
    if (!record.provider || record.provider.length > 40 || !/^\d{4}-(0[1-9]|1[0-2])$/.test(record.period) ||
      !/^[A-Za-z]{3}$/.test(record.currency) || !Number.isInteger(totalMinor) ||
      !isValidServiceCostExportDigest(record.exportDigest)) {
      setNotice(t("validationProvider"));
      return;
    }
    if (!beginAction()) return;
    const response = await importServiceCostProviderRecord(record);
    endAction();
    if (response.status === "success") {
      const id = response.data.record.id;
      setNotice(`${t(response.data.replayed ? "recordExists" : "recordImported")}${typeof id === "string" ? ` ${t("recordId")}: ${id}` : ""}`);
    } else if (response.status === "error") {
      setNotice(response.error === "HTTP_403" ? t("forbidden") : serviceCostErrorMessage(response.code, t));
    }
  }

  async function loadAlerts() {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(alertPeriod)) {
      setNotice(t("validationPeriod"));
      return;
    }
    setAlertLoading(true);
    const response = await getServiceCostAlerts(alertPeriod);
    setAlertLoading(false);
    setAlertResult(response);
    setAlerts(response.status === "success" ? response.data.alerts : []);
  }

  useSectionSource(SERVICE_COST_SOURCE, { kind: "list", status: loading ? "loading" : result?.status === "error" ? "failed" : "ready", freshness: result?.status === "error" ? "unavailable" : "live" }, load);
  const tabs: Panel[] = ["periods", "policies", "providers", "alerts"];
  return (
    <section className="space-y-4">
      {!canManage && <ReadOnlyPill />}
      <StatStrip sourceId={SERVICE_COST_SOURCE} items={[
        { label: t("returnedPeriods"), value: result?.status === "success" ? String(rows.length) : null, foot: t("periodLimit") },
        ...(["open", "reconciled", "closed"] as const).map((status) => ({ label: t("periodStatuses." + status), value: result?.status === "success" ? String(rows.filter((row) => row.status === status).length) : null })),
      ]} />
      <div className="flex flex-wrap gap-1 border-b border-plane-200" role="tablist" aria-label={t("sections")}>
        {tabs.map((tab) => (
          <button key={tab} type="button" role="tab" aria-selected={panel === tab}
            className={`border-b-2 px-4 py-3 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-action ${panel === tab ? "border-aivo-primary text-aivo-primary" : "border-transparent text-slate-600"}`}
            onClick={() => { setPanel(tab); setNotice(""); }}>
            {t(`tabs.${tab}`)}
          </button>
        ))}
      </div>
      {notice && <p role="status" className="rounded-lg border border-slate-200 bg-white p-3 text-sm">{notice}</p>}
      {panel === "periods" && (
        <div className="space-y-5">
          <form className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-4" onSubmit={(event) => {
            event.preventDefault();
            void load({ period: filters.period || undefined, subjectKind: filters.subjectKind || undefined, subjectKey: filters.subjectKey || undefined });
          }}>
            <label className="text-sm">{t("period")}<input value={filters.period} onChange={(e) => setFilters({ ...filters, period: e.target.value })} placeholder="YYYY-MM" className="mt-1 w-full rounded border p-2" /></label>
            <label className="text-sm">{t("subjectKind")}<select value={filters.subjectKind} onChange={(e) => setFilters({ ...filters, subjectKind: e.target.value })} className="mt-1 w-full rounded border p-2"><option value="">{t("all")}</option>{SERVICE_COST_SUBJECT_KINDS.map((kind) => <option key={kind} value={kind}>{t(`subjectKinds.${kind}`)}</option>)}</select></label>
            <label className="text-sm">{t("subjectKey")}<input value={filters.subjectKey} onChange={(e) => setFilters({ ...filters, subjectKey: e.target.value })} className="mt-1 w-full rounded border p-2" /></label>
            <button className="self-end rounded-lg bg-aivo-primary px-4 py-2 text-sm font-bold text-white" type="submit">{t("filter")}</button>
          </form>
          {canManage && (
            <details className="rounded-xl border border-slate-200 bg-white p-4">
              <summary className="cursor-pointer font-semibold">{t("newPeriod")}</summary>
              <form className="mt-4 grid gap-3 md:grid-cols-2" action={async (data) => submitPeriod(data)}>
                <label className="text-sm">{t("period")}<input name="period" required placeholder="YYYY-MM" className="mt-1 w-full rounded border p-2" /></label>
                <label className="text-sm">{t("subjectKind")}<select name="subjectKind" className="mt-1 w-full rounded border p-2">{SERVICE_COST_SUBJECT_KINDS.map((kind) => <option key={kind} value={kind}>{t(`subjectKinds.${kind}`)}</option>)}</select></label>
                <label className="text-sm">{t("subjectKey")}<input name="subjectKey" placeholder={t("subjectKeyHelp")} className="mt-1 w-full rounded border p-2" /></label>
                <label className="text-sm">{t("currency")}<input name="currency" defaultValue="USD" maxLength={3} className="mt-1 w-full rounded border p-2" /></label>
                <label className="text-sm">{t("allocationPolicyId")}<input name="allocationPolicyId" className="mt-1 w-full rounded border p-2" /></label>
                <label className="text-sm">{t("activeDefinition")}<input name="activeDefinition" defaultValue={t("defaultActiveDefinition")} className="mt-1 w-full rounded border p-2" /></label>
                <label className="text-sm">{t("activeVersion")}<input name="activeVersion" defaultValue={DEFAULT_ACTIVE_VERSION} className="mt-1 w-full rounded border p-2" /></label>
                <label className="text-sm">{t("sessionDefinition")}<input name="sessionDefinition" defaultValue={t("defaultSessionDefinition")} className="mt-1 w-full rounded border p-2" /></label>
                <label className="text-sm">{t("sessionVersion")}<input name="sessionVersion" defaultValue={DEFAULT_SESSION_VERSION} className="mt-1 w-full rounded border p-2" /></label>
                <button type="submit" disabled={busy} className="rounded-lg bg-aivo-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? t("pending") : t("createPeriod")}</button>
              </form>
            </details>
          )}
          {loading && <p role="status">{t("loading")}</p>}
          {result?.status === "error" ? <><StatusMessage result={result} t={t} /><button className="rounded-lg border border-plane-200 px-4 py-2 text-sm font-bold" onClick={() => void load()}>{t("reload")}</button></> :
            result?.status === "success" && <SnapshotGrid sourceId={SERVICE_COST_SOURCE} heading={t("tabs.periods")} rows={rows} asOf={result.data.asOf}
              emptyTitle={t("emptyPeriods")} emptyBody={t("createHelp")}
              columns={[
                { key: "period", label: t("period"), cardRole: "title", cell: (row) => <Link className="font-bold text-aivo-primary hover:underline" href={`/platform/billing/service-cost/${encodeURIComponent(row.id)}`}>{row.period}</Link> },
                { key: "subject", label: t("subject"), cell: (row) => <span>{t(`subjectKinds.${row.subjectKind}`)} · {row.subjectKey}</span> },
                { key: "status", label: t("status"), cardRole: "badge", cell: (row) => <Badge tone={row.status === "open" ? "info" : "ok"}>{t("periodStatuses." + row.status)}</Badge> },
                { key: "version", label: t("version"), align: "right", cell: (row) => row.version },
                { key: "currency", label: t("currency"), cell: (row) => row.currency },
              ]} />}

        </div>
      )}
      {panel === "policies" && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <UnavailablePanel title={t("tabs.policies")} reason={t("policyReadGap")} />
          <p className="text-sm">{t("policyExplanation")}</p>
          {!canManage ? <p>{t("readOnly")}</p> : (
            <form className="grid gap-3 md:grid-cols-2" action={async (data) => submitPolicy(data)}>
              <label className="text-sm">{t("policyKey")}<input name="policyKey" required className="mt-1 w-full rounded border p-2" /></label>
              <label className="text-sm">{t("version")}<input name="version" required type="number" min="1" className="mt-1 w-full rounded border p-2" /></label>
              <label className="text-sm">{t("basis")}<select name="basis" className="mt-1 w-full rounded border p-2">{SERVICE_COST_ALLOCATION_BASES.map((basis) => <option key={basis} value={basis}>{t(`allocationBases.${basis}`)}</option>)}</select></label>
              <label className="text-sm">{t("categoriesLabel")}<input name="categories" defaultValue="shared_infrastructure" className="mt-1 w-full rounded border p-2" /></label>
              <label className="text-sm">{t("effectiveFrom")}<input name="effectiveFrom" type="date" required className="mt-1 w-full rounded border p-2" /></label>
              <label className="text-sm">{t("effectiveUntil")}<input name="effectiveUntil" type="date" className="mt-1 w-full rounded border p-2" /></label>
              <label className="text-sm md:col-span-2">{t("sharesHelp")}<textarea name="shares" rows={2} placeholder='{"tenant-id": 5000}' className="mt-1 w-full rounded border p-2" /></label>
              <label className="text-sm md:col-span-2">{t("note")}<input name="note" className="mt-1 w-full rounded border p-2" /></label>
              <button type="submit" disabled={busy} className="rounded-lg bg-aivo-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? t("pending") : t("declarePolicy")}</button>
            </form>
          )}
          <p className="text-xs text-slate-500">{t("writeReceiptOnly")}</p>
        </div>
      )}
      {panel === "providers" && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <UnavailablePanel title={t("tabs.providers")} reason={t("providerReadGap")} />
          <p className="text-sm">{t("providerExplanation")}</p>
          {!canManage ? <p>{t("readOnly")}</p> : (
            <form className="grid gap-3 md:grid-cols-2" action={async (data) => submitProvider(data)}>
              <label className="text-sm">{t("provider")}<input name="provider" maxLength={40} required className="mt-1 w-full rounded border p-2" /></label>
              <label className="text-sm">{t("period")}<input name="period" placeholder="YYYY-MM" required className="mt-1 w-full rounded border p-2" /></label>
              <label className="text-sm">{t("currency")}<input name="currency" maxLength={3} defaultValue="USD" required className="mt-1 w-full rounded border p-2" /></label>
              <label className="text-sm">{t("totalMinor")}<input name="totalMinor" type="number" step="1" required className="mt-1 w-full rounded border p-2" /></label>
              <label className="text-sm">{t("exportDigest")}<input name="exportDigest" minLength={8} maxLength={80} required className="mt-1 w-full rounded border p-2" /></label>
              <label className="text-sm md:col-span-2">{t("providerLines")}<textarea name="lines" rows={5} defaultValue="[]" required className="mt-1 w-full rounded border p-2 font-mono text-xs" /></label>
              <button type="submit" disabled={busy} className="rounded-lg bg-aivo-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? t("pending") : t("importRecord")}</button>
            </form>
          )}
          <p className="text-xs text-slate-500">{t("providerReceiptOnly")}</p>
        </div>
      )}
      {panel === "alerts" && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm">{t("alertsExplanation")}</p>
          <Link href="/platform/ai-governance" className="text-sm font-semibold text-aivo-primary hover:underline">{t("budgetControlsLink")}</Link>
          <div className="flex flex-wrap gap-2">
            <label className="text-sm">{t("period")}<input value={alertPeriod} onChange={(e) => setAlertPeriod(e.target.value)} placeholder="YYYY-MM" className="ml-2 rounded border p-2" /></label>
            <button disabled={busy || alertLoading} type="button" onClick={() => void loadAlerts()} className="rounded-lg border px-4 py-2 text-sm font-semibold">{alertLoading ? t("loading") : t("loadAlerts")}</button>
          </div>
          {alertLoading && <p role="status">{t("loading")}</p>}
          {alertResult && <StatusMessage result={alertResult} t={t} />}
          {alertResult?.status === "success" && alerts.length === 0 && <p className="text-sm">{t("emptyAlerts")}</p>}
          {alerts.map((alert, index) => <pre key={index} className="overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs">{JSON.stringify(alert, null, 2)}</pre>)}
        </div>
      )}
    </section>
  );
}
