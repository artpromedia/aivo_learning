/**
 * POST /api/marketing/collect — first-party marketing-event collector (M04).
 *
 * The single production sink for the marketing funnel. DELIBERATELY
 * UNAUTHENTICATED (marketing events are pre-account and must never carry a
 * learner identity), so the abuse + privacy posture is the whole contract:
 *   - per-IP rate limit + hard body-size cap;
 *   - server-side validation against the CLOSED event schema
 *     (lib/marketing/event-schema.ts): unknown event names, unexpected fields,
 *     sensitive keys (learner/child/answer/email/…), non-primitive or oversized
 *     values, and non-opaque campaign/partner ids are all DROPPED with 400 —
 *     never stored, never 500'd (a rejected event must never break a page);
 *   - a verified receipt so the client can confirm delivery.
 * Consent is enforced at the client choke point (analytics.ts only calls the
 * collector when the visitor opted into analytics); this endpoint additionally
 * guarantees that whatever arrives cannot carry a learner record.
 */
import { fail } from "@/server/core/http";
import { checkRateLimitPolicy } from "@/server/core/ratelimit";
import { logEvent, newCorrelationId } from "@/server/core/observability";
import { validateMarketingEvent } from "@/lib/marketing/event-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Events per IP per minute — generous for a real session, hostile to a flood. */
const EVENTS_PER_MINUTE = 120;
/** Hard body cap — a marketing event is tiny; anything larger is abuse. */
const MAX_BODY_BYTES = 4 * 1024;

function clientIp(req: Request): string {
  // Rightmost x-forwarded-for hop (edge-appended) — never the client-controlled
  // leftmost, which could be rotated to reset a bucket.
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return req.headers.get("x-real-ip") ?? "unknown";
}

export async function POST(req: Request) {
  const correlationId = newCorrelationId();

  const rl = await checkRateLimitPolicy([
    { scope: "ip", id: clientIp(req), bucket: "marketing-collect", limit: EVENTS_PER_MINUTE, windowMs: 60_000 },
  ]);
  if (!rl.ok) {
    const res = fail("RATE_LIMITED", "Too many events; slow down.", 429);
    res.headers.set("retry-after", String(rl.retryAfterSeconds));
    return res;
  }

  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return fail("PAYLOAD_TOO_LARGE", "Event too large.", 413);
  }
  const raw = await req.text();
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
    return fail("PAYLOAD_TOO_LARGE", "Event too large.", 413);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fail("BAD_JSON", "Body must be JSON.", 400);
  }

  const result = validateMarketingEvent(parsed);
  if (!result.ok) {
    // Dropped, not stored. 400 with a reason for the client; no PII logged
    // (the reason is a schema code, never the offending value).
    logEvent({ level: "warn", msg: "marketing_event_rejected", correlationId, reason: result.reason });
    return fail("EVENT_REJECTED", `Event rejected: ${result.reason}`, 400);
  }

  // Accepted: one structured, PII-free log line is the sink today (a
  // downstream first-party pipeline reads these). The event has already been
  // reduced to allowlisted primitives.
  logEvent({ level: "info", msg: "marketing_event", correlationId, event: result.event });
  return Response.json({ ok: true, received: true }, { headers: { "cache-control": "no-store" } });
}
