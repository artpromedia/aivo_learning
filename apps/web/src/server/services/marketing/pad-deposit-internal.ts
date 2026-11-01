/**
 * Internal (service-to-service) entrypoint for platform-operator deposit
 * refunds (B05). admin-svc authorizes the operator (billing:manage) and
 * forwards here over the canonical internal contract (`callInternalService`:
 * x-service-token + x-internal-service + x-aivo-audience). This module
 * verifies the SERVICE identity and runs the same refund operation the parent
 * route uses; it never accepts an amount, currency or payment reference.
 *
 * Unauthenticated, wrong-audience and non-admin-svc callers all get a bare
 * 404 so the route does not advertise itself.
 */
import { NextResponse } from "next/server";
import { resolveServiceIdentity } from "@aivo/security";
import type { PadRefundReceipt } from "@aivo/admin-contracts/pad-deposit";
import type { PadRefundActor } from "./pad-deposit-refunds";

export const PAD_INTERNAL_AUDIENCE = "web-bff";
const ALLOWED_CALLERS = new Set(["admin-svc"]);

export function requireInternalToken(request: Request): { ok: true; serviceName: string } | { ok: false } {
  const headers: Record<string, string> = {};
  request.headers.forEach((v, k) => {
    headers[k.toLowerCase()] = v;
  });
  const resolved = resolveServiceIdentity(headers, { audience: PAD_INTERNAL_AUDIENCE });
  if (resolved.kind !== "service") return { ok: false };
  // The audience header is optional in resolveServiceIdentity; this route requires it.
  if (headers["x-aivo-audience"] !== PAD_INTERNAL_AUDIENCE) return { ok: false };
  if (!ALLOWED_CALLERS.has(resolved.identity.serviceName)) return { ok: false };
  return { ok: true, serviceName: resolved.identity.serviceName };
}

export const hidden = () => new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });

export interface OperatorBody {
  actor: PadRefundActor;
  reason: string;
}

/** Parse the forwarded operator. The reason is mandatory for refunds (3–500 chars). */
export async function parseOperatorBody(
  request: Request,
  opts: { requireReason: boolean },
): Promise<{ ok: true; body: OperatorBody } | { ok: false; error: string }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { ok: false, error: "invalid_body" };
  }
  const o = (raw ?? {}) as Record<string, unknown>;
  const actorId = typeof o.actorId === "string" ? o.actorId.trim() : "";
  const actorRole = typeof o.actorRole === "string" ? o.actorRole.trim() : "";
  const reason = typeof o.reason === "string" ? o.reason.trim() : "";
  if (!actorId || actorId.length > 200 || !actorRole || actorRole.length > 100) return { ok: false, error: "actor_required" };
  if (opts.requireReason && (reason.length < 3 || reason.length > 500)) return { ok: false, error: "reason_required" };
  if (reason.length > 500) return { ok: false, error: "reason_too_long" };
  return { ok: true, body: { actor: { id: `operator:${actorId}`, role: actorRole }, reason } };
}

/** HTTP status for an operation outcome on the internal routes. */
export function internalStatusFor(outcome: string): number {
  switch (outcome) {
    case "refunded":
    case "not_in_flight":
      return 200;
    case "refund_pending":
    case "refund_reconciling":
    case "busy":
      return 202;
    case "refund_failed":
      return 502;
    case "not_found":
      return 404;
    default:
      return 409; // not_refundable, payment_reference_missing
  }
}

export function internalJson(outcome: string, receipt: PadRefundReceipt | null): NextResponse {
  return NextResponse.json(
    { outcome, receipt },
    { status: internalStatusFor(outcome), headers: { "Cache-Control": "no-store" } },
  );
}
