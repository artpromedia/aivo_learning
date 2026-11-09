/**
 * Institutional discovery / partner-enquiry intake (M05, C12). The two public
 * pages POST here; this BFF validates and forwards to the comms-svc public
 * intake, which commits the visitor receipt (contact_submissions), the
 * canonical sales lead (lead_submissions) and the durable CRM handoff event
 * in one transaction and hands back the visitor-facing reference. Public (no
 * session). The form mints one idempotencyKey per mount and resends it on
 * every retry: an exact replay answers `duplicate: true` with the original
 * reference instead of landing a second lead; the same key with a CHANGED
 * payload is a 409 ENQUIRY_CONFLICT carrying the original reference and the
 * correction path (resubmit with a fresh key). The upstream wait is bounded
 * (ENQUIRY_UPSTREAM_TIMEOUT_MS) so a hung comms-svc is an honest
 * COMMS_UNREACHABLE, never a spinner. Fails closed when COMMS_SVC_URL is unset
 * — a silently dropped lead is the defect this replaces. A reference is a
 * receipt, never a booked meeting.
 *
 * Defences mirror ../contact/route.ts: honeypot `hp` and a per-IP window.
 *
 * UX pack 2026-10-19 (M-2): the success payload states what happened and
 * what happens next — `status: "received"`, `appointment: null` and a typed
 * `nextStep` — so no surface can render a received request as a booked
 * meeting. A failed rate-limit store answers a JSON envelope (the form keeps
 * the draft and offers the email fallback) instead of a bare 500, and an
 * upstream schema rejection that names a visitor-fixable field comes back as
 * VALIDATION with that field.
 */
import { NextResponse } from "next/server";
import { checkRateLimitPolicy } from "@/server/core/ratelimit";
import {
  ENQUIRY_CONFLICT_CORRECTION,
  ENQUIRY_KINDS,
  ENQUIRY_NEXT_STEP,
  ENQUIRY_ROLES,
  ENQUIRY_UPSTREAM_FIELD,
  ENQUIRY_UPSTREAM_TIMEOUT_MS,
  IDEMPOTENCY_KEY_RE,
  type EnquiryKind,
  type EnquiryReceipt,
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

/** The success payload: a received request with its genuine next step — never an appointment. */
function receipt(kind: EnquiryKind, reference: string | null, duplicate: boolean): EnquiryReceipt {
  return { success: true, reference, duplicate, status: "received", appointment: null, nextStep: ENQUIRY_NEXT_STEP[kind] };
}

/**
 * Visitor-fixable fields named by an upstream schema rejection. Fastify's
 * default validation body carries the failing path in `message`
 * ("body/email must match format \"email\"", "body must have required
 * property 'name'"); internal fields (source, idempotencyKey) never map.
 */
function upstreamValidationFields(body: unknown): string[] {
  const message = typeof (body as { message?: unknown } | null)?.message === "string" ? (body as { message: string }).message : "";
  const named = new Set<string>();
  for (const m of message.matchAll(/body\/(\w+)/g)) named.add(m[1]);
  for (const m of message.matchAll(/required property '(\w+)'/g)) named.add(m[1]);
  const fields = new Set<string>();
  for (const upstreamField of named) {
    const formField = ENQUIRY_UPSTREAM_FIELD[upstreamField];
    if (formField) fields.add(formField);
  }
  return [...fields];
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return jsonError("BAD_REQUEST", "Body must be JSON", 400);

  // Honeypot — quietly 200 so bots get no signal, never forward.
  if (typeof body.hp === "string" && body.hp.trim().length > 0) {
    const hpKind = (ENQUIRY_KINDS as readonly string[]).includes(str(body.kind)) ? (str(body.kind) as EnquiryKind) : "discovery";
    return NextResponse.json({ status: "success", data: receipt(hpKind, null, false) });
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

  let rl: Awaited<ReturnType<typeof checkRateLimitPolicy>>;
  try {
    rl = await checkRateLimitPolicy([
      { scope: "ip", id: clientIp(req), bucket: "mkt:enquiry", limit: RATE_LIMIT, windowMs: RATE_WINDOW_MS },
    ]);
  } catch {
    // The abuse window could not be evaluated (e.g. the shared store is
    // down). Fail CLOSED — comms-svc has no limiter of its own — but answer
    // the same unavailable envelope the form already handles: the draft is
    // kept, the email fallback is offered, and a retry is safe (same key).
    return jsonError("COMMS_UNREACHABLE", "The intake is temporarily unavailable", 503, {
      reason: "protection_unavailable",
    });
  }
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
      // Bounded wait: a hung upstream must end in an honest "unavailable"
      // (draft kept, email fallback shown), not a spinner that never resolves.
      signal: AbortSignal.timeout(ENQUIRY_UPSTREAM_TIMEOUT_MS),
    });
  } catch (err) {
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    return jsonError("COMMS_UNREACHABLE", "The intake is temporarily unavailable", 502, {
      reason: timedOut ? "timeout" : "unreachable",
    });
  }
  if (upstream.status === 409) {
    // Same idempotency key, different payload: the visitor edited after an
    // ambiguous failure. Surface the ORIGINAL reference and the correction
    // path; the form mints a fresh key so the retry lands as a new request.
    const conflict = (await upstream.json().catch(() => null)) as { reference?: unknown } | null;
    return jsonError("ENQUIRY_CONFLICT", "This request was already received with different details", 409, {
      reference: typeof conflict?.reference === "string" ? conflict.reference : null,
      correction: ENQUIRY_CONFLICT_CORRECTION,
    });
  }
  if (upstream.status === 429) {
    const retryAfterRaw = Number.parseInt(upstream.headers.get("retry-after") ?? "", 10);
    const retryAfterSeconds = Number.isFinite(retryAfterRaw) && retryAfterRaw > 0 ? retryAfterRaw : 30;
    const res = jsonError("RATE_LIMITED", "Too many requests — please try again shortly", 429, {
      retryAfterSeconds,
    });
    res.headers.set("retry-after", String(retryAfterSeconds));
    return res;
  }
  if (!upstream.ok) {
    if (upstream.status === 400) {
      // A schema rejection naming a field the visitor can fix is a
      // VALIDATION, so the form marks it inline (draft kept) rather than
      // showing an unexplained failure.
      const fields = upstreamValidationFields(await upstream.json().catch(() => null));
      if (fields.length > 0) return jsonError("VALIDATION", "Some fields need attention", 400, { fields });
    }
    return jsonError("ENQUIRY_FAILED", "We couldn't send your request", upstream.status >= 500 ? 502 : 400);
  }
  const json = (await upstream.json().catch(() => null)) as { reference?: unknown; duplicate?: unknown } | null;
  if (!json || typeof json.reference !== "string") {
    // A 2xx without a reference is not a stored lead we can vouch for.
    return jsonError("ENQUIRY_FAILED", "We couldn't send your request", 502);
  }
  return NextResponse.json({
    status: "success",
    data: receipt(kind as EnquiryKind, json.reference, json.duplicate === true),
  });
}
