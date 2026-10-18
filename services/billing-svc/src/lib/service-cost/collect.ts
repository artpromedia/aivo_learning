/**
 * F6 — collect usage components for one costed period.
 *
 * Sources READ (never written):
 *   * `ai_routing_receipts` (ai-svc, SQL-only — migrations 0204 + 0264): one
 *     row per served completion with the attempted route chain, tokens and
 *     ai-svc's own `cost_cents`. That figure comes from an internal per-1k-
 *     token rate card (placeholder rate for unpriced models; media calls are
 *     conservative estimates), NOT from a provider invoice, so usage-derived
 *     money is labelled `estimated` unless the served route entry carries a
 *     provider-billed `pricing.source`.
 *   * `lesson_sessions` for the two declared denominators. Completed valid
 *     sessions are server-verified: `status = COMPLETED` AND
 *     `session_data->'completionObservation'->>'masteryDerived' = 'true'`.
 *     Raw request counts are never a denominator (COST_MODEL §1).
 *   * `provider_billing_records` (own table) for storage / other variable
 *     lines attributed to the subject.
 *
 * Missing source ⇒ component `unavailable` with a null value and a reason;
 * a missing value is never a zero. Nothing here selects a learner id.
 */
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { lessonSessions, providerBillingRecords } from "@aivo/db";
import {
  ACTIVE_LEARNER_DEFINITION,
  ACTIVE_LEARNER_VERSION,
  COMPLETED_VALID_SESSION_DEFINITION,
  COMPLETED_VALID_SESSION_VERSION,
  MANUAL_CATEGORIES,
  convertMinor,
  isUndefinedTable,
  isoNow,
  monthRange,
  normalizeCurrency,
  resolveDeclaredFx,
  toNumber,
  type Category,
  type ComponentDraft,
  type Denominator,
  type Denominators,
  type PeriodRow,
  type ProviderLine,
  type ProviderRecordRow,
} from "./types.js";

export interface RouteEntry {
  model?: string;
  outcome?: string;
  modality?: string;
  provider?: string;
  error?: string;
  costCents?: number;
  cost_cents?: number;
  pricing?: { source?: string };
}

export interface ReceiptRow {
  receipt_id: string;
  requested_model: string | null;
  served_model: string;
  route: RouteEntry[] | null;
  served_pool: string | null;
  cost_cents: number | string | null;
  prompt_tokens: number | string | null;
  completion_tokens: number | string | null;
  cache_hit: boolean | null;
}

export type ReceiptKind = "inference" | "speech" | "vision";

const SPEECH_MODALITIES = new Set(["transcription", "speech"]);
const VISION_MODALITIES = new Set(["image_generation"]);
const SPEECH_MODEL_RE = /whisper|tts|speech|asr|transcri/i;
const VISION_MODEL_RE = /dall-e|dalle|gpt-image|imagen|stable-diffusion|vision|sdxl/i;
const PROVIDER_PRICED_SOURCES = new Set(["provider_invoice", "provider_ledger", "provider_billing"]);

export function isServedOutcome(outcome: string | undefined): boolean {
  return typeof outcome === "string" && outcome.includes("served");
}

export function isSkippedOutcome(outcome: string | undefined): boolean {
  if (typeof outcome !== "string") return false;
  return outcome.includes("skipped") || outcome.includes("refused");
}

export function isRetryOutcome(outcome: string | undefined): boolean {
  if (typeof outcome !== "string") return false;
  return outcome.includes("malformed_output") || outcome.includes("validation_failed") || outcome === "retry";
}

export function classifyReceipt(r: Pick<ReceiptRow, "requested_model" | "served_model" | "route">): ReceiptKind {
  const route = Array.isArray(r.route) ? r.route : [];
  for (const e of route) {
    if (e?.modality && SPEECH_MODALITIES.has(e.modality)) return "speech";
    if (e?.modality && VISION_MODALITIES.has(e.modality)) return "vision";
  }
  const names = [r.requested_model ?? "", r.served_model ?? "", ...route.map((e) => e?.model ?? "")];
  if (names.some((n) => SPEECH_MODEL_RE.test(n))) return "speech";
  if (names.some((n) => VISION_MODEL_RE.test(n))) return "vision";
  return "inference";
}

export function providerForModel(model: string | null | undefined, servedEntry?: RouteEntry, servedPool?: string | null): string {
  if (servedEntry?.provider) return String(servedEntry.provider).toLowerCase();
  if (servedEntry?.outcome === "served_self_hosted") return "self_hosted";
  if (servedPool === "default-tutoring" || servedPool === "advanced-reasoning") return "self_hosted";
  const m = (model ?? "").toLowerCase();
  if (!m) return "unknown";
  const slash = m.indexOf("/");
  if (slash > 0) return m.slice(0, slash);
  if (/^(gpt-|o1|o3|o4|whisper|tts-|dall-e|gpt-image|text-embedding|chatgpt)/.test(m)) return "openai";
  if (m.startsWith("claude")) return "anthropic";
  if (m.startsWith("gemini") || m.startsWith("palm")) return "google";
  if (m.startsWith("mistral") || m.startsWith("mixtral")) return "mistral";
  if (m.startsWith("llama") || m.startsWith("qwen") || m.startsWith("phi")) return "self_hosted";
  return "unknown";
}

function servedEntry(route: RouteEntry[] | null): RouteEntry | undefined {
  if (!Array.isArray(route)) return undefined;
  return route.find((e) => isServedOutcome(e?.outcome));
}

function p95(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.max(0, Math.ceil(sorted.length * 0.95) - 1);
  return sorted[idx] ?? null;
}

function topShares(byKey: Map<string, number>, total: number, limit = 5): { key: string; shareBps: number }[] {
  if (total <= 0) return [];
  return [...byKey.entries()]
    .map(([key, v]) => ({ key, shareBps: Math.round((v / total) * 10_000) }))
    .sort((a, b) => b.shareBps - a.shareBps || (a.key < b.key ? -1 : 1))
    .slice(0, limit);
}

function unavailable(
  category: Category,
  componentKey: string,
  source: ComponentDraft["source"],
  currency: string,
  reason: string,
  asOf: string,
  extra: Record<string, unknown> = {},
): ComponentDraft {
  return {
    category,
    componentKey,
    source,
    valueStatus: "unavailable",
    valueMinor: null,
    currency,
    fxProvenance: null,
    quantity: {},
    provenance: { reason, ...extra },
    allocationPolicyVersion: null,
    drivers: {},
    asOf,
  };
}

/** The usage receipt → component derivation (pure; exported for tests). */
export function deriveUsageComponents(
  receipts: ReceiptRow[],
  currency: string,
  asOf: string,
  ledger: { table: string; rows: number },
): ComponentDraft[] {
  const out: ComponentDraft[] = [];
  const groups: Record<ReceiptKind, ReceiptRow[]> = { inference: [], speech: [], vision: [] };
  for (const r of receipts) groups[classifyReceipt(r)].push(r);

  const base = { ...ledger, currency, asOf };

  for (const kind of ["inference", "speech", "vision"] as const) {
    const rows = groups[kind];
    const key = `${kind}:provider_usage:ai_routing_receipts`;
    if (rows.length === 0) {
      if (kind === "inference") {
        // The receipt ledger IS the inference record: no served completion in
        // the month is a real zero for this source (every served completion
        // writes a receipt; a receipt lost on a db outage is flagged in logs only).
        out.push({
          category: "inference",
          componentKey: key,
          source: "provider_usage",
          valueStatus: "actual",
          valueMinor: 0,
          currency,
          fxProvenance: null,
          quantity: { receiptCount: 0, promptTokens: 0, completionTokens: 0, cacheHits: 0, byProvider: {} },
          provenance: { ...base, note: "no served completions receipted for the subject in the period" },
          allocationPolicyVersion: null,
          drivers: { p95Minor: null, topDrivers: [] },
          asOf,
        });
      } else {
        out.push(
          unavailable(kind, key, "provider_usage", currency, "not_attributed_in_ledger", asOf, {
            ...base,
            note: `no receipt in the period names an ${kind === "speech" ? "ASR/TTS" : "image/vision"} model or modality`,
          }),
        );
      }
      continue;
    }
    let sum = 0;
    let promptTokens = 0;
    let completionTokens = 0;
    let cacheHits = 0;
    let providerPriced = 0;
    const byModel = new Map<string, number>();
    const byProvider = new Map<string, number>();
    const perReceipt: number[] = [];
    for (const r of rows) {
      const cost = toNumber(r.cost_cents);
      const served = servedEntry(r.route);
      sum += cost;
      perReceipt.push(cost);
      promptTokens += toNumber(r.prompt_tokens);
      completionTokens += toNumber(r.completion_tokens);
      if (r.cache_hit) cacheHits += 1;
      if (served?.pricing?.source && PROVIDER_PRICED_SOURCES.has(served.pricing.source)) providerPriced += 1;
      byModel.set(r.served_model, (byModel.get(r.served_model) ?? 0) + cost);
      const provider = providerForModel(r.served_model, served, r.served_pool);
      byProvider.set(provider, (byProvider.get(provider) ?? 0) + cost);
    }
    const allProviderPriced = providerPriced === rows.length;
    out.push({
      category: kind,
      componentKey: key,
      source: "provider_usage",
      valueStatus: allProviderPriced ? "actual" : "estimated",
      valueMinor: sum,
      currency,
      fxProvenance: null,
      quantity: {
        receiptCount: rows.length,
        promptTokens,
        completionTokens,
        cacheHits,
        providerPricedReceipts: providerPriced,
        rateCardReceipts: rows.length - providerPriced,
        byProvider: Object.fromEntries([...byProvider.entries()].sort()),
      },
      provenance: {
        ...base,
        reason: allProviderPriced
          ? "provider_priced_receipts"
          : "rate_card_estimate: ai-svc cost_cents is an internal per-1k-token rate card (placeholder rate for unpriced models; media calls estimated), not a provider-billed amount",
      },
      allocationPolicyVersion: null,
      drivers: { p95Minor: p95(perReceipt), topDrivers: topShares(byModel, sum) },
      asOf,
    });
  }

  // fallback / retry: every non-served, non-skipped attempt in the chain.
  let retries = 0;
  let fallbacks = 0;
  let skipped = 0;
  let costedAttempts = 0;
  let attemptCost = 0;
  const byOutcome = new Map<string, number>();
  const attemptByProvider = new Map<string, number>();
  for (const r of receipts) {
    const route = Array.isArray(r.route) ? r.route : [];
    for (const e of route) {
      if (isServedOutcome(e?.outcome)) continue;
      if (isSkippedOutcome(e?.outcome)) {
        skipped += 1;
        continue;
      }
      if (isRetryOutcome(e?.outcome)) retries += 1;
      else fallbacks += 1;
      byOutcome.set(e?.outcome ?? "unknown", (byOutcome.get(e?.outcome ?? "unknown") ?? 0) + 1);
      const c = typeof e?.costCents === "number" ? e.costCents : typeof e?.cost_cents === "number" ? e.cost_cents : null;
      if (c !== null) {
        costedAttempts += 1;
        attemptCost += c;
        const provider = providerForModel(e?.model, e, null);
        attemptByProvider.set(provider, (attemptByProvider.get(provider) ?? 0) + c);
      }
    }
  }
  const attempts = retries + fallbacks;
  const frKey = "fallback_retry:provider_usage:ai_routing_receipts";
  const frQuantity = {
    retries,
    fallbacks,
    skipped,
    attempts,
    costedAttempts,
    byOutcome: Object.fromEntries([...byOutcome.entries()].sort()),
    byProvider: Object.fromEntries([...attemptByProvider.entries()].sort()),
  };
  if (attempts === 0) {
    out.push({
      category: "fallback_retry",
      componentKey: frKey,
      source: "provider_usage",
      valueStatus: "actual",
      valueMinor: 0,
      currency,
      fxProvenance: null,
      quantity: frQuantity,
      provenance: {
        ...base,
        note: "no retried or fallback attempt in any receipted route chain; attempts that never served (no receipt) are not included",
      },
      allocationPolicyVersion: null,
      drivers: {},
      asOf,
    });
  } else if (costedAttempts === attempts) {
    out.push({
      category: "fallback_retry",
      componentKey: frKey,
      source: "provider_usage",
      valueStatus: "estimated",
      valueMinor: attemptCost,
      currency,
      fxProvenance: null,
      quantity: frQuantity,
      provenance: { ...base, reason: "rate_card_estimate: per-attempt costCents on the route chain" },
      allocationPolicyVersion: null,
      drivers: {},
      asOf,
    });
  } else {
    const c = unavailable("fallback_retry", frKey, "provider_usage", currency, "attempt_cost_not_in_ledger", asOf, {
      ...base,
      note: "the receipt's cost_cents prices the served attempt only; retried / fallback attempts carry no cost in the route chain",
    });
    c.quantity = frQuantity;
    out.push(c);
  }
  return out;
}

async function execRows<T>(db: any, query: ReturnType<typeof sql>): Promise<T[]> {
  const res = await db.execute(query);
  if (Array.isArray(res)) return res as T[];
  if (res && Array.isArray(res.rows)) return res.rows as T[];
  return [];
}

async function readReceipts(db: any, period: PeriodRow): Promise<{ rows: ReceiptRow[]; status: "read" | "unavailable"; reason?: string }> {
  const { start, end } = monthRange(period.period);
  const tenantFilter = period.subjectKind === "tenant" ? sql` AND tenant_id = ${period.subjectKey}` : sql``;
  // Raw-sql params must be strings for this driver (a Date is refused), so
  // the bounds travel as ISO text cast to the column's timestamp type.
  const startIso = start.toISOString();
  const endIso = end.toISOString();
  try {
    const rows = await execRows<ReceiptRow>(
      db,
      sql`SELECT receipt_id, requested_model, served_model, route, served_pool, cost_cents, prompt_tokens, completion_tokens, cache_hit
          FROM ai_routing_receipts
          WHERE occurred_at >= ${startIso}::timestamp AND occurred_at < ${endIso}::timestamp${tenantFilter}
          ORDER BY occurred_at, receipt_id`,
    );
    return { rows, status: "read" };
  } catch (err) {
    if (isUndefinedTable(err)) return { rows: [], status: "unavailable", reason: "ledger_table_missing:ai_routing_receipts" };
    throw err;
  }
}

export async function computeDenominators(db: any, period: PeriodRow, asOf: string): Promise<Pick<Denominators, "activeLearner" | "completedValidSession">> {
  const declared = period.denominators ?? ({} as Denominators);
  const al: Denominator = {
    definition: declared.activeLearner?.definition ?? ACTIVE_LEARNER_DEFINITION,
    version: declared.activeLearner?.version ?? ACTIVE_LEARNER_VERSION,
    value: null,
    asOf: null,
  };
  const cvs: Denominator = {
    definition: declared.completedValidSession?.definition ?? COMPLETED_VALID_SESSION_DEFINITION,
    version: declared.completedValidSession?.version ?? COMPLETED_VALID_SESSION_VERSION,
    value: null,
    asOf: null,
  };
  if (period.subjectKind === "cohort") {
    al.reason = "cohort_membership_not_declared";
    cvs.reason = "cohort_membership_not_declared";
    return { activeLearner: al, completedValidSession: cvs };
  }
  const { start, end } = monthRange(period.period);
  const conds = [eq(lessonSessions.status, "COMPLETED"), gte(lessonSessions.completedAt, start), lt(lessonSessions.completedAt, end)];
  if (period.subjectKind === "tenant") conds.push(eq(lessonSessions.tenantId, period.subjectKey));
  const [row] = await db
    .select({
      activeLearners: sql<string>`count(distinct ${lessonSessions.learnerId})`,
      completedSessions: sql<string>`count(*)`,
      validSessions: sql<string>`count(*) filter (where ${lessonSessions.sessionData}->'completionObservation'->>'masteryDerived' = 'true')`,
    })
    .from(lessonSessions)
    .where(and(...conds));
  al.value = toNumber(row?.activeLearners);
  al.asOf = asOf;
  cvs.value = toNumber(row?.validSessions);
  cvs.asOf = asOf;
  (cvs as Denominator & { completedSessions?: number }).completedSessions = toNumber(row?.completedSessions);
  return { activeLearner: al, completedValidSession: cvs };
}

export async function loadProviderRecords(db: any, period: string): Promise<ProviderRecordRow[]> {
  const rows = await db
    .select()
    .from(providerBillingRecords)
    .where(eq(providerBillingRecords.period, period))
    .orderBy(desc(providerBillingRecords.importedAt), desc(providerBillingRecords.id));
  return rows as ProviderRecordRow[];
}

/** Latest import per provider wins (digest-addressed re-imports supersede). */
export function latestPerProvider(records: ProviderRecordRow[]): Map<string, ProviderRecordRow> {
  const out = new Map<string, ProviderRecordRow>();
  const sorted = [...records].sort((a, b) => new Date(b.importedAt).getTime() - new Date(a.importedAt).getTime());
  for (const r of sorted) if (!out.has(r.provider)) out.set(r.provider, r);
  return out;
}

function lineAttributed(line: ProviderLine, period: PeriodRow): boolean {
  if (period.subjectKind === "platform") return true;
  if (period.subjectKind === "tenant") return line.tenantRef === period.subjectKey;
  return false;
}

/** storage / other_variable from attributed provider lines (pure; exported for tests). */
export function deriveProviderBillingComponents(
  category: "storage" | "other_variable",
  period: PeriodRow,
  records: ProviderRecordRow[],
  asOf: string,
): ComponentDraft[] {
  const out: ComponentDraft[] = [];
  let any = false;
  for (const [provider, rec] of latestPerProvider(records)) {
    const lines = (rec.lines ?? []).filter((l) => l.category === category && lineAttributed(l, period) && typeof l.amountMinor === "number");
    if (lines.length === 0) continue;
    any = true;
    const native = lines.reduce((s, l) => s + (l.amountMinor as number), 0);
    const recCurrency = normalizeCurrency(rec.currency);
    const fx = resolveDeclaredFx(recCurrency, period.currency, period.denominators, records);
    const needsFx = recCurrency !== normalizeCurrency(period.currency);
    const key = `${category}:provider_billing:${provider}`;
    if (needsFx && !fx) {
      out.push({
        category,
        componentKey: key,
        source: "provider_billing",
        valueStatus: "pending",
        valueMinor: null,
        currency: period.currency,
        fxProvenance: null,
        quantity: { lines: lines.length, nativeMinor: native, nativeCurrency: recCurrency },
        provenance: { reason: "fx_rate_not_declared", exportDigest: rec.exportDigest, provider, lines: lines.length },
        allocationPolicyVersion: null,
        drivers: {},
        asOf,
      });
      continue;
    }
    out.push({
      category,
      componentKey: key,
      source: "provider_billing",
      valueStatus: "actual",
      valueMinor: convertMinor(native, fx),
      currency: period.currency,
      fxProvenance: fx,
      quantity: { lines: lines.length, nativeMinor: native, nativeCurrency: recCurrency },
      provenance: { exportDigest: rec.exportDigest, provider, lines: lines.length },
      allocationPolicyVersion: null,
      drivers: {},
      asOf,
    });
  }
  if (!any) {
    out.push(
      unavailable(category, `${category}:provider_billing:none`, "provider_billing", period.currency, "no_provider_record", asOf, {
        note: `no imported provider record for ${period.period} carries a '${category}' line attributed to the subject`,
      }),
    );
  }
  return out;
}

export function manualPlaceholders(period: PeriodRow, existingManualCategories: Set<string>, asOf: string): ComponentDraft[] {
  const out: ComponentDraft[] = [];
  for (const category of MANUAL_CATEGORIES) {
    if (existingManualCategories.has(category)) continue;
    out.push(
      unavailable(category, `${category}:manual_record:required`, "manual_record", period.currency, "manual_record_required", asOf, {
        note: "only a finance-declared manual record values this category; none recorded for the period",
      }),
    );
  }
  return out;
}

export interface CollectResult {
  components: ComponentDraft[];
  denominators: Denominators;
  sources: Record<string, { status: "read" | "unavailable"; rows?: number; reason?: string }>;
  providerRecords: ProviderRecordRow[];
}

/**
 * Collect every ledger-derived component for the period. Manual categories
 * get an `unavailable` placeholder unless a manual record already exists
 * (`existingManualCategories`); shared infrastructure is left to
 * `allocate.ts` (the caller runs it after this).
 */
export async function collectUsageComponents(
  db: any,
  period: PeriodRow,
  opts: { existingManualCategories?: Set<string>; now?: Date } = {},
): Promise<CollectResult> {
  const asOf = isoNow(opts.now);
  const currency = normalizeCurrency(period.currency);
  const components: ComponentDraft[] = [];
  const sources: CollectResult["sources"] = {};

  if (period.subjectKind === "cohort") {
    sources.ai_routing_receipts = { status: "unavailable", reason: "cohort_membership_not_declared" };
    for (const category of ["inference", "fallback_retry", "speech", "vision"] as const) {
      components.push(
        unavailable(category, `${category}:provider_usage:ai_routing_receipts`, "provider_usage", currency, "cohort_membership_not_declared", asOf, {
          note: "no cohort → tenant membership table exists; cohort usage cannot be attributed",
        }),
      );
    }
  } else {
    const receipts = await readReceipts(db, period);
    if (receipts.status === "unavailable") {
      sources.ai_routing_receipts = { status: "unavailable", reason: receipts.reason };
      for (const category of ["inference", "fallback_retry", "speech", "vision"] as const) {
        components.push(
          unavailable(category, `${category}:provider_usage:ai_routing_receipts`, "provider_usage", currency, receipts.reason ?? "ledger_unavailable", asOf),
        );
      }
    } else {
      sources.ai_routing_receipts = { status: "read", rows: receipts.rows.length };
      components.push(...deriveUsageComponents(receipts.rows, currency, asOf, { table: "ai_routing_receipts", rows: receipts.rows.length }));
    }
  }

  const providerRecords = await loadProviderRecords(db, period.period);
  sources.provider_billing_records = { status: "read", rows: providerRecords.length };
  components.push(...deriveProviderBillingComponents("storage", period, providerRecords, asOf));
  components.push(...deriveProviderBillingComponents("other_variable", period, providerRecords, asOf));
  components.push(...manualPlaceholders(period, opts.existingManualCategories ?? new Set(), asOf));

  const computed = await computeDenominators(db, period, asOf);
  sources.lesson_sessions = { status: "read" };
  const denominators: Denominators = { ...(period.denominators ?? {}), ...computed };

  return { components, denominators, sources, providerRecords };
}
