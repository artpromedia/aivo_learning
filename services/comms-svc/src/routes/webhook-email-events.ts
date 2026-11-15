/**
 * Sprint 7 — `POST /api/comms/webhook/email-events` (Task #64).
 *
 * Provider-agnostic email-events ingester. Verifies the provider signature
 * before doing anything with the payload, then normalizes Postmark / Mailgun /
 * SES / SendGrid events to the same internal shape and updates the
 * originating message's delivery status.
 *
 * Signature schemes:
 *   - Postmark — HMAC-SHA1 of the raw body, base64. Header: `X-Postmark-Signature`.
 *   - Mailgun  — HMAC-SHA256 of `timestamp + token`, hex. Body fields:
 *                `signature.timestamp`, `signature.token`, `signature.signature`.
 *                The timestamp must be within 5 minutes (replay protection).
 *   - SES      — SNS-relayed; we accept a wrapper that the SNS->HTTP relay
 *                signs with `X-Aivo-Webhook-Signature` (HMAC-SHA256 of body).
 *   - SendGrid — Signed Event Webhook: ECDSA P-256 / SHA-256 over
 *                `timestamp + rawBody`, base64 DER signature in
 *                `X-Twilio-Email-Event-Webhook-Signature`, unix-seconds
 *                timestamp in `X-Twilio-Email-Event-Webhook-Timestamp` (within
 *                5 minutes), verified with SENDGRID_WEBHOOK_PUBLIC_KEY. The body
 *                is a JSON array of events and is parsed only after the
 *                signature verifies.
 */
import type { FastifyInstance, FastifyRequest } from "fastify";
import { createHmac, createPublicKey, verify as cryptoVerify, type KeyObject } from "node:crypto";
import { timingSafeEqualString } from "@aivo/security";
import { emailEventsWebhookSchema } from "./schemas.js";
import type { ProviderSuppression } from "../lib/email-suppression.js";

export type EmailProvider = "postmark" | "mailgun" | "ses" | "sendgrid";
export type EmailEventType = "delivered" | "bounced" | "complained" | "opened" | "clicked" | "unsubscribed";

export interface NormalizedEmailEvent {
  provider: EmailProvider;
  type: EmailEventType;
  messageId: string;
  recipient: string;
  occurredAt: string;
  /** Set when the event means the address must stop receiving (some) mail. */
  suppression?: ProviderSuppression;
}

const WEBHOOK_PATH = "/api/comms/webhook/email-events";
export const WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS = 5 * 60;

/** Constant time over SHA-256 digests, independent of either side's length. */
function safeEqual(a: string, b: string): boolean {
  return timingSafeEqualString(a, b);
}

/** Unix-seconds timestamp within ±5 minutes of now. */
export function isFreshTimestamp(timestamp: unknown, nowMs: number = Date.now()): boolean {
  const raw = typeof timestamp === "number" ? String(timestamp) : timestamp;
  if (typeof raw !== "string" || !/^\d{1,12}$/.test(raw)) return false;
  return Math.abs(nowMs / 1000 - Number(raw)) <= WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS;
}

export function verifyPostmarkSignature(
  rawBody: string,
  headerSignature: string,
  secret: string,
): boolean {
  const expected = createHmac("sha1", secret).update(rawBody).digest("base64");
  return safeEqual(headerSignature, expected);
}

export function verifyMailgunSignature(
  signature: { timestamp: string; token: string; signature: string },
  secret: string,
): boolean {
  const expected = createHmac("sha256", secret)
    .update(signature.timestamp + signature.token)
    .digest("hex");
  return safeEqual(signature.signature, expected);
}

export function verifyAivoSnsSignature(
  rawBody: string,
  headerSignature: string,
  secret: string,
): boolean {
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqual(headerSignature, expected);
}

/**
 * SendGrid's console shows the verification key as base64 DER (SPKI); a PEM
 * block is accepted too. Returns null for an unusable key.
 */
export function parseSendgridPublicKey(value: string): KeyObject | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    if (trimmed.includes("BEGIN PUBLIC KEY")) return createPublicKey(trimmed.replace(/\\n/g, "\n"));
    return createPublicKey({ key: Buffer.from(trimmed, "base64"), format: "der", type: "spki" });
  } catch {
    return null;
  }
}

export function verifySendgridSignature(
  rawBody: string,
  signature: string,
  timestamp: string,
  publicKey: KeyObject,
): boolean {
  if (!signature || !timestamp) return false;
  try {
    return cryptoVerify(
      "sha256",
      Buffer.from(timestamp + rawBody, "utf8"),
      { key: publicKey, dsaEncoding: "der" },
      Buffer.from(signature, "base64"),
    );
  } catch {
    return false;
  }
}

export function normalizePostmark(payload: any): NormalizedEmailEvent | null {
  if (!payload?.MessageID || !payload?.RecordType) return null;
  const map: Record<string, EmailEventType> = {
    Delivery: "delivered",
    Bounce: "bounced",
    SpamComplaint: "complained",
    Open: "opened",
    Click: "clicked",
  };
  const t = map[payload.RecordType];
  if (!t) return null;
  return {
    provider: "postmark",
    type: t,
    messageId: payload.MessageID,
    recipient: payload.Email ?? payload.Recipient ?? "",
    occurredAt:
      payload.DeliveredAt ?? payload.BouncedAt ?? payload.ReceivedAt ?? new Date().toISOString(),
  };
}

export function normalizeMailgun(payload: any): NormalizedEmailEvent | null {
  const ev = payload?.["event-data"] ?? payload;
  if (!ev?.message?.headers?.["message-id"]) return null;
  const map: Record<string, EmailEventType> = {
    delivered: "delivered",
    failed: "bounced",
    complained: "complained",
    opened: "opened",
    clicked: "clicked",
  };
  const t = map[ev.event];
  if (!t) return null;
  return {
    provider: "mailgun",
    type: t,
    messageId: ev.message.headers["message-id"],
    recipient: ev.recipient ?? "",
    occurredAt: ev.timestamp
      ? new Date(Number(ev.timestamp) * 1000).toISOString()
      : new Date().toISOString(),
  };
}

export function normalizeSes(payload: any): NormalizedEmailEvent | null {
  const message =
    typeof payload?.Message === "string"
      ? safeParseJson(payload.Message)
      : (payload?.Message ?? payload);
  if (!message) return null;
  const map: Record<string, EmailEventType> = {
    Delivery: "delivered",
    Bounce: "bounced",
    Complaint: "complained",
    Open: "opened",
    Click: "clicked",
  };
  const t = map[message.eventType ?? message.notificationType];
  if (!t) return null;
  return {
    provider: "ses",
    type: t,
    messageId: message.mail?.messageId ?? "",
    recipient:
      message.mail?.destination?.[0] ?? message.bounce?.bouncedRecipients?.[0]?.emailAddress ?? "",
    occurredAt: message.mail?.timestamp ?? new Date().toISOString(),
  };
}

/**
 * One SendGrid event. `sg_message_id` is the X-Message-Id the send returned
 * plus a ".filter…" suffix; the outbox stores "sendgrid:<X-Message-Id>"
 * (email-dispatch.ts), so the join key is the part before the first dot.
 */
export function normalizeSendgrid(ev: any): NormalizedEmailEvent | null {
  if (!ev || typeof ev !== "object") return null;
  const sgId = typeof ev.sg_message_id === "string" ? ev.sg_message_id.split(".")[0] : "";
  if (!sgId) return null;
  const recipient = typeof ev.email === "string" ? ev.email : "";
  const occurredAt =
    typeof ev.timestamp === "number" ? new Date(ev.timestamp * 1000).toISOString() : new Date().toISOString();
  const base = { provider: "sendgrid" as const, messageId: `sendgrid:${sgId}`, recipient, occurredAt };
  switch (ev.event) {
    case "delivered":
      return { ...base, type: "delivered" };
    case "bounce":
      // type "blocked" is a receiving-server block of this message, not proof
      // the address is bad: record the failed delivery, keep the address.
      return ev.type === "blocked"
        ? { ...base, type: "bounced" }
        : { ...base, type: "bounced", suppression: { scope: "all", reason: "bounce" } };
    case "dropped": {
      const reason = String(ev.reason ?? "");
      const suppression: ProviderSuppression | undefined = /spam reporting/i.test(reason)
        ? { scope: "all", reason: "spam_complaint" }
        : /bounced address|invalid/i.test(reason)
          ? { scope: "all", reason: "dropped" }
          : /unsubscribed/i.test(reason)
            ? { scope: "optional", reason: "provider_unsubscribe" }
            : undefined;
      return { ...base, type: "bounced", ...(suppression ? { suppression } : {}) };
    }
    case "spamreport":
      return { ...base, type: "complained", suppression: { scope: "all", reason: "spam_complaint" } };
    case "unsubscribe":
    case "group_unsubscribe":
      return {
        ...base,
        type: "unsubscribed",
        suppression: { scope: "message_category", reason: "provider_unsubscribe" },
      };
    case "open":
      return { ...base, type: "opened" };
    case "click":
      return { ...base, type: "clicked" };
    default:
      return null;
  }
}

function safeParseJson(s: string): any | null {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

/**
 * `x-email-provider` header, else `?provider=` (SendGrid's console cannot
 * add request headers, so its URL carries the query parameter), else a
 * request carrying SendGrid's signature header, else Postmark. Detection only
 * picks which verifier runs; every branch still verifies its own signature.
 */
function providerOf(req: FastifyRequest): string {
  const header = req.headers["x-email-provider"];
  if (typeof header === "string" && header) return header;
  const query = (req.query as Record<string, unknown> | undefined)?.provider;
  if (typeof query === "string" && query) return query;
  if (req.headers["x-twilio-email-event-webhook-signature"] !== undefined) return "sendgrid";
  return "postmark";
}

export interface EmailEventsRouteDeps {
  /** Persist a normalized event. Receives the normalized shape. */
  recordEvent?: (ev: NormalizedEmailEvent) => Promise<void>;
  /** Clock for timestamp freshness checks (tests). */
  now?: () => number;
}

export function registerEmailEventsRoutes(app: FastifyInstance, deps: EmailEventsRouteDeps = {}) {
  const recordEvent = deps.recordEvent ?? (async () => {});
  const now = deps.now ?? Date.now;

  // Encapsulated so the raw-body JSON parser applies to this route only.
  // Signatures are computed over the exact bytes the provider sent; the
  // SendGrid body is left unparsed until its signature verifies, and the
  // other providers get Fastify's own JSON parser (same errors, same
  // prototype-poisoning protection as before).
  app.register(async (scope) => {
    const defaultJson = scope.getDefaultJsonParser("error", "error");
    scope.removeContentTypeParser("application/json");
    scope.addContentTypeParser("application/json", { parseAs: "string" }, (req, body, done) => {
      (req as any).rawBody = body as string;
      if (providerOf(req) === "sendgrid") {
        done(null, null);
        return;
      }
      defaultJson(req, body as string, done);
    });

    scope.post(WEBHOOK_PATH, { schema: emailEventsWebhookSchema }, async (req, reply) => {
      const raw = (req as any).rawBody as string | undefined;
      const provider = providerOf(req);

      let events: NormalizedEmailEvent[] = [];
      let verified = false;

      if (provider === "postmark") {
        const secret = process.env.POSTMARK_WEBHOOK_SECRET ?? "";
        const sig = (req.headers["x-postmark-signature"] as string) ?? "";
        verified = !!secret && !!sig && !!raw && verifyPostmarkSignature(raw, sig, secret);
        if (verified) events = [normalizePostmark(req.body)].filter((e): e is NormalizedEmailEvent => !!e);
      } else if (provider === "mailgun") {
        const secret = process.env.MAILGUN_WEBHOOK_SIGNING_KEY ?? "";
        const body = req.body as any;
        const signature = body?.signature ?? {};
        verified =
          !!secret &&
          !!signature?.signature &&
          isFreshTimestamp(signature.timestamp, now()) &&
          verifyMailgunSignature(signature, secret);
        if (verified) events = [normalizeMailgun(body)].filter((e): e is NormalizedEmailEvent => !!e);
      } else if (provider === "ses") {
        const secret = process.env.AIVO_SNS_WEBHOOK_SECRET ?? "";
        const sig = (req.headers["x-aivo-webhook-signature"] as string) ?? "";
        verified = !!secret && !!sig && !!raw && verifyAivoSnsSignature(raw, sig, secret);
        if (verified) events = [normalizeSes(req.body)].filter((e): e is NormalizedEmailEvent => !!e);
      } else if (provider === "sendgrid") {
        // Fails closed in every environment: no key, no events.
        const publicKey = parseSendgridPublicKey(process.env.SENDGRID_WEBHOOK_PUBLIC_KEY ?? "");
        const sig = (req.headers["x-twilio-email-event-webhook-signature"] as string) ?? "";
        const ts = (req.headers["x-twilio-email-event-webhook-timestamp"] as string) ?? "";
        verified =
          !!publicKey &&
          !!raw &&
          isFreshTimestamp(ts, now()) &&
          verifySendgridSignature(raw, sig, ts, publicKey);
        if (verified) {
          const parsed = safeParseJson(raw!);
          if (!Array.isArray(parsed)) {
            reply.code(400).send({ error: "invalid_payload" });
            return;
          }
          events = parsed.map(normalizeSendgrid).filter((e): e is NormalizedEmailEvent => !!e);
        }
      } else {
        reply.code(400).send({ error: "unknown_provider" });
        return;
      }

      if (!verified) {
        reply.code(401).send({ error: "signature_invalid" });
        return;
      }
      if (events.length === 0) {
        reply.code(202).send({ ok: true, ignored: true });
        return;
      }
      for (const event of events) await recordEvent(event);
      return provider === "sendgrid" ? { ok: true, events: events.length } : { ok: true, event: events[0] };
    });
  });
}
