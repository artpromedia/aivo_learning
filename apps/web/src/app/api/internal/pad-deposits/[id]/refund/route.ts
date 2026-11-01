import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { requestPadDepositRefund } from "@/server/services/marketing/pad-deposit-refunds";
import {
  hidden,
  internalJson,
  requireInternalToken,
  parseOperatorBody,
} from "@/server/services/marketing/pad-deposit-internal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/internal/pad-deposits/:id/refund — platform-operator deposit
 * refund, forwarded by admin-svc after it authorized billing:manage. Body
 * { actorId, actorRole, reason }. Same operation and refund identity as the
 * parent route. Response { outcome, receipt }; status mirrors the outcome
 * (200 refunded, 202 pending/reconciling, 502 provider refused, 409, 404).
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!requireInternalToken(request).ok) return hidden();
  const parsed = await parseOperatorBody(request, { requireReason: true });
  if (!parsed.ok) {
    return NextResponse.json({ outcome: "invalid_request", error: parsed.error }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const { id } = await params;
  const db = await getDb();
  const { outcome, receipt } = await requestPadDepositRefund(db, {
    reservationId: id,
    actor: parsed.body.actor,
    via: "operator",
    ownerEmailNorm: null,
    reason: parsed.body.reason,
  });
  return internalJson(outcome, receipt);
}
