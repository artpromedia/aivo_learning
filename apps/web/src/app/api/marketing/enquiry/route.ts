/**
 * Institutional discovery / partner-enquiry intake (M05). The two public pages
 * POST here; this BFF validates and forwards to the comms-svc public intake,
 * which persists the lead to contact_submissions and hands back the visitor-
 * facing reference. Public (no session). The form mints one idempotencyKey per
 * mount and resends it on every retry, so a replay answers `duplicate: true`
 * with the original reference instead of landing a second lead. Fails closed
 * when COMMS_SVC_URL is unset — a silently dropped lead is the defect this
 * replaces. A reference is a receipt, never a booked meeting.
 *
 * Defences mirror ../contact/route.ts: honeypot `hp` and a per-IP window.
 */
import { NextResponse } from "next/server";
import { checkRateLimitPolicy } from "@/server/core/ratelimit";
import {
  ENQUIRY_KINDS,
  ENQUIRY_ROLES,
  IDEMPOTENCY_KEY_RE,
  type EnquiryKind,
  type EnquiryRole,
} from "@/components/marketing/intake/enquiry-contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 60_000;
const MESSAGE_MAX = 5000;

/** Which comms-svc intake each kind lands in, and the source stamped on the row. */
const UPSTREAM: Record<EnquiryKind, { path: string; source: string }> = {
  discovery: { path: "/api/comms/public/demo-request", source: "discovery_page" },
  partner: { path: "/api/comms/public/partner-enquiry", source: "partner_enquiry_page" },
};

function jsonError(code: string, message: string, status: number, details?: Record<string, unknown>) {
  return NextResponse.json(
    { status: "error", error: { code, message, ref: `AIVO-MKT-${status}`, ...(details ? { details } : {}) } },
    { status },
  );
}

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") || "unknown";
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return jsonError("BAD_REQUEST", "Body must be JSON", 400);

  // Honeypot — quietly 200 so bots get no signal, never forward.
  if (typeof body.hp === "string" && body.hp.trim().length > 0) {
    return NextResponse.json({ status: "success", data: { success: true, reference: null, duplicate: false } });
  }

  const kind = str(body.kind);
  const name = str(body.name);
  const email = str(body.email);
  const organization = str(body.organization);
  const role = str(body.role);
  const message = str(body.message);
  const idempotencyKey = str(body.idempotencyKey);

  const fields: string[] = [];
  if (!(ENQUIRY_KINDS as readonly string[]).includes(kind)) fields.push("kind");
  if (!name || name.length > 255) fields.push("name");
  if (!email || email.length > 255 || !EMAIL_RE.test(email)) fields.push("email");
  if (!organization || organization.length > 255) fields.push("organization");
  if (!(ENQUIRY_ROLES as readonly string[]).includes(role)) fields.push("role");
  if (message.length > MESSAGE_MAX) fields.push("message");
  if (!IDEMPOTENCY_KEY_RE.test(idempotencyKey)) fields.push("idempotencyKey");
  if (fields.length > 0) return jsonError("VALIDATION", "Some fields need attention", 400, { fields });

  const rl = await checkRateLimitPolicy([
    { scope: "ip", id: clientIp(req), bucket: "mkt:enquiry", limit: RATE_LIMIT, windowMs: RATE_WINDOW_MS },
  ]);
  if (!rl.ok) {
    const res = jsonError("RATE_LIMITED", "Too many requests — please try again shortly", 429, {
      retryAfterSeconds: rl.retryAfterSeconds,
    });
    res.headers.set("retry-after", String(rl.retryAfterSeconds));
    return res;
  }

  const baseUrl = process.env.COMMS_SVC_URL;
  if (!baseUrl) {
    // Fail closed: the lead would otherwise enter the void behind a fake "received".
    return jsonError("COMMS_UNCONFIGURED", "The intake is temporarily unavailable", 503);
  }

  const upstreamFor = UPSTREAM[kind as EnquiryKind];
  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl.replace(/\/+$/, "")}${upstreamFor.path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name,
        email,
        company: organization,
        role: role as EnquiryRole,
        message: message || undefined,
        source: upstreamFor.source,
        idempotencyKey,
      }),
    });
  } catch {
    return jsonError("COMMS_UNREACHABLE", "The intake is temporarily unavailable", 502);
  }
  if (!upstream.ok) {
    return jsonError("ENQUIRY_FAILED", "We couldn't send your request", upstream.status >= 500 ? 502 : 400);
  }
  const json = (await upstream.json().catch(() => null)) as { reference?: unknown; duplicate?: unknown } | null;
  if (!json || typeof json.reference !== "string") {
    // A 2xx without a reference is not a stored lead we can vouch for.
    return jsonError("ENQUIRY_FAILED", "We couldn't send your request", 502);
  }
  return NextResponse.json({
    status: "success",
    data: { success: true, reference: json.reference, duplicate: json.duplicate === true },
  });
}
