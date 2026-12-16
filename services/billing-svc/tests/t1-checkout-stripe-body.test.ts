/**
 * D18 T1 (MK-1): parent coupon redemption -> checkout wire -> Stripe session body.
 *
 * Hermetic, DB-free (never skipped) test that exercises the real Fastify routes
 * (`registerCouponRoutes` + `registerPlanRoutes`), `reserveDiscount`,
 * `findLiveReservationForUserTenant`, `priceCampaignGate`,
 * `ensureStripeCouponForDiscount`, and `createPlanCheckoutSession` against an
 * injected Stripe test client (`setStripeClientForTests`).
 *
 * Proves:
 *   1. Redeeming a published DISCOUNT code and posting the exact checkout wire
 *      payload from `LearnerPlanManager` creates a Stripe Checkout Session whose
 *      body carries `discounts: [{ coupon: "AIVO-DISC-SAVE20-20" }]`, omits
 *      `allow_promotion_codes` (non-stacking), stamps discount metadata +
 *      reservation id on both session and subscription, keys idempotency on the
 *      reservation id, and binds the reservation (`checkout_created`).
 *   2. When the wire omits `couponCode` (e.g., after page reload), `plans.ts`
 *      auto-attaches the caller's live reservation for that tenant and sends the
 *      exact same Stripe `discounts` payload.
 *   3. When the caller holds a live reservation for a DIFFERENT plan than the
 *      one bought (e.g., `PROONLY20` scoped to `["pro"]` while buying
 *      `"premium"`):
 *        - explicit `couponCode` fails closed with HTTP 422 `campaign.plan_not_eligible`;
 *        - omitted `couponCode` proceeds at full price (HTTP 200) and reports
 *          `unappliedDiscount: { code: "PROONLY20", reason: "plan_not_eligible" }`
 *          without consuming or mutating the reservation (D22 O5 / S4).
 *   4. S3: a single-use code (`max_redemptions = 1`) reserved by this buyer
 *      applies at checkout instead of failing with `campaign.exhausted`.
 *   5. S5: returning from an uncompleted checkout without sending `couponCode`
 *      proceeds at full price with `unappliedDiscount.reason === "checkout_already_in_progress"`.
 *   6. S6 / D22 O6: a second checkout for another learner never re-binds an
 *      already-bound reservation; it fails with `per_user_limit_reached` unless
 *      the campaign allows >1 redemption per user (in which case it claims a
 *      second distinct reservation slot).
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { getTableColumns, type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { signJWT } from "@aivo/security";
import { billingDiscountReservations, subscriptions } from "@aivo/db";
import { listAmountCentsForOffer } from "@aivo/billing-entitlements";
import {
  acquisitionOfferVersion,
  priceEnvForOffer,
  resetVerifiedOfferPricesForTests,
  setStripeClientForTests,
} from "../src/lib/stripe.js";
import { registerCouponRoutes } from "../src/routes/coupons.js";
import { registerPlanRoutes } from "../src/routes/plans.js";

const TENANT_ID = "d1800000-0001-4000-8000-000000000001";
const USER_ID = "d1800000-0001-4000-8000-000000000002";
const LEARNER_ID = "d1800000-0001-4000-8000-000000000003";

interface CouponSeed {
  code: string;
  discount_pct: number;
  plan_ids: string[];
  channels: string[];
  lifecycle?: "draft" | "published" | "revoked";
  max_redemptions?: number | null;
  max_redemptions_per_user?: number | null;
}

interface ReservationRecord {
  id: string;
  code: string;
  userId: string;
  tenantId: string;
  learnerId: string | null;
  status: string;
  discountPct: number;
  checkoutSessionId: string | null;
  stripeCouponId: string | null;
  expiresAt: Date;
  createdAt: Date;
}

const pgDialect = new PgDialect();

function sqlColumnToJsKeyMap(table: unknown): Map<string, string> {
  const map = new Map<string, string>();
  const cols = getTableColumns(table as any);
  for (const [jsKey, col] of Object.entries(cols)) {
    const sqlName = (col as { name?: string }).name ?? jsKey;
    map.set(sqlName.toLowerCase(), jsKey);
    map.set(jsKey.toLowerCase(), jsKey);
  }
  return map;
}

function normalizeComparable(v: unknown): number | string | boolean | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.getTime();
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v)) {
    const parsed = Date.parse(v);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (typeof v === "number" || typeof v === "string" || typeof v === "boolean") return v;
  return String(v);
}

/**
 * Fail-closed Drizzle WHERE clause evaluator (M5).
 * Compiles any Drizzle SQL expression via PgDialect().sqlToQuery() and evaluates
 * its boolean predicate tree against each in-memory row. Throws on any
 * unrecognized operator or column so a query filter can never silently pass.
 */
function buildDrizzlePredicate(
  table: unknown,
  cond: SQL | undefined,
): (row: Record<string, any>) => boolean {
  if (!cond) return () => true;
  const colMap = sqlColumnToJsKeyMap(table);
  const compiled = pgDialect.sqlToQuery(cond);
  const tokens: string[] = [];
  const tokenRe =
    /\s*("(?:[^"]+)"(?:\."(?:[^"]+)")?|\$\d+|<>|!=|<=|>=|[(),=<>]|[A-Za-z_][A-Za-z0-9_]*)\s*/g;
  let cursor = 0;
  while (cursor < compiled.sql.length) {
    tokenRe.lastIndex = cursor;
    const m = tokenRe.exec(compiled.sql);
    if (!m || m.index !== cursor) {
      throw new Error(`Unsupported SQL token at offset ${cursor} in WHERE clause: ${compiled.sql}`);
    }
    tokens.push(m[1]!);
    cursor = tokenRe.lastIndex;
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = (expected?: string) => {
    const tok = tokens[pos++];
    if (expected && tok?.toLowerCase() !== expected.toLowerCase()) {
      throw new Error(`Expected '${expected}' but got '${tok ?? "<EOF>"}' in WHERE: ${compiled.sql}`);
    }
    return tok;
  };
  const readParam = () => {
    const tok = consume();
    if (!tok || !tok.startsWith("$")) {
      throw new Error(`Expected parameter placeholder ($n) but got '${tok ?? "<EOF>"}' in WHERE: ${compiled.sql}`);
    }
    const idx = Number(tok.slice(1)) - 1;
    if (idx < 0 || idx >= compiled.params.length) {
      throw new Error(`Parameter index ${tok} out of range in WHERE: ${compiled.sql}`);
    }
    return compiled.params[idx];
  };
  const readColumnJsKey = () => {
    const tok = consume();
    if (!tok) throw new Error(`Expected column identifier in WHERE: ${compiled.sql}`);
    const parts = tok.split(".").map((p) => p.replace(/^"|"$/g, ""));
    const colName = parts[parts.length - 1]!.toLowerCase();
    const jsKey = colMap.get(colName);
    if (!jsKey) {
      throw new Error(`Unknown column '${colName}' in WHERE: ${compiled.sql}`);
    }
    return jsKey;
  };

  const parseOr = (): ((row: Record<string, any>) => boolean) => {
    let left = parseAnd();
    while (peek()?.toLowerCase() === "or") {
      consume("or");
      const right = parseAnd();
      const prev = left;
      left = (row) => prev(row) || right(row);
    }
    return left;
  };

  const parseAnd = (): ((row: Record<string, any>) => boolean) => {
    let left = parseNot();
    while (peek()?.toLowerCase() === "and") {
      consume("and");
      const right = parseNot();
      const prev = left;
      left = (row) => prev(row) && right(row);
    }
    return left;
  };

  const parseNot = (): ((row: Record<string, any>) => boolean) => {
    if (peek()?.toLowerCase() === "not") {
      consume("not");
      const inner = parseNot();
      return (row) => !inner(row);
    }
    return parsePrimary();
  };

  const parsePrimary = (): ((row: Record<string, any>) => boolean) => {
    if (peek() === "(") {
      consume("(");
      const inner = parseOr();
      consume(")");
      return inner;
    }
    const jsKey = readColumnJsKey();
    const op = consume()?.toLowerCase();
    if (op === "is") {
      let negated = false;
      if (peek()?.toLowerCase() === "not") {
        consume("not");
        negated = true;
      }
      consume("null");
      return (row) => (negated ? row[jsKey] != null : row[jsKey] == null);
    }
    if (op === "in" || (op === "not" && peek()?.toLowerCase() === "in")) {
      const negated = op === "not";
      if (negated) consume("in");
      consume("(");
      const values: Array<ReturnType<typeof normalizeComparable>> = [];
      if (peek() !== ")") {
        values.push(normalizeComparable(readParam()));
        while (peek() === ",") {
          consume(",");
          values.push(normalizeComparable(readParam()));
        }
      }
      consume(")");
      return (row) => {
        const actual = normalizeComparable(row[jsKey]);
        const hit = actual !== null && values.includes(actual);
        return negated ? !hit : hit;
      };
    }
    const expected = normalizeComparable(readParam());
    switch (op) {
      case "=":
        return (row) => {
          const actual = normalizeComparable(row[jsKey]);
          return actual !== null && expected !== null && actual === expected;
        };
      case "<>":
      case "!=":
        return (row) => {
          const actual = normalizeComparable(row[jsKey]);
          return actual !== null && expected !== null && actual !== expected;
        };
      case ">":
        return (row) => {
          const actual = normalizeComparable(row[jsKey]);
          return actual !== null && expected !== null && actual > expected;
        };
      case ">=":
        return (row) => {
          const actual = normalizeComparable(row[jsKey]);
          return actual !== null && expected !== null && actual >= expected;
        };
      case "<":
        return (row) => {
          const actual = normalizeComparable(row[jsKey]);
          return actual !== null && expected !== null && actual < expected;
        };
      case "<=":
        return (row) => {
          const actual = normalizeComparable(row[jsKey]);
          return actual !== null && expected !== null && actual <= expected;
        };
      default:
        throw new Error(`Unsupported SQL operator '${op ?? "<EOF>"}' in WHERE: ${compiled.sql}`);
    }
  };

  const predicate = parseOr();
  if (pos !== tokens.length) {
    throw new Error(`Trailing unparsed tokens starting at '${tokens[pos]}' in WHERE: ${compiled.sql}`);
  }
  return predicate;
}

function buildDrizzleComparator(
  table: unknown,
  orderExpr: SQL | undefined,
): ((a: Record<string, any>, b: Record<string, any>) => number) | null {
  if (!orderExpr) return null;
  const colMap = sqlColumnToJsKeyMap(table);
  const compiled = pgDialect.sqlToQuery(orderExpr);
  const m = /^(?:"[^"]+"\.)?"([^"]+)"(?:\s+(asc|desc))?$/i.exec(compiled.sql.trim());
  if (!m) {
    throw new Error(`Unsupported ORDER BY clause: ${compiled.sql}`);
  }
  const jsKey = colMap.get(m[1]!.toLowerCase());
  if (!jsKey) {
    throw new Error(`Unknown ORDER BY column '${m[1]}' in: ${compiled.sql}`);
  }
  const dir = m[2]?.toLowerCase() === "desc" ? -1 : 1;
  return (a, b) => {
    const av = normalizeComparable(a[jsKey]);
    const bv = normalizeComparable(b[jsKey]);
    if (av === bv) return 0;
    if (av === null) return 1;
    if (bv === null) return -1;
    return av < bv ? -1 * dir : 1 * dir;
  };
}

/** Extract SQL text + bound parameter values from a Drizzle `sql` object. */
function inspectSql(query: unknown): { text: string; params: unknown[] } {
  const parts: string[] = [];
  const params: unknown[] = [];
  const walk = (node: unknown) => {
    if (node === null || node === undefined) return;
    if (typeof node === "object") {
      const obj = node as Record<string, unknown>;
      if (Array.isArray(obj.value) && obj.value.every((v) => typeof v === "string")) {
        parts.push(obj.value.join(""));
        return;
      }
      if (Array.isArray(obj.queryChunks)) {
        for (const chunk of obj.queryChunks) walk(chunk);
        return;
      }
      params.push(node);
      return;
    }
    params.push(node);
  };
  walk(query);
  return { text: parts.join(" "), params };
}

function createInMemoryBillingDb(seeds: CouponSeed[]) {
  const coupons = new Map<string, Record<string, any>>();
  const campaigns = new Map<string, { lifecycle: string; plan_ids: string[]; channels: string[] }>();
  const reservations: ReservationRecord[] = [];
  const subscriptionRows: Array<Record<string, any>> = [];
  let resSeq = 1;

  for (const s of seeds) {
    const code = s.code.toUpperCase();
    coupons.set(code, {
      code,
      description: `${code} test discount`,
      discount_pct: s.discount_pct,
      max_redemptions: s.max_redemptions ?? 100,
      redemptions: 0,
      active: true,
      created_at: new Date().toISOString(),
      expires_at: null,
      coupon_type: "DISCOUNT",
      grants_tier: null,
      grants_plan: null,
      grants_seat_limit: null,
      grants_duration_days: null,
      assigned_email: null,
      // E5: preserve absent max_redemptions_per_user as null so the S6 test
      // genuinely exercises reserveDiscount's default cap of 1.
      max_redemptions_per_user: s.max_redemptions_per_user ?? null,
      starts_at: null,
      campaign: null,
    });
    campaigns.set(code, {
      lifecycle: s.lifecycle ?? "published",
      plan_ids: s.plan_ids,
      channels: s.channels,
    });
  }

  const rowsForTable = (table: unknown): Array<Record<string, any>> => {
    if (table === billingDiscountReservations) return reservations;
    if (table === subscriptions) return subscriptionRows;
    return [];
  };

  const db: any = {
    reservations,
    select: () => ({
      from: (table: unknown) => ({
        where: (cond?: SQL) => {
          const predicate = buildDrizzlePredicate(table, cond);
          const matching = () => rowsForTable(table).filter(predicate);
          return {
            orderBy: (orderExpr?: SQL) => {
              const cmp = buildDrizzleComparator(table, orderExpr);
              const ordered = () => (cmp ? [...matching()].sort(cmp) : matching());
              return {
                limit: async (n: number) => ordered().slice(0, n),
              };
            },
            limit: async (n: number) => matching().slice(0, n),
          };
        },
      }),
    }),
    insert: (table: unknown) => ({
      values: (vals: Record<string, any>) => ({
        returning: async () => {
          if (table === billingDiscountReservations) {
            const row: ReservationRecord = {
              id: `res-d18-t1-${resSeq++}`,
              code: vals.code,
              userId: vals.userId,
              tenantId: vals.tenantId,
              learnerId: vals.learnerId ?? null,
              status: vals.status ?? "reserved",
              discountPct: vals.discountPct ?? 0,
              checkoutSessionId: null,
              stripeCouponId: null,
              expiresAt: vals.expiresAt instanceof Date ? vals.expiresAt : new Date(Date.now() + 3600_000),
              createdAt: new Date(),
            };
            reservations.push(row);
            return [row];
          }
          return [];
        },
      }),
    }),
    update: (table: unknown) => ({
      set: (patch: Record<string, any>) => ({
        where: async (cond?: SQL) => {
          const predicate = buildDrizzlePredicate(table, cond);
          const updated: Array<Record<string, any>> = [];
          for (const row of rowsForTable(table)) {
            if (predicate(row)) {
              Object.assign(row, patch);
              updated.push(row);
            }
          }
          return updated;
        },
      }),
    }),
    execute: async (query: unknown) => {
      const { text, params } = inspectSql(query);
      const upper = text.toUpperCase();

      // Rate-limit table hit in POST /api/billing/coupons/redeem
      if (upper.includes("RATE_LIMIT") || upper.includes("COUPON_REDEEM")) {
        return { rows: [{ count: 1, reset_at: new Date(Date.now() + 60_000).toISOString() }] };
      }
      // priceCampaignGate
      if (upper.includes("FROM BILLING_PRICE_CAMPAIGNS")) {
        const code = String(params[0] ?? "").trim().toUpperCase();
        const row = campaigns.get(code);
        return { rows: row ? [row] : [] };
      }
      // lookupCoupon
      if (upper.includes("FROM BILLING_COUPONS")) {
        const code = String(params[0] ?? "").trim().toUpperCase();
        const row = coupons.get(code);
        return { rows: row ? [row] : [] };
      }
      // claimRedemptionSlot
      if (upper.includes("UPDATE BILLING_COUPONS") && upper.includes("REDEMPTIONS + 1")) {
        const code = String(params[0] ?? "").trim().toUpperCase();
        const row = coupons.get(code);
        if (!row || !row.active) return { rows: [] };
        if (row.max_redemptions != null && row.redemptions >= row.max_redemptions) {
          return { rows: [] };
        }
        row.redemptions += 1;
        return { rows: [{ redemptions: row.redemptions }] };
      }
      // releaseExpiredReservations
      if (upper.includes("UPDATE BILLING_DISCOUNT_RESERVATIONS") && upper.includes("SET STATUS = 'EXPIRED'")) {
        const now = Date.now();
        const codeFilter = params.length > 0 ? String(params[0]).trim().toUpperCase() : null;
        const expired: Array<{ code: string }> = [];
        for (const r of reservations) {
          if (
            (r.status === "reserved" || r.status === "checkout_created") &&
            r.expiresAt.getTime() < now &&
            (!codeFilter || r.code === codeFilter)
          ) {
            r.status = "expired";
            expired.push({ code: r.code });
          }
        }
        return { rows: expired };
      }
      // releaseRedemptionSlots
      if (upper.includes("UPDATE BILLING_COUPONS") && upper.includes("REDEMPTIONS -")) {
        const delta = Number(params[0] ?? 1);
        const code = String(params[1] ?? "").trim().toUpperCase();
        const row = coupons.get(code);
        if (row) row.redemptions = Math.max(0, row.redemptions - delta);
        return { rows: [] };
      }
      // releaseExpiredReservations
      if (upper.includes("UPDATE BILLING_DISCOUNT_RESERVATIONS")) {
        const codeFilter = params[0] ? String(params[0]).trim().toUpperCase() : null;
        const now = Date.now();
        const expired: Array<{ code: string }> = [];
        for (const r of reservations) {
          if (
            (r.status === "reserved" || r.status === "checkout_created") &&
            r.expiresAt.getTime() < now &&
            (!codeFilter || r.code === codeFilter)
          ) {
            r.status = "expired";
            expired.push({ code: r.code });
          }
        }
        return { rows: expired };
      }
      // countUserRedemptions
      if (upper.includes("FROM BILLING_DISCOUNT_RESERVATIONS") && upper.includes("COUNT")) {
        const code = String(params[0] ?? "").trim().toUpperCase();
        const userId = String(params[1] ?? "");
        const used = reservations.filter(
          (r) =>
            r.code === code &&
            r.userId === userId &&
            (r.status === "reserved" || r.status === "checkout_created" || r.status === "consumed"),
        ).length;
        return { rows: [{ used }] };
      }
      return { rows: [] };
    },
    coupons,
    transaction: async (fn: (tx: any) => Promise<any>) => fn(db),
  };

  return db;
}

interface CapturedStripeSessionCall {
  body: Record<string, any>;
  options: Record<string, any> | undefined;
}

function installFakeStripe() {
  const createdCoupons: Array<{ body: Record<string, any>; options?: Record<string, any> }> = [];
  const createdSessions: CapturedStripeSessionCall[] = [];
  const storedCoupons = new Map<string, { id: string }>();

  const offerVersion = acquisitionOfferVersion();
  const proAmount = listAmountCentsForOffer("pro", offerVersion);
  const premiumAmount = listAmountCentsForOffer("premium", offerVersion);

  process.env[priceEnvForOffer("pro", "monthly", offerVersion)] = "price_t1_pro_monthly";
  process.env[priceEnvForOffer("premium", "monthly", offerVersion)] = "price_t1_premium_monthly";
  process.env.APP_BILLING_SUCCESS_URL = "https://app.aivolearning.com/parent/billing?checkout=success";
  process.env.APP_BILLING_CANCEL_URL = "https://app.aivolearning.com/parent/billing?checkout=cancel";
  resetVerifiedOfferPricesForTests();

  setStripeClientForTests({
    prices: {
      retrieve: async (priceId: string) => ({
        id: priceId,
        active: true,
        currency: "usd",
        unit_amount: priceId === "price_t1_premium_monthly" ? premiumAmount : proAmount,
        recurring: { interval: "month" },
      }),
    },
    coupons: {
      retrieve: async (id: string) => {
        const hit = storedCoupons.get(id);
        if (!hit) {
          const err: any = new Error("No such coupon");
          err.statusCode = 404;
          err.code = "resource_missing";
          throw err;
        }
        return hit;
      },
      create: async (body: Record<string, any>, options?: Record<string, any>) => {
        createdCoupons.push({ body, options });
        const rec = { id: String(body.id) };
        storedCoupons.set(rec.id, rec);
        return rec;
      },
    },
    checkout: {
      sessions: {
        create: async (body: Record<string, any>, options?: Record<string, any>) => {
          createdSessions.push({ body, options });
          const id = `cs_test_t1_${createdSessions.length}`;
          return { id, url: `https://checkout.stripe.test/${id}` };
        },
      },
    },
  } as any);

  return { createdCoupons, createdSessions };
}

afterEach(() => {
  setStripeClientForTests(null);
  resetVerifiedOfferPricesForTests();
});

async function parentJwt() {
  return signJWT({
    sub: USER_ID,
    tenantId: TENANT_ID,
    role: "PARENT",
    email: "parent@family.test",
  } as never);
}

test("D18 T1: redeem card -> checkout wire -> Stripe session body carries real Stripe coupon and non-stacking policy", async () => {
  const stripe = installFakeStripe();
  const db = createInMemoryBillingDb([
    { code: "SAVE20", discount_pct: 20, plan_ids: ["pro"], channels: ["web_checkout"] },
  ]);
  const app = Fastify({ logger: false });
  registerCouponRoutes(app, db);
  registerPlanRoutes(app, db);
  await app.ready();

  try {
    const token = await parentJwt();

    // Step 1: Parent redeems SAVE20 on CouponRedemptionCard.
    const redeemRes = await app.inject({
      method: "POST",
      url: "/api/billing/coupons/redeem",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({ code: "SAVE20", tenantId: TENANT_ID }),
    });
    assert.equal(redeemRes.statusCode, 200);
    assert.equal(db.reservations.length, 1);
    const reservation = db.reservations[0]!;
    assert.equal(reservation.status, "reserved");

    // Step 2: LearnerPlanManager sends the checkout wire payload carrying couponCode: "SAVE20".
    const checkoutRes = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_ID,
        selectedSubjects: [],
        termsAccepted: true,
        couponCode: "SAVE20",
      }),
    });
    assert.equal(checkoutRes.statusCode, 200);
    assert.equal(checkoutRes.json().checkoutUrl, "https://checkout.stripe.test/cs_test_t1_1");

    // Step 3: Verify exact Stripe coupon + Checkout Session body.
    assert.equal(stripe.createdCoupons.length, 1);
    assert.equal(stripe.createdCoupons[0]!.body.id, "AIVO-DISC-SAVE20-20");
    assert.equal(stripe.createdCoupons[0]!.body.percent_off, 20);
    assert.equal(stripe.createdCoupons[0]!.body.duration, "once");

    assert.equal(stripe.createdSessions.length, 1);
    const { body, options } = stripe.createdSessions[0]!;
    assert.equal(body.mode, "subscription");
    assert.deepEqual(body.discounts, [{ coupon: "AIVO-DISC-SAVE20-20" }]);
    assert.equal(
      body.allow_promotion_codes,
      undefined,
      "non-stacking rule: allow_promotion_codes must be omitted when discounts is set",
    );
    assert.equal(body.metadata.aivo_plan_id, "pro");
    assert.equal(body.metadata.aivo_learner_id, LEARNER_ID);
    assert.equal(body.metadata.aivo_discount_code, "SAVE20");
    assert.equal(body.metadata.aivo_discount_reservation_id, reservation.id);
    assert.equal(body.subscription_data.metadata.aivo_discount_code, "SAVE20");
    assert.equal(body.subscription_data.metadata.aivo_discount_reservation_id, reservation.id);
    assert.match(String(options?.idempotencyKey ?? ""), new RegExp(`:disc:${reservation.id}`));

    // Reservation bound to session.
    assert.equal(reservation.status, "checkout_created");
    assert.equal(reservation.checkoutSessionId, "cs_test_t1_1");
    assert.equal(reservation.stripeCouponId, "AIVO-DISC-SAVE20-20");
  } finally {
    await app.close();
  }
});

test("D18 T1: live reservation auto-attaches to Stripe session body when checkout wire omits couponCode", async () => {
  const stripe = installFakeStripe();
  const db = createInMemoryBillingDb([
    { code: "SAVE20", discount_pct: 20, plan_ids: ["pro"], channels: ["web_checkout"] },
  ]);
  const app = Fastify({ logger: false });
  registerCouponRoutes(app, db);
  registerPlanRoutes(app, db);
  await app.ready();

  try {
    const token = await parentJwt();
    const redeemRes = await app.inject({
      method: "POST",
      url: "/api/billing/coupons/redeem",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({ code: "SAVE20", tenantId: TENANT_ID }),
    });
    assert.equal(redeemRes.statusCode, 200);

    // Wire omits couponCode (e.g. parent reloaded page after redeeming).
    const checkoutRes = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_ID,
        termsAccepted: true,
      }),
    });
    assert.equal(checkoutRes.statusCode, 200);
    assert.equal(stripe.createdSessions.length, 1);
    const { body } = stripe.createdSessions[0]!;
    assert.deepEqual(body.discounts, [{ coupon: "AIVO-DISC-SAVE20-20" }]);
    assert.equal(body.allow_promotion_codes, undefined);
    assert.equal(body.metadata.aivo_discount_code, "SAVE20");
  } finally {
    await app.close();
  }
});

test("D18 T1 / D22 O5: Pro-only reservation on Premium checkout refuses explicit couponCode with 422, proceeds at full price with unappliedDiscount when omitted", async () => {
  const stripe = installFakeStripe();
  const db = createInMemoryBillingDb([
    { code: "PROONLY20", discount_pct: 20, plan_ids: ["pro"], channels: ["web_checkout"] },
  ]);
  const app = Fastify({ logger: false });
  registerCouponRoutes(app, db);
  registerPlanRoutes(app, db);
  await app.ready();

  try {
    const token = await parentJwt();

    // Parent reserves PROONLY20 (eligible for Pro only).
    const redeemRes = await app.inject({
      method: "POST",
      url: "/api/billing/coupons/redeem",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({ code: "PROONLY20", tenantId: TENANT_ID }),
    });
    assert.equal(redeemRes.statusCode, 200);
    assert.equal(db.reservations[0]!.status, "reserved");

    // Case A: checkout explicitly passes couponCode: "PROONLY20" for planId: "premium".
    const explicitMismatch = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "premium",
        learnerId: LEARNER_ID,
        termsAccepted: true,
        couponCode: "PROONLY20",
      }),
    });
    assert.equal(explicitMismatch.statusCode, 422);
    assert.deepEqual(explicitMismatch.json(), {
      error: "Campaign code cannot be applied",
      code: "campaign.plan_not_eligible",
      reason: "plan_not_eligible",
    });

    // Case B (D22 O5 / S4 — rewritten from 422 refusal under rule 4: changed rule):
    // checkout omits couponCode (e.g. after reload), so findLiveReservationForUserTenant
    // resolves the Pro-only reservation while buying Premium. Per D22 O5, a checkout
    // that sent no code is NOT blocked by a reserved code that does not fit it: it
    // proceeds at full price and reports which code did not apply, keeping the
    // reservation intact for an eligible plan.
    const implicitMismatch = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "premium",
        learnerId: LEARNER_ID,
        termsAccepted: true,
      }),
    });
    assert.equal(implicitMismatch.statusCode, 200);
    const implicitBody = implicitMismatch.json();
    assert.equal(implicitBody.discount, null);
    assert.deepEqual(implicitBody.unappliedDiscount, {
      code: "PROONLY20",
      reason: "plan_not_eligible",
    });

    // Full-price session created without Stripe coupon; live reservation stays intact.
    assert.equal(stripe.createdCoupons.length, 0);
    assert.equal(stripe.createdSessions.length, 1);
    assert.equal(stripe.createdSessions[0]!.body.discounts, undefined);
    assert.equal(db.reservations[0]!.status, "reserved");
    assert.equal(db.reservations[0]!.checkoutSessionId, null);
  } finally {
    await app.close();
  }
});

test("S3: a parent who reserves a single-use discount code (max_redemptions = 1) applies it at checkout", async () => {
  const stripe = installFakeStripe();
  const db = createInMemoryBillingDb([
    {
      code: "ONCE25",
      discount_pct: 25,
      plan_ids: ["pro"],
      channels: ["web_checkout"],
      max_redemptions: 1,
      max_redemptions_per_user: 1,
    },
  ]);
  const app = Fastify({ logger: false });
  registerCouponRoutes(app, db);
  registerPlanRoutes(app, db);
  await app.ready();

  try {
    const token = await parentJwt();
    const redeemRes = await app.inject({
      method: "POST",
      url: "/api/billing/coupons/redeem",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({ code: "ONCE25", tenantId: TENANT_ID }),
    });
    assert.equal(redeemRes.statusCode, 200);
    assert.equal(db.coupons.get("ONCE25")!.redemptions, 1);

    const checkoutRes = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_ID,
        termsAccepted: true,
        couponCode: "ONCE25",
      }),
    });
    assert.equal(checkoutRes.statusCode, 200, checkoutRes.body);
    const body = checkoutRes.json();
    assert.equal(body.discount?.code, "ONCE25");
    assert.equal(body.unappliedDiscount, null);
    assert.equal(stripe.createdSessions.length, 1);
    assert.deepEqual(stripe.createdSessions[0]!.body.discounts, [{ coupon: "AIVO-DISC-ONCE25-25" }]);
  } finally {
    await app.close();
  }
});

test("S6 / D22 O6: a second checkout for another learner cannot re-bind a bound reservation unless campaign allows >1 per user", async () => {
  const LEARNER_2 = "d1800000-0001-4000-8000-000000000004";
  const stripe = installFakeStripe();
  const db = createInMemoryBillingDb([
    {
      code: "ONEPERUSER20",
      discount_pct: 20,
      plan_ids: ["pro"],
      channels: ["web_checkout"],
      max_redemptions: 10,
      max_redemptions_per_user: null,
    },
    {
      code: "TWOPERUSER20",
      discount_pct: 20,
      plan_ids: ["pro"],
      channels: ["web_checkout"],
      max_redemptions: 10,
      max_redemptions_per_user: 2,
    },
  ]);
  const app = Fastify({ logger: false });
  registerCouponRoutes(app, db);
  registerPlanRoutes(app, db);
  await app.ready();

  try {
    const token = await parentJwt();

    // 1. Default (max_redemptions_per_user null -> 1 per user per D22 O6):
    // First learner gets the discount; second learner is refused with 422 per_user_limit_reached
    // and the first reservation keeps its original checkoutSessionId.
    const first = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_ID,
        termsAccepted: true,
        couponCode: "ONEPERUSER20",
      }),
    });
    assert.equal(first.statusCode, 200, first.body);
    const firstSessionId = first.json().sessionId;
    assert.equal(db.reservations.length, 1);
    assert.equal(db.reservations[0]!.checkoutSessionId, firstSessionId);

    const secondSameCode = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_2,
        termsAccepted: true,
        couponCode: "ONEPERUSER20",
      }),
    });
    assert.equal(secondSameCode.statusCode, 422);
    assert.equal(secondSameCode.json().reason, "per_user_limit_reached");
    assert.equal(db.reservations.length, 1);
    assert.equal(db.reservations[0]!.checkoutSessionId, firstSessionId, "first bound reservation must never be overwritten");

    // S5: omitting couponCode while a checkout_created reservation exists proceeds at full price
    // AND surfaces unappliedDiscount with reason 'checkout_already_in_progress'.
    const retryWithoutCode = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_ID,
        termsAccepted: true,
      }),
    });
    assert.equal(retryWithoutCode.statusCode, 200);
    assert.equal(retryWithoutCode.json().discount, null);
    assert.deepEqual(retryWithoutCode.json().unappliedDiscount, {
      code: "ONEPERUSER20",
      reason: "checkout_already_in_progress",
    });

    // 2. Campaign explicitly allowing 2 per user: claims TWO distinct slots / reservations.
    const multi1 = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_ID,
        termsAccepted: true,
        couponCode: "TWOPERUSER20",
      }),
    });
    const multi2 = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_2,
        termsAccepted: true,
        couponCode: "TWOPERUSER20",
      }),
    });
    assert.equal(multi1.statusCode, 200, multi1.body);
    assert.equal(multi2.statusCode, 200, multi2.body);
    const twoRes = db.reservations.filter((r) => r.code === "TWOPERUSER20");
    assert.equal(twoRes.length, 2, "must claim two distinct reservations for two subscriptions");
    assert.notEqual(twoRes[0]!.id, twoRes[1]!.id);
    assert.notEqual(twoRes[0]!.checkoutSessionId, twoRes[1]!.checkoutSessionId);
    assert.equal(db.coupons.get("TWOPERUSER20")!.redemptions, 2);
  } finally {
    await app.close();
  }
});

test("M5: findLiveReservationForUserTenant ignores other users, other tenants, non-reserved statuses, and expired holds", async () => {
  const stripe = installFakeStripe();
  const db = createInMemoryBillingDb([
    { code: "SAVE20", discount_pct: 20, plan_ids: ["pro"], channels: ["web_checkout"] },
  ]);
  const future = new Date(Date.now() + 3600_000);
  const past = new Date(Date.now() - 60_000);
  const OTHER_USER_ID = "d1800000-0001-4000-8000-000000000099";
  const OTHER_TENANT_ID = "d1800000-0001-4000-8000-000000000098";

  // Seed four reservations that must NEVER match USER_ID + TENANT_ID in findLiveReservationForUserTenant:
  // 1) Another user's live hold in the same tenant
  // 2) Same user's live hold in another tenant
  // 3) Same user/tenant hold already bound to a checkout session (status = 'checkout_created')
  // 4) Same user/tenant hold whose TTL already expired
  db.reservations.push(
    {
      id: "res-other-user",
      code: "SAVE20",
      userId: OTHER_USER_ID,
      tenantId: TENANT_ID,
      learnerId: null,
      status: "reserved",
      discountPct: 20,
      checkoutSessionId: null,
      stripeCouponId: null,
      expiresAt: future,
      createdAt: new Date(Date.now() - 1_000),
    },
    {
      id: "res-other-tenant",
      code: "SAVE20",
      userId: USER_ID,
      tenantId: OTHER_TENANT_ID,
      learnerId: null,
      status: "reserved",
      discountPct: 20,
      checkoutSessionId: null,
      stripeCouponId: null,
      expiresAt: future,
      createdAt: new Date(Date.now() - 2_000),
    },
    {
      id: "res-already-checkout",
      code: "SAVE20",
      userId: USER_ID,
      tenantId: TENANT_ID,
      learnerId: null,
      status: "checkout_created",
      discountPct: 20,
      checkoutSessionId: "cs_existing",
      stripeCouponId: "AIVO-DISC-SAVE20-20",
      expiresAt: future,
      createdAt: new Date(Date.now() - 3_000),
    },
    {
      id: "res-expired",
      code: "SAVE20",
      userId: USER_ID,
      tenantId: TENANT_ID,
      learnerId: null,
      status: "reserved",
      discountPct: 20,
      checkoutSessionId: null,
      stripeCouponId: null,
      expiresAt: past,
      createdAt: new Date(Date.now() - 4_000),
    },
  );

  const app = Fastify({ logger: false });
  registerCouponRoutes(app, db);
  registerPlanRoutes(app, db);
  await app.ready();

  try {
    const token = await parentJwt();
    const checkoutRes = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_ID,
        termsAccepted: true,
      }),
    });
    assert.equal(checkoutRes.statusCode, 200);
    assert.equal(stripe.createdSessions.length, 1);
    const { body } = stripe.createdSessions[0]!;
    assert.equal(body.discounts, undefined, "must not attach another user's, tenant's, or non-reserved hold");
    assert.equal(body.metadata.aivo_discount_code, undefined);
    // None of the four unrelated reservations may be mutated.
    assert.equal(db.reservations[0]!.status, "reserved");
    assert.equal(db.reservations[0]!.checkoutSessionId, null);
    assert.equal(db.reservations[1]!.status, "reserved");
    assert.equal(db.reservations[2]!.checkoutSessionId, "cs_existing");
  } finally {
    await app.close();
  }
});

test("M5: attachReservationToCheckout updates only the matching reservation id and preserves later rows", async () => {
  const stripe = installFakeStripe();
  const db = createInMemoryBillingDb([
    { code: "SAVE20", discount_pct: 20, plan_ids: ["pro"], channels: ["web_checkout"] },
    { code: "OTHER10", discount_pct: 10, plan_ids: ["pro"], channels: ["web_checkout"] },
  ]);
  const app = Fastify({ logger: false });
  registerCouponRoutes(app, db);
  registerPlanRoutes(app, db);
  await app.ready();

  try {
    const token = await parentJwt();
    const redeemRes = await app.inject({
      method: "POST",
      url: "/api/billing/coupons/redeem",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({ code: "SAVE20", tenantId: TENANT_ID }),
    });
    assert.equal(redeemRes.statusCode, 200);
    const callerRes = db.reservations[0]!;

    // Another user reserves OTHER10 AFTER callerRes so callerRes is NOT the tail element.
    const bystander: ReservationRecord = {
      id: "res-bystander-tail",
      code: "OTHER10",
      userId: "d1800000-0001-4000-8000-000000000077",
      tenantId: TENANT_ID,
      learnerId: null,
      status: "reserved",
      discountPct: 10,
      checkoutSessionId: null,
      stripeCouponId: null,
      expiresAt: new Date(Date.now() + 3600_000),
      createdAt: new Date(Date.now() + 1_000),
    };
    db.reservations.push(bystander);

    const checkoutRes = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_ID,
        termsAccepted: true,
        couponCode: "SAVE20",
      }),
    });
    assert.equal(checkoutRes.statusCode, 200);
    assert.equal(stripe.createdSessions.length, 1);
    assert.equal(callerRes.status, "checkout_created");
    assert.equal(callerRes.checkoutSessionId, "cs_test_t1_1");
    assert.equal(bystander.status, "reserved", "bystander reservation must remain untouched");
    assert.equal(bystander.checkoutSessionId, null);
  } finally {
    await app.close();
  }
});

test("A5: unappliedDiscount.reason is a closed enum and rejects unlisted values in schema and runtime guard", async () => {
  const {
    createCheckoutSessionSchema,
    UNAPPLIED_DISCOUNT_REASONS,
    assertUnappliedDiscountReason,
  } = await import("../src/routes/schemas.js");
  const checkApp = Fastify({ logger: false });
  checkApp.post(
    "/_check-unapplied-discount",
    { schema: { body: createCheckoutSessionSchema.response[200] } },
    async () => ({ ok: true }),
  );
  await checkApp.ready();

  try {
    const basePayload = {
      checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_1",
      sessionId: "cs_test_1",
      discount: null,
    };

    for (const reason of UNAPPLIED_DISCOUNT_REASONS) {
      assert.equal(assertUnappliedDiscountReason(reason), reason);
      const ok = await checkApp.inject({
        method: "POST",
        url: "/_check-unapplied-discount",
        payload: { ...basePayload, unappliedDiscount: { code: "SAVE20", reason } },
      });
      assert.equal(ok.statusCode, 200, `expected listed reason ${reason} to pass schema validation: ${ok.body}`);
    }

    // Unlisted reason must fail BOTH the runtime guard and Fastify's JSON schema validator.
    assert.throws(() => assertUnappliedDiscountReason("unlisted_reason"), /Unlisted unappliedDiscount\.reason/);
    const bad = await checkApp.inject({
      method: "POST",
      url: "/_check-unapplied-discount",
      payload: { ...basePayload, unappliedDiscount: { code: "SAVE20", reason: "unlisted_reason" } },
    });
    assert.equal(bad.statusCode, 400, "unlisted unappliedDiscount.reason must be rejected by createCheckoutSessionSchema");

    const nullOk = await checkApp.inject({
      method: "POST",
      url: "/_check-unapplied-discount",
      payload: { ...basePayload, unappliedDiscount: null },
    });
    assert.equal(nullOk.statusCode, 200, "null unappliedDiscount must remain valid");
  } finally {
    await checkApp.close();
  }
});

test("E5.1: parent returning from Stripe and retrying checkout for the SAME learner + code reuses their own hold", async () => {
  const stripe = installFakeStripe();
  const db = createInMemoryBillingDb([
    {
      code: "RETRY20",
      discount_pct: 20,
      plan_ids: ["pro"],
      channels: ["web_checkout"],
      max_redemptions: 10,
      max_redemptions_per_user: null,
    },
  ]);
  const app = Fastify({ logger: false });
  registerCouponRoutes(app, db);
  registerPlanRoutes(app, db);
  await app.ready();

  try {
    const token = await parentJwt();
    const first = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_ID,
        termsAccepted: true,
        couponCode: "RETRY20",
      }),
    });
    assert.equal(first.statusCode, 200, first.body);
    const firstSessionId = first.json().sessionId;
    assert.equal(db.reservations.length, 1);

    // Parent clicks Back in Stripe and submits checkout again for the SAME learner + code.
    const retry = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_ID,
        termsAccepted: true,
        couponCode: "RETRY20",
      }),
    });
    assert.equal(retry.statusCode, 200, retry.body);
    assert.equal(retry.json().unappliedDiscount, null);
    assert.equal(db.reservations.length, 1, "retrying for the same learner must reuse the single hold");
    assert.equal(db.reservations[0]!.checkoutSessionId, retry.json().sessionId);
    assert.notEqual(retry.json().sessionId, firstSessionId);
  } finally {
    await app.close();
  }
});

test("E5.2: two concurrent checkouts racing on one hold cannot share it; loser gets no discount + unappliedDiscount", async () => {
  const stripe = installFakeStripe();
  const db = createInMemoryBillingDb([
    {
      code: "RACE20",
      discount_pct: 20,
      plan_ids: ["pro"],
      channels: ["web_checkout"],
      max_redemptions: 10,
      max_redemptions_per_user: null,
    },
  ]);
  const app = Fastify({ logger: false });
  registerCouponRoutes(app, db);
  registerPlanRoutes(app, db);
  await app.ready();

  try {
    const token = await parentJwt();
    // Pre-reserve so both concurrent checkouts read the same 'reserved' hold before Stripe responds.
    const redeem = await app.inject({
      method: "POST",
      url: "/api/billing/coupons/redeem",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({ code: "RACE20", tenantId: TENANT_ID }),
    });
    assert.equal(redeem.statusCode, 200, redeem.body);
    assert.equal(db.reservations.length, 1);

    // Deterministic 2-caller barrier: hold the first checkout after reserveDiscount()
    // until the second checkout has ALSO read the same 'reserved' hold, so both
    // race into attachReservationToCheckout() at once.
    const origTx = db.transaction;
    let entered = 0;
    let releaseBarrier!: () => void;
    const barrier = new Promise<void>((resolve) => {
      releaseBarrier = resolve;
    });
    db.transaction = async (fn: any) => {
      const res = await origTx(fn);
      if (res && typeof res === "object" && "reservation" in res) {
        entered += 1;
        if (entered === 2) releaseBarrier();
        await barrier;
      }
      return res;
    };

    let a: any;
    let b: any;
    try {
      [a, b] = await Promise.all([
        app.inject({
          method: "POST",
          url: "/api/billing/checkout/session",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          payload: JSON.stringify({
            tenantId: TENANT_ID,
            planId: "pro",
            learnerId: LEARNER_ID,
            termsAccepted: true,
            couponCode: "RACE20",
          }),
        }),
        app.inject({
          method: "POST",
          url: "/api/billing/checkout/session",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          payload: JSON.stringify({
            tenantId: TENANT_ID,
            planId: "pro",
            learnerId: LEARNER_ID,
            termsAccepted: true,
            couponCode: "RACE20",
          }),
        }),
      ]);
    } finally {
      db.transaction = origTx;
    }

    assert.equal(a.statusCode, 200, a.body);
    assert.equal(b.statusCode, 200, b.body);
    const bodies = [a.json(), b.json()];
    const winners = bodies.filter((x) => x.unappliedDiscount == null);
    const losers = bodies.filter((x) => x.unappliedDiscount != null);
    assert.equal(winners.length, 1, "exactly one concurrent checkout may bind the hold");
    assert.equal(losers.length, 1, "the losing concurrent checkout must receive no discount");
    assert.deepEqual(losers[0]!.unappliedDiscount, {
      code: "RACE20",
      reason: "checkout_already_in_progress",
    });
    assert.equal(db.reservations[0]!.checkoutSessionId, winners[0]!.sessionId);
  } finally {
    await app.close();
  }
});

test("E5.3: single-use code succeeds after its prior hold expires before the daily sweep", async () => {
  const stripe = installFakeStripe();
  const db = createInMemoryBillingDb([
    {
      code: "EXPIRED1USE",
      discount_pct: 25,
      plan_ids: ["pro"],
      channels: ["web_checkout"],
      max_redemptions: 1,
      max_redemptions_per_user: null,
    },
  ]);
  const app = Fastify({ logger: false });
  registerCouponRoutes(app, db);
  registerPlanRoutes(app, db);
  await app.ready();

  try {
    const token = await parentJwt();
    // Claim the single slot via redeem, then expire the hold in the DB without running the sweep.
    const redeem = await app.inject({
      method: "POST",
      url: "/api/billing/coupons/redeem",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({ code: "EXPIRED1USE", tenantId: TENANT_ID }),
    });
    assert.equal(redeem.statusCode, 200, redeem.body);
    assert.equal(db.reservations.length, 1);
    db.reservations[0]!.expiresAt = new Date(Date.now() - 60_000);

    const checkout = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_ID,
        termsAccepted: true,
        couponCode: "EXPIRED1USE",
      }),
    });
    assert.equal(checkout.statusCode, 200, checkout.body);
    assert.equal(checkout.json().unappliedDiscount, null);
    assert.equal(db.reservations[0]!.status, "expired");
    assert.equal(db.reservations[1]!.status, "checkout_created");
  } finally {
    await app.close();
  }
});


