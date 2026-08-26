/**
 * POST /api/product-analytics/experiment — server-assigned, session-stable
 * experiment variant for ADULT activation sessions.
 *
 * The subject is the anonymous activation-session id (no learner id ever
 * reaches this surface). An inactive or unknown experiment answers
 * `{variant:"control", active:false}` — the kill switch — and the client
 * must render the default and emit NO exposure event for it.
 */
import { NextResponse } from "next/server";
import { fail, ok } from "@/server/core/http";
import { checkRateLimitPolicy } from "@/server/core/ratelimit";
import { newCorrelationId, recordRequest } from "@/server/core/observability";
import { getDb } from "@/server/db/client";
import { assignExperiment } from "@/server/services/analytics/productAnalytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SESSION_ID_RE = /^[A-Za-z0-9_-]{16,64}$/;
const EXPERIMENT_RE = /^[a-z][a-z0-9_.-]{0,63}$/;

function clientIp(req: Request): string {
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
      { scope: "ip", id: clientIp(req), bucket: "product-analytics-experiment", limit: 30, windowMs: 60_000 },
    ]);
    if (!rl.ok) {
      const res = fail("RATE_LIMITED", "Too many requests", 429);
      res.headers.set("retry-after", String(rl.retryAfterSeconds));
      return respond(res);
    }
    let body: { sessionId?: unknown; experiment?: unknown };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return respond(fail("BAD_JSON", "Body must be JSON", 400));
    }
    if (typeof body.sessionId !== "string" || !SESSION_ID_RE.test(body.sessionId)) {
      return respond(fail("VALIDATION", "sessionId invalid", 400));
    }
    if (typeof body.experiment !== "string" || !EXPERIMENT_RE.test(body.experiment)) {
      return respond(fail("VALIDATION", "experiment invalid", 400));
    }
    const db = await getDb();
    return respond(ok(await assignExperiment(db, body.sessionId, body.experiment)));
  } catch {
    return respond(fail("UNAVAILABLE", "Try later", 503));
  }
}
