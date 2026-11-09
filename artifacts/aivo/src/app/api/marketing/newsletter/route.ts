/**
 * Marketing newsletter intake. The public website POSTs visitor email addresses here; this BFF
 * forwards to comms-svc /api/comms/public/newsletter which persists the subscription to the
 * contact_submissions table (type=newsletter). Public (no session). Fails closed in production
 * when COMMS_SVC_URL is unset — silently dropping subscribers would reproduce the original
 * fake-success defect.
 *
 * Defences:
 *   - honeypot `hp` field: bots routinely fill every input; a non-empty hp is treated as bot.
 *   - per-IP rate limit (5 / minute): blunts trivial abuse at the app layer (gateway/WAF still
 *     applies at the edge in front of this).
 */
import { NextResponse } from "next/server";
import { checkRateLimitPolicy } from "@/server/core/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 60_000;

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json(
    { status: "error", error: { code, message, ref: `AIVO-MKT-${status}` } },
    { status },
  );
}

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") || "unknown";
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as
    | { email?: string; source?: string; hp?: string }
    | null;
  if (!body) return jsonError("BAD_REQUEST", "Body must be JSON", 400);

  // Honeypot — humans never fill this. Quietly return 200 so bots get no signal,
  // but never forward to the service.
  if (typeof body.hp === "string" && body.hp.trim().length > 0) {
    return NextResponse.json({ status: "success", data: { success: true } });
  }

  const email = typeof body.email === "string" ? body.email.trim() : "";
  if (!email || !EMAIL_RE.test(email)) return jsonError("INVALID_EMAIL", "A valid email is required", 400);

  const ip = clientIp(req);
  const rl = await checkRateLimitPolicy([
    { scope: "ip", id: ip, bucket: "mkt:newsletter", limit: RATE_LIMIT, windowMs: RATE_WINDOW_MS },
  ]);
  if (!rl.ok) {
    const res = jsonError("RATE_LIMITED", "Too many requests — please try again shortly", 429);
    res.headers.set("retry-after", String(rl.retryAfterSeconds));
    return res;
  }

  const baseUrl = process.env.COMMS_SVC_URL;
  if (!baseUrl) {
    return jsonError("COMMS_UNCONFIGURED", "Newsletter signup is temporarily unavailable", 503);
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl.replace(/\/+$/, "")}/api/comms/public/newsletter`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email,
        source: typeof body.source === "string" && body.source.length <= 100 ? body.source : "footer",
      }),
    });
  } catch {
    return jsonError("COMMS_UNREACHABLE", "Newsletter signup is temporarily unavailable", 502);
  }
  if (!upstream.ok) {
    return jsonError("NEWSLETTER_FAILED", "We couldn't subscribe you", upstream.status >= 500 ? 502 : 400);
  }
  const json = (await upstream.json().catch(() => ({ success: true }))) as { success?: boolean };
  return NextResponse.json({ status: "success", data: { success: json.success ?? true } });
}
