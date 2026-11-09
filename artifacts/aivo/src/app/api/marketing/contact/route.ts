/**
 * Marketing contact-form intake. The public website POSTs visitor enquiries here; this BFF
 * forwards to comms-svc /api/comms/public/contact which persists the lead to the
 * contact_submissions table. Public (no session). Fails closed in production when
 * COMMS_SVC_URL is unset — silently dropping leads would leave the business blind.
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
    | { name?: string; email?: string; message?: string; source?: string; hp?: string }
    | null;
  if (!body) return jsonError("BAD_REQUEST", "Body must be JSON", 400);

  // Honeypot — humans never fill this. Quietly return 200 so bots get no signal,
  // but never forward to the service.
  if (typeof body.hp === "string" && body.hp.trim().length > 0) {
    return NextResponse.json({ status: "success", data: { success: true } });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!email || !EMAIL_RE.test(email)) return jsonError("INVALID_EMAIL", "A valid email is required", 400);
  if (!message) return jsonError("MISSING_MESSAGE", "A message is required", 400);
  if (message.length > 5000) return jsonError("MESSAGE_TOO_LONG", "Message exceeds 5000 characters", 400);
  if (name.length > 255) return jsonError("NAME_TOO_LONG", "Name exceeds 255 characters", 400);

  const ip = clientIp(req);
  const rl = await checkRateLimitPolicy([
    { scope: "ip", id: ip, bucket: "mkt:contact", limit: RATE_LIMIT, windowMs: RATE_WINDOW_MS },
  ]);
  if (!rl.ok) {
    const res = jsonError("RATE_LIMITED", "Too many requests — please try again shortly", 429);
    res.headers.set("retry-after", String(rl.retryAfterSeconds));
    return res;
  }

  const baseUrl = process.env.COMMS_SVC_URL;
  if (!baseUrl) {
    // Fail-closed: silently accepting the form when the lead pipeline isn't wired would
    // reproduce the original defect (lead enters the void). 503 surfaces the gap.
    return jsonError("COMMS_UNCONFIGURED", "Contact form is temporarily unavailable", 503);
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl.replace(/\/+$/, "")}/api/comms/public/contact`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: name || undefined,
        email,
        message,
        source: typeof body.source === "string" && body.source.length <= 100 ? body.source : "website",
      }),
    });
  } catch {
    return jsonError("COMMS_UNREACHABLE", "Contact form is temporarily unavailable", 502);
  }
  if (!upstream.ok) {
    return jsonError("CONTACT_FAILED", "We couldn't send your message", upstream.status >= 500 ? 502 : 400);
  }
  const json = (await upstream.json().catch(() => ({ success: true }))) as { success?: boolean };
  return NextResponse.json({ status: "success", data: { success: json.success ?? true } });
}
