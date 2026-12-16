/**
 * Coupon engine — admin management + public validation + authenticated redemption.
 *
 * Admin endpoints (Bearer JWT, platform-role RBAC — lib/platform-authz.ts):
 * reads require `billing:read`, mutations require `billing:manage`. The
 * PLATFORM_ADMIN wildcard covers both; Finance Operations' baseline carries
 * both (doc 03's "finance manages coupons"); and a platform admin can grant
 * or revoke coupon rights per-operator via an explicit token permission bag
 * without touching this service.
 *   GET    /api/billing/admin/coupons                    billing:read
 *   POST   /api/billing/admin/coupons                    billing:manage
 *   POST   /api/billing/admin/coupons/bulk               billing:manage
 *   GET    /api/billing/admin/coupons/analytics          billing:read
 *   GET    /api/billing/admin/coupons/:code              billing:read
 *   GET    /api/billing/admin/coupons/:code/redemptions  billing:read
 *   DELETE /api/billing/admin/coupons/:code              billing:manage
 *
 * Public endpoints (no auth required, IP rate-limited):
 *   POST   /api/billing/coupons/validate
 *
 * Authenticated endpoints (Bearer JWT, PARENT minimum, per-user rate-limited):
 *   POST   /api/billing/coupons/redeem
 *
 * Hardening (drizzle/0146):
 *   - Redemption slots are claimed ATOMICALLY (`UPDATE … WHERE redemptions <
 *     max_redemptions RETURNING`) inside the provisioning transaction, so
 *     concurrent redeems can never exceed `max_redemptions` — the claim
 *     row-locks the coupon and serializes same-code redemptions.
 *   - Every redemption attempt (succeeded AND failed) lands on the durable
 *     `billing_coupon_redemptions` ledger: per-user caps, idempotent
 *     re-redeems, admin history, abuse visibility, campaign analytics.
 *   - Email-bound coupons (`assigned_email`) only redeem for the matching
 *     account; public validation never reveals the assigned email.
 *   - `starts_at` windows reject with `not_active_yet`.
 *   - The public validate endpoint is IP rate-limited (same durable bucket
 *     as redeem) against brute-force code probing.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { createHash, randomInt } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { idempotencyKeys } from "@aivo/db";
import { requirePlatformPermission, Permission } from "../lib/platform-authz.js";
import { verifyStepUpViaIdentity } from "../lib/step-up-internal.js";
import { verifyJWT } from "@aivo/security";
import { createLogger } from "@aivo/observability";
import { emitBillingAudit } from "../lib/audit.js";
import { couponsCreated, couponsRedeemed } from "../lib/metrics.js";
import { pickAttribution } from "../lib/attribution.js";
import {
  provisionTenantEntitlement,
  isValidProvisioningTier,
  isValidProvisioningPlan,
  InvalidProvisioningGrantError,
} from "../lib/provision-tenant.js";
import { buildCouponDailySeries, couponSeriesWindowStart, type CouponDayRow } from "../lib/coupon-series.js";
import { consumeRateLimit, rateLimitHeaders } from "@aivo/rate-limit";
import {
  listCouponsSchema,
  createCouponSchema,
  bulkCreateCouponsSchema,
  deactivateCouponSchema,
  validateCouponSchema,
  redeemCouponSchema,
  listCouponRedemptionsSchema,
  couponAnalyticsSchema,
} from "./schemas.js";

import {
  asRows,
  claimRedemptionSlot,
  lookupCoupon,
  validateCouponRow,
  COUPON_COLUMNS,
  type Rows,
} from "../lib/coupon-store.js";
import {
  reserveDiscount,
  DiscountReservationError,
} from "../lib/discount-reservations.js";

const COUPON_STEP_UP_SCOPE = "config:update" as const;
const COUPON_IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{16,128}$/;
const COUPON_IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

function canonicalizeBody(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonicalizeBody);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v as Record<string, unknown>)
        .sort()
        .map((k) => [k, canonicalizeBody((v as Record<string, unknown>)[k])]),
    );
  }
  return v;
}

function couponRequestDigest(route: string, body: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(canonicalizeBody({ route, body: body ?? {} })))
    .digest("hex");
}

async function couponIdempotencyPreflight(
  db: any,
  req: FastifyRequest,
  reply: FastifyReply,
  actorSub: string,
  route: string,
  digest: string,
): Promise<{ handled: true } | { handled: false; key: string; scope: string }> {
  const raw = req.headers["idempotency-key"];
  const key = typeof raw === "string" ? raw.trim() : "";
  if (!key) {
    reply.code(428).send({
      error: "An Idempotency-Key header is required.",
      code: "idempotency_key_required",
    });
    return { handled: true };
  }
  if (!COUPON_IDEMPOTENCY_KEY_RE.test(key)) {
    reply.code(422).send({
      error: "The Idempotency-Key must be 16–128 letters, digits or . _ : -",
      code: "invalid_idempotency_key",
      field: "Idempotency-Key",
    });
    return { handled: true };
  }
  const scope = `platform:${actorSub}`;
  const [stored] = await db
    .select({
      body: idempotencyKeys.responseBody,
      status: idempotencyKeys.responseStatus,
      expiresAt: idempotencyKeys.expiresAt,
    })
    .from(idempotencyKeys)
    .where(
      and(
        eq(idempotencyKeys.tenantId, scope),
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
    const { __idem: _omit, ...rest } = (stored.body ?? {}) as Record<string, unknown>;
    reply.code(stored.status).send({ ...rest, replayed: true });
    return { handled: true };
  }
  return { handled: false, key, scope };
}

async function saveCouponIdempotency(
  db: any,
  scope: string,
  route: string,
  key: string,
  digest: string,
  status: number,
  body: Record<string, unknown>,
): Promise<void> {
  await db
    .insert(idempotencyKeys)
    .values({
      tenantId: scope,
      route,
      idempotencyKey: key,
      responseStatus: status,
      responseBody: { ...body, __idem: { requestSha256: digest } },
      expiresAt: new Date(Date.now() + COUPON_IDEMPOTENCY_TTL_MS),
    })
    .onConflictDoUpdate({
      target: [idempotencyKeys.tenantId, idempotencyKeys.route, idempotencyKeys.idempotencyKey],
      set: {
        responseStatus: status,
        responseBody: { ...body, __idem: { requestSha256: digest } },
        expiresAt: new Date(Date.now() + COUPON_IDEMPOTENCY_TTL_MS),
      },
    });
}

const auditLog = createLogger("billing-svc.coupons");

/**
 * Per-user 10-req/min token bucket on the redeem path and a per-IP 30-req/min
 * bucket on the public validate path, both backed by Postgres
 * (`billing_rate_limits`) so the limits hold across replicas — see
 * lib/redeem-rate-limit.ts.
 */
const REDEEM_RATE_BURST = 10;
const REDEEM_RATE_WINDOW_SECONDS = 60;
const VALIDATE_RATE_BURST = 30;
const VALIDATE_RATE_WINDOW_SECONDS = 60;

/** First hop of x-forwarded-for, falling back to the socket address. */
function clientIp(req: { headers: Record<string, unknown>; ip?: string }): string {
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim()) return xff.split(",")[0].trim();
  return req.ip ?? "unknown";
}

function normalizeEmail(email: unknown): string {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

interface RedemptionAttempt {
  code: string;
  campaign: string | null;
  couponType: string;
  userId: string | null;
  email: string | null;
  tenantId: string | null;
  status: "succeeded" | "failed";
  failureReason?: string | null;
  details?: Record<string, unknown> | null;
}

async function recordRedemptionAttempt(
  ex: { execute: (q: ReturnType<typeof sql>) => Promise<unknown> },
  attempt: RedemptionAttempt,
): Promise<void> {
  await ex.execute(sql`
    INSERT INTO billing_coupon_redemptions (
      code, campaign, coupon_type, user_id, email, tenant_id,
      status, failure_reason, details
    )
    VALUES (
      ${attempt.code}, ${attempt.campaign}, ${attempt.couponType},
      ${attempt.userId}, ${attempt.email}, ${attempt.tenantId},
      ${attempt.status}, ${attempt.failureReason ?? null},
      ${attempt.details ? JSON.stringify(attempt.details) : null}
    )
  `);
}

/** Typed control-flow error so redeem failures inside the transaction roll
 *  back the claimed slot and map to a precise 422 response. */
class CouponRedeemError extends Error {
  constructor(public readonly reason: string) {
    super(reason);
  }
}

// ── shared create-payload validation (single + bulk) ─────────────────────────

interface CouponGrantFields {
  couponType: "DISCOUNT" | "SUBSCRIPTION" | "PROVISIONING";
  description: string | null;
  discountPct: number;
  maxRedemptions: number | null;
  maxRedemptionsPerUser: number | null;
  /** ISO strings — raw `sql` params must not be Date objects (they stringify
   *  to a format Postgres rejects). */
  expiresAt: string | null;
  startsAt: string | null;
  campaign: string | null;
  grantsTier: string | null;
  grantsPlan: string | null;
  grantsSeatLimit: number | null;
  grantsDurationDays: number | null;
}

function parseGrantFields(
  body: Record<string, unknown>,
): { ok: true; fields: CouponGrantFields } | { ok: false; error: string } {
  const couponType: CouponGrantFields["couponType"] =
    body.couponType === "SUBSCRIPTION"
      ? "SUBSCRIPTION"
      : body.couponType === "PROVISIONING"
        ? "PROVISIONING"
        : "DISCOUNT";
  const discountPct = Number(body.discountPct ?? 0);
  const grantsTier = typeof body.grantsTier === "string" ? body.grantsTier : null;
  const grantsPlan = typeof body.grantsPlan === "string" ? body.grantsPlan : null;
  const grantsSeatLimit = body.grantsSeatLimit != null ? Number(body.grantsSeatLimit) : null;
  const grantsDurationDays =
    body.grantsDurationDays != null ? Number(body.grantsDurationDays) : null;

  if (couponType === "DISCOUNT") {
    if (!Number.isFinite(discountPct) || discountPct < 1 || discountPct > 100) {
      return { ok: false, error: "invalid_discount" };
    }
  } else if (couponType === "SUBSCRIPTION") {
    if (!grantsDurationDays || grantsDurationDays < 1) {
      return { ok: false, error: "subscription_coupon_missing_duration" };
    }
  } else {
    if (!grantsTier || !grantsPlan || !grantsDurationDays) {
      return { ok: false, error: "provisioning_coupon_missing_fields" };
    }
    if (!isValidProvisioningTier(grantsTier)) {
      return { ok: false, error: "invalid_provisioning_tier" };
    }
    if (!isValidProvisioningPlan(grantsPlan)) {
      return { ok: false, error: "invalid_provisioning_plan" };
    }
  }

  const maxRedemptionsPerUser =
    body.maxRedemptionsPerUser != null ? Number(body.maxRedemptionsPerUser) : null;
  if (maxRedemptionsPerUser != null && (!Number.isInteger(maxRedemptionsPerUser) || maxRedemptionsPerUser < 1)) {
    return { ok: false, error: "invalid_max_redemptions_per_user" };
  }

  const parseIsoDate = (value: unknown): string | null | undefined => {
    if (typeof value !== "string" || !value.trim()) return null;
    const at = new Date(value);
    return Number.isNaN(at.getTime()) ? undefined : at.toISOString();
  };
  const expiresAt = parseIsoDate(body.expiresAt);
  const startsAt = parseIsoDate(body.startsAt);
  if (expiresAt === undefined || startsAt === undefined) {
    return { ok: false, error: "invalid_date" };
  }

  return {
    ok: true,
    fields: {
      couponType,
      description: typeof body.description === "string" ? body.description : null,
      discountPct,
      maxRedemptions: body.maxRedemptions != null ? Number(body.maxRedemptions) : null,
      maxRedemptionsPerUser,
      expiresAt,
      startsAt,
      campaign:
        typeof body.campaign === "string" && body.campaign.trim()
          ? body.campaign.trim().slice(0, 100)
          : null,
      grantsTier,
      grantsPlan,
      grantsSeatLimit,
      grantsDurationDays,
    },
  };
}

async function insertCoupon(
  ex: { execute: (q: ReturnType<typeof sql>) => Promise<unknown> },
  code: string,
  fields: CouponGrantFields,
  assignedEmail: string | null,
): Promise<boolean> {
  const inserted = (await ex.execute(sql`
    INSERT INTO billing_coupons (
      code, description, discount_pct, max_redemptions, expires_at,
      coupon_type, grants_tier, grants_plan, grants_seat_limit,
      grants_duration_days, assigned_email, max_redemptions_per_user,
      starts_at, campaign
    )
    VALUES (
      ${code}, ${fields.description}, ${fields.discountPct}, ${fields.maxRedemptions},
      ${fields.expiresAt}, ${fields.couponType}, ${fields.grantsTier}, ${fields.grantsPlan},
      ${fields.grantsSeatLimit}, ${fields.grantsDurationDays}, ${assignedEmail},
      ${fields.maxRedemptionsPerUser}, ${fields.startsAt}, ${fields.campaign}
    )
    ON CONFLICT (code) DO NOTHING
    RETURNING code
  `)) as Rows;
  return asRows(inserted).length > 0;
}

/**
 * High-entropy, unambiguous code generation for bulk campaigns. 23 letters
 * (no I/L/O) + 8 digits (no 0/1), 10 chars ≈ 49 bits — combined with the
 * per-IP validate limit and per-user redeem limit, brute-force discovery is
 * not practical. `crypto.randomInt` avoids modulo bias.
 */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function generateCouponCode(prefix: string): string {
  let suffix = "";
  for (let i = 0; i < 10; i++) suffix += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `${prefix}-${suffix}`;
}

export function registerCouponRoutes(app: FastifyInstance, db: any) {
  // The `billing_coupons` + `billing_coupon_redemptions` tables are owned by
  // canonical migrations (packages/db/drizzle/0090_billing_coupons.sql,
  // 0146_coupon_hardening.sql, applied by `db:migrate`).

  app.get("/api/billing/admin/coupons", { schema: listCouponsSchema }, async (req, reply) => {
    const me = await requirePlatformPermission(req, reply, Permission.BillingRead);
    if (!me) return;
    const result = (await db.execute(sql`
      SELECT ${COUPON_COLUMNS}
      FROM billing_coupons
      ORDER BY created_at DESC
      LIMIT 500
    `)) as Rows;
    return { coupons: asRows(result) };
  });

  app.post("/api/billing/admin/coupons", { schema: createCouponSchema }, async (req, reply) => {
    const me = await requirePlatformPermission(req, reply, Permission.BillingManage);
    if (!me) return;
    const body = (req.body ?? {}) as Record<string, unknown>;

    const route = "POST /api/billing/admin/coupons";
    const digest = couponRequestDigest(route, body);
    const idem = await couponIdempotencyPreflight(db, req, reply, me.sub, route, digest);
    if (idem.handled) return;

    const stepUp = await verifyStepUpViaIdentity(
      req,
      {
        sub: me.sub,
        role: me.role,
        tenantId: (me as any).tenantId ?? null,
        sid: (me as any).sid ?? null,
      },
      COUPON_STEP_UP_SCOPE,
    );
    if (!stepUp.ok) {
      reply.code(401).send({
        error: "Step-up authentication required.",
        code: "step_up_required",
        scope: COUPON_STEP_UP_SCOPE,
        reason: stepUp.reason,
      });
      return;
    }

    const code = typeof body.code === "string" ? body.code.trim() : "";

    if (!code || !/^[A-Z0-9_-]{2,64}$/.test(code)) {
      reply.code(400).send({ error: "invalid_code" });
      return;
    }

    const parsed = parseGrantFields(body);
    if (!parsed.ok) {
      reply.code(400).send({ error: parsed.error });
      return;
    }
    const assignedEmail = normalizeEmail(body.assignedEmail) || null;
    if (assignedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(assignedEmail)) {
      reply.code(400).send({ error: "invalid_assigned_email" });
      return;
    }

    type SingleTxResult =
      | { kind: "created"; responseBody: Record<string, unknown> }
      | { kind: "replay"; status: number; body: Record<string, unknown> }
      | { kind: "conflict" }
      | { kind: "duplicate_code" };

    const txResult: SingleTxResult = await db.transaction(async (tx: any) => {
      // A4 single-code: claim the idempotency slot inside the same transaction
      // as insertCoupon so concurrent retries serialize on the unique index and
      // any failure rolls back both the coupon and the idempotency key atomically.
      const claimed = await tx
        .insert(idempotencyKeys)
        .values({
          tenantId: idem.scope,
          route,
          idempotencyKey: idem.key,
          responseStatus: 201,
          responseBody: { __idem: { requestSha256: digest, pending: true } },
          expiresAt: new Date(Date.now() + COUPON_IDEMPOTENCY_TTL_MS),
        })
        .onConflictDoNothing({
          target: [idempotencyKeys.tenantId, idempotencyKeys.route, idempotencyKeys.idempotencyKey],
        })
        .returning({ key: idempotencyKeys.idempotencyKey });

      if (claimed.length === 0) {
        const [existing] = await tx
          .select({
            body: idempotencyKeys.responseBody,
            status: idempotencyKeys.responseStatus,
            expiresAt: idempotencyKeys.expiresAt,
          })
          .from(idempotencyKeys)
          .where(
            and(
              eq(idempotencyKeys.tenantId, idem.scope),
              eq(idempotencyKeys.route, route),
              eq(idempotencyKeys.idempotencyKey, idem.key),
            ),
          )
          .limit(1);
        if (existing && new Date(existing.expiresAt) > new Date()) {
          if ((existing.body as any)?.__idem?.requestSha256 !== digest) {
            return { kind: "conflict" };
          }
          const { __idem: _omit, ...rest } = (existing.body ?? {}) as Record<string, unknown>;
          return { kind: "replay", status: existing.status, body: { ...rest, replayed: true } };
        }
      }

      const created = await insertCoupon(tx, code, parsed.fields, assignedEmail);
      if (!created) {
        await tx
          .delete(idempotencyKeys)
          .where(
            and(
              eq(idempotencyKeys.tenantId, idem.scope),
              eq(idempotencyKeys.route, route),
              eq(idempotencyKeys.idempotencyKey, idem.key),
            ),
          );
        return { kind: "duplicate_code" };
      }

      let auditDelivered = false;
      await tx.execute(sql`SAVEPOINT sp_single_coupon_audit`);
      try {
        const audit = await emitBillingAudit(tx, auditLog, {
          eventType: "billing.coupon.created",
          userId: me.sub ?? null,
          resourceId: code,
          details: {
            couponType: parsed.fields.couponType,
            code,
            discountPct: parsed.fields.couponType === "DISCOUNT" ? parsed.fields.discountPct : undefined,
            grantsTier: parsed.fields.grantsTier,
            grantsPlan: parsed.fields.grantsPlan,
            grantsSeatLimit: parsed.fields.grantsSeatLimit,
            grantsDurationDays: parsed.fields.grantsDurationDays,
            maxRedemptions: parsed.fields.maxRedemptions,
            maxRedemptionsPerUser: parsed.fields.maxRedemptionsPerUser,
            emailBound: Boolean(assignedEmail),
            campaign: parsed.fields.campaign,
            startsAt: parsed.fields.startsAt,
            expiresAt: parsed.fields.expiresAt,
            stepUp: stepUp.mode,
          },
        });
        auditDelivered = audit.delivered;
        await tx.execute(sql`RELEASE SAVEPOINT sp_single_coupon_audit`);
      } catch {
        await tx.execute(sql`ROLLBACK TO SAVEPOINT sp_single_coupon_audit`);
      }

      const responseBody = { ok: true, code, auditDelivered };
      await saveCouponIdempotency(tx, idem.scope, route, idem.key, digest, 201, responseBody);
      return { kind: "created", responseBody };
    });

    if (txResult.kind === "conflict") {
      reply.code(409).send({ error: "idempotency_key_reused_with_different_payload" });
      return;
    }
    if (txResult.kind === "replay") {
      reply.code(txResult.status as 201).send(txResult.body);
      return;
    }
    if (txResult.kind === "duplicate_code") {
      reply.code(409).send({ error: "duplicate_code" });
      return;
    }

    couponsCreated.increment(1, { type: parsed.fields.couponType });
    reply.code(201).send(txResult.responseBody);
  });

  // ── Admin: bulk-generate unique campaign codes ──────────────────────────────
  app.post(
    "/api/billing/admin/coupons/bulk",
    { schema: bulkCreateCouponsSchema },
    async (req, reply) => {
      const me = await requirePlatformPermission(req, reply, Permission.BillingManage);
      if (!me) return;
      const body = (req.body ?? {}) as Record<string, unknown>;

      const route = "POST /api/billing/admin/coupons/bulk";
      const digest = couponRequestDigest(route, body);
      const idem = await couponIdempotencyPreflight(db, req, reply, me.sub, route, digest);
      if (idem.handled) return;

      const stepUp = await verifyStepUpViaIdentity(
        req,
        {
          sub: me.sub,
          role: me.role,
          tenantId: (me as any).tenantId ?? null,
          sid: (me as any).sid ?? null,
        },
        COUPON_STEP_UP_SCOPE,
      );
      if (!stepUp.ok) {
        reply.code(401).send({
          error: "Step-up authentication required.",
          code: "step_up_required",
          scope: COUPON_STEP_UP_SCOPE,
          reason: stepUp.reason,
        });
        return;
      }

      const count = Number(body.count ?? 0);
      if (!Number.isInteger(count) || count < 1 || count > 500) {
        reply.code(400).send({ error: "invalid_count" });
        return;
      }
      const prefix =
        typeof body.prefix === "string" && body.prefix.trim()
          ? body.prefix.trim().toUpperCase()
          : "AIVO";
      if (!/^[A-Z0-9][A-Z0-9_-]{0,20}$/.test(prefix)) {
        reply.code(400).send({ error: "invalid_prefix" });
        return;
      }

      const parsed = parseGrantFields(body);
      if (!parsed.ok) {
        reply.code(400).send({ error: parsed.error });
        return;
      }
      // Bulk codes default to single-use unless the campaign says otherwise.
      if (parsed.fields.maxRedemptions == null) parsed.fields.maxRedemptions = 1;

      // Optional 1:1 email binding (CSV import path: one address per code).
      let assignedEmails: (string | null)[] | null = null;
      if (Array.isArray(body.assignedEmails)) {
        if (body.assignedEmails.length !== count) {
          reply.code(400).send({ error: "assigned_emails_count_mismatch" });
          return;
        }
        assignedEmails = [];
        for (const raw of body.assignedEmails) {
          const email = normalizeEmail(raw);
          if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            reply.code(400).send({ error: "invalid_assigned_email" });
            return;
          }
          assignedEmails.push(email);
        }
      }

      type BulkTxResult =
        | { kind: "created"; responseBody: Record<string, unknown> }
        | { kind: "replay"; status: number; body: Record<string, unknown> }
        | { kind: "conflict" }
        | { kind: "code_generation_failed" };

      const txResult: BulkTxResult = await db.transaction(async (tx: any) => {
        // Claim the idempotency slot inside the same transaction so concurrent
        // retries with the same Idempotency-Key serialize on the unique index
        // and mid-batch failures roll back both the codes and the key atomically.
        const claimed = await tx
          .insert(idempotencyKeys)
          .values({
            tenantId: idem.scope,
            route,
            idempotencyKey: idem.key,
            responseStatus: 201,
            responseBody: { __idem: { requestSha256: digest, pending: true } },
            expiresAt: new Date(Date.now() + COUPON_IDEMPOTENCY_TTL_MS),
          })
          .onConflictDoNothing({
            target: [idempotencyKeys.tenantId, idempotencyKeys.route, idempotencyKeys.idempotencyKey],
          })
          .returning({ key: idempotencyKeys.idempotencyKey });

        if (claimed.length === 0) {
          const [existing] = await tx
            .select({
              body: idempotencyKeys.responseBody,
              status: idempotencyKeys.responseStatus,
              expiresAt: idempotencyKeys.expiresAt,
            })
            .from(idempotencyKeys)
            .where(
              and(
                eq(idempotencyKeys.tenantId, idem.scope),
                eq(idempotencyKeys.route, route),
                eq(idempotencyKeys.idempotencyKey, idem.key),
              ),
            )
            .limit(1);
          if (existing && new Date(existing.expiresAt) > new Date()) {
            if ((existing.body as any)?.__idem?.requestSha256 !== digest) {
              return { kind: "conflict" };
            }
            const { __idem: _omit, ...rest } = (existing.body ?? {}) as Record<string, unknown>;
            return { kind: "replay", status: existing.status, body: { ...rest, replayed: true } };
          }
        }

        const codes: string[] = [];
        for (let i = 0; i < count; i++) {
          let created = false;
          // Collisions are ~impossible (49-bit space); retry a few times anyway.
          for (let attempt = 0; attempt < 5 && !created; attempt++) {
            const candidate = generateCouponCode(prefix);
            created = await insertCoupon(
              tx,
              candidate,
              parsed.fields,
              assignedEmails ? assignedEmails[i] : null,
            );
            if (created) codes.push(candidate);
          }
          if (!created) {
            throw new Error("code_generation_failed");
          }
        }

        // Audit the batch WITHOUT the plaintext codes — the codes are returned
        // once in this response; the admin list remains the retrieval surface.
        // Guarded by a savepoint so a non-strict audit failure cannot abort the
        // surrounding coupon transaction.
        await tx.execute(sql`SAVEPOINT billing_audit`);
        const audit = await emitBillingAudit(tx, auditLog, {
          eventType: "billing.coupon.created",
          userId: me.sub ?? null,
          resourceId: `bulk:${prefix}`,
          details: {
            action: "bulk_generate",
            couponType: parsed.fields.couponType,
            count,
            prefix,
            campaign: parsed.fields.campaign,
            emailBound: Boolean(assignedEmails),
            maxRedemptions: parsed.fields.maxRedemptions,
            maxRedemptionsPerUser: parsed.fields.maxRedemptionsPerUser,
            startsAt: parsed.fields.startsAt,
            expiresAt: parsed.fields.expiresAt,
            stepUp: stepUp.mode,
          },
        });
        if (!audit.delivered) {
          await tx.execute(sql`ROLLBACK TO SAVEPOINT billing_audit`);
        } else {
          await tx.execute(sql`RELEASE SAVEPOINT billing_audit`);
        }

        const responseBody = {
          ok: true,
          count: codes.length,
          campaign: parsed.fields.campaign,
          codes,
          auditDelivered: audit.delivered,
        };
        await saveCouponIdempotency(tx, idem.scope, route, idem.key, digest, 201, responseBody);
        return { kind: "created", responseBody };
      }).catch((err: unknown) => {
        if (err instanceof Error && err.message === "code_generation_failed") {
          return { kind: "code_generation_failed" } as BulkTxResult;
        }
        throw err;
      });

      if (txResult.kind === "conflict") {
        (reply as FastifyReply).code(409).send({
          error: "This Idempotency-Key was already used with a different request.",
          code: "idempotency_conflict",
        });
        return;
      }
      if (txResult.kind === "replay") {
        (reply as FastifyReply).code(txResult.status).send(txResult.body);
        return;
      }
      if (txResult.kind === "code_generation_failed") {
        reply.code(500).send({ error: "code_generation_failed" });
        return;
      }

      couponsCreated.increment(count, { type: parsed.fields.couponType });
      reply.code(201).send(txResult.responseBody);
    },
  );

  // ── Admin: campaign/code analytics ──────────────────────────────────────────
  app.get(
    "/api/billing/admin/coupons/analytics",
    { schema: couponAnalyticsSchema },
    async (req, reply) => {
      const me = await requirePlatformPermission(req, reply, Permission.BillingRead);
      if (!me) return;

      const totalsRow = asRows(
        (await db.execute(sql`
          SELECT
            COUNT(*)::int AS codes,
            COUNT(*) FILTER (WHERE active)::int AS active_codes,
            COALESCE(SUM(redemptions), 0)::int AS counter_redemptions
          FROM billing_coupons
        `)) as Rows,
      )[0];
      const ledgerTotals = asRows(
        (await db.execute(sql`
          SELECT
            COUNT(*) FILTER (WHERE status = 'succeeded')::int AS succeeded,
            COUNT(*) FILTER (WHERE status = 'failed')::int AS failed
          FROM billing_coupon_redemptions
        `)) as Rows,
      )[0];
      const byType = asRows(
        (await db.execute(sql`
          SELECT coupon_type,
            COUNT(*) FILTER (WHERE status = 'succeeded')::int AS succeeded,
            COUNT(*) FILTER (WHERE status = 'failed')::int AS failed
          FROM billing_coupon_redemptions
          GROUP BY coupon_type
          ORDER BY coupon_type
        `)) as Rows,
      );
      const byCampaign = asRows(
        (await db.execute(sql`
          SELECT COALESCE(campaign, '(none)') AS campaign,
            COUNT(*) FILTER (WHERE status = 'succeeded')::int AS succeeded,
            COUNT(*) FILTER (WHERE status = 'failed')::int AS failed
          FROM billing_coupon_redemptions
          GROUP BY 1
          ORDER BY succeeded DESC
          LIMIT 50
        `)) as Rows,
      );
      // Dense, UTC-keyed 30-day window (lib/coupon-series.ts): days with no
      // ledger rows are observed zeros, so the series is zero-filled here and
      // consumers can enforce contiguity instead of plotting a sparse list.
      const now = new Date();
      const windowStartIso = couponSeriesWindowStart(now).toISOString();
      const last30Days = buildCouponDailySeries(
        asRows(
          (await db.execute(sql`
            SELECT to_char(date_trunc('day', redeemed_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
              COUNT(*) FILTER (WHERE status = 'succeeded')::int AS succeeded,
              COUNT(*) FILTER (WHERE status = 'failed')::int AS failed
            FROM billing_coupon_redemptions
            WHERE redeemed_at >= ${windowStartIso}::timestamptz
            GROUP BY 1
            ORDER BY 1
          `)) as Rows,
        ) as CouponDayRow[],
        now,
      );
      const failureReasons = asRows(
        (await db.execute(sql`
          SELECT COALESCE(failure_reason, 'unknown') AS reason, COUNT(*)::int AS count
          FROM billing_coupon_redemptions
          WHERE status = 'failed'
          GROUP BY 1
          ORDER BY count DESC
          LIMIT 25
        `)) as Rows,
      );

      return {
        totals: {
          codes: totalsRow?.codes ?? 0,
          activeCodes: totalsRow?.active_codes ?? 0,
          counterRedemptions: totalsRow?.counter_redemptions ?? 0,
          succeeded: ledgerTotals?.succeeded ?? 0,
          failed: ledgerTotals?.failed ?? 0,
        },
        byType,
        byCampaign,
        last30Days,
        failureReasons,
      };
    },
  );

  // ── Admin: fetch a single coupon (detail + live redemption count) ──────────
  app.get("/api/billing/admin/coupons/:code", async (req, reply) => {
    const me = await requirePlatformPermission(req, reply, Permission.BillingRead);
    if (!me) return;
    const { code } = req.params as { code: string };
    const row = await lookupCoupon(db, code);
    if (!row) {
      reply.code(404).send({ error: "not_found" });
      return;
    }
    return { coupon: row };
  });

  // ── Admin: a code's redemption ledger (succeeded + failed attempts) ────────
  app.get(
    "/api/billing/admin/coupons/:code/redemptions",
    { schema: listCouponRedemptionsSchema },
    async (req, reply) => {
      const me = await requirePlatformPermission(req, reply, Permission.BillingRead);
      if (!me) return;
      const { code } = req.params as { code: string };
      const result = (await db.execute(sql`
        SELECT id, code, campaign, coupon_type, user_id, email, tenant_id,
               status, failure_reason, details, redeemed_at
        FROM billing_coupon_redemptions
        WHERE UPPER(TRIM(code)) = UPPER(TRIM(${code}))
        ORDER BY redeemed_at DESC
        LIMIT 200
      `)) as Rows;
      return { redemptions: asRows(result) };
    },
  );

  app.delete(
    "/api/billing/admin/coupons/:code",
    { schema: deactivateCouponSchema },
    async (req, reply) => {
      const me = await requirePlatformPermission(req, reply, Permission.BillingManage);
      if (!me) return;
      const params = req.params as { code: string };
      // Round-2 S2: a code owned by a price campaign is switched off only by
      // the campaign's revoke (versioned, step-up-gated, receipted). Flipping
      // the coupon row here would leave the campaign reading "published"
      // while checkout refuses it, and would skip the step-up.
      const owned = asRows(
        (await db.execute(sql`
          SELECT id FROM billing_price_campaigns WHERE code = UPPER(TRIM(${params.code})) LIMIT 1
        `)) as Rows,
      )[0];
      if (owned) {
        reply.code(409).send({
          error: "This code belongs to a price campaign; revoke it from the price campaign console.",
          code: "coupon.managed_by_price_campaign",
          campaignId: String(owned.id),
        });
        return;
      }
      await db.execute(sql`
      UPDATE billing_coupons SET active = false WHERE code = ${params.code}
    `);
      await emitBillingAudit(db, auditLog, {
        eventType: "billing.coupon.disabled",
        userId: me.sub ?? null,
        resourceId: params.code,
        details: { code: params.code },
      });
      return { ok: true, code: params.code };
    },
  );

  // ── Public: validate a coupon code (no auth required, IP rate-limited) ─────
  app.post(
    "/api/billing/coupons/validate",
    { schema: validateCouponSchema },
    async (req, reply) => {
      // Per-IP durable bucket against brute-force code probing. The redeem
      // path has its own per-user bucket; this one protects the unauthenticated
      // surface.
      const rl = await consumeRateLimit(db, {
        scope: "coupon:validate",
        subject: clientIp(req as any),
        burst: VALIDATE_RATE_BURST,
        windowSeconds: VALIDATE_RATE_WINDOW_SECONDS,
      });
      for (const [k, v] of Object.entries(rateLimitHeaders(rl))) reply.header(k, v);
      if (!rl.allowed) {
        return reply
          .code(429)
          .send({ valid: false, reason: "too_many_requests", retryAfterSeconds: rl.retryAfterSeconds });
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const code = typeof body.code === "string" ? body.code.trim() : "";
      // Public route — no JWT actor. Best-effort attribution from the tenant
      // hint the signup widget sends so we can correlate brute-force probing
      // by tenant during incident review.
      const tenantId =
        typeof body.tenantId === "string" && body.tenantId.trim() ? body.tenantId.trim() : null;

      const emitValidateAudit = async (
        result: "invalid_input" | "not_found" | "rejected" | "valid",
        reason?: string,
      ) => {
        await emitBillingAudit(db, auditLog, {
          // billing.coupon.validated lands on `audit_events` as a billing
          // sub-event; `details.action` keeps the lifecycle distinct from
          // redeemed/created/disabled when filtering the platform audit page.
          eventType: "billing.coupon.validated" as any,
          tenantId,
          userId: null,
          resourceId: code || null,
          details: {
            action: "validate",
            code: code || null,
            result,
            reason: reason ?? null,
            ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
            userAgent: (req.headers["user-agent"] as string) || null,
          },
        });
      };

      if (!code) {
        await emitValidateAudit("invalid_input", "missing_code");
        return reply.code(400).send({ valid: false, reason: "missing_code" });
      }

      const row = await lookupCoupon(db, code);
      if (!row) {
        await emitValidateAudit("not_found");
        return { valid: false, reason: "not_found" };
      }

      const check = validateCouponRow(row);
      if (!check.valid) {
        await emitValidateAudit("rejected", check.reason);
        return check;
      }

      await emitValidateAudit("valid");
      // NOTE: `assigned_email` itself is never returned here — the public
      // surface only reveals THAT a code is email-bound, not to whom.
      return {
        valid: true,
        couponType: row.coupon_type ?? "DISCOUNT",
        discountPct: row.discount_pct ?? 0,
        grantsTier: row.grants_tier ?? null,
        grantsPlan: row.grants_plan ?? null,
        grantsSeatLimit: row.grants_seat_limit ?? null,
        grantsDurationDays: row.grants_duration_days ?? null,
        description: row.description ?? null,
        emailBound: Boolean(row.assigned_email),
        campaign: row.campaign ?? null,
        expiresAt: row.expires_at ?? null,
      };
    },
  );

  // ── Authenticated: redeem a coupon (PARENT minimum) ────────────────────────
  app.post("/api/billing/coupons/redeem", { schema: redeemCouponSchema }, async (req, reply) => {
    const auth = req.headers.authorization;
    if (!auth?.startsWith("Bearer ")) {
      return reply.code(401).send({ error: "missing_bearer_token" });
    }
    let jwtPayload: any;
    try {
      jwtPayload = await verifyJWT(auth.slice(7).trim());
    } catch {
      return reply.code(401).send({ error: "invalid_token" });
    }

    // Rate-limit: 10 redemption attempts per user per minute (durable bucket).
    const rl = await consumeRateLimit(db, {
      scope: "coupon:redeem",
      subject: String(jwtPayload.sub),
      burst: REDEEM_RATE_BURST,
      windowSeconds: REDEEM_RATE_WINDOW_SECONDS,
    });
    for (const [k, v] of Object.entries(rateLimitHeaders(rl))) reply.header(k, v);
    if (!rl.allowed) {
      return reply.code(429).send({ error: "too_many_requests", retryAfterSeconds: rl.retryAfterSeconds });
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const code = typeof body.code === "string" ? body.code.trim() : "";
    const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
    // Campaign attribution from the ?coupon=&utm_… signup link, persisted on
    // the subscription metadata for pilot conversion reporting.
    const attribution = pickAttribution(body);

    if (!code || !tenantId) {
      return reply.code(400).send({ error: "missing_fields" });
    }

    // Only allow the user to redeem for their own tenant (or PLATFORM_ADMIN)
    if (jwtPayload.role !== "PLATFORM_ADMIN" && jwtPayload.tenantId !== tenantId) {
      return reply.code(403).send({ error: "tenant_mismatch" });
    }

    const row = await lookupCoupon(db, code);
    if (!row) return reply.code(404).send({ ok: false, error: "not_found" });

    const userId: string = jwtPayload.sub;
    const userEmail = normalizeEmail(jwtPayload.email);
    const couponType: string = row.coupon_type ?? "DISCOUNT";
    const attemptBase = {
      code: row.code as string,
      campaign: (row.campaign as string | null) ?? null,
      couponType,
      userId,
      email: userEmail || null,
      tenantId,
    };
    const recordFailure = async (reason: string) => {
      await recordRedemptionAttempt(db, {
        ...attemptBase,
        status: "failed",
        failureReason: reason,
      });
    };

    const check = validateCouponRow(row);
    if (!check.valid) {
      await recordFailure(check.reason);
      return reply.code(422).send({ ok: false, ...check });
    }

    // Email-bound codes only redeem for the assigned account.
    if (row.assigned_email && normalizeEmail(row.assigned_email) !== userEmail) {
      await recordFailure("email_mismatch");
      return reply.code(403).send({ ok: false, error: "coupon_not_assigned_to_user" });
    }

    // Idempotent re-redeem: a SUBSCRIPTION/PROVISIONING coupon the same user
    // already redeemed for the same tenant returns the original grant instead
    // of provisioning twice (double-submit safety on flaky networks).
    if (couponType !== "DISCOUNT") {
      const prior = asRows(
        (await db.execute(sql`
          SELECT details
          FROM billing_coupon_redemptions
          WHERE code = ${row.code} AND user_id = ${userId} AND tenant_id = ${tenantId}
            AND status = 'succeeded'
          ORDER BY redeemed_at DESC
          LIMIT 1
        `)) as Rows,
      )[0];
      if (prior) {
        const details = (prior.details ?? {}) as Record<string, unknown>;
        return {
          ok: true,
          alreadyRedeemed: true,
          couponType,
          grantsTier: (details.grantsTier as string) ?? row.grants_tier ?? undefined,
          grantsPlan: (details.grantsPlan as string) ?? row.grants_plan ?? undefined,
          grantsSeatLimit:
            (details.grantsSeatLimit as number | null) ?? row.grants_seat_limit ?? null,
          grantsDurationDays:
            (details.grantsDurationDays as number) ?? row.grants_duration_days ?? undefined,
          expiresAt: (details.expiresAt as string | null) ?? null,
          message: "Coupon already redeemed",
        };
      }
    }

    // Everything from here happens inside ONE transaction: the atomic slot
    // claim row-locks the coupon (serializing same-code redemptions), the
    // per-user cap is re-checked under that lock, then the entitlement and
    // ledger row commit together — or everything (including the claimed slot)
    // rolls back.
    const enforcePerUserCap = async (tx: any) => {
      if (row.max_redemptions_per_user == null) return;
      const used = asRows(
        (await tx.execute(sql`
          SELECT COUNT(*)::int AS used
          FROM billing_coupon_redemptions
          WHERE code = ${row.code} AND user_id = ${userId} AND status = 'succeeded'
        `)) as Rows,
      )[0];
      if ((used?.used ?? 0) >= row.max_redemptions_per_user) {
        throw new CouponRedeemError("per_user_limit_reached");
      }
    };

    try {
      if (couponType === "DISCOUNT") {
        // RT-01: a price-discount code is never "applied" at lookup time.
        // Redeeming RESERVES one slot under a TTL; the discount reaches the
        // charged price only when checkout attaches it as a real provider
        // discount, and it is counted as redeemed (ledger "succeeded") only
        // when the provider confirms the paid, discounted session.
        let reserved: Awaited<ReturnType<typeof reserveDiscount>>;
        try {
          reserved = await db.transaction((tx: any) =>
            reserveDiscount(tx, {
              code: row.code,
              discountPct: row.discount_pct ?? 0,
              userId,
              tenantId,
              maxRedemptionsPerUser: row.max_redemptions_per_user ?? null,
            }),
          );
        } catch (err) {
          if (err instanceof DiscountReservationError) {
            throw new CouponRedeemError(err.reason);
          }
          throw err;
        }

        couponsRedeemed.increment(1, { type: "DISCOUNT_RESERVED" });
        await emitBillingAudit(db, auditLog, {
          eventType: "billing.coupon.reserved",
          tenantId,
          userId,
          resourceId: row.code,
          details: {
            couponType: "DISCOUNT",
            code: row.code,
            discountPct: row.discount_pct ?? 0,
            reservationId: reserved.reservation.id,
            alreadyReserved: reserved.alreadyReserved,
          },
        });
        return {
          ok: true,
          couponType: "DISCOUNT",
          discountPct: row.discount_pct ?? 0,
          status: "reserved",
          reservationId: reserved.reservation.id,
          reservationExpiresAt: reserved.reservation.expiresAt,
          alreadyReserved: reserved.alreadyReserved || undefined,
          message:
            "Discount reserved — it is applied to your price at checkout and confirmed when payment completes",
        };
      }

      if (couponType === "SUBSCRIPTION") {
        // Subscription duration coupon: grants direct subscription time
        const rawDuration = Number(row.grants_duration_days);
        if (!Number.isInteger(rawDuration) || rawDuration <= 0 || rawDuration > 3650) {
          return reply.code(500).send({ error: "invalid_coupon_duration" });
        }
        const grantsDurationDays: number = rawDuration;

        let expiresAt: unknown = null;
        await db.transaction(async (tx: any) => {
          if (!(await claimRedemptionSlot(tx, row.code))) {
            throw new CouponRedeemError("exhausted");
          }
          await enforcePerUserCap(tx);
          const inserted = asRows(
            (await tx.execute(sql`
              INSERT INTO subscriptions (tenant_id, user_id, plan, status, current_period_end, metadata)
              VALUES (
                ${tenantId},
                ${userId},
                'subscription_duration',
                'ACTIVE',
                NOW() + make_interval(days => ${grantsDurationDays}),
                ${JSON.stringify({ couponCode: row.code, type: "subscription_duration", grantedDays: grantsDurationDays, ...attribution })}
              )
              RETURNING current_period_end
            `)) as Rows,
          );
          expiresAt = inserted[0]?.current_period_end ?? null;
          await recordRedemptionAttempt(tx, {
            ...attemptBase,
            status: "succeeded",
            details: {
              grantsDurationDays,
              expiresAt: expiresAt instanceof Date ? expiresAt.toISOString() : expiresAt,
            },
          });
        });

        couponsRedeemed.increment(1, { type: "SUBSCRIPTION" });
        await emitBillingAudit(db, auditLog, {
          eventType: "billing.coupon.redeemed",
          tenantId,
          userId,
          resourceId: row.code,
          details: { couponType: "SUBSCRIPTION", code: row.code, grantsDurationDays },
        });

        return {
          ok: true,
          couponType: "SUBSCRIPTION",
          grantsDurationDays,
          expiresAt,
          message: `${grantsDurationDays}-day subscription granted`,
        };
      }

      if (row.coupon_type === "SPONSOR_VOUCHER") {
        return reply.code(400).send({
          error: "sponsor_voucher_requires_learner",
          message: "This is a sponsor voucher code. Redeem it from your family voucher redemption screen with a selected learner.",
        });
      }

      // PROVISIONING coupon (D18 T8 / MK-7): requires a tenant-admin role
      // (parents, teachers, etc. cannot elevate a tenant's licensing tier/seats)
      // and a tier + plan present in the billing catalogue.
      const callerRole = String(jwtPayload.role ?? "").trim().toUpperCase();
      const PROVISIONING_REDEEM_ROLES = new Set([
        "DISTRICT_ADMIN",
        "SCHOOL_ADMIN",
        "FOUNDATION_ADMIN",
        "NONPROFIT_ADMIN",
        "TENANT_ADMIN",
        "PLATFORM_ADMIN",
      ]);
      if (!PROVISIONING_REDEEM_ROLES.has(callerRole)) {
        await recordFailure("provisioning_requires_tenant_admin");
        return reply.code(403).send({
          ok: false,
          error: "provisioning_requires_tenant_admin",
          message: "Only a tenant administrator may redeem a provisioning or pilot code.",
        });
      }

      const grantsTier: string = row.grants_tier;
      const grantsPlan: string = row.grants_plan;
      if (!isValidProvisioningTier(grantsTier) || !isValidProvisioningPlan(grantsPlan)) {
        await recordFailure("invalid_provisioning_catalogue");
        return reply.code(422).send({
          ok: false,
          valid: false,
          reason: "invalid_provisioning_catalogue",
        });
      }
      const grantsSeatLimit: number | null = row.grants_seat_limit ?? null;
      // Ensure grantsDurationDays is a safe positive integer (guards against DB corruption)
      const rawDuration = Number(row.grants_duration_days);
      if (!Number.isInteger(rawDuration) || rawDuration <= 0 || rawDuration > 3650) {
        return reply.code(500).send({ error: "invalid_coupon_duration" });
      }
      const grantsDurationDays: number = rawDuration;

      let expiresAt: unknown = null;

      // The tenant-update + subscription-insert is the SHARED money/seat path —
      // see provisionTenantEntitlement (also used by the internal pilot-provision
      // route) so the two can never drift.
      await db.transaction(async (tx: any) => {
        if (!(await claimRedemptionSlot(tx, row.code))) {
          throw new CouponRedeemError("exhausted");
        }
        await enforcePerUserCap(tx);
        const result = await provisionTenantEntitlement(tx, {
          tenantId,
          userId,
          plan: grantsPlan,
          tier: grantsTier,
          seatLimit: grantsSeatLimit,
          durationDays: grantsDurationDays,
          couponCode: row.code,
          provisionedBy: "coupon",
          attribution,
        });
        expiresAt = result.expiresAt;
        await recordRedemptionAttempt(tx, {
          ...attemptBase,
          status: "succeeded",
          details: {
            grantsTier,
            grantsPlan,
            grantsSeatLimit,
            grantsDurationDays,
            expiresAt: expiresAt instanceof Date ? expiresAt.toISOString() : expiresAt,
          },
        });
      });

      couponsRedeemed.increment(1, { type: "PROVISIONING" });
      await emitBillingAudit(db, auditLog, {
        eventType: "billing.coupon.redeemed",
        tenantId,
        userId,
        resourceId: row.code,
        details: {
          couponType: "PROVISIONING",
          code: row.code,
          grantsTier,
          grantsPlan,
          grantsSeatLimit,
        },
      });

      return {
        ok: true,
        couponType: "PROVISIONING",
        grantsTier,
        grantsPlan,
        grantsSeatLimit,
        expiresAt,
      };
    } catch (err) {
      if (err instanceof CouponRedeemError) {
        await recordFailure(err.reason);
        return reply.code(422).send({ ok: false, valid: false, reason: err.reason });
      }
      throw err;
    }
  });
}
