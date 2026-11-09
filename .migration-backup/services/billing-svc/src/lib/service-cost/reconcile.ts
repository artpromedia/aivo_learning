/**
 * F6 — reconcile recorded usage against the provider ledger for the period.
 *
 * Recorded side: the usage components' `quantity.byProvider` sums (what the
 * routing receipts say was spent, by provider) plus provider-billing
 * components already taken from an import. Ledger side: the latest
 * imported `provider_billing_records` row per provider — for a tenant
 * subject only the lines carrying `tenantRef = subjectKey` count; a record
 * with no attributed line is `ledger_unavailable` (reason recorded), never
 * treated as zero.
 *
 * Line status: `matched` when |variance| ≤ toleranceBps of the ledger
 * amount (both zero ⇒ matched), `variance` otherwise, `ledger_unavailable`
 * when no ledger figure exists. Run status: `incomplete` while any cost
 * component is `pending` or no line exists; `variance` when any line
 * varies; else `matched`. The period becomes `reconciled` only on
 * `matched`.
 */
import { normalizeCurrency, resolveDeclaredFx, convertMinor, type ComponentDraft, type PeriodRow, type ProviderRecordRow } from "./types.js";
import { latestPerProvider } from "./collect.js";

export interface ReconciliationLine {
  provider: string;
  recordedMinor: number;
  ledgerMinor: number | null;
  varianceMinor: number | null;
  varianceBps: number | null;
  status: "matched" | "variance" | "ledger_unavailable";
  reason?: string;
  exportDigest?: string;
}

export type ReconciliationStatus = "matched" | "variance" | "incomplete";

export interface ReconciliationResult {
  status: ReconciliationStatus;
  lines: ReconciliationLine[];
  sources: string[];
  toleranceBps: number;
  pendingComponents: string[];
}

export interface ReconcileComponent {
  componentKey: string;
  category: string;
  source: string;
  valueStatus: string;
  valueMinor: number | null;
  quantity: Record<string, unknown> | null;
  provenance: Record<string, unknown> | null;
}

/** Usage-recorded minor units per provider, from the usage components. */
export function recordedByProvider(components: ReconcileComponent[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of components) {
    if (c.source === "provider_usage") {
      const by = (c.quantity?.byProvider ?? null) as Record<string, number> | null;
      if (!by) continue;
      for (const [provider, v] of Object.entries(by)) {
        if (typeof v !== "number") continue;
        out.set(provider, (out.get(provider) ?? 0) + v);
      }
      continue;
    }
    // A provider-billing component was taken from the ledger itself: it is
    // recorded under its provider so the line reconciles against its source.
    if (c.source === "provider_billing" && c.category !== "shared_infrastructure" && typeof c.valueMinor === "number") {
      const provider = typeof c.provenance?.provider === "string" ? c.provenance.provider : null;
      if (!provider) continue;
      out.set(provider, (out.get(provider) ?? 0) + c.valueMinor);
    }
  }
  return out;
}

/** Ledger total attributed to the subject, from the latest record per provider. */
export function ledgerByProvider(
  period: PeriodRow,
  records: ProviderRecordRow[],
): Map<string, { minor: number | null; reason?: string; exportDigest: string }> {
  const out = new Map<string, { minor: number | null; reason?: string; exportDigest: string }>();
  for (const [provider, rec] of latestPerProvider(records)) {
    const usageLines = (rec.lines ?? []).filter((l) => l.kind !== "fx_rate" && l.category !== "shared_infrastructure" && typeof l.amountMinor === "number");
    // A record carrying only fx_rate / shared_infrastructure lines has no
    // per-provider usage to reconcile; its total is not a usage figure.
    if (usageLines.length === 0) continue;
    let native: number | null = null;
    let reason: string | undefined;
    if (period.subjectKind === "platform") {
      native = usageLines.reduce((s, l) => s + (l.amountMinor as number), 0);
    } else if (period.subjectKind === "tenant") {
      const mine = usageLines.filter((l) => l.tenantRef === period.subjectKey);
      if (mine.length === 0) reason = "provider_record_not_tenant_attributed";
      else native = mine.reduce((s, l) => s + (l.amountMinor as number), 0);
    } else {
      reason = "cohort_membership_not_declared";
    }
    if (native !== null) {
      const recCur = normalizeCurrency(rec.currency);
      const fx = resolveDeclaredFx(recCur, period.currency, period.denominators, records);
      if (recCur !== normalizeCurrency(period.currency) && !fx) {
        native = null;
        reason = "fx_rate_not_declared";
      } else {
        native = convertMinor(native, fx);
      }
    }
    out.set(provider, { minor: native, reason, exportDigest: rec.exportDigest });
  }
  return out;
}

/** Pure reconciliation (exported for tests). */
export function reconcileComponents(
  period: PeriodRow,
  components: ReconcileComponent[],
  records: ProviderRecordRow[],
  toleranceBps = 100,
): ReconciliationResult {
  const recorded = recordedByProvider(components);
  const ledger = ledgerByProvider(period, records);
  const providers = [...new Set([...recorded.keys(), ...ledger.keys()])].sort();
  const lines: ReconciliationLine[] = [];
  for (const provider of providers) {
    const recordedMinor = recorded.get(provider) ?? 0;
    const l = ledger.get(provider);
    if (!l || l.minor === null) {
      lines.push({
        provider,
        recordedMinor,
        ledgerMinor: null,
        varianceMinor: null,
        varianceBps: null,
        status: "ledger_unavailable",
        reason: l?.reason ?? "no_provider_record",
        ...(l?.exportDigest ? { exportDigest: l.exportDigest } : {}),
      });
      continue;
    }
    const varianceMinor = l.minor - recordedMinor;
    const denom = Math.max(Math.abs(l.minor), Math.abs(recordedMinor));
    const varianceBps = denom === 0 ? 0 : Math.round((Math.abs(varianceMinor) / denom) * 10_000);
    lines.push({
      provider,
      recordedMinor,
      ledgerMinor: l.minor,
      varianceMinor,
      varianceBps,
      status: varianceBps <= toleranceBps ? "matched" : "variance",
      exportDigest: l.exportDigest,
    });
  }
  const pendingComponents = components
    .filter((c) => c.valueStatus === "pending")
    .map((c) => c.componentKey)
    .sort();
  let status: ReconciliationStatus;
  if (lines.some((l) => l.status === "variance")) status = "variance";
  else if (pendingComponents.length > 0 || lines.length === 0) status = "incomplete";
  else status = "matched";
  const sources = [...new Set([...latestPerProvider(records).values()].map((r) => r.exportDigest))].sort();
  return { status, lines, sources, toleranceBps, pendingComponents };
}

export function asReconcileComponent(c: ComponentDraft | ReconcileComponent): ReconcileComponent {
  return {
    componentKey: c.componentKey,
    category: c.category,
    source: c.source,
    valueStatus: c.valueStatus,
    valueMinor: c.valueMinor,
    quantity: (c.quantity ?? null) as Record<string, unknown> | null,
    provenance: (c.provenance ?? null) as Record<string, unknown> | null,
  };
}
