/**
 * F3 — content sufficiency forecast (product-success/f3@1).
 *
 * Routes under /api/admin-svc/platform/content-sufficiency (platform
 * namespace: `requirePlatformActor` runs first, then the capability gate):
 *
 *   POST  /scopes                              content.manage
 *   PATCH /scopes/:id                          content.manage  (expectedVersion)
 *   GET   /scopes · GET /scopes/:id            curriculum.read | content.manage
 *   POST  /scopes/:id/forecasts                content.manage
 *   GET   /scopes/:id/forecasts[/:forecastId]  curriculum.read | content.manage
 *   GET   /tasks?scopeId=&reviewState=         curriculum.read | content.manage
 *   POST  /tasks/:id/review                    content.manage
 *
 * Every mutation goes through `runAdminOperation` (state change + hash-
 * chained audit + receipt in ONE transaction). Success bodies carry
 * `source: { service, contract }` and `asOf`; errors use the programme
 * envelope `{ error: { code, message, retryable, fields? } }`.
 *
 * Learner-level data never appears: the tables and every response hold
 * aggregates only (counts, cells, sources — never a learner id).
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import {
  CONTENT_KINDS,
  REPLENISHMENT_TASK_STATES,
  contentReplenishmentTasks,
  contentSufficiencyForecasts,
  contentSufficiencyScopes,
  runAdminOperation,
  tenants,
  type Database,
} from "@aivo/db";
import { requireAnyCapability, requireCapability, type PlatformActor } from "../lib/auth.js";
import { ADMIN_SVC_SOURCE, operationActors } from "../lib/operations.js";
import {
  CONFIDENCE_LEVELS,
  F3_SOURCE,
  computeForecast,
  type ContentKind,
  type ForecastResult,
  type ScenarioInput,
  type ScopeInput,
  type TargetSkill,
} from "../lib/content-sufficiency/engine.js";
import { buildInventorySnapshot, type BuildInventoryOptions } from "../lib/content-sufficiency/inventory.js";
import {
  REVIEWABLE_STATES,
  TaskReviewConflict,
  pendingReplenishments,
  reconcileReplenishmentTasks,
  reviewTask,
  taskView,
  type ReplenishmentTaskState,
} from "../lib/content-sufficiency/tasks.js";
import {
  getContentSufficiencyForecastSchema,
  getContentSufficiencyForecastsSchema,
  getContentSufficiencyScopeSchema,
  getContentSufficiencyScopesSchema,
  getContentSufficiencyTasksSchema,
  patchContentSufficiencyScopeSchema,
  postContentSufficiencyForecastSchema,
  postContentSufficiencyScopeSchema,
  postContentSufficiencyTaskReviewSchema,
} from "./schemas.js";
import { requirePlatformCapabilityPolicy } from "../lib/owner-route-policy.js";

const PREFIX = "/api/admin-svc/platform/content-sufficiency";

/** Learner response modes (closed list mirrored from @aivo/content-pack `ResponseMode`) + wildcard. */
export const SCOPE_RESPONSE_MODES = [
  "any",
  "verbal",
  "single_word",
  "text",
  "selection",
  "pointing",
  "aac_symbol",
  "eye_gaze",
  "gesture",
  "manipulation",
  "drawing",
] as const;

const SCOPE_STATUSES = ["draft", "active", "archived"] as const;
type ScopeStatus = (typeof SCOPE_STATUSES)[number];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LANGUAGE_RE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const SKILL_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

type ScopeRow = typeof contentSufficiencyScopes.$inferSelect;
type ForecastRow = typeof contentSufficiencyForecasts.$inferSelect;

interface FieldIssue {
  field: string;
  message: string;
}

/* ───────────────────────────── envelopes ────────────────────────────── */

function fail(
  reply: FastifyReply,
  status: number,
  code: string,
  message: string,
  extra: { retryable?: boolean; fields?: FieldIssue[] } = {},
) {
  return reply.code(status).send({
    error: {
      code,
      message,
      retryable: extra.retryable ?? false,
      ...(extra.fields && extra.fields.length > 0 ? { fields: extra.fields } : {}),
    },
  });
}

function ok(body: Record<string, unknown>, asOf: Date = new Date()) {
  return { ...body, source: F3_SOURCE, asOf: asOf.toISOString() };
}

const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);

function scopeView(row: ScopeRow) {
  return {
    id: row.id,
    scopeKey: row.scopeKey,
    tenantId: row.tenantId,
    name: row.name,
    targetSkills: row.targetSkills,
    prerequisiteBand: row.prerequisiteBand,
    language: row.language,
    responseModes: row.responseModes,
    requiredAccommodations: row.requiredAccommodations,
    scenario: row.scenario,
    status: row.status,
    version: row.version,
    createdBy: row.createdBy,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function forecastView(row: ForecastRow) {
  return {
    id: row.id,
    scopeId: row.scopeId,
    scopeVersion: row.scopeVersion,
    runNo: row.runNo,
    asOf: iso(row.asOf),
    coverage: row.coverage,
    inventorySources: row.inventorySources,
    cells: row.cells,
    firstShortage: row.firstShortage,
    assumptions: row.assumptions,
    unknowns: row.unknowns,
    confidence: row.confidence,
    risks: row.risks,
    digest: row.digest,
    computedBy: row.computedBy,
    engineVersion: row.engineVersion,
    createdAt: iso(row.createdAt),
  };
}

/* ───────────────────────────── validation ───────────────────────────── */

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isNonEmptyString = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isFiniteNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function validateTargetSkills(v: unknown, fields: FieldIssue[]): TargetSkill[] {
  if (!Array.isArray(v) || v.length === 0) {
    fields.push({ field: "targetSkills", message: "at least one { skillId, subject, gradeBand } is required" });
    return [];
  }
  const out: TargetSkill[] = [];
  v.forEach((t, i) => {
    if (!isRecord(t) || !isNonEmptyString(t.skillId) || !SKILL_RE.test(t.skillId)) {
      fields.push({ field: `targetSkills[${i}].skillId`, message: "skillId is required" });
      return;
    }
    if (!isNonEmptyString(t.subject)) fields.push({ field: `targetSkills[${i}].subject`, message: "subject is required" });
    if (!isNonEmptyString(t.gradeBand)) fields.push({ field: `targetSkills[${i}].gradeBand`, message: "gradeBand is required" });
    out.push({ skillId: t.skillId, subject: String(t.subject ?? ""), gradeBand: String(t.gradeBand ?? "") });
  });
  return out;
}

function validateStringList(v: unknown, field: string, fields: FieldIssue[], allowed?: readonly string[]): string[] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) {
    fields.push({ field, message: "must be an array of strings" });
    return [];
  }
  const list = [...new Set((v as string[]).map((s) => s.trim()).filter(Boolean))];
  if (allowed) {
    for (const s of list) {
      if (!allowed.includes(s)) fields.push({ field, message: `"${s}" is not one of ${allowed.join(", ")}` });
    }
  }
  return list;
}

function validateScenario(v: unknown, fields: FieldIssue[]): ScenarioInput | null {
  if (!isRecord(v)) {
    fields.push({ field: "scenario", message: "scenario object is required" });
    return null;
  }
  const n = (key: string, opts: { min: number; max?: number; integer?: boolean }) => {
    const val = v[key];
    if (!isFiniteNumber(val) || val < opts.min || (opts.max !== undefined && val > opts.max) || (opts.integer && !Number.isInteger(val))) {
      fields.push({
        field: `scenario.${key}`,
        message: `must be ${opts.integer ? "an integer" : "a number"} ≥ ${opts.min}${opts.max !== undefined ? ` and ≤ ${opts.max}` : ""}`,
      });
      return 0;
    }
    return val;
  };
  const learners = n("learners", { min: 0, integer: true });
  const sessionsPerWeek = n("sessionsPerWeek", { min: 0 });
  const maxExposuresPerItem = n("maxExposuresPerItem", { min: 1, integer: true });
  const spacedRepetitionShare = n("spacedRepetitionShare", { min: 0, max: 1 });
  const ips = v.itemsPerSession;
  const itemsPerSession = {} as Record<ContentKind, number>;
  if (!isRecord(ips)) {
    fields.push({ field: "scenario.itemsPerSession", message: "itemsPerSession { teaching, practice, independent_check, delayed_transfer_probe } is required" });
  } else {
    for (const kind of CONTENT_KINDS) {
      const val = ips[kind];
      if (!isFiniteNumber(val) || val < 0) {
        fields.push({ field: `scenario.itemsPerSession.${kind}`, message: "must be a number ≥ 0" });
        itemsPerSession[kind] = 0;
      } else itemsPerSession[kind] = val;
    }
  }
  let note: string | undefined;
  if (v.note !== undefined) {
    if (typeof v.note !== "string" || v.note.length > 2000) fields.push({ field: "scenario.note", message: "must be a string ≤ 2000 chars" });
    else note = v.note;
  }
  let confidence: ScenarioInput["confidence"];
  if (v.confidence !== undefined) {
    if (!CONFIDENCE_LEVELS.includes(v.confidence as never)) {
      fields.push({ field: "scenario.confidence", message: `must be one of ${CONFIDENCE_LEVELS.join(", ")}` });
    } else confidence = v.confidence as ScenarioInput["confidence"];
  }
  return {
    learners,
    sessionsPerWeek,
    itemsPerSession,
    maxExposuresPerItem,
    spacedRepetitionShare,
    ...(note !== undefined ? { note } : {}),
    ...(confidence !== undefined ? { confidence } : {}),
  };
}

interface ScopeFields {
  name?: string;
  tenantId?: string | null;
  targetSkills?: TargetSkill[];
  prerequisiteBand?: string | null;
  language?: string;
  responseModes?: string[];
  requiredAccommodations?: string[];
  scenario?: ScenarioInput;
  status?: ScopeStatus;
}

/** Validate the scope fields present in `body`; `all` requires the create set. */
function validateScopeFields(body: Record<string, unknown>, all: boolean): { fields: FieldIssue[]; values: ScopeFields } {
  const fields: FieldIssue[] = [];
  const values: ScopeFields = {};
  const has = (k: string) => all || body[k] !== undefined;

  if (has("name")) {
    if (!isNonEmptyString(body.name) || body.name.length > 200) fields.push({ field: "name", message: "name (1–200 chars) is required" });
    else values.name = body.name.trim();
  }
  if (body.tenantId !== undefined) {
    if (body.tenantId === null) values.tenantId = null;
    else if (typeof body.tenantId !== "string" || !UUID_RE.test(body.tenantId)) fields.push({ field: "tenantId", message: "must be a UUID or null" });
    else values.tenantId = body.tenantId;
  }
  if (has("targetSkills")) values.targetSkills = validateTargetSkills(body.targetSkills, fields);
  if (body.prerequisiteBand !== undefined) {
    if (body.prerequisiteBand === null) values.prerequisiteBand = null;
    else if (!isNonEmptyString(body.prerequisiteBand) || body.prerequisiteBand.length > 40) fields.push({ field: "prerequisiteBand", message: "must be a short string or null" });
    else values.prerequisiteBand = body.prerequisiteBand.trim();
  }
  if (has("language")) {
    if (!isNonEmptyString(body.language) || !LANGUAGE_RE.test(body.language.trim()) || body.language.length > 20) {
      fields.push({ field: "language", message: "must be a BCP-47 language tag" });
    } else values.language = body.language.trim();
  }
  if (has("responseModes")) values.responseModes = validateStringList(body.responseModes, "responseModes", fields, SCOPE_RESPONSE_MODES);
  if (has("requiredAccommodations")) values.requiredAccommodations = validateStringList(body.requiredAccommodations, "requiredAccommodations", fields);
  if (has("scenario")) {
    const s = validateScenario(body.scenario, fields);
    if (s) values.scenario = s;
  }
  if (body.status !== undefined) {
    if (!SCOPE_STATUSES.includes(body.status as ScopeStatus)) fields.push({ field: "status", message: `must be one of ${SCOPE_STATUSES.join(", ")}` });
    else values.status = body.status as ScopeStatus;
  }
  return { fields, values };
}

function scopeInputOf(row: ScopeRow, prerequisiteSkillIds: string[]): ScopeInput {
  return {
    scopeKey: row.scopeKey,
    name: row.name,
    targetSkills: (row.targetSkills as TargetSkill[]) ?? [],
    prerequisiteBand: row.prerequisiteBand,
    prerequisiteSkillIds,
    language: row.language,
    responseModes: (row.responseModes as string[]) ?? [],
    requiredAccommodations: (row.requiredAccommodations as string[]) ?? [],
    scenario: row.scenario as ScenarioInput,
  };
}

/* ─────────────────────────────── routes ─────────────────────────────── */

export interface ContentSufficiencyRouteDeps {
  /** Inventory reader overrides (tests). */
  inventory?: BuildInventoryOptions;
  now?: () => Date;
}

export function registerContentSufficiencyRoutes(
  app: FastifyInstance,
  db: Database,
  deps: ContentSufficiencyRouteDeps = {},
): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = db as any;
  const now = deps.now ?? (() => new Date());

  // A refusal names the first entry, so the curriculum capability stays first.
  const READ = ["curriculum.read", "content.read", "content.manage"] as const;

  async function loadScope(id: string): Promise<ScopeRow | null> {
    if (!UUID_RE.test(id)) return null;
    const [row] = await db.select().from(contentSufficiencyScopes).where(eq(contentSufficiencyScopes.id, id)).limit(1);
    return row ?? null;
  }

  async function tenantExists(tenantId: string): Promise<boolean> {
    const [row] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    return !!row;
  }

  /** runAdminOperation needs a tenant for the audit/receipt rows; platform scopes have none. */
  const operationTenant = (tenantId: string | null | undefined) => (tenantId ?? null) as unknown as string;

  // ── POST /scopes ──────────────────────────────────────────────────────
  app.post<{ Body: Record<string, unknown> }>(
    `${PREFIX}/scopes`,
    { schema: postContentSufficiencyScopeSchema, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "content.manage");
      if (!actor) return;
      const body = isRecord(req.body) ? req.body : {};
      const { fields, values } = validateScopeFields(body, true);
      if (!isNonEmptyString(body.scopeKey) || body.scopeKey.length > 200) {
        fields.push({ field: "scopeKey", message: "scopeKey (1–200 chars) is required" });
      }
      if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid scope", { fields });
      const scopeKey = (body.scopeKey as string).trim();

      // Caller-key replay: the original row comes back with replayed: true.
      const [existing] = await db
        .select()
        .from(contentSufficiencyScopes)
        .where(eq(contentSufficiencyScopes.scopeKey, scopeKey))
        .limit(1);
      if (existing) return reply.code(200).send(ok({ scope: scopeView(existing), replayed: true }, now()));

      if (values.tenantId && !(await tenantExists(values.tenantId))) {
        return fail(reply, 400, "VALIDATION", "unknown tenant", { fields: [{ field: "tenantId", message: "tenant does not exist" }] });
      }

      const requestedAt = now();
      const out = await runAdminOperation(dbAny, {
        ...operationActors(actorClaims(actor)),
        tenantId: operationTenant(values.tenantId),
        capability: "content.sufficiency.scope.create",
        resourceType: "content_sufficiency_scope",
        resourceIdOf: (r: ScopeRow) => r.id,
        resourceNameOf: (r: ScopeRow) => r.name,
        sourceService: ADMIN_SVC_SOURCE,
        requestedAt,
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
        mutate: async (tx) => {
          const [row]: ScopeRow[] = await (tx as typeof dbAny)
            .insert(contentSufficiencyScopes)
            .values({
              scopeKey,
              tenantId: values.tenantId ?? null,
              name: values.name!,
              targetSkills: values.targetSkills ?? [],
              prerequisiteBand: values.prerequisiteBand ?? null,
              language: values.language!,
              responseModes: values.responseModes ?? [],
              requiredAccommodations: values.requiredAccommodations ?? [],
              scenario: values.scenario!,
              status: values.status ?? "active",
              version: 1,
              createdBy: actor.sub,
              createdAt: requestedAt,
              updatedAt: requestedAt,
            })
            .returning();
          return row;
        },
        audit: {
          action: "content_sufficiency_scope_created",
          details: { scopeKey, targetSkills: (values.targetSkills ?? []).length, language: values.language },
        },
        receipt: (r) => ({ actionLabel: "Create content sufficiency scope", resourceName: r.name }),
      });
      if (out.replayed) return reply.code(out.status).send(out.body);
      return reply.code(201).send(ok({ scope: scopeView(out.result), replayed: false, operation: out.operation }, requestedAt));
    },
  );

  // ── GET /scopes ───────────────────────────────────────────────────────
  app.get<{ Querystring: { tenantId?: string; status?: string } }>(
    `${PREFIX}/scopes`,
    { schema: getContentSufficiencyScopesSchema, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireAnyCapability(req, reply, READ);
      if (!actor) return;
      const conds = [];
      if (req.query.tenantId && UUID_RE.test(req.query.tenantId)) conds.push(eq(contentSufficiencyScopes.tenantId, req.query.tenantId));
      if (req.query.status && SCOPE_STATUSES.includes(req.query.status as ScopeStatus)) conds.push(eq(contentSufficiencyScopes.status, req.query.status));
      const rows = await db
        .select()
        .from(contentSufficiencyScopes)
        .where(conds.length > 0 ? and(...conds) : undefined)
        .orderBy(desc(contentSufficiencyScopes.createdAt))
        .limit(200);
      return reply.send(ok({ scopes: rows.map(scopeView) }, now()));
    },
  );

  // ── GET /scopes/:id ───────────────────────────────────────────────────
  app.get<{ Params: { id: string } }>(
    `${PREFIX}/scopes/:id`,
    { schema: getContentSufficiencyScopeSchema, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireAnyCapability(req, reply, READ);
      if (!actor) return;
      const scope = await loadScope(req.params.id);
      if (!scope) return fail(reply, 404, "SCOPE_NOT_FOUND", "scope not found");
      return reply.send(ok({ scope: scopeView(scope) }, now()));
    },
  );

  // ── PATCH /scopes/:id ─────────────────────────────────────────────────
  app.patch<{ Params: { id: string }; Body: Record<string, unknown> }>(
    `${PREFIX}/scopes/:id`,
    { schema: patchContentSufficiencyScopeSchema, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "content.manage");
      if (!actor) return;
      const scope = await loadScope(req.params.id);
      if (!scope) return fail(reply, 404, "SCOPE_NOT_FOUND", "scope not found");
      const body = isRecord(req.body) ? req.body : {};
      const { fields, values } = validateScopeFields(body, false);
      if (!Number.isInteger(body.expectedVersion)) fields.push({ field: "expectedVersion", message: "expectedVersion (integer) is required" });
      if (body.scopeKey !== undefined) fields.push({ field: "scopeKey", message: "scopeKey is immutable" });
      if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid patch", { fields });
      const expectedVersion = body.expectedVersion as number;
      if (scope.version !== expectedVersion) {
        return fail(reply, 409, "STALE_VERSION", `expected version ${expectedVersion}, scope is at ${scope.version}`);
      }
      if (values.tenantId && values.tenantId !== scope.tenantId && !(await tenantExists(values.tenantId))) {
        return fail(reply, 400, "VALIDATION", "unknown tenant", { fields: [{ field: "tenantId", message: "tenant does not exist" }] });
      }
      const patch: Partial<typeof contentSufficiencyScopes.$inferInsert> = {};
      if (values.name !== undefined) patch.name = values.name;
      if (values.tenantId !== undefined) patch.tenantId = values.tenantId;
      if (values.targetSkills !== undefined) patch.targetSkills = values.targetSkills;
      if (values.prerequisiteBand !== undefined) patch.prerequisiteBand = values.prerequisiteBand;
      if (values.language !== undefined) patch.language = values.language;
      if (values.responseModes !== undefined) patch.responseModes = values.responseModes;
      if (values.requiredAccommodations !== undefined) patch.requiredAccommodations = values.requiredAccommodations;
      if (values.scenario !== undefined) patch.scenario = values.scenario;
      if (values.status !== undefined) patch.status = values.status;
      if (Object.keys(patch).length === 0) return fail(reply, 400, "VALIDATION", "no fields to update");

      const requestedAt = now();
      let stale = false;
      const out = await runAdminOperation(dbAny, {
        ...operationActors(actorClaims(actor)),
        tenantId: operationTenant(scope.tenantId),
        capability: "content.sufficiency.scope.update",
        resourceType: "content_sufficiency_scope",
        resourceId: scope.id,
        resourceNameOf: (r: ScopeRow | null) => r?.name ?? scope.name,
        sourceService: ADMIN_SVC_SOURCE,
        requestedAt,
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
        mutate: async (tx) => {
          const [row]: ScopeRow[] = await (tx as typeof dbAny)
            .update(contentSufficiencyScopes)
            .set({ ...patch, version: scope.version + 1, updatedAt: requestedAt })
            .where(and(eq(contentSufficiencyScopes.id, scope.id), eq(contentSufficiencyScopes.version, expectedVersion)))
            .returning();
          if (!row) {
            stale = true;
            throw new Error("STALE_VERSION");
          }
          return row;
        },
        audit: {
          action: "content_sufficiency_scope_updated",
          details: { scopeKey: scope.scopeKey, fromVersion: expectedVersion, fields: Object.keys(patch) },
        },
        receipt: () => ({ actionLabel: "Update content sufficiency scope", resourceName: scope.name }),
      }).catch((err: unknown) => {
        if (stale) return null;
        throw err;
      });
      if (!out) return fail(reply, 409, "STALE_VERSION", "scope changed concurrently");
      if (out.replayed) return reply.code(out.status).send(out.body);
      return reply.send(ok({ scope: scopeView(out.result as ScopeRow), operation: out.operation }, requestedAt));
    },
  );

  // ── POST /scopes/:id/forecasts ────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: { scopeVersion?: number } }>(
    `${PREFIX}/scopes/:id/forecasts`,
    { schema: postContentSufficiencyForecastSchema, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "content.manage");
      if (!actor) return;
      const scope = await loadScope(req.params.id);
      if (!scope) return fail(reply, 404, "SCOPE_NOT_FOUND", "scope not found");
      if (scope.status === "archived") return fail(reply, 409, "SCOPE_ARCHIVED", "an archived scope cannot be forecast; reactivate it first");
      const body = isRecord(req.body) ? req.body : {};
      if (body.scopeVersion !== undefined) {
        if (!Number.isInteger(body.scopeVersion)) {
          return fail(reply, 400, "VALIDATION", "invalid scopeVersion", { fields: [{ field: "scopeVersion", message: "must be an integer" }] });
        }
        if (body.scopeVersion !== scope.version) {
          return fail(reply, 409, "STALE_VERSION", `expected scope version ${body.scopeVersion}, scope is at ${scope.version}`);
        }
      }

      const asOf = now();
      // Read-only inventory + pending replenishments (outside the write tx).
      const inventory = await buildInventorySnapshot(dbAny, { targetSkills: scope.targetSkills as TargetSkill[], prerequisiteBand: scope.prerequisiteBand }, { ...deps.inventory, now: asOf });
      const pending = await pendingReplenishments(dbAny, scope.id);
      const computed = computeForecast({
        scope: scopeInputOf(scope, inventory.prerequisiteSkillIds),
        snapshot: { sources: inventory.sources, items: inventory.items },
        pendingReplenishments: pending,
      });
      const forecast: ForecastResult = {
        ...computed,
        assumptions: [...computed.assumptions, ...inventory.assumptions],
        unknowns: [...computed.unknowns, ...inventory.unknowns],
      };

      const out = await runAdminOperation(dbAny, {
        ...operationActors(actorClaims(actor)),
        tenantId: operationTenant(scope.tenantId),
        capability: "content.sufficiency.forecast.run",
        resourceType: "content_sufficiency_forecast",
        resourceIdOf: (r: { row: ForecastRow }) => r.row.id,
        resourceNameOf: () => `${scope.scopeKey} v${scope.version}`,
        sourceService: ADMIN_SVC_SOURCE,
        requestedAt: asOf,
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
        mutate: async (tx) => {
          const t = tx as typeof dbAny;
          const [last]: ForecastRow[] = await t
            .select()
            .from(contentSufficiencyForecasts)
            .where(and(eq(contentSufficiencyForecasts.scopeId, scope.id), eq(contentSufficiencyForecasts.scopeVersion, scope.version)))
            .orderBy(desc(contentSufficiencyForecasts.runNo))
            .limit(1);
          const runNo = (last?.runNo ?? 0) + 1;
          const [row]: ForecastRow[] = await t
            .insert(contentSufficiencyForecasts)
            .values({
              scopeId: scope.id,
              scopeVersion: scope.version,
              runNo,
              asOf,
              coverage: forecast.coverage,
              inventorySources: forecast.inventorySources,
              cells: forecast.cells,
              firstShortage: forecast.firstShortage,
              assumptions: forecast.assumptions,
              unknowns: forecast.unknowns,
              confidence: forecast.confidence,
              risks: forecast.risks,
              digest: forecast.digest,
              computedBy: actor.sub,
              engineVersion: forecast.engineVersion,
              createdAt: asOf,
            })
            .returning();
          const tasks = await reconcileReplenishmentTasks(t, { scopeId: scope.id, forecastId: row.id, cells: forecast.cells });
          return { row, tasks };
        },
        audit: (r) => ({
          action: "content_sufficiency_forecast_run",
          details: {
            scopeKey: scope.scopeKey,
            scopeVersion: scope.version,
            runNo: r.row.runNo,
            coverage: forecast.coverage,
            digest: forecast.digest,
            firstShortage: forecast.firstShortage,
            tasksOpened: r.tasks.opened,
            tasksConfirmed: r.tasks.confirmed,
          },
        }),
        receipt: (r) => ({
          actionLabel: "Run content sufficiency forecast",
          resourceName: `${scope.scopeKey} run ${r.row.runNo}`,
          warnings: forecast.coverage === "partial" ? ["coverage: partial — an inventory source was unavailable"] : [],
        }),
      });
      if (out.replayed) return reply.code(out.status).send(out.body);
      return reply.code(201).send(
        ok(
          {
            forecast: forecastView(out.result.row),
            tasks: { opened: out.result.tasks.opened, confirmed: out.result.tasks.confirmed },
            operation: out.operation,
          },
          asOf,
        ),
      );
    },
  );

  // ── GET /scopes/:id/forecasts ─────────────────────────────────────────
  app.get<{ Params: { id: string } }>(
    `${PREFIX}/scopes/:id/forecasts`,
    { schema: getContentSufficiencyForecastsSchema, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireAnyCapability(req, reply, READ);
      if (!actor) return;
      const scope = await loadScope(req.params.id);
      if (!scope) return fail(reply, 404, "SCOPE_NOT_FOUND", "scope not found");
      const rows = await db
        .select()
        .from(contentSufficiencyForecasts)
        .where(eq(contentSufficiencyForecasts.scopeId, scope.id))
        .orderBy(desc(contentSufficiencyForecasts.scopeVersion), desc(contentSufficiencyForecasts.runNo))
        .limit(100);
      return reply.send(ok({ scope: scopeView(scope), forecasts: rows.map(forecastView) }, now()));
    },
  );

  // ── GET /scopes/:id/forecasts/:forecastId ─────────────────────────────
  app.get<{ Params: { id: string; forecastId: string } }>(
    `${PREFIX}/scopes/:id/forecasts/:forecastId`,
    { schema: getContentSufficiencyForecastSchema, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireAnyCapability(req, reply, READ);
      if (!actor) return;
      const scope = await loadScope(req.params.id);
      if (!scope) return fail(reply, 404, "SCOPE_NOT_FOUND", "scope not found");
      if (!UUID_RE.test(req.params.forecastId)) return fail(reply, 404, "FORECAST_NOT_FOUND", "forecast not found");
      const [row] = await db
        .select()
        .from(contentSufficiencyForecasts)
        .where(and(eq(contentSufficiencyForecasts.id, req.params.forecastId), eq(contentSufficiencyForecasts.scopeId, scope.id)))
        .limit(1);
      if (!row) return fail(reply, 404, "FORECAST_NOT_FOUND", "forecast not found");
      return reply.send(ok({ forecast: forecastView(row) }, now()));
    },
  );

  // ── GET /tasks ────────────────────────────────────────────────────────
  app.get<{ Querystring: { scopeId?: string; reviewState?: string } }>(
    `${PREFIX}/tasks`,
    { schema: getContentSufficiencyTasksSchema, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireAnyCapability(req, reply, READ);
      if (!actor) return;
      const fields: FieldIssue[] = [];
      const conds = [];
      if (req.query.scopeId !== undefined) {
        if (!UUID_RE.test(req.query.scopeId)) fields.push({ field: "scopeId", message: "must be a UUID" });
        else conds.push(eq(contentReplenishmentTasks.scopeId, req.query.scopeId));
      }
      if (req.query.reviewState !== undefined) {
        if (!REPLENISHMENT_TASK_STATES.includes(req.query.reviewState as ReplenishmentTaskState)) {
          fields.push({ field: "reviewState", message: `must be one of ${REPLENISHMENT_TASK_STATES.join(", ")}` });
        } else conds.push(eq(contentReplenishmentTasks.reviewState, req.query.reviewState));
      }
      if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid query", { fields });
      const rows = await db
        .select()
        .from(contentReplenishmentTasks)
        .where(conds.length > 0 ? and(...conds) : undefined)
        .orderBy(desc(contentReplenishmentTasks.createdAt))
        .limit(500);
      return reply.send(ok({ tasks: rows.map(taskView) }, now()));
    },
  );

  // ── POST /tasks/:id/review ────────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: Record<string, unknown> }>(
    `${PREFIX}/tasks/:id/review`,
    { schema: postContentSufficiencyTaskReviewSchema, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const actor = await requireCapability(req, reply, "content.manage");
      if (!actor) return;
      if (!UUID_RE.test(req.params.id)) return fail(reply, 404, "TASK_NOT_FOUND", "task not found");
      const [task] = await db.select().from(contentReplenishmentTasks).where(eq(contentReplenishmentTasks.id, req.params.id)).limit(1);
      if (!task) return fail(reply, 404, "TASK_NOT_FOUND", "task not found");
      const scope = await loadScope(task.scopeId);

      const body = isRecord(req.body) ? req.body : {};
      const fields: FieldIssue[] = [];
      const reviewState = body.reviewState as ReplenishmentTaskState;
      if (!REVIEWABLE_STATES.includes(reviewState)) fields.push({ field: "reviewState", message: `must be one of ${REVIEWABLE_STATES.join(", ")}` });
      if (!isNonEmptyString(body.note) || body.note.length > 4000) fields.push({ field: "note", message: "note (1–4000 chars) is required" });
      let ownerId: string | null | undefined;
      if (body.ownerId !== undefined) {
        if (body.ownerId === null) ownerId = null;
        else if (!isNonEmptyString(body.ownerId) || body.ownerId.length > 128) fields.push({ field: "ownerId", message: "must be a string ≤ 128 chars or null" });
        else ownerId = body.ownerId.trim();
      }
      let approvedSupply: number | null | undefined;
      if (body.approvedSupply !== undefined) {
        if (body.approvedSupply === null) approvedSupply = null;
        else if (!Number.isInteger(body.approvedSupply) || (body.approvedSupply as number) < 0) fields.push({ field: "approvedSupply", message: "must be a non-negative integer" });
        else approvedSupply = body.approvedSupply as number;
      }
      let expectedConfidence: number | null | undefined;
      if (body.expectedConfidence !== undefined) {
        if (body.expectedConfidence === null) expectedConfidence = null;
        else if (!isFiniteNumber(body.expectedConfidence) || body.expectedConfidence < 0 || body.expectedConfidence > 1) fields.push({ field: "expectedConfidence", message: "must be a number in [0, 1]" });
        else expectedConfidence = body.expectedConfidence;
      }
      let alternative: Record<string, unknown> | null | undefined;
      if (body.alternative !== undefined) {
        if (body.alternative === null) alternative = null;
        else if (!isRecord(body.alternative) || !isNonEmptyString(body.alternative.kind) || !isNonEmptyString(body.alternative.ref)) {
          fields.push({ field: "alternative", message: "must be { kind, ref } or null" });
        } else alternative = { kind: body.alternative.kind, ref: body.alternative.ref };
      }
      if (reviewState === "routed_alternative" && !alternative && !task.alternative) {
        fields.push({ field: "alternative", message: "routed_alternative requires a qualified alternative { kind, ref }" });
      }
      if (fields.length > 0) return fail(reply, 400, "VALIDATION", "invalid review", { fields });

      const requestedAt = now();
      let conflict: TaskReviewConflict | null = null;
      const out = await runAdminOperation(dbAny, {
        ...operationActors(actorClaims(actor)),
        tenantId: operationTenant(scope?.tenantId),
        capability: "content.sufficiency.task.review",
        resourceType: "content_replenishment_task",
        resourceId: task.id,
        resourceNameOf: () => task.dedupKey,
        sourceService: ADMIN_SVC_SOURCE,
        requestedAt,
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
        mutate: async (tx) => {
          try {
            return await reviewTask(tx as typeof dbAny, {
              id: task.id,
              reviewState,
              reviewer: { id: actor.sub, role: actor.role },
              ownerId,
              approvedSupply,
              expectedConfidence,
              alternative,
              note: (body.note as string).trim(),
            });
          } catch (err) {
            if (err instanceof TaskReviewConflict) conflict = err;
            throw err;
          }
        },
        audit: (r) => ({
          action: "content_sufficiency_task_reviewed",
          details: { dedupKey: task.dedupKey, from: task.reviewState, to: r.reviewState, approvedSupply: r.approvedSupply ?? null },
        }),
        receipt: (r) => ({ actionLabel: "Review replenishment task", resourceName: r.dedupKey }),
      }).catch((err: unknown) => {
        if (conflict) return null;
        throw err;
      });
      if (!out) {
        const c = conflict as TaskReviewConflict | null;
        return fail(reply, c?.httpStatus ?? 409, c?.code ?? "ILLEGAL_TRANSITION", c?.message ?? "review refused");
      }
      if (out.replayed) return reply.code(out.status).send(out.body);
      return reply.send(ok({ task: taskView(out.result), operation: out.operation }, requestedAt));
    },
  );
}

/** The verified platform claims in the shape `operationActors` expects. */
function actorClaims(actor: PlatformActor) {
  return {
    sub: actor.sub,
    role: actor.role,
    email: actor.email,
    name: (actor as { name?: string }).name,
    impersonatedBy: (actor as { impersonatedBy?: string }).impersonatedBy,
  } as Parameters<typeof operationActors>[0];
}
