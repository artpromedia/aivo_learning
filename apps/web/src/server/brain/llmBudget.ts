/**
 * Per-tenant LLM budget caps (PRD gap C — AI/LLM cost guardrail).
 *
 * An in-process daily-spend ledger keyed by `tenantId` + UTC day. Each paid generation adds its USD
 * cost (the central receipt's `cost_cents`); once a tenant crosses its daily hard cap, `checkBudget`
 * throws `BudgetExceeded` so the gateway fails fast BEFORE issuing the next governed ai-svc call
 * rather than spending more money on a runaway tenant. The ledger rolls over at the UTC day boundary.
 *
 * This is a per-replica counter, not a fleet-wide distributed budget — it's the local fast-fail
 * floor. The AUTHORITY is the central per-tenant cap in ai-svc (budget_caps.py, fleet ledger): its
 * 429 `quota-exhausted` refusal is surfaced by brain/llm.ts as the SAME `BudgetExceeded` class via
 * `BudgetExceeded.fromCentralRefusal`, and is never retried.
 *
 * Configuration (env):
 *   AI_DAILY_TENANT_CAP_USD     Default daily hard cap in USD. Defaults to 50. Validated: a non-finite
 *                               or negative value is rejected and the default is used (a 0/NaN cap
 *                               would either block everything or never trip).
 *   AI_TENANT_CAP_OVERRIDES     JSON object of per-tenant overrides, e.g.
 *                               '{"acme":200,"trial":5}' or '{"acme":{"capUsd":200}}'. Non-numeric
 *                               or non-finite override values are ignored with a warning.
 *
 * Best-effort by design at the call sites: the gateway records spend in a try/catch so a ledger error
 * never breaks generation. `checkBudget`, however, is intended to throw — it's the one place a budget
 * decision is allowed to surface.
 */

const DEFAULT_CAP_USD = 50;

/** Thrown by `checkBudget` when a tenant has already crossed its daily cap. */
export class BudgetExceeded extends Error {
  readonly tenantId: string;
  readonly spentUsd: number;
  readonly capUsd: number;
  constructor(tenantId: string, spentUsd: number, capUsd: number) {
    super(
      `Tenant ${tenantId} exceeded its daily LLM budget (spent $${spentUsd.toFixed(2)} of $${capUsd.toFixed(2)} cap).`,
    );
    this.name = "BudgetExceeded";
    this.tenantId = tenantId;
    this.spentUsd = spentUsd;
    this.capUsd = capUsd;
  }

  /** The central (ai-svc) refusal, surfaced as the same class the local ledger throws. Cents → USD. */
  static fromCentralRefusal(tenantId: string, spendCents: number, capCents: number): BudgetExceeded {
    const err = new BudgetExceeded(tenantId, Math.max(0, spendCents) / 100, Math.max(0, capCents) / 100);
    err.central = true;
    return err;
  }

  /** true when the refusal came from the central ai-svc ledger rather than this replica's floor. */
  central = false;
}

interface DayRecord {
  day: string; // YYYY-MM-DD UTC
  usd: number;
}

/** UTC date bucket key (YYYY-MM-DD) for the rolling daily ledger. */
function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Validate an env-supplied cap: must be a finite, non-negative number, else `null` (use default). */
function validCap(raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

/**
 * Parse AI_TENANT_CAP_OVERRIDES. Accepts either a flat `{tenant: number}` map or a nested
 * `{tenant: {capUsd: number}}` map (donor ai-svc shape). Invalid JSON / non-object / non-finite
 * entries are skipped (with a warning) rather than throwing — a malformed env var must not crash boot.
 */
function parseOverrides(raw: string | undefined): Record<string, number> {
  if (!raw || !raw.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.warn("[brain/llmBudget] AI_TENANT_CAP_OVERRIDES is not valid JSON; ignoring");
    return {};
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    console.warn("[brain/llmBudget] AI_TENANT_CAP_OVERRIDES must be a JSON object; ignoring");
    return {};
  }
  const out: Record<string, number> = {};
  for (const [tenant, value] of Object.entries(parsed as Record<string, unknown>)) {
    const cap = validCap(typeof value === "object" && value !== null ? (value as { capUsd?: unknown }).capUsd : value);
    if (cap === null) {
      console.warn(`[brain/llmBudget] ignoring non-numeric cap override for tenant ${tenant}`);
      continue;
    }
    out[tenant] = cap;
  }
  return out;
}

/** In-process daily-spend ledger. One instance per process via the module-level singleton. */
export class BudgetLedger {
  private readonly records = new Map<string, DayRecord>();
  private readonly defaultCapUsd: number;
  private readonly overrides: Record<string, number>;

  constructor(defaultCapUsd = DEFAULT_CAP_USD, overrides: Record<string, number> = {}) {
    const validated = validCap(defaultCapUsd);
    this.defaultCapUsd = validated === null ? DEFAULT_CAP_USD : validated;
    this.overrides = overrides;
  }

  /** The effective daily cap (USD) for a tenant: per-tenant override, else the default. */
  capFor(tenantId: string): number {
    const ov = this.overrides[tenantId];
    return ov === undefined ? this.defaultCapUsd : ov;
  }

  /** Get-or-create today's record, resetting if the stored record is from a previous UTC day. */
  private record(tenantId: string): DayRecord {
    const today = todayUtc();
    const rec = this.records.get(tenantId);
    if (!rec || rec.day !== today) {
      const fresh: DayRecord = { day: today, usd: 0 };
      this.records.set(tenantId, fresh);
      return fresh;
    }
    return rec;
  }

  /** USD spent so far today for a tenant. */
  spentToday(tenantId: string): number {
    return Math.round(this.record(tenantId).usd * 1e6) / 1e6;
  }

  /** Add a completed generation's cost to today's spend. Negative/non-finite amounts are ignored. */
  addSpend(tenantId: string, usd: number): void {
    if (!tenantId || !Number.isFinite(usd) || usd <= 0) return;
    const rec = this.record(tenantId);
    rec.usd += usd;
  }

  /**
   * Throw `BudgetExceeded` if the tenant has already met or crossed its cap today. Call BEFORE a paid
   * generation to fail fast. A blank tenantId is a no-op (internal/system calls carry their own risk).
   */
  checkBudget(tenantId: string): void {
    if (!tenantId) return;
    const cap = this.capFor(tenantId);
    const spent = this.record(tenantId).usd;
    if (spent >= cap) throw new BudgetExceeded(tenantId, spent, cap);
  }
}

/** Build a ledger from the current environment. Exposed for tests that vary env. */
export function ledgerFromEnv(): BudgetLedger {
  const cap = validCap(process.env.AI_DAILY_TENANT_CAP_USD);
  if (process.env.AI_DAILY_TENANT_CAP_USD !== undefined && cap === null) {
    console.warn(`[brain/llmBudget] AI_DAILY_TENANT_CAP_USD is invalid; using default $${DEFAULT_CAP_USD}`);
  }
  return new BudgetLedger(cap ?? DEFAULT_CAP_USD, parseOverrides(process.env.AI_TENANT_CAP_OVERRIDES));
}

let singleton: BudgetLedger | null = null;

/** Process-wide ledger accessor. */
export function getLedger(): BudgetLedger {
  if (!singleton) singleton = ledgerFromEnv();
  return singleton;
}

/** Convenience: throw `BudgetExceeded` if `tenantId` has crossed its cap today (uses the singleton). */
export function checkBudget(tenantId: string): void {
  getLedger().checkBudget(tenantId);
}

/** Convenience: record `usd` of spend for `tenantId` today (uses the singleton). */
export function addSpend(tenantId: string, usd: number): void {
  getLedger().addSpend(tenantId, usd);
}

/** USD spent today by `tenantId` (uses the singleton). */
export function spentToday(tenantId: string): number {
  return getLedger().spentToday(tenantId);
}

/** Test-only: rebuild the singleton from the current env (clears the ledger between cases). */
export function _resetLedgerForTests(): void {
  singleton = null;
}
