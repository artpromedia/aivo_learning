/**
 * Identity-review request intake (design contract spec/08, screens N1/N2).
 *
 * The generic 409 identity_review is a promise that a person will look at it.
 * This route is the additive server surface that keeps the promise honest
 * (the ONE server-side addition the handoff proposes — resolution logic in
 * clerk-account-resolution.ts and the exchange route are untouched):
 *
 * POST /api/auth/clerk/review
 *   Authorization: Bearer <Clerk session token> — the SAME verification the
 *   exchange uses; there is no anonymous intake and no client-supplied
 *   subject. One tap, no form, no document upload.
 *
 *   Writes a CLERK_IDENTITY_REVIEW_REQUESTED audit event keyed on the Clerk
 *   subject, linked (in details) to the id of the newest
 *   CLERK_IDENTITY_COLLISION event for that subject when one exists — the
 *   queue item an operator works from. Idempotent: while an un-actioned
 *   request already stands for this subject, the SAME reference is returned
 *   rather than minting a duplicate queue item for an anxious re-tap.
 *
 *   Response: { reference } — a short human-readable id DERIVED from the
 *   audit event id (never from any identifier), shown on screens N1/N2 for
 *   support calls. The body is identical whether or not a collision event
 *   exists (a recovery-menu entry is also a valid way in), so this route
 *   discloses nothing about account state.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { auditEvents, appendAudit } from "@aivo/db";
import { eq, and, desc, gte } from "drizzle-orm";
import crypto from "crypto";
import { clerkEnabled } from "../lib/clerk/config.js";
import { verifyClerkSessionToken } from "../lib/clerk/verify.js";

const UNAUTHORIZED = { error: "unauthorized" };

export const REVIEW_REQUESTED_EVENT = "CLERK_IDENTITY_REVIEW_REQUESTED";
const COLLISION_EVENT = "CLERK_IDENTITY_COLLISION";

/**
 * Reference id from an audit event id: IR-XXXX-XXXX over a Crockford-style
 * alphabet (no I/L/O/U — nothing that misreads over the phone). Derivation is
 * one-way; the reference reveals nothing and collides at ~1/32^8.
 */
export function reviewReference(auditEventId: string): string {
  const digest = crypto.createHash("sha256").update(`clerk-review:${auditEventId}`).digest();
  const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let out = "";
  for (let i = 0; i < 8; i++) {
    out += alphabet[digest[i]! % 32];
  }
  return `IR-${out.slice(0, 4)}-${out.slice(4)}`;
}

/** Per-subject limiter — a review tap is rare; 10/minute absorbs any retry loop. */
const WINDOW_MS = 60_000;
const hits = new Map<string, number[]>();
function overLimit(subject: string): boolean {
  const now = Date.now();
  const recent = (hits.get(subject) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= 10) {
    hits.set(subject, recent);
    return true;
  }
  recent.push(now);
  hits.set(subject, recent);
  if (hits.size > 10_000) {
    for (const [k, v] of hits) {
      if (v.every((t) => now - t >= WINDOW_MS)) hits.delete(k);
    }
  }
  return false;
}
/** Test hook. */
export function _resetClerkReviewLimiter(): void {
  hits.clear();
}

function bearerFrom(req: FastifyRequest): string | null {
  const h = req.headers.authorization;
  if (!h || Array.isArray(h)) return null;
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m ? m[1]! : null;
}

function auditContext(req: FastifyRequest) {
  return {
    ipAddress:
      String(req.headers["x-forwarded-for"] ?? "")
        .split(",")[0]
        ?.trim() ||
      req.ip ||
      null,
    userAgent: (req.headers["user-agent"] as string) || null,
  };
}

export async function registerClerkReviewRoutes(app: FastifyInstance) {
  app.post(
    "/api/auth/clerk/review",
    {
      config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          properties: {
            // Bounded UI-surface enum for the queue's context — free text is
            // rejected by the pattern, so nothing identifying fits.
            surface: { type: "string", pattern: "^[a-z_]{1,32}$" },
          },
          additionalProperties: true,
        },
      },
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      if (!clerkEnabled()) {
        return reply.status(503).send({ error: "auth_provider_unavailable" });
      }
      const raw = bearerFrom(req);
      if (!raw) return reply.status(401).send(UNAUTHORIZED);
      const verified = await verifyClerkSessionToken(raw);
      if (!verified.ok) {
        if (verified.reason === "clerk_unconfigured") {
          return reply.status(503).send({ error: "auth_provider_unavailable" });
        }
        return reply.status(401).send(UNAUTHORIZED);
      }
      const subject = verified.token.subject;
      if (overLimit(subject)) {
        return reply.status(429).send({ error: "rate_limited" });
      }
      const db = (app as any).db;
      const surface =
        typeof (req.body as any)?.surface === "string" &&
        /^[a-z_]{1,32}$/.test((req.body as any).surface)
          ? ((req.body as any).surface as string)
          : "unknown";

      // The queue item this request attaches to: the newest collision audit
      // row for this subject (may be absent for recovery-menu entries).
      const [collision] = await db
        .select({ id: auditEvents.id, createdAt: auditEvents.createdAt })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.eventType, COLLISION_EVENT),
            eq(auditEvents.resourceId, subject),
          ),
        )
        .orderBy(desc(auditEvents.createdAt))
        .limit(1);

      // Idempotency: an existing request newer than the collision it covers
      // (or any standing request when there is no collision row) is re-used —
      // a double tap must never mint a second queue item.
      const [standing] = await db
        .select({ id: auditEvents.id, createdAt: auditEvents.createdAt })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.eventType, REVIEW_REQUESTED_EVENT),
            eq(auditEvents.resourceId, subject),
            // Typed comparator — a raw-fragment Date param is untyped for the
            // postgres.js driver and 500s the whole intake (found by the
            // review-route test suite; keep this as gte()).
            ...(collision ? [gte(auditEvents.createdAt, collision.createdAt)] : []),
          ),
        )
        .orderBy(desc(auditEvents.createdAt))
        .limit(1);
      if (standing) {
        return reply.send({ reference: reviewReference(String(standing.id)) });
      }

      const inserted = await appendAudit(db, "audit_events", auditEvents, {
        tenantId: null,
        userId: null,
        eventType: REVIEW_REQUESTED_EVENT,
        resourceType: "identity_link",
        // Kind/issuer/subject only — same discipline as the collision event.
        resourceId: subject,
        details: {
          issuer: verified.token.issuer,
          surface,
          collisionEventId: collision ? String(collision.id) : null,
        },
        ...auditContext(req),
      });
      // appendAudit implementations return the inserted row (or nothing);
      // re-read defensively so the reference is always derived from the
      // persisted row's id.
      let eventId: string | null =
        inserted && typeof inserted === "object" && "id" in (inserted as any)
          ? String((inserted as any).id)
          : null;
      if (!eventId) {
        const [row] = await db
          .select({ id: auditEvents.id })
          .from(auditEvents)
          .where(
            and(
              eq(auditEvents.eventType, REVIEW_REQUESTED_EVENT),
              eq(auditEvents.resourceId, subject),
            ),
          )
          .orderBy(desc(auditEvents.createdAt))
          .limit(1);
        eventId = row ? String(row.id) : null;
      }
      if (!eventId) {
        return reply.status(500).send({ error: "review_intake_failed" });
      }
      return reply.send({ reference: reviewReference(eventId) });
    },
  );
}
