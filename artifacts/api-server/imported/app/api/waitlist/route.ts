/**
 * AIVO Pad waitlist intake (design_handoff_aivo_pad). Public — the reserve flow
 * POSTs validated sign-ups here; rows persist to the BFF's own store
 * (pad_waitlist_signups, public-content tenant) where they feed the parent
 * billing deposits panel and the platform-admin waitlist page.
 *
 * Defences (same posture as /api/marketing/newsletter):
 *   - honeypot `website` field: non-empty → quiet fake success, nothing stored;
 *   - per-IP rate limit (5 / minute);
 *   - server-side validation + sanitization (zod: trims, caps lengths, enum
 *     checks on relationship/plan/color) — nothing client-supplied is trusted;
 *   - duplicate email (normalized) → 409 {code:'duplicate'} for the amber
 *     "already on the list" banner.
 *
 * No student PII is collected; the comments field is explicitly labeled not to
 * include any. Analytics never see this payload — events are client-side and
 * carry color/plan/relationship only.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimitPolicy } from "@/server/core/ratelimit";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { createPadSignup, updatePadSignupColor, PAD_PRODUCT_ID } from "@/server/services/marketing/pad-waitlist";
import { AIVO_PAD_CONFIG, PAD_RELATIONSHIPS, isPadVariantId } from "@/lib/aivo-pad";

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
  // Rate-limit key. Take the RIGHTMOST x-forwarded-for entry — the hop the
  // trusted edge proxy appended — never the leftmost, which the client
  // controls and could rotate to reset its own bucket.
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return req.headers.get("x-real-ip") || "unknown";
}

const trimmed = (max: number) => z.string().trim().max(max);

const Body = z.object({
  productId: z.literal(PAD_PRODUCT_ID).default(PAD_PRODUCT_ID),
  firstName: trimmed(100).min(1),
  lastName: trimmed(100).min(1),
  email: trimmed(255).regex(EMAIL_RE),
  country: trimmed(20).min(1),
  relationship: z.enum(PAD_RELATIONSHIPS as [string, ...string[]]),
  organization: trimmed(255).default(""),
  preferredColor: trimmed(40).default(""),
  estimatedQuantity: trimmed(20).default(""),
  intendedUse: trimmed(40).default(""),
  comments: trimmed(2000).default(""),
  marketingConsent: z.boolean(),
  marketingSource: trimmed(40).default(""),
  plan: z.enum(["free", "deposit"]).default("free"),
  /** Honeypot — humans never fill this. */
  website: trimmed(255).default(""),
  source: z
    .object({
      pageUrl: trimmed(2000).default(""),
      referrer: trimmed(2000).default(""),
      utmSource: trimmed(100).default(""),
      utmMedium: trimmed(100).default(""),
      utmCampaign: trimmed(100).default(""),
      utmContent: trimmed(100).default(""),
      utmTerm: trimmed(100).default(""),
    })
    .default({}),
  timestamp: trimmed(40).default(""),
  locale: trimmed(20).default("en-US"),
});

export async function POST(req: Request) {
  const parsed = await parseJson(req, Body);
  if (parsed instanceof NextResponse) return parsed;
  // parseJson's ZodSchema<T> generic infers the schema's INPUT type (defaults
  // look optional); zod applied them at runtime, so re-assert the output type.
  const body = parsed.data as z.infer<typeof Body>;

  // Honeypot — return a plausible success so bots get no signal; store nothing.
  if (body.website.length > 0) {
    return NextResponse.json({ status: "success", data: { ok: true, waitlistId: "" } });
  }

  if (!AIVO_PAD_CONFIG.waitlistEnabled) {
    return jsonError("WAITLIST_CLOSED", "The AIVO Pad waitlist is not accepting sign-ups right now", 503);
  }
  if (!body.marketingConsent) {
    return jsonError("CONSENT_REQUIRED", "Consent to receive AIVO Pad updates is required to join", 400);
  }
  if (body.preferredColor && !isPadVariantId(body.preferredColor)) {
    return jsonError("INVALID_COLOR", "Unknown color preference", 400);
  }

  const ip = clientIp(req);
  const rl = await checkRateLimitPolicy([
    { scope: "ip", id: ip, bucket: "mkt:pad-waitlist", limit: RATE_LIMIT, windowMs: RATE_WINDOW_MS },
  ]);
  if (!rl.ok) {
    const res = jsonError("RATE_LIMITED", "Too many requests — please try again shortly", 429);
    res.headers.set("retry-after", String(rl.retryAfterSeconds));
    return res;
  }

  const db = await getDb();
  const result = await createPadSignup(db, {
    firstName: body.firstName,
    lastName: body.lastName,
    email: body.email,
    country: body.country,
    relationship: body.relationship as (typeof PAD_RELATIONSHIPS)[number],
    organization: body.organization,
    preferredColor: body.preferredColor,
    estimatedQuantity: body.estimatedQuantity,
    intendedUse: body.intendedUse,
    comments: body.comments,
    marketingConsent: body.marketingConsent,
    marketingSource: body.marketingSource,
    plan: body.plan,
    source: body.source,
    locale: body.locale,
  });

  if (result.kind === "duplicate") {
    // Deposit intent from an email already on the list is the designed
    // upgrade path (thank-you upsell, "← Edit details" resubmits): hand back
    // the existing sign-up's opaque id so the payment step can proceed, and
    // honor the freshly chosen color. Free-plan re-joins keep the contractual
    // 409 → amber "already on the list" banner.
    if (body.plan === "deposit" && AIVO_PAD_CONFIG.depositEnabled) {
      if (body.preferredColor && body.preferredColor !== result.signup.preferredColor) {
        await updatePadSignupColor(db, result.signup.id, body.preferredColor);
      }
      return NextResponse.json({ status: "success", data: { ok: true, waitlistId: result.signup.id, duplicate: true } });
    }
    return jsonError("duplicate", "This email is already on the AIVO Pad waitlist", 409);
  }
  return NextResponse.json({ status: "success", data: { ok: true, waitlistId: result.signup.id } });
}
