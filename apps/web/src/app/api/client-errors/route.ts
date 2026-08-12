/**
 * POST /api/client-errors — first-party crash-report intake.
 *
 * Receives the mobile app's PII-scrubbed error reports (shared contract:
 * `@/lib/client-errors`) and lands each one as a single structured log line
 * (`msg: "client_error_report"`), so a field crash reaches ops with a stack
 * trace instead of an App Review screenshot. No third-party crash SDK exists
 * on any client — this endpoint is the entire pipeline.
 *
 * DELIBERATELY UNAUTHENTICATED — anonymity is the point, not an oversight:
 *   - Crashes happen signed-out (the Login screen) and mid-signout; requiring
 *     a session would blind us exactly where auth itself breaks (the class of
 *     bug App Review actually hit).
 *   - The store privacy declaration is "Diagnostics → Crash Data, NOT linked
 *     to identity". This handler never calls getActor()/getSession(), so no
 *     actor can be resolved even when a Bearer header happens to be present.
 * The abuse posture compensates for the missing auth gate: per-IP rate limit,
 * hard body-size cap, and full server-side re-sanitization (field allowlist,
 * length caps, control-character stripping, PII redaction) — a hostile client
 * can at most write bounded, scrubbed text into a log line marked untrusted.
 */
import { NextResponse } from "next/server";
import { fail, ok } from "@/server/core/http";
import { checkRateLimitPolicy } from "@/server/core/ratelimit";
import { logEvent, newCorrelationId, recordRequest } from "@/server/core/observability";
import { CLIENT_ERROR_LIMITS, sanitizeClientErrorReport } from "@/lib/client-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reports per IP per minute. Generous for a crash loop, hostile to a flood. */
const REPORTS_PER_MINUTE = 60;

function clientIp(req: Request): string {
  // Rate-limit key. Take the RIGHTMOST x-forwarded-for entry — the hop the
  // trusted edge proxy appended — never the leftmost, which the client
  // controls and could rotate to reset its own bucket (same rule as the
  // waitlist routes, the repo's other unauthenticated intakes).
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return req.headers.get("x-real-ip") || "unknown";
}

export async function POST(req: Request) {
  // guard() is not used here: its catch path would re-log a throw as a route
  // error, and this endpoint must never 500 loudly over malformed telemetry —
  // a crash reporter that generates error noise of its own is a liability.
  const correlationId = newCorrelationId();
  const start = performance.now();
  const respond = (res: NextResponse) => {
    recordRequest(res.status, performance.now() - start);
    res.headers.set("x-correlation-id", correlationId);
    return res;
  };
  try {
    const rl = await checkRateLimitPolicy([
      {
        scope: "ip",
        id: clientIp(req),
        bucket: "client-errors",
        limit: REPORTS_PER_MINUTE,
        windowMs: 60_000,
      },
    ]);
    if (!rl.ok) {
      const res = fail("RATE_LIMITED", "Too many reports", 429);
      res.headers.set("retry-after", String(rl.retryAfterSeconds));
      return respond(res);
    }

    // Reject oversized bodies BEFORE buffering them: req.text() reads the
    // whole body into memory, so the size gate must come first. The reporter
    // always sends Content-Length (a JSON string body); a request without one
    // (chunked) is not our client and is refused unread.
    const declared = Number(req.headers.get("content-length"));
    if (!Number.isFinite(declared) || declared <= 0) {
      return respond(fail("LENGTH_REQUIRED", "Content-Length required", 411));
    }
    if (declared > CLIENT_ERROR_LIMITS.bodyBytes) {
      return respond(fail("PAYLOAD_TOO_LARGE", "Report too large", 413));
    }
    const raw = await req.text();
    // Defense in depth, measured in BYTES (multi-byte characters make
    // raw.length undercount what was actually transferred).
    if (Buffer.byteLength(raw, "utf8") > CLIENT_ERROR_LIMITS.bodyBytes) {
      return respond(fail("PAYLOAD_TOO_LARGE", "Report too large", 413));
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return respond(fail("BAD_JSON", "Body must be JSON", 400));
    }
    const report = sanitizeClientErrorReport(parsed);
    if (!report) {
      return respond(fail("BAD_REPORT", "Not a client error report", 400));
    }

    // One greppable line per report. `untrusted: true` marks every field as
    // client-asserted; receivedAt is the server's clock (the client's
    // occurredAt is inside the report and may be wrong).
    logEvent({
      level: "error",
      msg: "client_error_report",
      correlationId,
      untrusted: true,
      receivedAt: new Date().toISOString(),
      report,
    });
    return respond(ok({ received: true }));
  } catch {
    // Never let telemetry intake itself become an error source.
    return respond(fail("REPORT_FAILED", "Could not record the report", 500));
  }
}
