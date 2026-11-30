/**
 * POST /api/product-analytics — first-party funnel-event intake.
 *
 * Same abuse posture as /api/client-errors (this repo's other unauthenticated
 * intake): per-IP rate limit, Content-Length gate BEFORE buffering, byte-cap
 * re-check, and the SHARED closed-vocabulary validation (@/lib/product-analytics)
 * with TOTAL batch rejection — a payload carrying any unknown or prohibited
 * key lands nothing, so a leaking client build fails loudly instead of
 * shipping its compliant half.
 *
 * Auth is OPTIONAL by design: the funnel starts on the signed-out welcome
 * screen. When a session IS resolvable the adult linkage is attached
 * SERVER-side (the payload never carries identity); otherwise rows land
 * anonymous. A LEARNER session is excluded at ingress (BE-11): the batch is
 * acknowledged so the client does not requeue it, and nothing is stored. Analytics failures must never block product use — the client
 * treats every non-2xx as a silent requeue/drop, and this route never 500s
 * over malformed telemetry.
 */
import { NextResponse } from "next/server";
import { fail, ok } from "@/server/core/http";
import { getActor } from "@/server/core/http";
import { checkRateLimitPolicy } from "@/server/core/ratelimit";
import { newCorrelationId, recordRequest } from "@/server/core/observability";
import { getDb } from "@/server/db/client";
import { ingestBatch, isLearnerSessionRole } from "@/server/services/analytics/productAnalytics";
import { PRODUCT_ANALYTICS_LIMITS } from "@/lib/product-analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BATCHES_PER_MINUTE = 30;

function clientIp(req: Request): string {
  // Rightmost x-forwarded-for hop — appended by the trusted edge, not
  // client-rotatable (same rule as client-errors and the waitlist intakes).
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return req.headers.get("x-real-ip") || "unknown";
}

export async function POST(req: Request) {
  const correlationId = newCorrelationId();
  const start = performance.now();
  const respond = (res: NextResponse) => {
    recordRequest(res.status, performance.now() - start);
    res.headers.set("x-correlation-id", correlationId);
    return res;
  };
  try {
    const rl = await checkRateLimitPolicy([
      { scope: "ip", id: clientIp(req), bucket: "product-analytics", limit: BATCHES_PER_MINUTE, windowMs: 60_000 },
    ]);
    if (!rl.ok) {
      const res = fail("RATE_LIMITED", "Too many batches", 429);
      res.headers.set("retry-after", String(rl.retryAfterSeconds));
      return respond(res);
    }
    const declared = Number(req.headers.get("content-length"));
    if (!Number.isFinite(declared) || declared <= 0) {
      return respond(fail("LENGTH_REQUIRED", "Content-Length required", 411));
    }
    if (declared > PRODUCT_ANALYTICS_LIMITS.maxBodyBytes) {
      return respond(fail("PAYLOAD_TOO_LARGE", "Batch too large", 413));
    }
    const raw = await req.text();
    if (Buffer.byteLength(raw, "utf8") > PRODUCT_ANALYTICS_LIMITS.maxBodyBytes) {
      return respond(fail("PAYLOAD_TOO_LARGE", "Batch too large", 413));
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return respond(fail("BAD_JSON", "Body must be JSON", 400));
    }

    // Trusted intake time, taken before any further await (BE-11).
    const receivedAt = new Date();

    // Optional adult linkage — resolved server-side, never from the payload.
    let userId: string | null = null;
    let actorRole: string | null = null;
    try {
      const actor = await getActor();
      userId = actor?.id ?? null;
      actorRole = actor?.role ?? null;
    } catch {
      userId = null; // anonymous is a first-class state, not an error
    }

    // BE-11: a learner session never reaches adult analytics storage. 200 so
    // the client drops the batch instead of retrying it.
    if (isLearnerSessionRole(actorRole)) {
      return respond(ok({ accepted: 0, deduplicated: 0, excluded: true }));
    }

    const db = await getDb();
    const result = await ingestBatch(db, parsed, userId, { actorRole, receivedAt });
    if (result.rejected) {
      // Reasons are structural codes only — free of payload content.
      return respond(fail("BAD_BATCH", `rejected: ${result.rejected.slice(0, 10).join(",")}`, 400));
    }
    return respond(ok({ accepted: result.accepted, deduplicated: result.deduplicated }));
  } catch {
    // A telemetry intake that emits error noise of its own is a liability.
    return respond(fail("UNAVAILABLE", "Try later", 503));
  }
}
