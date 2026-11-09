/**
 * Whole-learner (health & SEL) policy packs — the platform lifecycle
 * (plan WP5; design §3 "same vocabulary and pattern as the IEP compliance
 * packs, a new pack domain"). Packs are PLATFORM-scoped rows in
 * `whole_learner_policy_packs`: no tenant, one row per (jurisdiction,
 * layer, version), the §3 topic rules as data.
 *
 *   GET  /api/admin/whole-learner/packs[?jurisdiction&layer&state]
 *   GET  /api/admin/whole-learner/packs/:id
 *   POST /api/admin/whole-learner/packs/import              draft from pack JSON (step-up)
 *   POST /api/admin/whole-learner/packs/:id/legal-review    draft|legal_review → approved (step-up)
 *   POST /api/admin/whole-learner/packs/:id/activate        approved → active; prior active → retired (step-up)
 *   POST /api/admin/whole-learner/packs/:id/rollback        active → rolled_back; prior retired → active (step-up)
 *
 * Guards: a platform operator role holding `compliance:manage` (PLATFORM_ADMIN
 * or SECURITY), step-up `config:update` on every state change, no service
 * principal on a mutation, and the reviewer must not be the importer
 * (`pack.same_reviewer`). An upper layer may only TIGHTEN the active layer
 * beneath it: `checkTightenOnly` refuses a looser state pack at import and
 * again at activation, citing the lower rule it violates.
 *
 * Every mutation runs through `runAdminOperation` with `tenantId: null`
 * (platform scope: receipt with no tenant, platform receipt path). The
 * hash-chained platform audit (`whole_learner_pack.*`) is the durable record
 * of every state change; no outbox row is written, because nothing consumes a
 * pack event yet (learning-svc reads the active pack rows directly on every
 * request) and a row no drain claims would sit pending forever — the same
 * dead-letter trap the B0 fixes removed from this service. When a consumer
 * ships, the event joins @aivo/events and is enqueued here in the same
 * transaction. Nothing here is behind the release
 * flag and nothing enables it: an active pack lets a district PROPOSE, it
 * serves nothing by itself.
 *
 * Errors: every `pack.*` code uses the nested envelope `{ error: { code,
 * message, …fields } }`; STEP_UP_REQUIRED and permission_denied stay flat.
 */
import { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, like, ne, sql } from "drizzle-orm";
import {
  checkTightenOnly,
  isWholeLearnerPackLayer,
  isWholeLearnerPackState,
  OperationConflictError,
  resolvePrincipalDisplayNames,
  runAdminOperation,
  toOperationReceiptWire,
  WHOLE_LEARNER_PACK_DOMAIN,
  WHOLE_LEARNER_PACK_LAYERS,
  WHOLE_LEARNER_PACK_STATES,
  wholeLearnerPolicyPacks,
  wholeLearnerRuleIssues,
  type WholeLearnerPackLayer,
  type WholeLearnerPackLayerInput,
  type WholeLearnerPackLegalReview,
  type WholeLearnerPolicyPackRow,
  type WholeLearnerTightenOnlyConflict,
  type WholeLearnerTopicRule,
} from "@aivo/db";
import { Permission, verifyJWT } from "@aivo/security";
import { requestHasPermission } from "../lib/permissions.js";
import { requireStepUp } from "./step-up.js";
import { idempotencyKeyFrom, replayWithFlag } from "../lib/district-operations.js";
import { packWire } from "../lib/whole-learner-packs.js";
import {
  getAdminWholeLearnerPacksSchema,
  getAdminWholeLearnerPackByIdSchema,
  postAdminWholeLearnerPackImportSchema,
  postAdminWholeLearnerPackLegalReviewSchema,
  postAdminWholeLearnerPackActivateSchema,
  postAdminWholeLearnerPackRollbackSchema,
} from "./schemas.js";

export const WHOLE_LEARNER_PACK_STEP_UP_SCOPE = "config:update" as const;
export const WHOLE_LEARNER_PACK_RESOURCE = "whole_learner_policy_pack";
/** `source_service` stamped on the platform audit/operation rows these routes write. */
export const WHOLE_LEARNER_PACK_SOURCE = "identity-svc:whole-learner";

const PACKS_PATH = "/api/admin/whole-learner/packs";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JURISDICTION_RE = /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The platform-side principals a pack route accepts before the permission check. */
const PLATFORM_OPERATOR_ROLES = [
  "PLATFORM_ADMIN",
  "SALES",
  "MARKETING",
  "CUSTOMER_CARE",
  "SUPPORT",
  "FINANCE",
  "DEVOPS",
  "ENGINEERING",
  "SECURITY",
] as const;

type PlatformUser = { sub: string; role: string; email?: string; name?: string; tenantId?: string | null; permissions?: string[] };

/**
 * PLATFORM_ADMIN-grade guard for the pack console: a platform operator
 * role carrying `compliance:manage` (the wildcard role and SECURITY). Sets
 * `req.user` so `requireStepUp` can bind the step-up proof to the caller.
 */
export async function requirePlatformAdmin(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization", code: "missing_bearer_token" });
  }
  let payload: PlatformUser;
  try {
    payload = (await verifyJWT(auth.slice(7))) as unknown as PlatformUser;
  } catch {
    return reply.status(401).send({ error: "Invalid token", code: "invalid_token" });
  }
  if (!(PLATFORM_OPERATOR_ROLES as readonly string[]).includes(payload.role)) {
    return reply.status(403).send({ error: "Platform admin access required", code: "platform_admin_required" });
  }
  if (!requestHasPermission(payload, Permission.ComplianceManage)) {
    return reply.status(403).send({ error: "Forbidden", code: "permission_denied" });
  }
  req.user = payload;
}

function packError(reply: any, status: number, code: string, message: string, fields: Record<string, unknown> = {}) {
  return reply.status(status).send({ error: { code, message, ...fields } });
}

function platformActors(user: PlatformUser) {
  return {
    actor: { id: user.sub, role: user.role, name: user.name ?? null, email: user.email ?? null },
    impersonator: null,
  };
}

const platformReceiptPath = (operationId: string) => `/api/admin-svc/platform/receipts/${operationId}`;

function isUniqueViolation(err: unknown): boolean {
  let cursor: unknown = err;
  for (let depth = 0; cursor && depth < 4; depth += 1) {
    const e = cursor as { code?: string; cause?: unknown };
    if (e.code === "23505") return true;
    cursor = e.cause;
  }
  return false;
}

function countryOf(jurisdiction: string): string {
  return jurisdiction.split("-")[0]!;
}

function layerInput(row: WholeLearnerPolicyPackRow): WholeLearnerPackLayerInput {
  return {
    layer: row.layer as WholeLearnerPackLayer,
    jurisdiction: row.jurisdiction,
    packId: row.id,
    rules: Array.isArray(row.rules) ? (row.rules as WholeLearnerTopicRule[]) : [],
  };
}

// ── Import body ─────────────────────────────────────────────────────────────

interface ImportBody {
  jurisdiction: string;
  layer: WholeLearnerPackLayer;
  version: string;
  sourceAuthority: string;
  rules: WholeLearnerTopicRule[];
  effectiveStart: string | null;
  effectiveEnd: string | null;
}

type ImportParse = { ok: true; value: ImportBody } | { ok: false; issues: string[] };

/** Structural validation of a pack JSON body; every problem is reported (the console shows the list). */
export function parsePackImport(input: unknown): ImportParse {
  const issues: string[] = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, issues: ["body must be a pack object"] };
  const b = input as Record<string, unknown>;

  const jurisdiction = typeof b.jurisdiction === "string" ? b.jurisdiction.trim().toUpperCase() : "";
  if (!JURISDICTION_RE.test(jurisdiction)) issues.push("jurisdiction must be an ISO 3166-1 alpha-2 country (\"US\") or country-subdivision (\"US-CA\")");

  const layer = b.layer;
  if (!isWholeLearnerPackLayer(layer)) issues.push(`layer must be one of ${WHOLE_LEARNER_PACK_LAYERS.join(", ")}`);
  else if (layer === "federal_baseline" && jurisdiction.includes("-")) issues.push("a federal_baseline pack names a country, not a subdivision");
  else if (layer === "state_required" && !jurisdiction.includes("-")) issues.push("a state_required pack names a country-subdivision (\"US-CA\")");

  const version = typeof b.version === "string" ? b.version.trim() : "";
  if (!version || version.length > 40) issues.push("version is required (at most 40 characters)");

  const sourceAuthority = typeof b.sourceAuthority === "string" ? b.sourceAuthority.trim() : "";
  if (!sourceAuthority || sourceAuthority.length > 2000) issues.push("sourceAuthority is required (at most 2000 characters)");

  if (b.domain !== undefined && b.domain !== WHOLE_LEARNER_PACK_DOMAIN) issues.push(`domain must be "${WHOLE_LEARNER_PACK_DOMAIN}"`);
  if (b.state !== undefined && b.state !== "draft") issues.push("an imported pack is always a draft; state may not be set");

  const rules: WholeLearnerTopicRule[] = [];
  if (!Array.isArray(b.rules) || b.rules.length === 0) issues.push("rules must be a non-empty array");
  else {
    const topics = new Set<string>();
    const ruleIds = new Set<string>();
    for (const rule of b.rules) {
      const ruleIssues = wholeLearnerRuleIssues(rule, isWholeLearnerPackLayer(layer) ? layer : undefined);
      issues.push(...ruleIssues);
      if (ruleIssues.length) continue;
      const r = rule as WholeLearnerTopicRule;
      if (topics.has(r.topic)) issues.push(`${r.ruleId}: topic ${r.topic} appears more than once`);
      if (ruleIds.has(r.ruleId)) issues.push(`${r.ruleId}: ruleId appears more than once`);
      topics.add(r.topic);
      ruleIds.add(r.ruleId);
      rules.push(r);
    }
  }

  const date = (key: "effectiveStart" | "effectiveEnd"): string | null => {
    const v = b[key];
    if (v === undefined || v === null || v === "") return null;
    if (typeof v !== "string" || !DATE_RE.test(v) || Number.isNaN(Date.parse(v))) {
      issues.push(`${key} must be a YYYY-MM-DD date`);
      return null;
    }
    return v;
  };
  const effectiveStart = date("effectiveStart");
  const effectiveEnd = date("effectiveEnd");
  if (effectiveStart && effectiveEnd && effectiveEnd < effectiveStart) issues.push("effectiveEnd must not precede effectiveStart");

  if (issues.length) return { ok: false, issues };
  return {
    ok: true,
    value: { jurisdiction, layer: layer as WholeLearnerPackLayer, version, sourceAuthority, rules, effectiveStart, effectiveEnd },
  };
}

// ── Legal-review body ───────────────────────────────────────────────────────

interface LegalReviewBody {
  approverName: string;
  approverRole: string;
  sourceDocuments: string[];
  effectiveStart: string | null;
  effectiveEnd: string | null;
  limitations: string | null;
}

type LegalReviewParse = { ok: true; value: LegalReviewBody } | { ok: false; detail: string };

export function parseLegalReview(input: unknown): LegalReviewParse {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, detail: "body must be an object" };
  const b = input as Record<string, unknown>;
  const approverName = typeof b.approverName === "string" ? b.approverName.trim() : "";
  if (approverName.length < 2 || approverName.length > 255) return { ok: false, detail: "approverName is required (type your full name)" };
  const approverRole = typeof b.approverRole === "string" ? b.approverRole.trim() : "";
  if (!approverRole || approverRole.length > 255) return { ok: false, detail: "approverRole is required" };
  if (!Array.isArray(b.sourceDocuments) || b.sourceDocuments.length === 0 || !b.sourceDocuments.every((d) => typeof d === "string" && d.trim())) {
    return { ok: false, detail: "sourceDocuments must list at least one document reference" };
  }
  const sourceDocuments = (b.sourceDocuments as string[]).map((d) => d.trim().slice(0, 1000));
  const date = (key: "effectiveStart" | "effectiveEnd"): string | null | false => {
    const v = b[key];
    if (v === undefined || v === null || v === "") return null;
    if (typeof v !== "string" || !DATE_RE.test(v) || Number.isNaN(Date.parse(v))) return false;
    return v;
  };
  const effectiveStart = date("effectiveStart");
  if (effectiveStart === false) return { ok: false, detail: "effectiveStart must be a YYYY-MM-DD date" };
  const effectiveEnd = date("effectiveEnd");
  if (effectiveEnd === false) return { ok: false, detail: "effectiveEnd must be a YYYY-MM-DD date" };
  if (effectiveStart && effectiveEnd && effectiveEnd < effectiveStart) return { ok: false, detail: "effectiveEnd must not precede effectiveStart" };
  const limitations = typeof b.limitations === "string" ? b.limitations.trim().slice(0, 4000) || null : null;
  return { ok: true, value: { approverName, approverRole, sourceDocuments, effectiveStart, effectiveEnd, limitations } };
}

export async function registerAdminWholeLearnerPackRoutes(app: FastifyInstance) {
  const db = (app as any).db;
  const stepUp = requireStepUp(WHOLE_LEARNER_PACK_STEP_UP_SCOPE);

  async function loadPack(id: string): Promise<WholeLearnerPolicyPackRow | null> {
    if (!UUID_RE.test(id)) return null;
    const [row] = await db
      .select()
      .from(wholeLearnerPolicyPacks)
      .where(and(eq(wholeLearnerPolicyPacks.id, id), eq(wholeLearnerPolicyPacks.domain, WHOLE_LEARNER_PACK_DOMAIN)))
      .limit(1);
    return row ?? null;
  }

  /** The ACTIVE pack of `(jurisdiction, layer)`, or null. */
  async function activePack(dbLike: any, jurisdiction: string, layer: WholeLearnerPackLayer): Promise<WholeLearnerPolicyPackRow | null> {
    const [row] = await dbLike
      .select()
      .from(wholeLearnerPolicyPacks)
      .where(
        and(
          eq(wholeLearnerPolicyPacks.domain, WHOLE_LEARNER_PACK_DOMAIN),
          eq(wholeLearnerPolicyPacks.jurisdiction, jurisdiction),
          eq(wholeLearnerPolicyPacks.layer, layer),
          eq(wholeLearnerPolicyPacks.state, "active"),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /** Tighten-only check of a state pack against the ACTIVE national pack; null = no national pack is active. */
  async function tightenOnlyAgainstLower(
    dbLike: any,
    upper: WholeLearnerPackLayerInput,
  ): Promise<{ lower: WholeLearnerPolicyPackRow; violations: WholeLearnerTightenOnlyConflict[] } | null> {
    if (upper.layer !== "state_required") return null;
    const lower = await activePack(dbLike, countryOf(upper.jurisdiction), "federal_baseline");
    if (!lower) return null;
    return { lower, violations: checkTightenOnly(layerInput(lower), upper) };
  }

  function refuseService(req: any, reply: any): boolean {
    if ((req.user as PlatformUser).sub === "service") {
      packError(reply, 403, "pack.service_principal_not_allowed", "A service principal cannot change a policy pack");
      return true;
    }
    return false;
  }

  // ── GET list ─────────────────────────────────────────────────────────────
  app.get(PACKS_PATH, { schema: getAdminWholeLearnerPacksSchema, preHandler: requirePlatformAdmin }, async (req: any, reply: any) => {
    const q = (req.query ?? {}) as { jurisdiction?: string; layer?: string; state?: string };
    const where = [eq(wholeLearnerPolicyPacks.domain, WHOLE_LEARNER_PACK_DOMAIN)];
    if (q.jurisdiction) {
      const j = q.jurisdiction.trim().toUpperCase();
      if (!JURISDICTION_RE.test(j)) return packError(reply, 400, "pack.invalid_filter", "jurisdiction must be \"US\" or \"US-CA\"");
      where.push(eq(wholeLearnerPolicyPacks.jurisdiction, j));
    }
    if (q.layer) {
      if (!isWholeLearnerPackLayer(q.layer)) return packError(reply, 400, "pack.invalid_filter", `layer must be one of ${WHOLE_LEARNER_PACK_LAYERS.join(", ")}`);
      where.push(eq(wholeLearnerPolicyPacks.layer, q.layer));
    }
    if (q.state) {
      if (!isWholeLearnerPackState(q.state)) return packError(reply, 400, "pack.invalid_filter", `state must be one of ${WHOLE_LEARNER_PACK_STATES.join(", ")}`);
      where.push(eq(wholeLearnerPolicyPacks.state, q.state));
    }
    const rows: WholeLearnerPolicyPackRow[] = await db
      .select()
      .from(wholeLearnerPolicyPacks)
      .where(and(...where))
      .orderBy(wholeLearnerPolicyPacks.jurisdiction, wholeLearnerPolicyPacks.layer, desc(wholeLearnerPolicyPacks.createdAt));
    return { packs: rows.map(packWire), states: WHOLE_LEARNER_PACK_STATES, layers: WHOLE_LEARNER_PACK_LAYERS };
  });

  // ── GET one ──────────────────────────────────────────────────────────────
  app.get(`${PACKS_PATH}/:id`, { schema: getAdminWholeLearnerPackByIdSchema, preHandler: requirePlatformAdmin }, async (req: any, reply: any) => {
    const row = await loadPack((req.params as { id: string }).id);
    if (!row) return packError(reply, 404, "pack.not_found", "Policy pack not found");
    return packWire(row);
  });

  // ── POST import ──────────────────────────────────────────────────────────
  app.post(
    `${PACKS_PATH}/import`,
    { schema: postAdminWholeLearnerPackImportSchema, preHandler: [requirePlatformAdmin, stepUp] },
    async (req: any, reply: any) => {
      if (refuseService(req, reply)) return;
      const user = req.user as PlatformUser;
      const parsed = parsePackImport(req.body);
      if (!parsed.ok) return packError(reply, 422, "pack.invalid", "The pack does not validate", { issues: parsed.issues });
      const pack = parsed.value;

      const upper: WholeLearnerPackLayerInput = { layer: pack.layer, jurisdiction: pack.jurisdiction, packId: null, rules: pack.rules };
      const tighten = await tightenOnlyAgainstLower(db, upper);
      if (tighten && tighten.violations.length) {
        return packError(reply, 422, "pack.tighten_only_violation", `The pack loosens the active ${tighten.lower.layer} pack ${tighten.lower.jurisdiction}@${tighten.lower.version}`, {
          lowerPackId: tighten.lower.id,
          violations: tighten.violations,
        });
      }

      const names = await resolvePrincipalDisplayNames(db, [user.sub]);
      const importedAt = new Date();
      const op = await runAdminOperation<WholeLearnerPolicyPackRow>(db, {
        ...platformActors(user),
        tenantId: null,
        receiptPath: platformReceiptPath,
        capability: "platform.whole_learner_pack.import",
        resourceType: WHOLE_LEARNER_PACK_RESOURCE,
        resourceIdOf: (row) => row.id,
        resourceNameOf: (row) => `${row.jurisdiction} ${row.layer} ${row.version}`,
        sourceService: WHOLE_LEARNER_PACK_SOURCE,
        requestedAt: importedAt,
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
        mutate: async (tx: any) => {
          try {
            const [row] = await tx
              .insert(wholeLearnerPolicyPacks)
              .values({
                domain: WHOLE_LEARNER_PACK_DOMAIN,
                jurisdiction: pack.jurisdiction,
                layer: pack.layer,
                version: pack.version,
                state: "draft",
                sourceAuthority: pack.sourceAuthority,
                rules: pack.rules,
                effectiveStart: pack.effectiveStart,
                effectiveEnd: pack.effectiveEnd,
                importedBy: user.sub,
                createdAt: importedAt,
                updatedAt: importedAt,
              })
              .returning();
            return row as WholeLearnerPolicyPackRow;
          } catch (err) {
            if (isUniqueViolation(err)) {
              throw new OperationConflictError(`Pack ${pack.jurisdiction}/${pack.layer}@${pack.version} already exists`, { code: "pack.version_exists" });
            }
            throw err;
          }
        },
        audit: (row) => ({
          action: "whole_learner_pack.imported",
          details: {
            packId: row.id,
            jurisdiction: row.jurisdiction,
            layer: row.layer,
            version: row.version,
            rules: pack.rules.length,
            topics: pack.rules.map((r) => r.topic),
            tightenOnlyCheckedAgainst: tighten?.lower.id ?? null,
          },
        }),
        receipt: (row) => ({
          actionLabel: "Import whole-learner policy pack",
          resourceName: `${row.jurisdiction} ${row.layer} ${row.version}`,
          warnings: upper.layer === "state_required" && !tighten ? [`No active federal_baseline pack for ${countryOf(pack.jurisdiction)}: the tighten-only check runs again at activation.`] : [],
        }),
        idempotency: {
          route: "identity.platform.whole_learner_pack.import",
          key: idempotencyKeyFrom(req),
          response: (row, operation, receipt) => ({
            status: 201,
            body: { ...packWire(row), operation, receipt: toOperationReceiptWire(receipt, names) },
          }),
        },
      }).catch((err: unknown) => {
        if (err instanceof OperationConflictError) return { conflict: err } as const;
        throw err;
      });
      if ("conflict" in op) return packError(reply, 409, String(op.conflict.details.code ?? "pack.version_exists"), op.conflict.message);
      if (op.replayed) return reply.status(op.status).send(replayWithFlag(op.body));
      return reply.status(201).send({ ...packWire(op.result), operation: op.operation, receipt: toOperationReceiptWire(op.receipt, names) });
    },
  );

  // ── POST legal review ────────────────────────────────────────────────────
  app.post(
    `${PACKS_PATH}/:id/legal-review`,
    { schema: postAdminWholeLearnerPackLegalReviewSchema, preHandler: [requirePlatformAdmin, stepUp] },
    async (req: any, reply: any) => {
      if (refuseService(req, reply)) return;
      const user = req.user as PlatformUser;
      const parsed = parseLegalReview(req.body);
      if (!parsed.ok) return packError(reply, 400, "pack.invalid_review", parsed.detail, { detail: parsed.detail });
      const review = parsed.value;

      const pack = await loadPack((req.params as { id: string }).id);
      if (!pack) return packError(reply, 404, "pack.not_found", "Policy pack not found");
      if (pack.importedBy && pack.importedBy === user.sub) {
        return packError(reply, 403, "pack.same_reviewer", "The person who imported a pack cannot sign its legal review; a different reviewer must");
      }
      if (pack.state !== "draft" && pack.state !== "legal_review") {
        return packError(reply, 409, "pack.wrong_state", `Pack is "${pack.state}" — only a draft or legal_review pack can be approved`, { state: pack.state });
      }

      const names = await resolvePrincipalDisplayNames(db, [user.sub]);
      const approvedAt = new Date();
      const legalReview: WholeLearnerPackLegalReview = {
        approverName: review.approverName,
        approverRole: review.approverRole,
        approvedAt: approvedAt.toISOString(),
        sourceDocuments: review.sourceDocuments,
        limitations: review.limitations,
        effectiveStart: review.effectiveStart,
        effectiveEnd: review.effectiveEnd,
      };
      const op = await runAdminOperation<WholeLearnerPolicyPackRow>(db, {
        ...platformActors(user),
        tenantId: null,
        receiptPath: platformReceiptPath,
        capability: "platform.whole_learner_pack.legal_review",
        resourceType: WHOLE_LEARNER_PACK_RESOURCE,
        resourceId: pack.id,
        resourceNameOf: () => `${pack.jurisdiction} ${pack.layer} ${pack.version}`,
        sourceService: WHOLE_LEARNER_PACK_SOURCE,
        requestedAt: approvedAt,
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
        mutate: async (tx: any) => {
          const [row] = await tx
            .update(wholeLearnerPolicyPacks)
            .set({
              state: "approved",
              legalReview,
              reviewedBy: user.sub,
              reviewedAt: approvedAt,
              effectiveStart: review.effectiveStart ?? pack.effectiveStart,
              effectiveEnd: review.effectiveEnd ?? pack.effectiveEnd,
              updatedAt: approvedAt,
            })
            .where(and(eq(wholeLearnerPolicyPacks.id, pack.id), inArray(wholeLearnerPolicyPacks.state, ["draft", "legal_review"])))
            .returning();
          if (!row) throw new OperationConflictError("Pack state changed concurrently — retry", { code: "pack.wrong_state" });
          return row as WholeLearnerPolicyPackRow;
        },
        audit: (row) => ({
          action: "whole_learner_pack.legal_reviewed",
          details: {
            packId: row.id,
            jurisdiction: row.jurisdiction,
            layer: row.layer,
            version: row.version,
            approverName: review.approverName,
            approverRole: review.approverRole,
            sourceDocuments: review.sourceDocuments.length,
            importedBy: pack.importedBy,
          },
        }),
        receipt: () => ({ actionLabel: "Sign legal review of whole-learner policy pack", resourceName: `${pack.jurisdiction} ${pack.layer} ${pack.version}` }),
        idempotency: {
          route: "identity.platform.whole_learner_pack.legal_review",
          key: idempotencyKeyFrom(req),
          response: (row, operation, receipt) => ({
            status: 200,
            body: { ...packWire(row), operation, receipt: toOperationReceiptWire(receipt, names) },
          }),
        },
      }).catch((err: unknown) => {
        if (err instanceof OperationConflictError) return { conflict: err } as const;
        throw err;
      });
      if ("conflict" in op) return packError(reply, 409, "pack.wrong_state", op.conflict.message);
      if (op.replayed) return reply.status(op.status).send(replayWithFlag(op.body));
      return reply.status(200).send({ ...packWire(op.result), operation: op.operation, receipt: toOperationReceiptWire(op.receipt, names) });
    },
  );

  // ── POST activate ────────────────────────────────────────────────────────
  app.post(
    `${PACKS_PATH}/:id/activate`,
    { schema: postAdminWholeLearnerPackActivateSchema, preHandler: [requirePlatformAdmin, stepUp] },
    async (req: any, reply: any) => {
      if (refuseService(req, reply)) return;
      const user = req.user as PlatformUser;
      const pack = await loadPack((req.params as { id: string }).id);
      if (!pack) return packError(reply, 404, "pack.not_found", "Policy pack not found");
      if (pack.state !== "approved") {
        return packError(reply, 409, "pack.wrong_state", `Pack is "${pack.state}" — only an approved pack can be activated`, { state: pack.state });
      }

      // A state pack may only tighten the ACTIVE national pack (checked again here: the national pack may have changed since import).
      if (pack.layer === "state_required") {
        const tighten = await tightenOnlyAgainstLower(db, layerInput(pack));
        if (!tighten) {
          return packError(reply, 409, "pack.lower_layer_not_active", `No active federal_baseline pack for ${countryOf(pack.jurisdiction)}; activate the national pack first`);
        }
        if (tighten.violations.length) {
          return packError(reply, 422, "pack.tighten_only_violation", `The pack loosens the active federal_baseline pack ${tighten.lower.jurisdiction}@${tighten.lower.version}`, {
            lowerPackId: tighten.lower.id,
            violations: tighten.violations,
          });
        }
      }
      // A new national pack beneath active state packs: the resolver always
      // takes the strictest reading, so serving stays safe; the receipt names
      // any state pack counsel should re-review.
      const warnings: string[] = [];
      if (pack.layer === "federal_baseline") {
        const states: WholeLearnerPolicyPackRow[] = await db
          .select()
          .from(wholeLearnerPolicyPacks)
          .where(
            and(
              eq(wholeLearnerPolicyPacks.domain, WHOLE_LEARNER_PACK_DOMAIN),
              eq(wholeLearnerPolicyPacks.layer, "state_required"),
              eq(wholeLearnerPolicyPacks.state, "active"),
              like(wholeLearnerPolicyPacks.jurisdiction, `${pack.jurisdiction}-%`),
            ),
          );
        for (const s of states) {
          const conflicts = checkTightenOnly(layerInput(pack), layerInput(s));
          if (conflicts.length) warnings.push(`Active state pack ${s.jurisdiction}@${s.version} is looser than this national pack in ${conflicts.length} rule(s); counsel should re-review it.`);
        }
      }

      const names = await resolvePrincipalDisplayNames(db, [user.sub]);
      const activatedAt = new Date();
      const operationId = randomUUID();
      const op = await runAdminOperation<{ row: WholeLearnerPolicyPackRow; retired: { id: string; version: string }[] }>(db, {
        operationId,
        ...platformActors(user),
        tenantId: null,
        receiptPath: platformReceiptPath,
        capability: "platform.whole_learner_pack.activate",
        resourceType: WHOLE_LEARNER_PACK_RESOURCE,
        resourceId: pack.id,
        resourceNameOf: () => `${pack.jurisdiction} ${pack.layer} ${pack.version}`,
        sourceService: WHOLE_LEARNER_PACK_SOURCE,
        requestedAt: activatedAt,
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
        mutate: async (tx: any) => {
          // The prior active pack of this (jurisdiction, layer) retires FIRST
          // so the one-active index admits the new one.
          const retired: { id: string; version: string }[] = await tx
            .update(wholeLearnerPolicyPacks)
            .set({ state: "retired", updatedAt: activatedAt })
            .where(
              and(
                eq(wholeLearnerPolicyPacks.domain, WHOLE_LEARNER_PACK_DOMAIN),
                eq(wholeLearnerPolicyPacks.jurisdiction, pack.jurisdiction),
                eq(wholeLearnerPolicyPacks.layer, pack.layer),
                eq(wholeLearnerPolicyPacks.state, "active"),
                ne(wholeLearnerPolicyPacks.id, pack.id),
              ),
            )
            .returning({ id: wholeLearnerPolicyPacks.id, version: wholeLearnerPolicyPacks.version });
          const [row] = await tx
            .update(wholeLearnerPolicyPacks)
            .set({ state: "active", activatedBy: user.sub, activatedAt, updatedAt: activatedAt })
            .where(and(eq(wholeLearnerPolicyPacks.id, pack.id), eq(wholeLearnerPolicyPacks.state, "approved")))
            .returning();
          if (!row) throw new OperationConflictError("Pack state changed concurrently — retry", { code: "pack.wrong_state" });
          return { row: row as WholeLearnerPolicyPackRow, retired };
        },
        audit: (r) => ({
          action: "whole_learner_pack.activated",
          details: {
            packId: r.row.id,
            jurisdiction: r.row.jurisdiction,
            layer: r.row.layer,
            version: r.row.version,
            retiredPackIds: r.retired.map((x) => x.id),
            reviewedBy: pack.reviewedBy,
            sameReviewerAndActivator: pack.reviewedBy === user.sub,
            upperLayerWarnings: warnings.length,
          },
        }),
        receipt: () => ({ actionLabel: "Activate whole-learner policy pack", resourceName: `${pack.jurisdiction} ${pack.layer} ${pack.version}`, warnings }),
        idempotency: {
          route: "identity.platform.whole_learner_pack.activate",
          key: idempotencyKeyFrom(req),
          response: (r, operation, receipt) => ({
            status: 200,
            body: { ...packWire(r.row), retired: r.retired, operation, receipt: toOperationReceiptWire(receipt, names) },
          }),
        },
      }).catch((err: unknown) => {
        if (err instanceof OperationConflictError) return { conflict: err } as const;
        throw err;
      });
      if ("conflict" in op) return packError(reply, 409, "pack.wrong_state", op.conflict.message);
      if (op.replayed) return reply.status(op.status).send(replayWithFlag(op.body));
      return reply.status(200).send({
        ...packWire(op.result.row),
        retired: op.result.retired,
        operation: op.operation,
        receipt: toOperationReceiptWire(op.receipt, names),
      });
    },
  );

  // ── POST rollback ────────────────────────────────────────────────────────
  app.post(
    `${PACKS_PATH}/:id/rollback`,
    { schema: postAdminWholeLearnerPackRollbackSchema, preHandler: [requirePlatformAdmin, stepUp] },
    async (req: any, reply: any) => {
      if (refuseService(req, reply)) return;
      const user = req.user as PlatformUser;
      const body = (req.body ?? {}) as { reason?: unknown };
      const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 2000) : "";
      if (!reason) return packError(reply, 400, "pack.reason_required", "A rollback needs a reason");

      const pack = await loadPack((req.params as { id: string }).id);
      if (!pack) return packError(reply, 404, "pack.not_found", "Policy pack not found");
      if (pack.state !== "active") {
        return packError(reply, 409, "pack.wrong_state", `Pack is "${pack.state}" — only an active pack can be rolled back`, { state: pack.state });
      }

      const names = await resolvePrincipalDisplayNames(db, [user.sub]);
      const rolledBackAt = new Date();
      const operationId = randomUUID();
      const op = await runAdminOperation<{ row: WholeLearnerPolicyPackRow; restored: WholeLearnerPolicyPackRow | null }>(db, {
        operationId,
        ...platformActors(user),
        tenantId: null,
        receiptPath: platformReceiptPath,
        capability: "platform.whole_learner_pack.rollback",
        resourceType: WHOLE_LEARNER_PACK_RESOURCE,
        resourceId: pack.id,
        resourceNameOf: () => `${pack.jurisdiction} ${pack.layer} ${pack.version}`,
        sourceService: WHOLE_LEARNER_PACK_SOURCE,
        requestedAt: rolledBackAt,
        reason,
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
        mutate: async (tx: any) => {
          const [row] = await tx
            .update(wholeLearnerPolicyPacks)
            .set({ state: "rolled_back", rollbackReason: reason, updatedAt: rolledBackAt })
            .where(and(eq(wholeLearnerPolicyPacks.id, pack.id), eq(wholeLearnerPolicyPacks.state, "active")))
            .returning();
          if (!row) throw new OperationConflictError("Pack state changed concurrently — retry", { code: "pack.wrong_state" });

          // The pack this one retired comes back: the most recently activated
          // retired row of the same (jurisdiction, layer).
          const [previous] = await tx
            .select()
            .from(wholeLearnerPolicyPacks)
            .where(
              and(
                eq(wholeLearnerPolicyPacks.domain, WHOLE_LEARNER_PACK_DOMAIN),
                eq(wholeLearnerPolicyPacks.jurisdiction, pack.jurisdiction),
                eq(wholeLearnerPolicyPacks.layer, pack.layer),
                eq(wholeLearnerPolicyPacks.state, "retired"),
                ne(wholeLearnerPolicyPacks.id, pack.id),
              ),
            )
            .orderBy(sql`${wholeLearnerPolicyPacks.activatedAt} DESC NULLS LAST`, desc(wholeLearnerPolicyPacks.updatedAt))
            .limit(1);
          let restored: WholeLearnerPolicyPackRow | null = null;
          if (previous) {
            const [back] = await tx
              .update(wholeLearnerPolicyPacks)
              .set({ state: "active", updatedAt: rolledBackAt })
              .where(and(eq(wholeLearnerPolicyPacks.id, previous.id), eq(wholeLearnerPolicyPacks.state, "retired")))
              .returning();
            restored = (back as WholeLearnerPolicyPackRow) ?? null;
          }
          return { row: row as WholeLearnerPolicyPackRow, restored };
        },
        audit: (r) => ({
          action: "whole_learner_pack.rolled_back",
          details: {
            packId: r.row.id,
            jurisdiction: r.row.jurisdiction,
            layer: r.row.layer,
            version: r.row.version,
            reason,
            restoredPackId: r.restored?.id ?? null,
            restoredVersion: r.restored?.version ?? null,
          },
        }),
        receipt: (r) => ({
          actionLabel: "Roll back whole-learner policy pack",
          resourceName: `${pack.jurisdiction} ${pack.layer} ${pack.version}`,
          warnings: r.restored ? [] : [`No earlier pack to restore: ${pack.jurisdiction} ${pack.layer} now has no active pack and districts there cannot propose a policy.`],
        }),
        idempotency: {
          route: "identity.platform.whole_learner_pack.rollback",
          key: idempotencyKeyFrom(req),
          response: (r, operation, receipt) => ({
            status: 200,
            body: { ...packWire(r.row), restored: r.restored ? packWire(r.restored) : null, operation, receipt: toOperationReceiptWire(receipt, names) },
          }),
        },
      }).catch((err: unknown) => {
        if (err instanceof OperationConflictError) return { conflict: err } as const;
        throw err;
      });
      if ("conflict" in op) return packError(reply, 409, "pack.wrong_state", op.conflict.message);
      if (op.replayed) return reply.status(op.status).send(replayWithFlag(op.body));
      return reply.status(200).send({
        ...packWire(op.result.row),
        restored: op.result.restored ? packWire(op.result.restored) : null,
        operation: op.operation,
        receipt: toOperationReceiptWire(op.receipt, names),
      });
    },
  );
}
