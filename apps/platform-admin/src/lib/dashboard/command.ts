import { METRIC_FORMATS } from "@aivo/admin-contracts";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import { buildViewModel, localizeDashboard, type BuildInput, type RegistryTranslator } from "./registry";
import { isReadable, pctOf, worstState } from "./provenance";
import type { DashboardAccount, PanelView, SourceKey } from "./types";

type Translate = (key: string) => string;
const currencies = new Set(Intl.supportedValuesOf("currency"));
function amounts(rows: DashboardAccount[], locale: string) {
  const sums = new Map<string, number>();
  let excluded = 0;
  for (const row of rows) {
    if (!row.currency || !currencies.has(row.currency) || row.mrr == null || !Number.isFinite(row.mrr)) {
      excluded++;
      continue;
    }
    sums.set(row.currency, (sums.get(row.currency) ?? 0) + Math.round(row.mrr * 100));
  }
  const value = Array.from(sums, ([currency, cents]) => new Intl.NumberFormat(locale, {
    style: "currency", currency, currencyDisplay: "code", minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(cents / 100)).join(" · ") || null;
  return { value, excluded };
}

const signalSource: Record<string, SourceKey> = {
  subscriptions: "billing", "curriculum-mappings": "curriculum", emails: "emails", pilots: "pilots",
  jobs: "jobs", "system-health": "health", "pad-waitlist": "padWaitlist", tenants: "tenants",
  content: "content", security: "security", impersonation: "impersonations", support: "support",
};

/** Only run on the role-filtered source bag. No owner response is passed to a client component. */
export function commandModel(input: BuildInput, locale: string, r: RegistryTranslator, t: Translate) {
  const { bag } = input;
  const vm = localizeDashboard(buildViewModel({ ...input, command: true }), r);
  const sources: OverviewSourceResult<unknown>[] = Object.values(bag);
  const origin = (name: string) => sources.find(item => item.source === name);
  const bill = bag.billing;
  const accounts = bill && isReadable(bill.state) ? bill.data ?? [] : [];
  const revenue = amounts(accounts, locale);
  const fmt = new Intl.NumberFormat(locale);
  const kpis = vm.kpis.map(kpi => {
    const k = { ...kpi };
    if (k.id === "mrr" && bill && isReadable(bill.state)) {
      k.value = revenue.value;
      k.state = revenue.excluded ? k.value ? worstState(bill.state,"partial") : "unavailable" : bill.state;
      k.caption = revenue.excluded ? t("excluded") + " " + fmt.format(revenue.excluded) : k.caption;
      k.methodology = t("currency");
    }
    if (k.id === "services-healthy") {
      k.label = t("checks");
      if (!bag.health?.data?.length) k.value = null;
    }
    if (k.id === "ai-spend" && bag.metrics && k.value) k.state = worstState(bag.metrics.state, "estimated");
    if (k.id === "ai-flags" && bag.aiCosts?.data?.some(row => row.budgetAvailable === false)) {
      k.value = null;
      k.state = "unavailable";
    }
    if (k.id === "pad-deposits") k.caption = undefined;
    if (k.id === "email-delivery-rate") k.label = t("share");
    if (k.id === "open-cases") k.label = t("active");
    if (k.source === bag.support?.source) k.periodLabel = t("scope");
    if (k.source === bag.impersonations?.source) k.periodLabel = t("history");
    const source = k.id === "services-healthy" ? bag.health : origin(k.source);
    if (source && !isReadable(source.state)) k.state = source.state;
    if (!isReadable(k.state)) { k.value = null; k.caption = undefined; }
    if (k.value == null || !["jobs-failed","past-due"].includes(k.id)) k.href = undefined;
    return k;
  });
  if (input.role === "finance" && vm.queue) {
    const due = accounts.filter(row => row.status === "past_due");
    vm.queue.sourceAsOf = bill?.sourceAsOf;
    vm.queue.rows.forEach((row,i) => {
      row.id = due[i].id ?? row.id;
      row.cells[2].text = amounts([due[i]],locale).value ?? r("copy.notReported");
    });
  }
  const panels: PanelView[] = [];
  for (const p of vm.panels) {
    p.drill = undefined;
    if (p.id === "seat-util-by-tenant") continue;
    if (p.id === "revenue-mix" && p.kind === "bars") {
      const extra = [
        {label: r("copy.trial"),value: accounts.filter(b => b.status === "trialing").length},
        {label: t("unknown"),value: accounts.filter(b => b.status === "unknown").length},
      ];
      panels.push({ ...p, kind:"donut", title:t("accountStatus"), centerLabel:p.unit, slices:[...p.data,...extra], insight:"" });
      continue;
    }
    if (p.id === "tenant-mix" && p.kind === "bars") {
      panels.push({ ...p, kind:"donut", centerLabel:p.unit, slices:p.data });
      continue;
    }
    if (p.id === "email-mix" && p.kind === "donut" && bag.emails?.data) {
      const other = bag.emails.data.total - p.slices.reduce((sum,row) => sum + row.value,0);
      if (other > 0) p.slices.push({label:t("other"), value:other});
      if (other < 0) p.state = "unavailable";
    }
    if (p.id === "ai-cost-by-tenant" && p.kind === "bars" && bag.aiCosts && isReadable(bag.aiCosts.state)) {
      const rows = bag.aiCosts.data ?? [];
      p.state = rows.length ? worstState(bag.aiCosts.state,"estimated") : bag.aiCosts.state;
      p.data = [...rows].sort((a,b) => b.costUsd24h-a.costUsd24h).slice(0,4)
        .map(row => ({ label:row.tenant, value:row.costUsd24h }));
      p.insight = "";
    }
    panels.push(p);
  }
  const support = bag.support;
  if (support && (input.role === "support" || input.role === "care")) {
    const cases = isReadable(support.state) ? support.data ?? [] : [];
    const active = cases.filter(c => c.status !== "resolved" && c.status !== "closed");
    const base = { source: support.source, readAt: support.readAt, sourceAsOf: support.sourceAsOf,
      state:support.state, unit:t("cases"), periodLabel:t("scope"), format:METRIC_FORMATS.count, insight:"" };
    panels.push({ ...base, kind:"donut", id:"case-status", title:t("caseStatus"), centerLabel:t("cases"),
      slices:["open","in_progress","escalated","resolved","closed"].map(status => ({
        label:r("status."+status), value:cases.filter(c => c.status === status).length,
      })) });
    panels.push({ ...base, kind:"bars", id:"assignment", title:t("assignment"),
      data:[true,false].flatMap(urgent => [false,true].map(assigned => ({
        label:(urgent ? r("status.urgent") : t("other")) + " · " + (assigned ? t("assigned") : r("copy.unassigned")),
        value:active.filter(c => (c.priority === "urgent") === urgent && Boolean(c.assigneeId) === assigned).length,
      }))) });
  }
  panels.sort((a,b) => Number(b.kind === "trend") - Number(a.kind === "trend"));
  // An unreadable aggregate can only offer the health console if that
  // destination independently passed the role + effective permission gate.
  const attention = vm.attention.filter(item => !item.href.startsWith("/platform/system-health") || bag.health).map(item => {
    const source = item.id.startsWith("services-") || item.id === "unreadable-health" ? bag.health : origin(item.source);
    const secondary = item.id === "trials-stalling" ? bag.seats : item.id === "suspended-with-cases" ? bag.tenants : undefined;
    return { ...item, source: secondary ? item.source + " + " + secondary.source : item.source,
      state: worstState(source?.state ?? "unavailable",secondary?.state ?? "ok"),
      readAt:source?.readAt ?? input.readAt, sourceAsOf: secondary ? undefined : source?.sourceAsOf,
      title:item.id.startsWith("services-") ? t("failedChecks") : item.title,
      href:["jobs-failed","billing-past-due","escalations"].includes(item.id) ? item.href : item.href.split("?")[0],
    };
  });
  const signals = vm.signals.flatMap(s => {
    const source = s.href ? bag[signalSource[s.href.split("?")[0].split("/")[2]]] : bag.metrics;
    if (!source || !isReadable(source.state) || source === bag.health) return [];
    return [{ label:s.label, value:s.value, source:source.source, readAt:source.readAt, sourceAsOf:source.sourceAsOf, state:source.state }];
  });
  const metrics = bag.metrics;
  if (input.role === "super" && metrics?.data && isReadable(metrics.state)) {
    const pct = pctOf(metrics.data.lessonRunsCompleted,metrics.data.lessonRunsTotal);
    if (pct !== null) signals.push({ label:r("copy.lessonCompletion"), value:fmt.format(pct) + "%",
      source:metrics.source,readAt:metrics.readAt,sourceAsOf:metrics.sourceAsOf,state:metrics.state });
  }
  const unmatchedTrials = input.role === "sales" && bag.tenants?.data?.some(row =>
    row.status === "trial" && !bag.seats?.data?.rows.some(seat => seat.tenantId === row.id));
  const allClear = !unmatchedTrials && vm.allClear && sources.length > 0 && sources.every(s => s.state === "ok" || s.state === "empty")
    && kpis.every(k => isReadable(k.state) && k.state !== "partial") && panels.every(p => isReadable(p.state));
  return { ...vm, kpis, panels, attention, allClear, signals, sources, attentionCount:attention.length };
}
