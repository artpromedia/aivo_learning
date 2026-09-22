/**
 * POST /api/marketing/collect — first-party marketing-event collector (M04, R11).
 *
 * The single production sink for the marketing funnel. DELIBERATELY
 * UNAUTHENTICATED (marketing events are pre-account and must never carry a
 * learner identity), so the abuse + privacy posture is the whole contract:
 *   - per-IP rate limit, a hard body-size cap on the DECLARED length AND a
 *     bounded STREAMED read (the read is cancelled the moment the cap is
 *     crossed, so a chunked/undeclared body is never buffered whole);
 *   - server-side validation against the shared CLOSED runtime schema
 *     (lib/marketing/event-schema.ts): inherited/unknown event names, unknown
 *     or missing fields, sensitive key names, values outside the event's enum
 *     / integer bounds / attribution catalog are all DROPPED with a
 *     non-throwing 4xx — never stored, never 500'd (a rejected event must
 *     never break a page);
 *   - rejection responses and log lines carry a CONSTANT reason code only.
 *     No client-controlled field name or value is ever echoed or logged;
 *   - accepted events are reduced to the schema's enumerated facts (the
 *     validator rebuilds the object from the schema, never from the payload).
 * Consent is enforced at the client choke point (analytics.ts only calls the
 * collector when the visitor opted into analytics); this endpoint additionally
 * guarantees that whatever arrives cannot carry a learner record.
 *
 * Log sink / aggregation: one structured JSON line per accepted event via
 * logEvent (process stdout) plus bounded in-process counters
 * (observability.recordMarketingCollectorOutcome → /api/health). That is the
 * whole pipeline today — see docs/privacy/marketing-analytics-collector.md.
 */
import { fail } from "@/server/core/http";
import { checkRateLimitPolicy } from "@/server/core/ratelimit";
import { logEvent, newCorrelationId, recordMarketingCollectorOutcome } from "@/server/core/observability";
import { validateMarketingEvent, type RejectionReason } from "@/lib/marketing/event-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Events per IP per minute — generous for a real session, hostile to a flood. */
const EVENTS_PER_MINUTE = 120;
/** Hard body cap — a marketing event is tiny; anything larger is abuse. */
const MAX_BODY_BYTES = 4 * 1024;

/** Transport-level rejection codes (constant, like the schema's). */
type TransportReason = "payload_too_large" | "empty_body" | "unreadable_body" | "bad_json";
type CollectorReason = RejectionReason | TransportReason;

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

type BoundedRead = { ok: true; text: string } | { ok: false; reason: TransportReason };

/**
 * Read the request body as a stream, stopping — and cancelling the source —
 * the moment more than `max` bytes have arrived. A body that only fits after
 * full allocation is never allocated.
 */
async function readBounded(req: Request, max: number): Promise<BoundedRead> {
  const body = req.body;
  if (!body) return { ok: false, reason: "empty_body" };
  // A body already consumed or locked by an upstream reader (server-side
  // misuse, e.g. a wrapper that called req.text() first) cannot be read
  // again; `getReader()` would throw. Same constant 4xx as any other
  // unreadable stream — this function never throws.
  if (req.bodyUsed || body.locked) return { ok: false, reason: "unreadable_body" };
  const chunks: Uint8Array[] = [];
  let total = 0;
  let reader: ReadableStreamDefaultReader<Uint8Array>;
  try {
    reader = body.getReader();
  } catch {
    return { ok: false, reason: "unreadable_body" };
  }
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > max) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, reason: "payload_too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: "unreadable_body" };
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* already released by cancel */
    }
  }
  if (total === 0) return { ok: false, reason: "empty_body" };
  return { ok: true, text: Buffer.concat(chunks).toString("utf8") };
}

/** One warn line + one bounded counter per rejection — reason code only, never content. */
function rejected(correlationId: string, reason: CollectorReason, status: 400 | 413) {
  recordMarketingCollectorOutcome("rejected", reason);
  logEvent({ level: "warn", msg: "marketing_event_rejected", correlationId, reason });
  return status === 413
    ? fail("PAYLOAD_TOO_LARGE", "Event too large.", 413)
    : fail("EVENT_REJECTED", `Event rejected: ${reason}`, 400);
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
    return rejected(correlationId, "payload_too_large", 413);
  }
  const read = await readBounded(req, MAX_BODY_BYTES);
  if (!read.ok) return rejected(correlationId, read.reason, read.reason === "payload_too_large" ? 413 : 400);

  let parsed: unknown;
  try {
    parsed = JSON.parse(read.text);
  } catch {
    return rejected(correlationId, "bad_json", 400);
  }

  const result = validateMarketingEvent(parsed);
  if (!result.ok) return rejected(correlationId, result.reason, 400);

  // Accepted: the event is already reduced to enumerated marketing facts, so
  // the structured line below can never carry a learner identifier.
  recordMarketingCollectorOutcome("accepted", result.event.name);
  logEvent({ level: "info", msg: "marketing_event", correlationId, event: result.event });
  return Response.json({ ok: true, received: true }, { headers: { "cache-control": "no-store" } });
}
