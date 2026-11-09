/**
 * Clerk webhook endpoint (ADR 0022, Phase 5).
 *
 * POST /api/auth/clerk/webhooks — signature-verified with the official
 * @clerk/backend verifyWebhook (svix signature scheme) BEFORE any content is
 * trusted. Raw-body capture is scoped to this route only (an encapsulated
 * Fastify plugin scope re-registers the JSON parser as passthrough), so the
 * global JSON parsing behavior is untouched.
 *
 * Durability: every delivery is recorded in clerk_webhook_events keyed by the
 * svix event id — duplicate deliveries return 200 without re-processing,
 * failed processing returns 500 so Clerk retries, and out-of-order
 * user.updated events are dropped using the payload's updated_at watermark
 * persisted on the identity link. First login NEVER waits on a webhook: the
 * exchange path does its own profile sync.
 *
 * Sync scope: adult primary email, phone, names, avatar, verification state —
 * never roles, tenants, permissions, learners, consent, or subscriptions.
 * user.deleted marks the link "unlinked" and defers to AIVO governance; no
 * educational, billing, audit, or legal record is deleted here.
 */
import type { FastifyInstance } from "fastify";
import crypto from "crypto";
import { clerkWebhookEvents, identityLinks, auditEvents, appendAudit } from "@aivo/db";
import { eq, and, sql } from "drizzle-orm";
import { clerkConfig, clerkEnabled } from "../lib/clerk/config.js";
import { profileFromClerkUser } from "../lib/clerk/client.js";
import { syncUserProjection } from "../services/clerk-account-resolution.js";
import {
  recordWebhookReceived,
  recordWebhookFailure,
} from "../lib/clerk-observability.js";
import { createLogger } from "@aivo/observability";

const logger = createLogger("identity-svc.clerk-webhooks");

const HANDLED_EVENTS = new Set([
  "user.created",
  "user.updated",
  "user.deleted",
  "session.removed",
  "session.revoked",
  "session.ended",
]);

/** Redact an error to class/code only — payload content never reaches logs. */
function redactError(e: unknown): string {
  if (e instanceof Error) return `${e.name}: ${e.message.slice(0, 200)}`;
  return "unknown_error";
}

export async function registerClerkWebhookRoutes(app: FastifyInstance) {
  await app.register(async (scope) => {
    // Route-scoped raw-body capture: verifyWebhook needs the exact bytes.
    scope.addContentTypeParser(
      "application/json",
      { parseAs: "string", bodyLimit: 1024 * 1024 },
      (_req, body, done) => done(null, body),
    );

    scope.post("/api/auth/clerk/webhooks", async (req, reply) => {
      if (!clerkEnabled()) {
        recordWebhookFailure("unconfigured");
        return reply.status(503).send({ error: "auth_provider_unavailable" });
      }
      const cfg = clerkConfig();
      if (!cfg.webhookSigningSecret) {
        recordWebhookFailure("unconfigured");
        return reply.status(503).send({ error: "webhook_unconfigured" });
      }

      const rawBody = typeof req.body === "string" ? req.body : "";
      const svixId = String(req.headers["svix-id"] ?? "");
      const svixTimestamp = String(req.headers["svix-timestamp"] ?? "");
      const svixSignature = String(req.headers["svix-signature"] ?? "");
      if (!rawBody || !svixId || !svixTimestamp || !svixSignature) {
        recordWebhookFailure("signature_invalid");
        return reply.status(400).send({ error: "invalid_webhook" });
      }

      // Official verification (svix scheme) via @clerk/backend — the request
      // is reconstructed as a fetch Request because verifyWebhook consumes
      // the web-standard shape.
      let evt: { type: string; data: Record<string, any> };
      try {
        const { verifyWebhook } = await import("@clerk/backend/webhooks");
        const webRequest = new Request("https://identity.internal/api/auth/clerk/webhooks", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "svix-id": svixId,
            "svix-timestamp": svixTimestamp,
            "svix-signature": svixSignature,
          },
          body: rawBody,
        });
        evt = (await verifyWebhook(webRequest, {
          signingSecret: cfg.webhookSigningSecret,
        })) as unknown as { type: string; data: Record<string, any> };
      } catch {
        recordWebhookFailure("signature_invalid");
        return reply.status(400).send({ error: "invalid_webhook" });
      }

      recordWebhookReceived(evt.type);
      const db = (app as any).db;
      const payloadHash = crypto.createHash("sha256").update(rawBody).digest("hex");
      const eventCreatedMs =
        typeof evt.data?.updated_at === "number"
          ? evt.data.updated_at
          : typeof evt.data?.created_at === "number"
            ? evt.data.created_at
            : Number(svixTimestamp) * 1000 || Date.now();

      // Idempotency ledger: first delivery inserts; duplicates re-read.
      const inserted = await db
        .insert(clerkWebhookEvents)
        .values({
          eventId: svixId,
          eventType: evt.type,
          eventCreatedAt: new Date(eventCreatedMs),
          payloadHash,
          status: "pending",
          attemptCount: 1,
        })
        .onConflictDoNothing()
        .returning({ id: clerkWebhookEvents.id });

      let ledgerId: string;
      if (inserted.length > 0) {
        ledgerId = inserted[0].id;
      } else {
        const [existing] = await db
          .select()
          .from(clerkWebhookEvents)
          .where(eq(clerkWebhookEvents.eventId, svixId))
          .limit(1);
        if (!existing) {
          recordWebhookFailure("processing_error");
          return reply.status(500).send({ error: "webhook_ledger_unavailable" });
        }
        if (existing.status === "processed" || existing.status === "skipped") {
          // Duplicate delivery of a completed event — acknowledge, don't redo.
          return reply.send({ ok: true, duplicate: true });
        }
        ledgerId = existing.id;
        await db
          .update(clerkWebhookEvents)
          .set({ attemptCount: sql`${clerkWebhookEvents.attemptCount} + 1` })
          .where(eq(clerkWebhookEvents.id, ledgerId));
      }

      if (!HANDLED_EVENTS.has(evt.type)) {
        await db
          .update(clerkWebhookEvents)
          .set({ status: "skipped", processedAt: new Date() })
          .where(eq(clerkWebhookEvents.id, ledgerId));
        return reply.send({ ok: true, skipped: true });
      }

      try {
        await processEvent(db, evt, eventCreatedMs);
        await db
          .update(clerkWebhookEvents)
          .set({ status: "processed", processedAt: new Date(), failureReason: null })
          .where(eq(clerkWebhookEvents.id, ledgerId));
        return reply.send({ ok: true });
      } catch (e) {
        recordWebhookFailure("processing_error");
        await db
          .update(clerkWebhookEvents)
          .set({ status: "failed", failureReason: redactError(e) })
          .where(eq(clerkWebhookEvents.id, ledgerId))
          .catch(() => {});
        logger.warn("clerk webhook processing failed", {
          eventType: evt.type,
          reason: redactError(e),
        });
        // 500 → Clerk retries with backoff; the ledger row absorbs the retry.
        return reply.status(500).send({ error: "processing_failed" });
      }
    });
  });
}

async function processEvent(
  db: any,
  evt: { type: string; data: Record<string, any> },
  eventCreatedMs: number,
): Promise<void> {
  const cfg = clerkConfig();
  if (evt.type.startsWith("session.")) {
    // AIVO adult tokens are short-lived and refresh requires a live Clerk
    // session, so revocation converges within one token lifetime. Nothing to
    // persist; the metric (recorded above) feeds the revocation dashboards.
    return;
  }

  const clerkUserId = String(evt.data?.id ?? "");
  if (!clerkUserId.startsWith("user_")) throw new Error("payload_missing_user_id");

  const [link] = await db
    .select()
    .from(identityLinks)
    .where(
      and(
        eq(identityLinks.provider, "clerk"),
        eq(identityLinks.issuer, cfg.issuer),
        eq(identityLinks.externalId, clerkUserId),
      ),
    )
    .limit(1);

  if (evt.type === "user.deleted") {
    if (!link) return; // never linked — nothing AIVO-side to update
    await db
      .update(identityLinks)
      .set({ status: "unlinked", updatedAt: new Date() })
      .where(eq(identityLinks.id, link.id));
    // Deletion of AIVO data routes through the existing governance workflow
    // (account_deletion_requests) — never a hard delete from a webhook.
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: link.tenantId,
      userId: link.userId,
      eventType: "CLERK_USER_DELETED",
      resourceType: "identity_link",
      resourceId: link.id,
      details: { governance: "deletion routed to AIVO account-deletion workflow" },
      ipAddress: null,
      userAgent: null,
    });
    return;
  }

  // user.created / user.updated → profile projection sync.
  if (!link || link.status !== "active") {
    // Not linked yet (first login will sync) or administratively unavailable.
    return;
  }
  // Out-of-order guard: drop events older than the last applied watermark.
  const meta = (link.metadata ?? {}) as Record<string, unknown>;
  const watermark = typeof meta.lastEventMs === "number" ? meta.lastEventMs : 0;
  if (eventCreatedMs < watermark) return;

  // The event payload is the Clerk user object; reuse the same projection
  // logic as the Backend API path. Snake_case payload → camelCase shim.
  const d = evt.data;
  const profile = profileFromClerkUser({
    id: clerkUserId,
    emailAddresses: (d.email_addresses ?? []).map((e: any) => ({
      id: e.id,
      emailAddress: e.email_address,
      verification: { status: e.verification?.status },
    })),
    phoneNumbers: (d.phone_numbers ?? []).map((p: any) => ({
      id: p.id,
      phoneNumber: p.phone_number,
      verification: { status: p.verification?.status },
    })),
    primaryEmailAddressId: d.primary_email_address_id ?? null,
    primaryPhoneNumberId: d.primary_phone_number_id ?? null,
    firstName: d.first_name ?? null,
    lastName: d.last_name ?? null,
    imageUrl: d.image_url ?? null,
    externalId: d.external_id ?? null,
  } as any);

  await syncUserProjection(db, link.userId, profile);
  await db
    .update(identityLinks)
    .set({
      email: profile.primaryEmail ?? link.email,
      emailVerified: profile.primaryEmail != null || link.emailVerified,
      displayName:
        [profile.firstName, profile.lastName].filter(Boolean).join(" ").trim() || link.displayName,
      metadata: { ...meta, lastEventMs: eventCreatedMs },
      updatedAt: new Date(),
    })
    .where(eq(identityLinks.id, link.id));
}
