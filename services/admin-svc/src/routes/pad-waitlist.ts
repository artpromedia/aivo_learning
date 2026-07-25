/**
 * AIVO Pad waitlist — platform console read model + deposit refunds.
 *
 * The hardware waitlist tables (`pad_waitlist_signups`, `pad_reservations`)
 * are OWNED by the web BFF's migrations (apps/web 0043_pad_waitlist) and live
 * in the shared platform Postgres; admin-svc reads them via raw SQL on its
 * existing db handle and NEVER writes the intake side. A `to_regclass`
 * existence check keeps dev environments without the migration working — the
 * console then renders an empty view instead of a Postgres error.
 *
 *   GET  /api/admin-svc/pad-waitlist                        — KPIs + sign-up
 *        rows (joined with each sign-up's latest reservation) + color mix.
 *        billing:read. Emails are masked HERE (us•••@domain) — a raw address
 *        never leaves this service; rows read from the DB are `live: true`.
 *   POST /api/admin-svc/pad-waitlist/reservations/:id/refund — atomically flip
 *        a HELD reservation to refunded (body { reason?: string }).
 *        billing:manage; hash-chained into admin_audit_log with the reason.
 */
import { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { Permission } from "@aivo/security";
import { requirePermission, type AdminJwtPayload } from "../lib/permissions.js";
import { logAuditEvent } from "./audit.js";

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

/** True when BOTH pad tables exist (they migrate together in apps/web 0043). */
async function padTablesExist(db: any): Promise<boolean> {
  const result = await db.execute(sql`
    SELECT to_regclass('public.pad_waitlist_signups') AS signups,
           to_regclass('public.pad_reservations') AS reservations
  `);
  const row = rowsOf(result)[0];
  return Boolean(row?.signups && row?.reservations);
}

const EMPTY_VIEW = {
  kpis: { signups: 0, depositsHeld: 0, depositValueCents: 0, conversionPct: 0 },
  rows: [] as unknown[],
  colorMix: [] as unknown[],
};

export function registerPadWaitlistRoutes(app: FastifyInstance, db: any): void {
  app.get(
    "/api/admin-svc/pad-waitlist",
    {
      schema: { tags: ["pad-waitlist"], security: [{ bearerAuth: [] }] },
      preHandler: (req, reply) => requirePermission(req, reply, Permission.BillingRead),
    },
    async () => {
      if (!(await padTablesExist(db))) return EMPTY_VIEW;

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

      // Each sign-up joined with its LATEST reservation. Reservations link back
      // by signup_id when the deposit flow followed a sign-up, else by the
      // normalized email (a deposit taken before/without the waitlist form).
      const rowResult = await db.execute(sql`
        SELECT s.id, s.email, s.country, s.relationship, s.plan,
               s.preferred_color, s.created_at,
               r.id AS reservation_id, r.status AS reservation_status,
               r.amount_cents, r.color AS reservation_color,
               r.color_name AS reservation_color_name
        FROM pad_waitlist_signups s
        LEFT JOIN LATERAL (
          SELECT pr.id, pr.status, pr.amount_cents, pr.color, pr.color_name
          FROM pad_reservations pr
          WHERE pr.signup_id = s.id
             OR (pr.signup_id = '' AND pr.email_norm = s.email_norm)
          ORDER BY pr.created_at DESC
          LIMIT 1
        ) r ON TRUE
        ORDER BY s.created_at DESC
        LIMIT 1000
      `);

      const rows = rowsOf(rowResult).map((r) => {
        const reservationStatus = r.reservation_status ? String(r.reservation_status) : null;
        const hasDeposit =
          reservationStatus === "held" ||
          reservationStatus === "refunded" ||
          String(r.plan ?? "") === "deposit";
        const color = String(r.preferred_color || r.reservation_color || "");
        return {
          id: String(r.id),
          maskedEmail: maskPadEmail(String(r.email ?? "")),
          // Every row read from the store came in through the public flow.
          live: true,
          country: String(r.country ?? ""),
          relationship: String(r.relationship ?? ""),
          plan: hasDeposit ? "deposit" : "free",
          depositCents: hasDeposit ? Number(r.amount_cents ?? 0) : 0,
          color,
          colorName:
            PAD_VARIANT_NAMES[color] ?? String(r.reservation_color_name || color || "—"),
          createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at ?? ""),
          status:
            reservationStatus === "held"
              ? "held"
              : reservationStatus === "refunded"
                ? "refunded"
                : "subscribed",
          reservationId: r.reservation_id ? String(r.reservation_id) : null,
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
        },
        rows,
        colorMix,
      };
    },
  );

  app.post<{ Params: { id: string }; Body: { reason?: string } }>(
    "/api/admin-svc/pad-waitlist/reservations/:id/refund",
    {
      schema: { tags: ["pad-waitlist"], security: [{ bearerAuth: [] }] },
      preHandler: (req, reply) => requirePermission(req, reply, Permission.BillingManage),
    },
    async (req, reply) => {
      if (!(await padTablesExist(db))) {
        return reply.code(404).send({ error: "reservation_not_found" });
      }
      const { id } = req.params;
      const reason = String(req.body?.reason ?? "").trim();

      // Atomic flip: the status predicate guarantees only a HELD deposit can be
      // refunded, so concurrent refunds / a canceled row can never double-flip.
      const updated = rowsOf(
        await db.execute(sql`
          UPDATE pad_reservations
          SET status = 'refunded', refunded_at = now(), updated_at = now()
          WHERE id = ${id} AND status = 'held'
          RETURNING id, email, amount_cents, currency
        `),
      )[0];

      if (!updated) {
        const existing = rowsOf(
          await db.execute(sql`SELECT status FROM pad_reservations WHERE id = ${id} LIMIT 1`),
        )[0];
        if (!existing) return reply.code(404).send({ error: "reservation_not_found" });
        return reply.code(409).send({ error: "not_held", status: String(existing.status) });
      }

      const me = (req as typeof req & { user?: AdminJwtPayload }).user;
      await logAuditEvent(db, {
        action: "pad.deposit_refunded",
        actorId: me?.sub ?? "unknown",
        actorEmail: me?.email ?? "",
        actorRole: String(me?.role ?? "UNKNOWN"),
        resourceType: "pad_reservation",
        resourceId: id,
        details: {
          reason: reason || null,
          amountCents: Number(updated.amount_cents ?? 0),
          currency: String(updated.currency ?? "USD"),
          // Masked even in the audit trail — the raw address stays in the store.
          email: maskPadEmail(String(updated.email ?? "")),
        },
        ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip,
        userAgent: req.headers["user-agent"] as string,
      });

      return { ok: true, id, status: "refunded" };
    },
  );
}
