/**
 * AIVO Pad waitlist — platform console read model + operator deposit refunds.
 *
 * The hardware waitlist tables (`pad_waitlist_signups`, `pad_reservations`,
 * `pad_deposit_refunds`) are OWNED by the web BFF's migrations (apps/web 0043,
 * 0067) and live in the shared platform Postgres. admin-svc READS them via raw
 * SQL on its existing db handle and never writes them: a `to_regclass` check
 * keeps dev environments without the migrations working (empty view).
 *
 *   GET  /api/admin-svc/pad-waitlist                           — KPIs + sign-up
 *        rows (joined with each sign-up's latest reservation and its refund
 *        operation) + color mix. billing:read. Emails are masked HERE.
 *        Row `status` is the canonical deposit state from
 *        @aivo/admin-contracts/pad-deposit (or "subscribed" for a free
 *        sign-up): canceled, pending, in-flight, unverified and unknown
 *        reservations are never coerced to "subscribed" or "refunded".
 *   POST /api/admin-svc/pad-waitlist/reservations/:id/refund    — operator
 *        refund. billing:manage + a reason (3–500 chars). admin-svc does NOT
 *        move money or set status: it forwards to the web BFF's one refund
 *        operation (`POST /api/internal/pad-deposits/:id/refund`, canonical
 *        internal service contract), the same operation and refund identity
 *        the parent self-service route uses. The response is that operation's
 *        receipt; `status: "refunded"` only when the provider confirmed it.
 *   POST /api/admin-svc/pad-waitlist/reservations/:id/reconcile — billing:manage;
 *        resolve an in-flight refund against provider truth (never re-sends
 *        under a new provider key).
 *
 * Both mutations are hash-chained into admin_audit_log: the request (with the
 * reason) and, separately, the operation outcome.
 */
import { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { Permission, internalServiceHeaders } from "@aivo/security";
import {
  derivePadDepositState,
  isPadDepositRefundable,
  type PadRefundReceipt,
  type PadWaitlistRowState,
} from "@aivo/admin-contracts/pad-deposit";
import { requirePermission, type AdminJwtPayload } from "../lib/permissions.js";
import { logAuditEvent } from "./audit.js";
import {
  decodeKeyset,
  encodeKeyset,
  likePattern,
  parseLimit,
  parseSearch,
  sendInvalid,
  sendUnavailable,
} from "../lib/console-reads.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";

/** Product variant id → display name (mirrors the marketing configurator). */
const PAD_VARIANT_NAMES: Record<string, string> = {
  "aivo-violet": "AIVO Violet",
  "aivo-aqua": "AIVO Aqua",
  "midnight-navy": "Midnight Navy",
  "lavender-teal": "Lavender + Teal",
  "orchid-purple": "Orchid Purple",
};

/** Mask an email for admin display: keep 2 chars of the user part + the domain. */
export function maskPadEmail(email: string): string {
  const at = email.indexOf("@");
  if (at <= 0) return "•••";
  return `${email.slice(0, Math.min(2, at))}•••@${email.slice(at + 1)}`;
}

/** Unwrap db.execute results across drizzle drivers (array vs `{ rows }`). */
const rowsOf = (r: unknown): Array<Record<string, any>> =>
  Array.isArray(r)
    ? (r as Array<Record<string, any>>)
    : ((r as { rows?: Array<Record<string, any>> })?.rows ?? []);

/** Which pad tables exist (0043 creates the first two together; 0067 adds refunds). */
async function padTables(db: any): Promise<{ core: boolean; refunds: boolean }> {
  const result = await db.execute(sql`
    SELECT to_regclass('public.pad_waitlist_signups') AS signups,
           to_regclass('public.pad_reservations') AS reservations,
           to_regclass('public.pad_deposit_refunds') AS refunds
  `);
  const row = rowsOf(result)[0];
  return { core: Boolean(row?.signups && row?.reservations), refunds: Boolean(row?.refunds) };
}

/**
 * D1: every timestamp this read returns is ISO 8601 UTC with milliseconds
 * (`2026-11-02T10:34:53.454Z`). The pad columns are all `timestamptz`, and
 * the shared postgres client returns them as the driver's text form
 * (`2026-11-02 10:34:53.454+00`), so the conversion is done in SQL. Sub-ms
 * digits are truncated, matching `Date#toISOString`.
 */
const isoUtc = (col: ReturnType<typeof sql>) =>
  sql`to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

/** Defensive: a Date (other drivers) or an already-ISO string from `isoUtc`. */
export function padIso(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)) return s;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}
const iso = padIso;

/* ---------------------------------------------------------------- web transport */

/** Result of forwarding an operator action to the web BFF's refund operation. */
export type PadWebResult =
  | { ok: true; status: number; outcome: string; receipt: PadRefundReceipt | null }
  | { ok: false; error: "refund_service_unconfigured" | "refund_service_unavailable" | "refund_service_invalid_response"; status: number | null };

export type PadWebTransport = (
  action: "refund" | "reconcile",
  reservationId: string,
  operator: { actorId: string; actorRole: string; reason: string },
  correlationId: string,
) => Promise<PadWebResult>;

function webInternalUrl(): string | null {
  const v = process.env.WEB_INTERNAL_URL;
  if (v) return v;
  // Fail closed in production: no guessed host for a money-moving call.
  return process.env.NODE_ENV === "production" ? null : "http://localhost:3000";
}

/**
 * Default transport: one POST with the canonical internal headers. No
 * automatic retry: the web operation is idempotent per reservation, but a
 * timeout is an UNCERTAIN outcome the operator must re-read, not retry blind.
 */
export const defaultPadWebTransport: PadWebTransport = async (action, reservationId, operator, correlationId) => {
  const base = webInternalUrl();
  if (!base) return { ok: false, error: "refund_service_unconfigured", status: null };
  const url = new URL(`/api/internal/pad-deposits/${encodeURIComponent(reservationId)}/${action}`, base);
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: internalServiceHeaders({
        serviceName: "admin-svc",
        audience: "web-bff",
        correlationId,
        idempotencyKey: `pad-${action}:${reservationId}`,
      }),
      body: JSON.stringify(operator),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return { ok: false, error: "refund_service_unavailable", status: null };
  }
  let json: any;
  try {
    json = await res.json();
  } catch {
    return { ok: false, error: "refund_service_invalid_response", status: res.status };
  }
  if (!json || typeof json.outcome !== "string") {
    return { ok: false, error: "refund_service_invalid_response", status: res.status };
  }
  return { ok: true, status: res.status, outcome: json.outcome, receipt: (json.receipt ?? null) as PadRefundReceipt | null };
};

const EMPTY_VIEW = {
  kpis: { signups: 0, depositsHeld: 0, depositValueCents: 0, conversionPct: 0, refundsInFlight: 0 },
  rows: [] as unknown[],
  colorMix: [] as unknown[],
};

/** Addendum C6: the row list's server filters. */
const PAD_PLANS = ["free", "deposit"] as const;
const PAD_TOKEN_RE = /^[A-Za-z0-9 _.+-]{1,64}$/;
const PAD_ROW_LIMIT = 1000;

export function registerPadWaitlistRoutes(
  app: FastifyInstance,
  db: any,
  opts: { webTransport?: PadWebTransport } = {},
): void {
  const webTransport = opts.webTransport ?? defaultPadWebTransport;
  app.get(
    "/api/admin-svc/pad-waitlist",
    {
      schema: { tags: ["pad-waitlist"], security: [{ bearerAuth: [] }] },
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.BillingRead)],
    },
    async (req, reply) => {
      // Addendum C6 (additive): server search/filter over the sign-up rows —
      // `q` (email, name, organization, country), `plan` (free|deposit),
      // `country`, `color` — with a keyset `cursor` + `limit` (default and
      // max 1000, the old fixed cap). KPIs and colorMix stay global. Adds
      // `matched` (rows matching the filters), `nextCursor`, `filters`,
      // `state` and `readAt`. Missing web tables → state not_configured;
      // an unreadable store → 503 (it used to surface as a 500).
      const qs = (req.query ?? {}) as Record<string, string | undefined>;
      const search = parseSearch(qs.q);
      if (!search.ok) return sendInvalid(reply, "invalid_q");
      if (qs.plan && !(PAD_PLANS as readonly string[]).includes(qs.plan)) {
        return sendInvalid(reply, "invalid_plan", { allowed: PAD_PLANS });
      }
      if (qs.country && !PAD_TOKEN_RE.test(qs.country)) return sendInvalid(reply, "invalid_country");
      if (qs.color && !PAD_TOKEN_RE.test(qs.color)) return sendInvalid(reply, "invalid_color");
      const limit = parseLimit(qs.limit, PAD_ROW_LIMIT, PAD_ROW_LIMIT);
      if (limit === null) return sendInvalid(reply, "invalid_limit", { min: 1, max: PAD_ROW_LIMIT });
      const cursor = decodeKeyset(qs.cursor, (v) =>
        typeof v.t === "string" && !Number.isNaN(Date.parse(v.t)) && typeof v.id === "string" && v.id.length <= 128
          ? { t: v.t, id: v.id }
          : null,
      );
      if (cursor === null) return sendInvalid(reply, "invalid_cursor");
      const filters = {
        q: search.value,
        plan: qs.plan ?? null,
        country: qs.country ?? null,
        color: qs.color ?? null,
      };

      try {
      const tables = await padTables(db);
      if (!tables.core) {
        return {
          ...EMPTY_VIEW,
          state: "not_configured",
          reason: "The web-owned pad waitlist tables (apps/web migration 0043) are not present in this database.",
          matched: 0,
          nextCursor: null,
          filters,
          readAt: new Date().toISOString(),
        };
      }

      const filterConds: any[] = [];
      if (search.value) {
        const pat = likePattern(search.value);
        filterConds.push(
          sql`(s.email_norm ILIKE ${pat} OR s.email ILIKE ${pat} OR s.first_name ILIKE ${pat} OR s.last_name ILIKE ${pat} OR s.organization ILIKE ${pat} OR s.country ILIKE ${pat})`,
        );
      }
      if (qs.plan === "deposit") filterConds.push(sql`(r.id IS NOT NULL OR s.plan = 'deposit')`);
      if (qs.plan === "free") filterConds.push(sql`(r.id IS NULL AND s.plan <> 'deposit')`);
      if (qs.country) filterConds.push(sql`s.country = ${qs.country}`);
      if (qs.color) filterConds.push(sql`coalesce(nullif(s.preferred_color, ''), r.color) = ${qs.color}`);
      const pageConds = [...filterConds];
      if (cursor) {
        pageConds.push(sql`(date_trunc('milliseconds', s.created_at), s.id) < (${cursor.t}::timestamptz, ${cursor.id})`);
      }
      const whereOf = (conds: any[]) => (conds.length ? sql`WHERE ${sql.join(conds, sql` AND `)}` : sql``);
      const latestReservation = sql`LEFT JOIN LATERAL (
          SELECT pr.id, pr.status, pr.amount_cents, pr.color, pr.color_name
          FROM pad_reservations pr
          WHERE pr.signup_id = s.id
             OR (pr.signup_id = '' AND pr.email_norm = s.email_norm)
          ORDER BY pr.created_at DESC
          LIMIT 1
        ) r ON TRUE`;

      const kpiResult = await db.execute(sql`
        SELECT
          (SELECT count(*)::int FROM pad_waitlist_signups) AS signups,
          (SELECT count(*)::int FROM pad_reservations WHERE status = 'held') AS deposits_held,
          (SELECT coalesce(sum(amount_cents), 0)::bigint
             FROM pad_reservations WHERE status = 'held') AS deposit_value_cents
      `);
      const kpi = rowsOf(kpiResult)[0] ?? {};
      const signups = Number(kpi.signups ?? 0);
      const depositsHeld = Number(kpi.deposits_held ?? 0);
      const depositValueCents = Number(kpi.deposit_value_cents ?? 0);
      const refundsInFlight = Number(
        rowsOf(
          await db.execute(sql`SELECT count(*)::int AS n FROM pad_reservations WHERE status = 'refund_pending'`),
        )[0]?.n ?? 0,
      );

      // Each sign-up joined with its LATEST reservation. Reservations link back
      // by signup_id when the deposit flow followed a sign-up, else by the
      // normalized email (a deposit taken before/without the waitlist form).
      // The refund operation (0067) is joined only when its table exists, so
      // a database that has not run 0067 still renders (with no refund data).
      const refundJoin = tables.refunds
        ? sql`LEFT JOIN pad_deposit_refunds pdr ON pdr.reservation_id = r.id`
        : sql``;
      const refundCols = tables.refunds
        ? sql`, pdr.status AS refund_status, pdr.attempt_count AS refund_attempt,
             pdr.failure_reason AS refund_failure_reason,
             ${isoUtc(sql`pdr.requested_at`)} AS refund_requested_at,
             ${isoUtc(sql`pdr.confirmed_at`)} AS refund_confirmed_at,
             pdr.requested_via AS refund_requested_via`
        : sql``;
      const rowResult = await db.execute(sql`
        SELECT s.id, s.email, s.country, s.relationship, s.plan,
               s.preferred_color, ${isoUtc(sql`s.created_at`)} AS created_at,
               to_char(date_trunc('milliseconds', s.created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS cursor_at,
               r.id AS reservation_id, r.status AS reservation_status,
               r.amount_cents, r.color AS reservation_color,
               r.color_name AS reservation_color_name
               ${refundCols}
        FROM pad_waitlist_signups s
        ${latestReservation}
        ${refundJoin}
        ${whereOf(pageConds)}
        ORDER BY date_trunc('milliseconds', s.created_at) DESC, s.id DESC
        LIMIT ${limit + 1}
      `);
      const fetchedRows = rowsOf(rowResult);
      const pageRows = fetchedRows.slice(0, limit);
      const lastRow = pageRows[pageRows.length - 1];
      const nextCursor =
        fetchedRows.length > limit && lastRow
          ? encodeKeyset({ t: String(lastRow.cursor_at), id: String(lastRow.id) })
          : null;
      const matched = filterConds.length
        ? Number(
            rowsOf(
              await db.execute(sql`
                SELECT count(*)::int AS n FROM pad_waitlist_signups s ${latestReservation} ${whereOf(filterConds)}
              `),
            )[0]?.n ?? 0,
          )
        : signups;

      const rows = pageRows.map((r) => {
        const reservationId = r.reservation_id ? String(r.reservation_id) : null;
        const refundStatus = r.refund_status ? String(r.refund_status) : null;
        const state = reservationId
          ? derivePadDepositState(r.reservation_status ? String(r.reservation_status) : null, refundStatus)
          : null;
        const status: PadWaitlistRowState = state ?? "subscribed";
        const hasDeposit = reservationId !== null || String(r.plan ?? "") === "deposit";
        const color = String(r.preferred_color || r.reservation_color || "");
        return {
          id: String(r.id),
          maskedEmail: maskPadEmail(String(r.email ?? "")),
          // Every row read from the store came in through the public flow.
          live: true,
          country: String(r.country ?? ""),
          relationship: String(r.relationship ?? ""),
          plan: hasDeposit ? "deposit" : "free",
          depositCents: reservationId ? Number(r.amount_cents ?? 0) : 0,
          color,
          colorName:
            PAD_VARIANT_NAMES[color] ?? String(r.reservation_color_name || color || "—"),
          createdAt: iso(r.created_at) ?? "",
          status,
          refundable: state ? isPadDepositRefundable(state) : false,
          refund: refundStatus
            ? {
                status: refundStatus,
                attempt: Number(r.refund_attempt ?? 0),
                failureReason: r.refund_failure_reason ? String(r.refund_failure_reason) : null,
                requestedVia: r.refund_requested_via ? String(r.refund_requested_via) : null,
                requestedAt: iso(r.refund_requested_at),
                confirmedAt: iso(r.refund_confirmed_at),
              }
            : null,
          reservationId,
        };
      });

      const mixResult = await db.execute(sql`
        SELECT preferred_color AS color, count(*)::int AS count
        FROM pad_waitlist_signups
        WHERE preferred_color <> ''
        GROUP BY preferred_color
        ORDER BY count DESC
      `);
      const colorMix = rowsOf(mixResult).map((r) => {
        const color = String(r.color ?? "");
        return { color, name: PAD_VARIANT_NAMES[color] ?? color, count: Number(r.count ?? 0) };
      });

      return {
        kpis: {
          signups,
          depositsHeld,
          depositValueCents,
          conversionPct: signups > 0 ? Math.round((depositsHeld / signups) * 100) : 0,
          refundsInFlight,
        },
        rows,
        colorMix,
        state: signups === 0 ? "empty" : "available",
        matched,
        nextCursor,
        limit,
        filters,
        readAt: new Date().toISOString(),
      };
      } catch (err) {
        adminRouteLog.logger.error({ err: (err as Error)?.message }, "pad waitlist read failed");
        return sendUnavailable(reply);
      }
    },
  );

  const forward = async (
    action: "refund" | "reconcile",
    req: any,
    reply: any,
  ) => {
    const tables = await padTables(db);
    if (!tables.core) return reply.code(404).send({ error: "reservation_not_found" });
    const id = String(req.params.id ?? "");
    const reason = String(req.body?.reason ?? "").trim();
    if (action === "refund" && (reason.length < 3 || reason.length > 500)) {
      return reply.code(400).send({ error: "reason_required" });
    }
    if (reason.length > 500) return reply.code(400).send({ error: "reason_too_long" });

    const me = (req as typeof req & { user?: AdminJwtPayload }).user;
    const actor = {
      actorId: me?.sub ?? "unknown",
      actorEmail: me?.email ?? "",
      actorRole: String(me?.role ?? "UNKNOWN"),
    };
    const ipAddress = (req.headers["x-forwarded-for"] as string) || req.ip;
    const userAgent = req.headers["user-agent"] as string;

    // The request itself is audited before anything is forwarded, so an
    // operator action is on record even if the downstream call never returns.
    await logAuditEvent(db, {
      action: action === "refund" ? "pad.deposit_refund_requested" : "pad.deposit_refund_reconcile_requested",
      ...actor,
      resourceType: "pad_reservation",
      resourceId: id,
      details: { reason: reason || null },
      ipAddress,
      userAgent,
    });

    const result = await webTransport(
      action,
      id,
      { actorId: actor.actorId, actorRole: actor.actorRole, reason },
      String(req.id ?? ""),
    );
    if (!result.ok) {
      await logAuditEvent(db, {
        action: "pad.deposit_refund_forward_failed",
        ...actor,
        resourceType: "pad_reservation",
        resourceId: id,
        details: { operation: action, error: result.error, httpStatus: result.status },
        ipAddress,
        userAgent,
      });
      // Unavailable/invalid: the refund MAY have been requested. Say so, and
      // tell the operator to re-read rather than retry blind.
      const code = result.error === "refund_service_unconfigured" ? 503 : 504;
      return reply.code(code).send({ error: result.error, status: "unknown", reread: true });
    }

    const receipt = result.receipt;
    const state = receipt?.state ?? null;
    await logAuditEvent(db, {
      // `pad.deposit_refunded` keeps its name but is now written only when the
      // provider confirmed the refund.
      action: state === "refunded" ? "pad.deposit_refunded" : "pad.deposit_refund_outcome",
      ...actor,
      resourceType: "pad_reservation",
      resourceId: id,
      details: {
        operation: action,
        outcome: result.outcome,
        state,
        refundId: receipt?.refundId ?? null,
        attempt: receipt?.attempt ?? null,
        amountCents: receipt?.amountCents ?? null,
        currency: receipt?.currency ?? null,
        providerRefundId: receipt?.providerRefundId ?? null,
        failureReason: receipt?.failureReason ?? null,
      },
      ipAddress,
      userAgent,
    });

    if (result.outcome === "not_found") return reply.code(404).send({ error: "reservation_not_found" });
    if (result.outcome === "invalid_request") return reply.code(400).send({ error: "invalid_request" });
    return reply.code(result.status).send({
      ok: result.outcome === "refunded",
      id,
      outcome: result.outcome,
      // Canonical state: "refunded" only on provider confirmation.
      status: state ?? "unknown",
      receipt,
    });
  };

  app.post<{ Params: { id: string }; Body: { reason?: string } }>(
    "/api/admin-svc/pad-waitlist/reservations/:id/refund",
    {
      schema: { tags: ["pad-waitlist"], security: [{ bearerAuth: [] }] },
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.BillingManage)],
    },
    async (req, reply) => {
      return forward("refund", req, reply);
    },
  );

  app.post<{ Params: { id: string }; Body: { reason?: string } }>(
    "/api/admin-svc/pad-waitlist/reservations/:id/reconcile",
    {
      schema: { tags: ["pad-waitlist"], security: [{ bearerAuth: [] }] },
      preHandler: [requirePlatformPermissionPolicy, (req, reply) => requirePermission(req, reply, Permission.BillingManage)],
    },
    async (req, reply) => {
      return forward("reconcile", req, reply);
    },
  );
}
