/**
 * F6 — full service cost per active learner and customer cohort.
 * `/api/billing/admin/service-cost` (contract: docs/product-success/
 * feature-contracts.md § F6, `product-success/v1`).
 *
 * Authorization: a platform JWT whose ROLE is FINANCE or PLATFORM_ADMIN and
 * whose effective permissions carry `billing:read` (GET) / `billing:manage`
 * (POST). SALES holds billing:read in the registry but is refused here by
 * role — finance money detail is not a sales surface; SUPPORT / SALES /
 * DISTRICT_ADMIN never pass. Tenant-scoped tokens are refused before any
 * row is read.
 *
 * Truth rules (see packages/db/src/schema/service-cost.ts): a missing value
 * is `unavailable` with a null amount, never zero; estimates stay labelled;
 * a foreign currency without a declared rate is `pending`; a period with a
 * pending / unavailable component or an unmatched reconciliation cannot
 * close (`409 PERIOD_INCOMPLETE`); every mutation takes `expectedVersion`
 * (`409 STALE_VERSION`). Nothing here reads or returns a learner.
 *
 * `GET /alerts` is derived from ai-svc's `ai_tenant_budget_ledger` and is
 * read-only: budget caps and routing policy stay where they are enforced;
 * this surface never removes access support or substitutes a model.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, sql } from "drizzle-orm";
import { providerBillingRecords, serviceCostAllocationPolicies, serviceCostPeriods } from "@aivo/db";
import { Permission, Role, hasEffectivePermission, isPlatformRole, verifyJWT } from "@aivo/security";
import { createLogger } from "@aivo/observability";
import { emitBillingAudit } from "../lib/audit.js";
import { collectUsageComponents, loadProviderRecords } from "../lib/service-cost/collect.js";
import { allocateSharedInfrastructure } from "../lib/service-cost/allocate.js";
import { collectRevenue } from "../lib/service-cost/revenue.js";
import { asReconcileComponent, reconcileComponents } from "../lib/service-cost/reconcile.js";
import { buildReadModel, closeBlockers } from "../lib/service-cost/read-model.js";
import {
  bumpPeriod,
  componentView,
  insertReconciliation,
  loadComponents,
  loadLatestReconciliation,
  loadPeriod,
  loadRevenue,
  periodView,
  replaceRevenue,
  revenueView,
  upsertComponents,
} from "../lib/service-cost/store.js";
import {
  ACTIVE_LEARNER_DEFINITION,
  ACTIVE_LEARNER_VERSION,
  ALLOCATION_BASES,
  CATEGORIES,
  COMPLETED_VALID_SESSION_DEFINITION,
  COMPLETED_VALID_SESSION_VERSION,
  CONTRACT,
  MANUAL_CATEGORIES,
  PERIOD_RE,
  SERVICE,
  VALUE_STATUSES,
  isUndefinedTable,
  isoNow,
  monthRange,
  normalizeCurrency,
  toNumber,
  type ComponentDraft,
  type Denominators,
  type PeriodRow,
} from "../lib/service-cost/types.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

const log = createLogger("billing-svc:service-cost");
const PREFIX = "/api/billing/admin/service-cost";
const ALLOWED_ROLES = new Set<string>([Role.FINANCE, Role.PLATFORM_ADMIN]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SOURCE = { service: SERVICE, contract: CONTRACT } as const;

interface Actor {
  sub: string;
  role: string;
  permissions?: string[];
}

function fail(reply: FastifyReply, status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
  return reply.code(status).send({ error: { code, message, retryable: status === 503, ...extra } });
}

class StaleVersion extends Error {
  constructor() {
    super("stale version");
  }
}

/** FINANCE / PLATFORM_ADMIN with the permission, or a refusal already sent. */
async function requireFinance(req: FastifyRequest, reply: FastifyReply, permission: Permission): Promise<Actor | null> {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    fail(reply, 401, "UNAUTHENTICATED", "bearer token required");
    return null;
  }
  let payload: Actor;
  try {
    payload = (await verifyJWT(auth.slice("Bearer ".length).trim(), { audience: BEARER_AUDIENCE })) as Actor;
  } catch {
    fail(reply, 401, "UNAUTHENTICATED", "invalid token");
    return null;
  }
  if (!isPlatformRole(payload.role) || !ALLOWED_ROLES.has(payload.role)) {
    fail(reply, 403, "FORBIDDEN", "service-cost detail is restricted to FINANCE and PLATFORM_ADMIN", { requiredPermission: permission });
    return null;
  }
  if (!hasEffectivePermission(payload.role, payload.permissions ?? null, permission)) {
    fail(reply, 403, "FORBIDDEN", `missing ${permission}`, { requiredPermission: permission });
    return null;
  }
  return payload;
}

function expectedVersionOf(body: unknown): number | null {
  const v = (body as { expectedVersion?: unknown } | null)?.expectedVersion;
  return typeof v === "number" && Number.isInteger(v) && v >= 1 ? v : null;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** JSON with object keys sorted recursively (jsonb does not keep key order). */
function canonicalJson(v: unknown): string {
  const sort = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(sort);
    if (isPlainObject(x)) return Object.fromEntries(Object.keys(x).sort().map((k) => [k, sort(x[k])]));
    return x;
  };
  return JSON.stringify(sort(v));
}

async function loadMutable(db: any, req: FastifyRequest<{ Params: { id: string }; Body: unknown }>, reply: FastifyReply): Promise<{ period: PeriodRow; expectedVersion: number } | null> {
  const id = req.params.id;
  if (!UUID_RE.test(id)) {
    fail(reply, 404, "NOT_FOUND", "period not found");
    return null;
  }
  const expectedVersion = expectedVersionOf(req.body);
  if (expectedVersion === null) {
    fail(reply, 400, "VALIDATION", "expectedVersion (integer ≥ 1) is required", { fields: ["expectedVersion"] });
    return null;
  }
  const period = await loadPeriod(db, id);
  if (!period) {
    fail(reply, 404, "NOT_FOUND", "period not found");
    return null;
  }
  if (period.version !== expectedVersion) {
    fail(reply, 409, "STALE_VERSION", `period is at version ${period.version}`, { currentVersion: period.version });
    return null;
  }
  return { period, expectedVersion };
}

function defaultDenominators(declared: unknown): Denominators {
  const d = isPlainObject(declared) ? declared : {};
  const al = isPlainObject(d.activeLearner) ? d.activeLearner : {};
  const cvs = isPlainObject(d.completedValidSession) ? d.completedValidSession : {};
  const out: Denominators = {
    ...d,
    activeLearner: {
      definition: typeof al.definition === "string" && al.definition.trim() ? al.definition : ACTIVE_LEARNER_DEFINITION,
      version: typeof al.version === "string" && al.version.trim() ? al.version : ACTIVE_LEARNER_VERSION,
      value: null,
      asOf: null,
    },
    completedValidSession: {
      definition: typeof cvs.definition === "string" && cvs.definition.trim() ? cvs.definition : COMPLETED_VALID_SESSION_DEFINITION,
      version: typeof cvs.version === "string" && cvs.version.trim() ? cvs.version : COMPLETED_VALID_SESSION_VERSION,
      value: null,
      asOf: null,
    },
  };
  return out;
}

async function readModelFor(db: any, period: PeriodRow, asOf: string) {
  const [components, revenue] = await Promise.all([loadComponents(db, period.id), loadRevenue(db, period.id)]);
  return buildReadModel({
    components,
    revenue,
    denominators: period.denominators,
    currency: period.currency,
    asOf,
    period: { id: period.id, period: period.period, subjectKind: period.subjectKind, subjectKey: period.subjectKey, status: period.status, version: period.version },
  });
}

export function registerServiceCostRoutes(app: FastifyInstance, db: any): void {
  const guardDb = (reply: FastifyReply) => {
    if (!db) {
      fail(reply, 503, "UNAVAILABLE", "billing-svc: database is not provisioned");
      return false;
    }
    return true;
  };

  // ── allocation policies ───────────────────────────────────────────────
  app.post<{ Body: any }>(`${PREFIX}/allocation-policies`, async (req, reply) => {
    const actor = await requireFinance(req, reply, Permission.BillingManage);
    if (!actor || !guardDb(reply)) return;
    const b = isPlainObject(req.body) ? req.body : {};
    const fields: string[] = [];
    if (typeof b.policyKey !== "string" || !b.policyKey.trim()) fields.push("policyKey");
    if (typeof b.version !== "number" || !Number.isInteger(b.version) || b.version < 1) fields.push("version");
    const rule = isPlainObject(b.rule) ? b.rule : null;
    if (!rule || !(ALLOCATION_BASES as readonly string[]).includes(String(rule.basis))) fields.push("rule.basis");
    if (rule && rule.basis === "declared_share") {
      const shares = isPlainObject(rule.shares) ? rule.shares : null;
      if (!shares || Object.values(shares).some((v) => typeof v !== "number" || v < 0 || v > 10_000)) fields.push("rule.shares");
    }
    const categories = Array.isArray(b.categories) ? b.categories : null;
    if (!categories || categories.some((c) => !(CATEGORIES as readonly string[]).includes(String(c)))) fields.push("categories");
    const effectiveFrom = typeof b.effectiveFrom === "string" ? new Date(b.effectiveFrom) : null;
    if (!effectiveFrom || Number.isNaN(effectiveFrom.getTime())) fields.push("effectiveFrom");
    let effectiveUntil: Date | null = null;
    if (b.effectiveUntil !== undefined && b.effectiveUntil !== null) {
      effectiveUntil = typeof b.effectiveUntil === "string" ? new Date(b.effectiveUntil) : null;
      if (!effectiveUntil || Number.isNaN(effectiveUntil.getTime())) fields.push("effectiveUntil");
    }
    if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid allocation policy", { fields });

    const [existing] = await db
      .select()
      .from(serviceCostAllocationPolicies)
      .where(and(eq(serviceCostAllocationPolicies.policyKey, b.policyKey as string), eq(serviceCostAllocationPolicies.version, b.version as number)));
    if (existing) {
      // jsonb re-orders object keys, so compare canonical forms.
      const same = canonicalJson(existing.rule) === canonicalJson(rule) && canonicalJson(existing.categories) === canonicalJson(categories);
      if (!same) return fail(reply, 409, "POLICY_VERSION_EXISTS", "this policyKey/version is already declared with a different rule; declare a new version");
      return reply.code(200).send({ policy: existing, replayed: true, source: SOURCE });
    }
    const [policy] = await db
      .insert(serviceCostAllocationPolicies)
      .values({
        policyKey: b.policyKey,
        version: b.version,
        rule,
        categories,
        declaredBy: actor.sub,
        effectiveFrom,
        effectiveUntil,
      })
      .returning();
    void emitBillingAudit(db, log, {
      eventType: "billing.service_cost.policy_declared",
      userId: actor.sub,
      resourceId: policy.id,
      details: { policyKey: policy.policyKey, version: policy.version, basis: rule!.basis },
    });
    return reply.code(201).send({ policy, replayed: false, source: SOURCE });
  });

  // ── provider records (digest-addressed) ───────────────────────────────
  app.post<{ Body: any }>(`${PREFIX}/provider-records`, async (req, reply) => {
    const actor = await requireFinance(req, reply, Permission.BillingManage);
    if (!actor || !guardDb(reply)) return;
    const b = isPlainObject(req.body) ? req.body : {};
    const fields: string[] = [];
    if (typeof b.provider !== "string" || !b.provider.trim() || b.provider.length > 40) fields.push("provider");
    if (typeof b.period !== "string" || !PERIOD_RE.test(b.period)) fields.push("period");
    if (typeof b.currency !== "string" || !/^[A-Za-z]{3}$/.test(b.currency)) fields.push("currency");
    if (typeof b.totalMinor !== "number" || !Number.isInteger(b.totalMinor)) fields.push("totalMinor");
    if (!Array.isArray(b.lines) || b.lines.some((l) => !isPlainObject(l))) fields.push("lines");
    if (typeof b.exportDigest !== "string" || !/^[A-Za-z0-9:_-]{8,80}$/.test(b.exportDigest)) fields.push("exportDigest");
    if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid provider record", { fields });
    const provider = (b.provider as string).trim().toLowerCase();
    const currency = normalizeCurrency(b.currency as string);
    const [existing] = await db
      .select()
      .from(providerBillingRecords)
      .where(and(eq(providerBillingRecords.provider, provider), eq(providerBillingRecords.period, b.period as string), eq(providerBillingRecords.exportDigest, b.exportDigest as string)));
    if (existing) return reply.code(200).send({ record: existing, replayed: true, source: SOURCE });
    const [record] = await db
      .insert(providerBillingRecords)
      .values({ provider, period: b.period, exportDigest: b.exportDigest, currency, totalMinor: b.totalMinor, lines: b.lines, importedBy: actor.sub })
      .returning();
    void emitBillingAudit(db, log, {
      eventType: "billing.service_cost.provider_record_imported",
      userId: actor.sub,
      resourceId: record.id,
      details: { provider, period: b.period, exportDigest: b.exportDigest, totalMinor: b.totalMinor, lines: (b.lines as unknown[]).length },
    });
    return reply.code(201).send({ record, replayed: false, source: SOURCE });
  });

  // ── periods ───────────────────────────────────────────────────────────
  app.post<{ Body: any }>(`${PREFIX}/periods`, async (req, reply) => {
    const actor = await requireFinance(req, reply, Permission.BillingManage);
    if (!actor || !guardDb(reply)) return;
    const b = isPlainObject(req.body) ? req.body : {};
    const fields: string[] = [];
    if (typeof b.period !== "string" || !PERIOD_RE.test(b.period)) fields.push("period");
    const subjectKind = b.subjectKind;
    if (subjectKind !== "tenant" && subjectKind !== "cohort" && subjectKind !== "platform") fields.push("subjectKind");
    let subjectKey = typeof b.subjectKey === "string" ? b.subjectKey.trim() : "";
    if (subjectKind === "platform") subjectKey = "platform";
    else if (subjectKind === "tenant" && !UUID_RE.test(subjectKey)) fields.push("subjectKey");
    else if (subjectKind === "cohort" && !subjectKey) fields.push("subjectKey");
    if (b.currency !== undefined && (typeof b.currency !== "string" || !/^[A-Za-z]{3}$/.test(b.currency))) fields.push("currency");
    if (b.allocationPolicyId !== undefined && b.allocationPolicyId !== null && (typeof b.allocationPolicyId !== "string" || !UUID_RE.test(b.allocationPolicyId))) fields.push("allocationPolicyId");
    if (b.denominators !== undefined && !isPlainObject(b.denominators)) fields.push("denominators");
    if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid period", { fields });
    if (b.allocationPolicyId) {
      const [policy] = await db.select({ id: serviceCostAllocationPolicies.id }).from(serviceCostAllocationPolicies).where(eq(serviceCostAllocationPolicies.id, b.allocationPolicyId as string));
      if (!policy) return fail(reply, 400, "VALIDATION", "allocationPolicyId does not name a declared policy", { fields: ["allocationPolicyId"] });
    }
    const [existing] = await db
      .select()
      .from(serviceCostPeriods)
      .where(and(eq(serviceCostPeriods.period, b.period as string), eq(serviceCostPeriods.subjectKind, subjectKind as string), eq(serviceCostPeriods.subjectKey, subjectKey)));
    if (existing) return reply.code(200).send({ period: periodView(existing), replayed: true, source: SOURCE });
    const [created] = await db
      .insert(serviceCostPeriods)
      .values({
        period: b.period,
        subjectKind,
        subjectKey,
        currency: normalizeCurrency(b.currency as string | undefined),
        denominators: defaultDenominators(b.denominators),
        allocationPolicyId: (b.allocationPolicyId as string | undefined) ?? null,
      })
      .returning();
    void emitBillingAudit(db, log, {
      eventType: "billing.service_cost.period_created",
      userId: actor.sub,
      tenantId: subjectKind === "tenant" ? subjectKey : null,
      resourceId: created.id,
      details: { period: b.period, subjectKind, subjectKey },
    });
    return reply.code(201).send({ period: periodView(created), replayed: false, source: SOURCE });
  });

  app.get<{ Querystring: { period?: string; subjectKind?: string; subjectKey?: string } }>(`${PREFIX}/periods`, async (req, reply) => {
    const actor = await requireFinance(req, reply, Permission.BillingRead);
    if (!actor || !guardDb(reply)) return;
    const conds = [];
    if (req.query.period) {
      if (!PERIOD_RE.test(req.query.period)) return fail(reply, 400, "VALIDATION", "period must be YYYY-MM", { fields: ["period"] });
      conds.push(eq(serviceCostPeriods.period, req.query.period));
    }
    if (req.query.subjectKind) conds.push(eq(serviceCostPeriods.subjectKind, req.query.subjectKind));
    if (req.query.subjectKey) conds.push(eq(serviceCostPeriods.subjectKey, req.query.subjectKey));
    const rows = await db
      .select()
      .from(serviceCostPeriods)
      .where(conds.length > 0 ? and(...conds) : undefined)
      .orderBy(desc(serviceCostPeriods.period), serviceCostPeriods.subjectKind, serviceCostPeriods.subjectKey)
      .limit(200);
    return reply.send({ periods: rows.map(periodView), asOf: isoNow(), source: SOURCE });
  });

  app.get<{ Params: { id: string } }>(`${PREFIX}/periods/:id`, async (req, reply) => {
    const actor = await requireFinance(req, reply, Permission.BillingRead);
    if (!actor || !guardDb(reply)) return;
    if (!UUID_RE.test(req.params.id)) return fail(reply, 404, "NOT_FOUND", "period not found");
    const period = await loadPeriod(db, req.params.id);
    if (!period) return fail(reply, 404, "NOT_FOUND", "period not found");
    const [components, revenue, reconciliation] = await Promise.all([loadComponents(db, period.id), loadRevenue(db, period.id), loadLatestReconciliation(db, period.id)]);
    return reply.send({
      period: periodView(period),
      components: components.map(componentView),
      revenue: revenue.map(revenueView),
      reconciliation: reconciliation ? { runNo: reconciliation.runNo, status: reconciliation.status, lines: reconciliation.lines, toleranceBps: reconciliation.toleranceBps, sources: reconciliation.sources } : null,
      asOf: isoNow(),
      source: SOURCE,
    });
  });

  // ── collect ───────────────────────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: any }>(`${PREFIX}/periods/:id/collect`, async (req, reply) => {
    const actor = await requireFinance(req, reply, Permission.BillingManage);
    if (!actor || !guardDb(reply)) return;
    const loaded = await loadMutable(db, req, reply);
    if (!loaded) return;
    const { period, expectedVersion } = loaded;
    if (period.status === "closed") return fail(reply, 409, "ILLEGAL_TRANSITION", "a closed period cannot be re-collected");
    const now = new Date();
    try {
      const result = await db.transaction(async (tx: any) => {
        const existing = await loadComponents(tx, period.id);
        const manualCategories = new Set(existing.filter((c) => c.source === "manual_record" && !c.componentKey.endsWith(":manual_record:required")).map((c) => c.category));
        const collected = await collectUsageComponents(tx, period, { existingManualCategories: manualCategories, now });
        const shared = await allocateSharedInfrastructure(tx, period, collected.providerRecords, { now, selfDenominators: collected.denominators });
        const drafts: ComponentDraft[] = [...collected.components, shared];
        const dropKeys = [...manualCategories].map((c) => `${c}:manual_record:required`);
        await upsertComponents(tx, period.id, drafts, { replaceSources: ["provider_usage", "provider_billing", "allocation", "derived"], dropKeys });
        const status = period.status === "reconciled" ? "open" : period.status;
        const bumped = await bumpPeriod(tx, period.id, expectedVersion, { denominators: collected.denominators, status });
        if (!bumped) throw new StaleVersion();
        const components = await loadComponents(tx, period.id);
        const revenue = await loadRevenue(tx, period.id);
        const readModel = buildReadModel({ components, revenue, denominators: bumped.denominators, currency: bumped.currency, asOf: now.toISOString() });
        const final = await tx
          .update(serviceCostPeriods)
          .set({ readModel, readModelAsOf: now })
          .where(eq(serviceCostPeriods.id, period.id))
          .returning();
        return { period: final[0] ?? bumped, components, sources: collected.sources };
      });
      return reply.send({ period: periodView(result.period), components: result.components.map(componentView), sources: result.sources, asOf: now.toISOString(), source: SOURCE });
    } catch (err) {
      if (err instanceof StaleVersion) return fail(reply, 409, "STALE_VERSION", "period changed concurrently");
      throw err;
    }
  });

  // ── manual components ─────────────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: any }>(`${PREFIX}/periods/:id/components`, async (req, reply) => {
    const actor = await requireFinance(req, reply, Permission.BillingManage);
    if (!actor || !guardDb(reply)) return;
    const loaded = await loadMutable(db, req, reply);
    if (!loaded) return;
    const { period, expectedVersion } = loaded;
    if (period.status === "closed") return fail(reply, 409, "ILLEGAL_TRANSITION", "a closed period cannot take new components");
    const list = (req.body as { components?: unknown })?.components;
    if (!Array.isArray(list) || list.length === 0) return fail(reply, 400, "VALIDATION", "components[] is required", { fields: ["components"] });
    const fields: string[] = [];
    const drafts: ComponentDraft[] = [];
    const asOf = isoNow();
    list.forEach((raw, i) => {
      const c = isPlainObject(raw) ? raw : {};
      const p = `components[${i}]`;
      const category = String(c.category ?? "");
      if (!(CATEGORIES as readonly string[]).includes(category)) fields.push(`${p}.category`);
      if (typeof c.componentKey !== "string" || !c.componentKey.trim() || c.componentKey.endsWith(":manual_record:required")) fields.push(`${p}.componentKey`);
      const source = c.source === undefined ? "manual_record" : String(c.source);
      if (!["manual_record", "provider_billing", "derived"].includes(source)) fields.push(`${p}.source`);
      const valueStatus = String(c.valueStatus ?? "");
      if (!(VALUE_STATUSES as readonly string[]).includes(valueStatus)) fields.push(`${p}.valueStatus`);
      if (valueStatus === "allocated") fields.push(`${p}.valueStatus`); // allocation is the policy's job, not a manual declaration
      const unknownValue = valueStatus === "pending" || valueStatus === "unavailable";
      let valueMinor: number | null = null;
      if (unknownValue) {
        if (c.valueMinor !== undefined && c.valueMinor !== null) fields.push(`${p}.valueMinor`);
      } else if (typeof c.valueMinor !== "number" || !Number.isInteger(c.valueMinor)) fields.push(`${p}.valueMinor`);
      else valueMinor = c.valueMinor;
      const currency = typeof c.currency === "string" && /^[A-Za-z]{3}$/.test(c.currency) ? normalizeCurrency(c.currency) : null;
      if (!currency) fields.push(`${p}.currency`);
      let fx: ComponentDraft["fxProvenance"] = null;
      if (currency && currency !== normalizeCurrency(period.currency) && !unknownValue) {
        const f = isPlainObject(c.fxProvenance) ? c.fxProvenance : null;
        if (!f || typeof f.rate !== "number" || f.rate <= 0 || typeof f.source !== "string") fields.push(`${p}.fxProvenance`);
        else {
          fx = { rate: f.rate, from: currency, to: normalizeCurrency(period.currency), source: f.source, asOf: typeof f.asOf === "string" ? f.asOf : asOf };
          valueMinor = Math.round((valueMinor as number) * f.rate);
        }
      }
      if (!isPlainObject(c.provenance)) fields.push(`${p}.provenance`);
      if (unknownValue && typeof (c.provenance as any)?.reason !== "string") fields.push(`${p}.provenance.reason`);
      if (c.allocationPolicyVersion !== undefined && c.allocationPolicyVersion !== null && !Number.isInteger(c.allocationPolicyVersion)) fields.push(`${p}.allocationPolicyVersion`);
      drafts.push({
        category: category as ComponentDraft["category"],
        componentKey: String(c.componentKey ?? ""),
        source: source as ComponentDraft["source"],
        valueStatus: valueStatus as ComponentDraft["valueStatus"],
        valueMinor,
        currency: normalizeCurrency(period.currency),
        fxProvenance: fx,
        quantity: isPlainObject(c.quantity) ? c.quantity : {},
        provenance: { ...(isPlainObject(c.provenance) ? c.provenance : {}), recordedBy: actor.sub, nativeCurrency: currency ?? undefined },
        allocationPolicyVersion: (c.allocationPolicyVersion as number | null | undefined) ?? null,
        drivers: {},
        asOf,
      });
    });
    if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid components", { fields });
    try {
      const result = await db.transaction(async (tx: any) => {
        const categories = new Set(drafts.filter((d) => d.source === "manual_record" && (MANUAL_CATEGORIES as readonly string[]).includes(d.category)).map((d) => d.category));
        const dropKeys = [...categories].map((c) => `${c}:manual_record:required`);
        const r = await upsertComponents(tx, period.id, drafts, { dropKeys });
        const status = period.status === "reconciled" ? "open" : period.status;
        const bumped = await bumpPeriod(tx, period.id, expectedVersion, { status });
        if (!bumped) throw new StaleVersion();
        return { ...r, period: bumped };
      });
      void emitBillingAudit(db, log, {
        eventType: "billing.service_cost.components_recorded",
        userId: actor.sub,
        tenantId: period.subjectKind === "tenant" ? period.subjectKey : null,
        resourceId: period.id,
        details: { recorded: result.recorded, replaced: result.replaced, keys: drafts.map((d) => d.componentKey) },
      });
      return reply.send({ recorded: result.recorded, replaced: result.replaced, period: periodView(result.period), source: SOURCE });
    } catch (err) {
      if (err instanceof StaleVersion) return fail(reply, 409, "STALE_VERSION", "period changed concurrently");
      throw err;
    }
  });

  // ── revenue ───────────────────────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: any }>(`${PREFIX}/periods/:id/revenue`, async (req, reply) => {
    const actor = await requireFinance(req, reply, Permission.BillingManage);
    if (!actor || !guardDb(reply)) return;
    const loaded = await loadMutable(db, req, reply);
    if (!loaded) return;
    const { period, expectedVersion } = loaded;
    if (period.status === "closed") return fail(reply, 409, "ILLEGAL_TRANSITION", "a closed period cannot re-join revenue");
    const now = new Date();
    try {
      const result = await db.transaction(async (tx: any) => {
        const records = await loadProviderRecords(tx, period.period);
        const { revenue, sources } = await collectRevenue(tx, period, records, { now });
        await replaceRevenue(tx, period.id, revenue);
        const bumped = await bumpPeriod(tx, period.id, expectedVersion, {});
        if (!bumped) throw new StaleVersion();
        const stored = await loadRevenue(tx, period.id);
        return { period: bumped, revenue: stored, sources };
      });
      return reply.send({ period: periodView(result.period), revenue: result.revenue.map(revenueView), sources: result.sources, asOf: now.toISOString(), source: SOURCE });
    } catch (err) {
      if (err instanceof StaleVersion) return fail(reply, 409, "STALE_VERSION", "period changed concurrently");
      throw err;
    }
  });

  // ── reconcile ─────────────────────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: any }>(`${PREFIX}/periods/:id/reconcile`, async (req, reply) => {
    const actor = await requireFinance(req, reply, Permission.BillingManage);
    if (!actor || !guardDb(reply)) return;
    const loaded = await loadMutable(db, req, reply);
    if (!loaded) return;
    const { period, expectedVersion } = loaded;
    if (period.status === "closed") return fail(reply, 409, "ILLEGAL_TRANSITION", "a closed period cannot be re-reconciled");
    const tol = (req.body as { toleranceBps?: unknown })?.toleranceBps;
    if (tol !== undefined && (typeof tol !== "number" || !Number.isInteger(tol) || tol < 0 || tol > 10_000)) {
      return fail(reply, 400, "VALIDATION", "toleranceBps must be an integer 0..10000", { fields: ["toleranceBps"] });
    }
    try {
      const result = await db.transaction(async (tx: any) => {
        const components = await loadComponents(tx, period.id);
        const records = await loadProviderRecords(tx, period.period);
        const recon = reconcileComponents(period, components.map(asReconcileComponent), records, (tol as number | undefined) ?? 100);
        const { runNo } = await insertReconciliation(tx, period.id, recon, actor.sub, null);
        const bumped = await bumpPeriod(tx, period.id, expectedVersion, { status: recon.status === "matched" ? "reconciled" : "open" });
        if (!bumped) throw new StaleVersion();
        return { recon, runNo, period: bumped };
      });
      return reply.send({
        reconciliation: { runNo: result.runNo, status: result.recon.status, lines: result.recon.lines, toleranceBps: result.recon.toleranceBps, sources: result.recon.sources, pendingComponents: result.recon.pendingComponents },
        period: periodView(result.period),
        asOf: isoNow(),
        source: SOURCE,
      });
    } catch (err) {
      if (err instanceof StaleVersion) return fail(reply, 409, "STALE_VERSION", "period changed concurrently");
      throw err;
    }
  });

  // ── read model ────────────────────────────────────────────────────────
  app.get<{ Params: { id: string } }>(`${PREFIX}/periods/:id/read-model`, async (req, reply) => {
    const actor = await requireFinance(req, reply, Permission.BillingRead);
    if (!actor || !guardDb(reply)) return;
    if (!UUID_RE.test(req.params.id)) return fail(reply, 404, "NOT_FOUND", "period not found");
    const period = await loadPeriod(db, req.params.id);
    if (!period) return fail(reply, 404, "NOT_FOUND", "period not found");
    const model = await readModelFor(db, period, isoNow());
    return reply.send(model);
  });

  // ── close ─────────────────────────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: any }>(`${PREFIX}/periods/:id/close`, async (req, reply) => {
    const actor = await requireFinance(req, reply, Permission.BillingManage);
    if (!actor || !guardDb(reply)) return;
    const loaded = await loadMutable(db, req, reply);
    if (!loaded) return;
    const { period, expectedVersion } = loaded;
    if (period.status === "closed") return fail(reply, 409, "ILLEGAL_TRANSITION", "period is already closed");
    const [components, reconciliation] = await Promise.all([loadComponents(db, period.id), loadLatestReconciliation(db, period.id)]);
    const blockers = closeBlockers(components, reconciliation);
    if (blockers.length > 0) return fail(reply, 409, "PERIOD_INCOMPLETE", "period cannot close", { fields: blockers });
    const now = new Date();
    const model = await readModelFor(db, period, now.toISOString());
    const bumped = await bumpPeriod(db, period.id, expectedVersion, { status: "closed", closedBy: actor.sub, closedAt: now, readModel: model, readModelAsOf: now });
    if (!bumped) return fail(reply, 409, "STALE_VERSION", "period changed concurrently");
    void emitBillingAudit(db, log, {
      eventType: "billing.service_cost.period_closed",
      userId: actor.sub,
      tenantId: period.subjectKind === "tenant" ? period.subjectKey : null,
      resourceId: period.id,
      details: { period: period.period, subjectKind: period.subjectKind, reconciliationRunNo: reconciliation?.runNo ?? null },
    });
    return reply.send({ period: periodView(bumped), source: SOURCE });
  });

  // ── alerts (read-only; derived from ai-svc's budget ledger) ───────────
  app.get<{ Querystring: { period?: string; tenantId?: string } }>(`${PREFIX}/alerts`, async (req, reply) => {
    const actor = await requireFinance(req, reply, Permission.BillingRead);
    if (!actor || !guardDb(reply)) return;
    const period = req.query.period;
    if (!period || !PERIOD_RE.test(period)) return fail(reply, 400, "VALIDATION", "period=YYYY-MM is required", { fields: ["period"] });
    const tenantId = req.query.tenantId;
    if (tenantId !== undefined && !UUID_RE.test(tenantId)) return fail(reply, 400, "VALIDATION", "tenantId must be a uuid", { fields: ["tenantId"] });
    const { start, end } = monthRange(period);
    const startDay = start.toISOString().slice(0, 10);
    const endDay = end.toISOString().slice(0, 10);
    const tenantFilter = tenantId ? sql` AND tenant_id = ${tenantId}` : sql``;
    let rows: any[] = [];
    let ledger: { status: "read" | "unavailable"; reason?: string } = { status: "read" };
    try {
      const res = await db.execute(
        sql`SELECT tenant_id,
                   count(*) FILTER (WHERE warned) AS warned_days,
                   count(*) FILTER (WHERE blocked_count > 0) AS blocked_days,
                   coalesce(sum(blocked_count), 0) AS blocked_count,
                   coalesce(sum(spend_cents), 0) AS spend_cents,
                   coalesce(sum(completion_count), 0) AS completion_count,
                   min(day) FILTER (WHERE warned OR blocked_count > 0) AS first_day,
                   max(day) FILTER (WHERE warned OR blocked_count > 0) AS last_day
            FROM ai_tenant_budget_ledger
            WHERE day >= ${startDay}::date AND day < ${endDay}::date${tenantFilter}
            GROUP BY tenant_id
            HAVING bool_or(warned) OR coalesce(sum(blocked_count), 0) > 0
            ORDER BY tenant_id`,
      );
      rows = Array.isArray(res) ? res : (res?.rows ?? []);
    } catch (err) {
      if (!isUndefinedTable(err)) throw err;
      ledger = { status: "unavailable", reason: "ledger_table_missing:ai_tenant_budget_ledger" };
    }
    const alerts = rows.map((r) => {
      const blockedCount = toNumber(r.blocked_count);
      return {
        tenantId: String(r.tenant_id),
        period,
        kind: blockedCount > 0 ? "budget_blocked" : "budget_warned",
        warnedDays: toNumber(r.warned_days),
        blockedDays: toNumber(r.blocked_days),
        blockedCount,
        spendCents: toNumber(r.spend_cents),
        completionCount: toNumber(r.completion_count),
        firstDay: r.first_day ? String(r.first_day).slice(0, 10) : null,
        lastDay: r.last_day ? String(r.last_day).slice(0, 10) : null,
        source: "ai_tenant_budget_ledger",
      };
    });
    return reply.send({
      alerts,
      period,
      ledger,
      controls: "read-only: budget caps and routing policy are enforced by ai-svc; this surface never removes access support or substitutes a model",
      asOf: isoNow(),
      source: SOURCE,
    });
  });
}
