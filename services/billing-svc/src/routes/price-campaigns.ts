/**
 * Price campaign console (round-2 S2) — the backend for
 * apps/platform-admin/src/lib/platform-api/commercial/campaigns.ts.
 *
 *   GET  /api/billing/admin/campaign-templates        price_campaigns.read
 *   GET  /api/billing/admin/campaigns                 price_campaigns.read
 *   GET  /api/billing/admin/campaigns/:id             price_campaigns.read
 *   POST /api/billing/admin/campaigns                 price_campaigns.draft
 *   POST /api/billing/admin/campaigns/:id/publish     price_campaigns.publish + step-up
 *   POST /api/billing/admin/campaigns/:id/revoke      price_campaigns.revoke  + step-up
 *   POST /api/billing/admin/campaigns/:id/sync        price_campaigns.publish
 *
 * A campaign is the DISCOUNT `billing_coupons` row checkout already
 * evaluates plus its lifecycle record (`billing_price_campaigns`); see
 * lib/price-campaigns.ts. Lifecycle: draft → published → revoked. The
 * coupon row is active exactly while the campaign is published, and a
 * campaign is published only after the payment provider acknowledged its
 * coupon. Published campaigns are immutable except for revoke.
 *
 * Every write:
 *   - is platform-only and capability-gated (@aivo/security
 *     decidePlatformCapability; impersonation tokens never pass);
 *   - requires `Idempotency-Key` (428 when missing). Same key + same request
 *     replays the original response; same key + different request is 409
 *     `idempotency_conflict`. Keys are scoped to the operator. A refusal
 *     (validation, conflict, step-up, provider failure) never consumes it;
 *   - runs through @aivo/db runAdminOperation: the state change, a
 *     hash-chained admin_audit_log row and the operation_receipts row commit
 *     in ONE transaction, and the response carries the wire receipt
 *     (`toOperationReceiptWire`);
 *   - publish/revoke carry `expectedVersion` (409 `VERSION_CONFLICT` with
 *     `currentVersion` when stale) and need a fresh step-up grant verified
 *     and consumed by identity-svc (HIGH_RISK_OPERATIONS
 *     "price_campaigns.publish" / ".revoke"). Validation and state checks run
 *     before the step-up check, so a mistake never burns a grant.
 *
 * Reads fail closed: any store error is 503 `temporarily_unavailable`,
 * never an empty list.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import {
  idempotencyKeys,
  OperationConflictError,
  operationDisplayNames,
  runAdminOperation,
  toOperationReceiptWire,
} from "@aivo/db";
import {
  verifyJWT,
  decidePlatformCapability,
  platformDenialEvent,
  type PlatformCapability,
} from "@aivo/security";
import { PLAN_CATALOG, isPlanId } from "@aivo/billing-entitlements";
import { createLogger } from "@aivo/observability";
import { asRows, type Rows } from "../lib/coupon-store.js";
import {
  CAMPAIGN_STATUSES,
  campaignTemplates,
  deriveCampaignStatus,
  loadCampaignMetrics,
  parseCampaignDraft,
  pushProviderCoupon,
  type CampaignActionCapability,
  type CampaignStatus,
} from "../lib/price-campaigns.js";
import { verifyStepUpViaIdentity } from "../lib/step-up-internal.js";
import { ensureStripeCouponForDiscount } from "../lib/stripe.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

const log = createLogger("billing-svc.price-campaigns");

const BASE = "/api/billing/admin/campaigns";
const RECEIPT_PATH = (id: string) => `/api/admin-svc/platform/receipts/${id}`;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9_.:-]{16,128}$/;
const STEP_UP_SCOPE = "pricing:publish" as const;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

interface Actor {
  sub: string;
  role: string;
  email?: string | null;
  name?: string | null;
  tenantId?: string | null;
  sid?: string | null;
  permissions?: string[];
  imp?: boolean;
  impersonatedBy?: string | null;
}

// ── shared responses ─────────────────────────────────────────────────────────

const unavailable = (reply: FastifyReply) =>
  reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });

const notFound = (reply: FastifyReply, id: string) =>
  reply.code(404).send({ error: "Price campaign not found.", code: "campaign.not_found", id });

async function authenticate(req: FastifyRequest, reply: FastifyReply): Promise<Actor | null> {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token", code: "unauthenticated" });
    return null;
  }
  try {
    return (await verifyJWT(auth.slice("Bearer ".length).trim(), { audience: BEARER_AUDIENCE })) as unknown as Actor;
  } catch {
    reply.code(401).send({ error: "invalid_token", code: "unauthenticated" });
    return null;
  }
}

async function requireCapability(
  req: FastifyRequest,
  reply: FastifyReply,
  capability: PlatformCapability,
): Promise<Actor | null> {
  const actor = await authenticate(req, reply);
  if (!actor) return null;
  const decision = decidePlatformCapability(actor, capability);
  if (!decision.allowed) {
    req.log?.warn?.(
      platformDenialEvent(decision, actor, { service: "billing-svc", method: req.method, path: req.routeOptions?.url }),
      "platform capability denied",
    );
    reply.code(403).send({
      error: "You don't have permission to do this.",
      code: "capability_required",
      requiredCapability: capability,
      reason: decision.reason,
    });
    return null;
  }
  return actor;
}

function actionCapabilities(actor: Actor): CampaignActionCapability[] {
  const out: CampaignActionCapability[] = [];
  if (decidePlatformCapability(actor, "price_campaigns.draft").allowed) out.push("campaign.draft");
  if (decidePlatformCapability(actor, "price_campaigns.publish").allowed) out.push("campaign.publish");
  if (decidePlatformCapability(actor, "price_campaigns.revoke").allowed) out.push("campaign.revoke");
  return out;
}

// ── wire projection ──────────────────────────────────────────────────────────

const CAMPAIGN_SELECT = sql`
  SELECT p.id, p.code, p.version, p.lifecycle, p.name, p.template_key, p.offer_kind,
    p.duration_kind, p.plan_ids, p.channels, p.window_timezone, p.window_starts_local,
    p.window_ends_local, p.provider, p.provider_sync_state, p.provider_object_id,
    p.provider_sync_error, p.provider_sync_attempted_at, p.provider_synced_at,
    p.created_by, p.created_at, p.updated_at, p.published_by, p.published_at,
    p.revoked_by, p.revoked_at, p.revoke_reason,
    to_char(p.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_ts,
    c.discount_pct, c.max_redemptions, c.max_redemptions_per_user, c.starts_at,
    c.expires_at, c.active, c.assigned_email
  FROM billing_price_campaigns p
  JOIN billing_coupons c ON c.code = p.code
`;

const iso = (v: unknown): string | null => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
};
const asDate = (v: unknown): Date | null => (v ? (v instanceof Date ? v : new Date(String(v))) : null);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

function planCurrency(planIds: string[]): string {
  for (const id of planIds) if (isPlanId(id) && PLAN_CATALOG[id].currency) return PLAN_CATALOG[id].currency!;
  return "USD";
}

async function loadRows(db: any, where: ReturnType<typeof sql>): Promise<Record<string, any>[]> {
  return asRows((await db.execute(sql`${CAMPAIGN_SELECT} ${where}`)) as Rows);
}

async function toWire(db: any, rows: Record<string, any>[], actor: Actor, now: Date) {
  const metrics = await loadCampaignMetrics(
    db,
    rows.map((r) => String(r.code)),
    (code) => planCurrency(strs(rows.find((r) => r.code === code)?.plan_ids)),
  );
  const held = actionCapabilities(actor);
  return rows.map((r) => {
    const status: CampaignStatus = deriveCampaignStatus(r.lifecycle, asDate(r.starts_at), asDate(r.expires_at), now);
    const planIds = strs(r.plan_ids);
    const m = metrics.get(String(r.code))!;
    const capabilities: CampaignActionCapability[] = [];
    if (r.lifecycle === "draft" && held.includes("campaign.publish")) capabilities.push("campaign.publish");
    if (r.lifecycle === "published") {
      if (held.includes("campaign.revoke")) capabilities.push("campaign.revoke");
      // The console offers "Retry provider sync" behind campaign.publish.
      if (r.provider_sync_state === "failed" && held.includes("campaign.publish")) capabilities.push("campaign.publish");
    }
    return {
      id: String(r.id),
      version: Number(r.version),
      name: String(r.name),
      templateKey: r.template_key ?? null,
      status,
      lifecycle: String(r.lifecycle),
      providerSync: {
        state: String(r.provider_sync_state),
        error: r.provider_sync_error ?? null,
        syncedAt: iso(r.provider_synced_at),
        provider: String(r.provider),
        objectId: r.provider_object_id ?? null,
        attemptedAt: iso(r.provider_sync_attempted_at),
      },
      offer: { kind: "percent_off" as const, percentOff: Number(r.discount_pct) },
      codes: { mode: "public" as const, code: String(r.code) },
      eligibility: {
        planIds,
        channels: strs(r.channels),
        currencies: [planCurrency(planIds)],
        customerRestriction: r.assigned_email ? "assigned_email" : "none",
      },
      window: {
        startsAt: String(r.window_starts_local),
        endsAt: String(r.window_ends_local),
        timezone: String(r.window_timezone),
        startsAtUtc: iso(r.starts_at),
        endsAtUtc: iso(r.expires_at),
      },
      limits: {
        maxRedemptions: r.max_redemptions == null ? null : Number(r.max_redemptions),
        maxPerCustomer: r.max_redemptions_per_user == null ? null : Number(r.max_redemptions_per_user),
      },
      duration: { kind: "once" as const, months: null },
      usage: m.usage,
      outcomes: m.outcomes,
      outcomesStatus: m.outcomesStatus,
      metricsAsOf: m.sourceAsOf,
      capabilities,
      createdBy: String(r.created_by),
      createdAt: iso(r.created_at),
      updatedAt: iso(r.updated_at),
      publishedBy: r.published_by ?? null,
      publishedAt: iso(r.published_at),
      revokedBy: r.revoked_by ?? null,
      revokedAt: iso(r.revoked_at),
      revokeReason: r.revoke_reason ?? null,
    };
  });
}

type WireCampaign = Awaited<ReturnType<typeof toWire>>[number];

function latest(values: Array<string | null>): string | null {
  const v = values.filter((x): x is string => !!x).sort();
  return v.length ? v[v.length - 1] : null;
}

// ── cursor ───────────────────────────────────────────────────────────────────

function encodeCursor(ts: string, id: string): string {
  return Buffer.from(JSON.stringify({ t: ts, i: id })).toString("base64url");
}
function decodeCursor(raw: string): { t: string; i: string } | null {
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (typeof v?.t !== "string" || !Number.isFinite(Date.parse(v.t)) || typeof v?.i !== "string" || !UUID_RE.test(v.i)) {
      return null;
    }
    return { t: v.t, i: v.i };
  } catch {
    return null;
  }
}

const STATUS_SQL = (now: Date) => sql`(CASE
  WHEN p.lifecycle = 'revoked' THEN 'revoked'
  WHEN p.lifecycle <> 'published' THEN 'draft'
  WHEN c.starts_at IS NOT NULL AND ${now.toISOString()}::timestamptz < c.starts_at THEN 'scheduled'
  WHEN c.expires_at IS NOT NULL AND ${now.toISOString()}::timestamptz >= c.expires_at THEN 'ended'
  ELSE 'active' END)`;

// ── idempotency ──────────────────────────────────────────────────────────────

function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v as Record<string, unknown>)
        .sort()
        .map((k) => [k, canonical((v as Record<string, unknown>)[k])]),
    );
  }
  return v;
}
const digestOf = (route: string, target: string, body: unknown) =>
  createHash("sha256").update(JSON.stringify(canonical({ route, target, body: body ?? {} }))).digest("hex");

const scopeOf = (actor: Actor) => `platform:${actor.sub}`;

function strip(body: unknown, replayed: boolean): unknown {
  if (!body || typeof body !== "object") return body;
  const { __idem: _omit, ...rest } = body as Record<string, any>;
  if (replayed && rest.operation && typeof rest.operation === "object") {
    rest.operation = { ...rest.operation, replayed: true };
  }
  return rest;
}

/** Returns true when it already replied (missing/malformed key, replay, conflict). */
async function idempotencyPreflight(
  db: any,
  req: FastifyRequest,
  reply: FastifyReply,
  actor: Actor,
  route: string,
  digest: string,
): Promise<{ handled: true } | { handled: false; key: string }> {
  const raw = req.headers["idempotency-key"];
  const key = typeof raw === "string" ? raw.trim() : "";
  if (!key) {
    reply.code(428).send({ error: "An Idempotency-Key header is required.", code: "idempotency_key_required" });
    return { handled: true };
  }
  if (!IDEMPOTENCY_KEY_RE.test(key)) {
    reply.code(422).send({
      error: "The Idempotency-Key must be 16–128 letters, digits or . _ : -",
      code: "invalid_idempotency_key",
      field: "Idempotency-Key",
    });
    return { handled: true };
  }
  const [stored] = await db
    .select({
      body: idempotencyKeys.responseBody,
      status: idempotencyKeys.responseStatus,
      expiresAt: idempotencyKeys.expiresAt,
    })
    .from(idempotencyKeys)
    .where(
      and(
        eq(idempotencyKeys.tenantId, scopeOf(actor)),
        eq(idempotencyKeys.route, route),
        eq(idempotencyKeys.idempotencyKey, key),
      ),
    )
    .limit(1);
  if (stored && new Date(stored.expiresAt) > new Date()) {
    if ((stored.body as any)?.__idem?.requestSha256 !== digest) {
      reply.code(409).send({
        error: "This Idempotency-Key was already used with a different request.",
        code: "idempotency_conflict",
      });
      return { handled: true };
    }
    reply.code(stored.status).send(strip(stored.body, true));
    return { handled: true };
  }
  return { handled: false, key };
}

// ── operation runner ─────────────────────────────────────────────────────────

interface OpSpec {
  capability: string;
  actionLabel: string;
  auditAction: string;
  route: string;
  digest: string;
  key: string | null;
  status: number;
  reason?: string | null;
  result?: "ok" | "error";
  resourceId?: string;
  mutate: (tx: any) => Promise<{ campaign: WireCampaign; audit: Record<string, unknown>; diff?: any[] }>;
}

async function runCampaignOperation(db: any, req: FastifyRequest, reply: FastifyReply, actor: Actor, spec: OpSpec) {
  const opActor = { id: actor.sub, role: actor.role, name: actor.name ?? null, email: actor.email ?? null };
  const names = await operationDisplayNames(db, opActor, null);
  const bodyOf = (campaign: WireCampaign, operation: any, receipt: any) => ({
    campaign,
    operation,
    receipt: toOperationReceiptWire(receipt, { actorDisplayName: names.actor, receiptPath: operation.receiptPath }),
  });
  let out;
  try {
    out = await runAdminOperation<{ campaign: WireCampaign; audit: Record<string, unknown>; diff?: any[] }>(db, {
      actor: opActor,
      tenantId: null,
      capability: spec.capability,
      resourceType: "price_campaign",
      resourceId: spec.resourceId,
      resourceIdOf: (m) => m.campaign.id,
      resourceNameOf: (m) => m.campaign.name,
      sourceService: "billing-svc",
      reason: spec.reason ?? null,
      receiptPath: RECEIPT_PATH,
      ipAddress: req.ip ?? null,
      userAgent: (req.headers["user-agent"] as string) || null,
      mutate: spec.mutate,
      audit: (m) => ({ action: spec.auditAction, details: { ...m.audit, code: m.campaign.codes.code } }),
      receipt: (m) => ({
        actionLabel: spec.actionLabel,
        resourceName: m.campaign.name,
        result: spec.result ?? "ok",
        diff: m.diff ?? [],
      }),
      idempotency: spec.key
        ? {
            route: spec.route,
            key: spec.key,
            scope: scopeOf(actor),
            response: (m, operation, receipt) => ({
              status: spec.status,
              body: { ...bodyOf(m.campaign, operation, receipt), __idem: { requestSha256: spec.digest } },
            }),
          }
        : undefined,
    });
  } catch (err) {
    if (err instanceof OperationConflictError) {
      const d = err.details as Record<string, unknown>;
      return reply.code(Number(d.httpStatus ?? 409)).send({ error: err.message, ...Object.fromEntries(Object.entries(d).filter(([k]) => k !== "httpStatus")) });
    }
    req.log?.error?.({ err: String(err) }, "price campaign write failed");
    return unavailable(reply);
  }
  if (out.replayed) {
    // A concurrent twin committed first: replay it only if it was the SAME request.
    if ((out.body as any)?.__idem?.requestSha256 !== spec.digest) {
      return reply.code(409).send({
        error: "This Idempotency-Key was already used with a different request.",
        code: "idempotency_conflict",
      });
    }
    return reply.code(out.status).send(strip(out.body, true));
  }
  return reply.code(spec.status).send(bodyOf(out.result.campaign, out.operation, out.receipt));
}

// ── routes ───────────────────────────────────────────────────────────────────

export function registerPriceCampaignRoutes(app: FastifyInstance, db: any) {
  const readOne = async (ex: any, id: string, actor: Actor, now = new Date()) => {
    const rows = await loadRows(ex, sql`WHERE p.id = ${id}::uuid`);
    if (!rows[0]) return null;
    return (await toWire(ex, rows, actor, now))[0];
  };

  app.get("/api/billing/admin/campaign-templates", async (req, reply) => {
    const actor = await requireCapability(req, reply, "price_campaigns.read");
    if (!actor) return;
    try {
      return { items: campaignTemplates(), readAt: new Date().toISOString() };
    } catch (err) {
      req.log?.error?.({ err: String(err) }, "campaign templates unavailable");
      return unavailable(reply);
    }
  });

  app.get(BASE, async (req, reply) => {
    const actor = await requireCapability(req, reply, "price_campaigns.read");
    if (!actor) return;
    const q = (req.query ?? {}) as Record<string, unknown>;
    let limit = DEFAULT_LIMIT;
    if (q.limit !== undefined) {
      const n = Number(q.limit);
      if (!Number.isInteger(n) || n < 1 || n > MAX_LIMIT) {
        return reply.code(422).send({ error: `limit must be 1–${MAX_LIMIT}.`, code: "invalid_limit", field: "limit" });
      }
      limit = n;
    }
    let cursor: { t: string; i: string } | null = null;
    if (typeof q.cursor === "string" && q.cursor) {
      cursor = decodeCursor(q.cursor);
      if (!cursor) return reply.code(422).send({ error: "The cursor is not valid.", code: "invalid_cursor", field: "cursor" });
    }
    let statuses: string[] | null = null;
    if (typeof q.status === "string" && q.status.trim()) {
      statuses = [...new Set(q.status.split(",").map((s) => s.trim()).filter(Boolean))];
      const bad = statuses.filter((s) => !(CAMPAIGN_STATUSES as readonly string[]).includes(s));
      if (bad.length) {
        return reply.code(422).send({
          error: `Unknown status: ${bad.join(", ")}.`,
          code: "invalid_status",
          field: "status",
          allowed: CAMPAIGN_STATUSES,
        });
      }
    }
    const now = new Date();
    try {
      const conds = [sql`TRUE`];
      if (cursor) conds.push(sql`(p.created_at, p.id) < (${cursor.t}::timestamptz, ${cursor.i}::uuid)`);
      if (statuses) conds.push(sql`${STATUS_SQL(now)} IN (${sql.join(statuses.map((s) => sql`${s}`), sql`, `)})`);
      const rows = await loadRows(
        db,
        sql`WHERE ${sql.join(conds, sql` AND `)} ORDER BY p.created_at DESC, p.id DESC LIMIT ${limit + 1}`,
      );
      const page = rows.slice(0, limit);
      const items = await toWire(db, page, actor, now);
      const last = page[page.length - 1];
      return {
        items,
        nextCursor: rows.length > limit && last ? encodeCursor(String(last.cursor_ts), String(last.id)) : null,
        filters: { status: statuses },
        capabilities: actionCapabilities(actor),
        readAt: now.toISOString(),
        sourceAsOf: latest(items.map((i) => i.metricsAsOf)),
      };
    } catch (err) {
      req.log?.error?.({ err: String(err) }, "price campaign list unavailable");
      return unavailable(reply);
    }
  });

  app.get(`${BASE}/:id`, async (req, reply) => {
    const actor = await requireCapability(req, reply, "price_campaigns.read");
    if (!actor) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return notFound(reply, id);
    const now = new Date();
    try {
      const campaign = await readOne(db, id, actor, now);
      if (!campaign) return notFound(reply, id);
      return { campaign, readAt: now.toISOString(), sourceAsOf: campaign.metricsAsOf };
    } catch (err) {
      req.log?.error?.({ err: String(err) }, "price campaign read unavailable");
      return unavailable(reply);
    }
  });

  // ── create (draft) ─────────────────────────────────────────────────────────
  app.post(BASE, async (req, reply) => {
    const actor = await requireCapability(req, reply, "price_campaigns.draft");
    if (!actor) return;
    const parsed = parseCampaignDraft(req.body);
    if (!parsed.ok) {
      const { status, ...body } = parsed.refusal;
      return reply.code(status).send(body);
    }
    const d = parsed.draft;
    const route = "billing.price_campaigns.create";
    const digest = digestOf(route, "-", req.body);
    try {
      const pre = await idempotencyPreflight(db, req, reply, actor, route, digest);
      if (pre.handled) return;
      return await runCampaignOperation(db, req, reply, actor, {
        capability: "price_campaigns.draft",
        actionLabel: "Create price campaign draft",
        auditAction: "billing.price_campaign.created",
        route,
        digest,
        key: pre.key,
        status: 201,
        mutate: async (tx) => {
          const inserted = asRows(
            (await tx.execute(sql`
              INSERT INTO billing_coupons (
                code, description, discount_pct, max_redemptions, redemptions, active,
                coupon_type, max_redemptions_per_user, starts_at, expires_at, campaign
              ) VALUES (
                ${d.code}, ${d.name}, ${d.percentOff}, ${d.maxRedemptions}, 0, false,
                'DISCOUNT', ${d.maxPerCustomer}, ${d.startsAt.toISOString()}::timestamptz,
                ${d.endsAt.toISOString()}::timestamptz, ${d.name.slice(0, 100)}
              )
              ON CONFLICT (code) DO NOTHING
              RETURNING code
            `)) as Rows,
          );
          if (inserted.length === 0) {
            throw new OperationConflictError("That code is already used by another coupon or campaign.", {
              code: "campaign.code_taken",
              field: "code",
            });
          }
          const created = asRows(
            (await tx.execute(sql`
              INSERT INTO billing_price_campaigns (
                code, name, template_key, plan_ids, channels, window_timezone,
                window_starts_local, window_ends_local, created_by
              ) VALUES (
                ${d.code}, ${d.name}, ${d.templateKey},
                ARRAY[${sql.join(d.planIds.map((p) => sql`${p}`), sql`, `)}]::text[],
                ARRAY[${sql.join(d.channels.map((c) => sql`${c}`), sql`, `)}]::text[],
                ${d.timezone}, ${d.startsLocal}, ${d.endsLocal}, ${actor.sub}
              )
              RETURNING id
            `)) as Rows,
          );
          const campaign = (await readOne(tx, String(created[0].id), actor))!;
          return {
            campaign,
            audit: {
              campaignId: campaign.id,
              percentOff: d.percentOff,
              planIds: d.planIds,
              channels: d.channels,
              startsAtUtc: d.startsAt.toISOString(),
              endsAtUtc: d.endsAt.toISOString(),
              timezone: d.timezone,
              maxRedemptions: d.maxRedemptions,
              maxPerCustomer: d.maxPerCustomer,
              templateKey: d.templateKey,
            },
            diff: [{ field: "lifecycle", before: null, after: "draft" }],
          };
        },
      });
    } catch (err) {
      req.log?.error?.({ err: String(err) }, "price campaign create unavailable");
      return unavailable(reply);
    }
  });

  // ── publish ────────────────────────────────────────────────────────────────
  app.post(`${BASE}/:id/publish`, async (req, reply) => {
    const actor = await requireCapability(req, reply, "price_campaigns.publish");
    if (!actor) return;
    const { id } = req.params as { id: string };
    const expectedVersion = (req.body as any)?.expectedVersion;
    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
      return reply.code(422).send({
        error: "expectedVersion must be the campaign version you loaded.",
        code: "invalid_expected_version",
        field: "expectedVersion",
      });
    }
    if (!UUID_RE.test(id)) return notFound(reply, id);
    const route = "billing.price_campaigns.publish";
    const digest = digestOf(route, id, req.body);
    try {
      const pre = await idempotencyPreflight(db, req, reply, actor, route, digest);
      if (pre.handled) return;
      const current = await readOne(db, id, actor);
      if (!current) return notFound(reply, id);
      if (current.version !== expectedVersion) {
        return reply.code(409).send({
          error: "This campaign changed since you loaded it.",
          code: "VERSION_CONFLICT",
          currentVersion: current.version,
        });
      }
      if (current.lifecycle !== "draft") {
        return reply.code(409).send({
          error: `Only a draft can be published; this campaign is ${current.status}.`,
          code: "campaign.invalid_transition",
          from: current.lifecycle,
          to: "published",
        });
      }
      if (current.window.endsAtUtc && Date.parse(current.window.endsAtUtc) <= Date.now()) {
        return reply.code(409).send({
          error: "The campaign window has already ended; create a new draft with future dates.",
          code: "campaign.window_elapsed",
        });
      }
      const stepUp = await verifyStepUpViaIdentity(req, actor, STEP_UP_SCOPE);
      if (!stepUp.ok) {
        return reply.code(401).send({
          error: "step_up_required",
          code: "step_up_required",
          scope: STEP_UP_SCOPE,
          operation: "price_campaigns.publish",
        });
      }
      // Provider first: a campaign goes live only on the provider's
      // acknowledgement of the exact coupon checkout will attach.
      const sync = await pushProviderCoupon(current.codes.code, current.offer.percentOff, ensureStripeCouponForDiscount);
      if (!sync.ok) {
        return await recordSyncFailure(req, reply, actor, current, sync.error, {
          capability: "price_campaigns.publish",
          actionLabel: "Publish price campaign",
          auditAction: "billing.price_campaign.publish_failed",
          stepUp: stepUp.mode,
        });
      }
      return await runCampaignOperation(db, req, reply, actor, {
        capability: "price_campaigns.publish",
        actionLabel: "Publish price campaign",
        auditAction: "billing.price_campaign.published",
        route,
        digest,
        key: pre.key,
        status: 200,
        resourceId: id,
        mutate: async (tx) => {
          const [row] = asRows(
            (await tx.execute(sql`
              SELECT version, lifecycle, code FROM billing_price_campaigns WHERE id = ${id}::uuid FOR UPDATE
            `)) as Rows,
          );
          if (!row) throw new OperationConflictError("Price campaign not found.", { code: "campaign.not_found", httpStatus: 404 });
          if (Number(row.version) !== expectedVersion) {
            throw new OperationConflictError("This campaign changed since you loaded it.", {
              code: "VERSION_CONFLICT",
              currentVersion: Number(row.version),
            });
          }
          if (row.lifecycle !== "draft") {
            throw new OperationConflictError("Only a draft can be published.", {
              code: "campaign.invalid_transition",
              from: row.lifecycle,
              to: "published",
            });
          }
          await tx.execute(sql`
            UPDATE billing_price_campaigns SET
              lifecycle = 'published', version = version + 1,
              published_by = ${actor.sub}, published_at = NOW(),
              provider_sync_state = 'synced', provider_object_id = ${sync.objectId},
              provider_sync_error = NULL, provider_sync_attempted_at = NOW(),
              provider_synced_at = NOW(), updated_at = NOW()
            WHERE id = ${id}::uuid
          `);
          await tx.execute(sql`UPDATE billing_coupons SET active = true WHERE code = ${row.code}`);
          const campaign = (await readOne(tx, id, actor))!;
          return {
            campaign,
            audit: {
              campaignId: id,
              fromVersion: expectedVersion,
              toVersion: campaign.version,
              providerObjectId: sync.objectId,
              stepUp: stepUp.mode,
            },
            diff: [
              { field: "lifecycle", before: "draft", after: "published" },
              { field: "version", before: String(expectedVersion), after: String(campaign.version) },
              { field: "providerSync", before: current.providerSync.state, after: "synced" },
            ],
          };
        },
      });
    } catch (err) {
      req.log?.error?.({ err: String(err) }, "price campaign publish unavailable");
      return unavailable(reply);
    }
  });

  // ── revoke ─────────────────────────────────────────────────────────────────
  app.post(`${BASE}/:id/revoke`, async (req, reply) => {
    const actor = await requireCapability(req, reply, "price_campaigns.revoke");
    if (!actor) return;
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as Record<string, unknown>;
    const expectedVersion = body.expectedVersion;
    if (!Number.isInteger(expectedVersion) || (expectedVersion as number) < 1) {
      return reply.code(422).send({
        error: "expectedVersion must be the campaign version you loaded.",
        code: "invalid_expected_version",
        field: "expectedVersion",
      });
    }
    let reason: string | null = null;
    if (body.reason !== undefined && body.reason !== null) {
      if (typeof body.reason !== "string" || body.reason.trim().length > 1000) {
        return reply.code(422).send({ error: "reason must be text of at most 1000 characters.", code: "invalid_reason", field: "reason" });
      }
      reason = body.reason.trim() || null;
    }
    if (!UUID_RE.test(id)) return notFound(reply, id);
    const route = "billing.price_campaigns.revoke";
    const digest = digestOf(route, id, req.body);
    try {
      const pre = await idempotencyPreflight(db, req, reply, actor, route, digest);
      if (pre.handled) return;
      const current = await readOne(db, id, actor);
      if (!current) return notFound(reply, id);
      if (current.version !== expectedVersion) {
        return reply.code(409).send({
          error: "This campaign changed since you loaded it.",
          code: "VERSION_CONFLICT",
          currentVersion: current.version,
        });
      }
      if (current.lifecycle !== "published") {
        return reply.code(409).send({
          error: `Only a published campaign can be revoked; this campaign is ${current.status}.`,
          code: "campaign.invalid_transition",
          from: current.lifecycle,
          to: "revoked",
        });
      }
      const stepUp = await verifyStepUpViaIdentity(req, actor, STEP_UP_SCOPE);
      if (!stepUp.ok) {
        return reply.code(401).send({
          error: "step_up_required",
          code: "step_up_required",
          scope: STEP_UP_SCOPE,
          operation: "price_campaigns.revoke",
        });
      }
      return await runCampaignOperation(db, req, reply, actor, {
        capability: "price_campaigns.revoke",
        actionLabel: "Revoke price campaign",
        auditAction: "billing.price_campaign.revoked",
        route,
        digest,
        key: pre.key,
        status: 200,
        reason,
        resourceId: id,
        mutate: async (tx) => {
          const [row] = asRows(
            (await tx.execute(sql`
              SELECT version, lifecycle, code FROM billing_price_campaigns WHERE id = ${id}::uuid FOR UPDATE
            `)) as Rows,
          );
          if (!row) throw new OperationConflictError("Price campaign not found.", { code: "campaign.not_found", httpStatus: 404 });
          if (Number(row.version) !== expectedVersion) {
            throw new OperationConflictError("This campaign changed since you loaded it.", {
              code: "VERSION_CONFLICT",
              currentVersion: Number(row.version),
            });
          }
          if (row.lifecycle !== "published") {
            throw new OperationConflictError("Only a published campaign can be revoked.", {
              code: "campaign.invalid_transition",
              from: row.lifecycle,
              to: "revoked",
            });
          }
          await tx.execute(sql`
            UPDATE billing_price_campaigns SET
              lifecycle = 'revoked', version = version + 1,
              revoked_by = ${actor.sub}, revoked_at = NOW(), revoke_reason = ${reason},
              updated_at = NOW()
            WHERE id = ${id}::uuid
          `);
          await tx.execute(sql`UPDATE billing_coupons SET active = false WHERE code = ${row.code}`);
          const campaign = (await readOne(tx, id, actor))!;
          return {
            campaign,
            audit: {
              campaignId: id,
              fromVersion: expectedVersion,
              toVersion: campaign.version,
              statusAtRevoke: current.status,
              liveReservations: campaign.usage.reserved,
              stepUp: stepUp.mode,
            },
            diff: [
              { field: "lifecycle", before: "published", after: "revoked" },
              { field: "version", before: String(expectedVersion), after: String(campaign.version) },
            ],
          };
        },
      });
    } catch (err) {
      req.log?.error?.({ err: String(err) }, "price campaign revoke unavailable");
      return unavailable(reply);
    }
  });

  // ── provider sync (retry) ──────────────────────────────────────────────────
  app.post(`${BASE}/:id/sync`, async (req, reply) => {
    const actor = await requireCapability(req, reply, "price_campaigns.publish");
    if (!actor) return;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return notFound(reply, id);
    const route = "billing.price_campaigns.sync";
    const digest = digestOf(route, id, req.body);
    try {
      const pre = await idempotencyPreflight(db, req, reply, actor, route, digest);
      if (pre.handled) return;
      const current = await readOne(db, id, actor);
      if (!current) return notFound(reply, id);
      if (current.lifecycle === "revoked") {
        return reply.code(409).send({
          error: "A revoked campaign is not synced to the payment provider.",
          code: "campaign.invalid_transition",
          from: "revoked",
          to: "synced",
        });
      }
      const sync = await pushProviderCoupon(current.codes.code, current.offer.percentOff, ensureStripeCouponForDiscount);
      if (!sync.ok) {
        return await recordSyncFailure(req, reply, actor, current, sync.error, {
          capability: "price_campaigns.publish",
          actionLabel: "Sync price campaign to payment provider",
          auditAction: "billing.price_campaign.sync_failed",
          stepUp: null,
        });
      }
      // Recording the provider acknowledgement does not change what anyone is
      // charged, so it does not bump the campaign version.
      return await runCampaignOperation(db, req, reply, actor, {
        capability: "price_campaigns.publish",
        actionLabel: "Sync price campaign to payment provider",
        auditAction: "billing.price_campaign.synced",
        route,
        digest,
        key: pre.key,
        status: 200,
        resourceId: id,
        mutate: async (tx) => {
          await tx.execute(sql`
            UPDATE billing_price_campaigns SET
              provider_sync_state = 'synced', provider_object_id = ${sync.objectId},
              provider_sync_error = NULL, provider_sync_attempted_at = NOW(),
              provider_synced_at = NOW(), updated_at = NOW()
            WHERE id = ${id}::uuid AND lifecycle <> 'revoked'
          `);
          const campaign = (await readOne(tx, id, actor))!;
          return {
            campaign,
            audit: { campaignId: id, providerObjectId: sync.objectId, lifecycle: campaign.lifecycle },
            diff: [{ field: "providerSync", before: current.providerSync.state, after: "synced" }],
          };
        },
      });
    } catch (err) {
      req.log?.error?.({ err: String(err) }, "price campaign sync unavailable");
      return unavailable(reply);
    }
  });

  /**
   * A provider failure is recorded durably (sync state + audit + receipt
   * with result "error") and answered 502. It is NOT stored against the
   * Idempotency-Key, so retrying with the same key tries the provider again.
   * The lifecycle and version do not change: a failed publish leaves a draft.
   */
  async function recordSyncFailure(
    req: FastifyRequest,
    reply: FastifyReply,
    actor: Actor,
    current: WireCampaign,
    error: string,
    spec: { capability: string; actionLabel: string; auditAction: string; stepUp: string | null },
  ) {
    const opActor = { id: actor.sub, role: actor.role, name: actor.name ?? null, email: actor.email ?? null };
    const names = await operationDisplayNames(db, opActor, null);
    const out = await runAdminOperation<WireCampaign>(db, {
      actor: opActor,
      tenantId: null,
      capability: spec.capability,
      resourceType: "price_campaign",
      resourceId: current.id,
      resourceNameOf: (c) => c.name,
      sourceService: "billing-svc",
      receiptPath: RECEIPT_PATH,
      ipAddress: req.ip ?? null,
      userAgent: (req.headers["user-agent"] as string) || null,
      mutate: async (tx: any) => {
        await tx.execute(sql`
          UPDATE billing_price_campaigns SET
            provider_sync_state = 'failed', provider_sync_error = ${error},
            provider_sync_attempted_at = NOW(), updated_at = NOW()
          WHERE id = ${current.id}::uuid
        `);
        return (await readOne(tx, current.id, actor))!;
      },
      audit: (c) => ({
        action: spec.auditAction,
        details: { campaignId: c.id, code: c.codes.code, providerError: error, lifecycle: c.lifecycle, stepUp: spec.stepUp },
      }),
      receipt: (c) => ({
        actionLabel: spec.actionLabel,
        resourceName: c.name,
        result: "error",
        failedServices: ["payment-provider"],
        diff: [{ field: "providerSync", before: current.providerSync.state, after: "failed" }],
      }),
    });
    if (out.replayed) return unavailable(reply); // unreachable: no idempotency on this path
    return reply.code(502).send({
      error: error,
      code: "campaign.provider_sync_failed",
      retryable: true,
      campaign: out.result,
      operation: out.operation,
      receipt: toOperationReceiptWire(out.receipt, { actorDisplayName: names.actor, receiptPath: out.operation.receiptPath }),
    });
  }
}
