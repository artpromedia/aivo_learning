import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { reconcilePadDepositRefund } from "@/server/services/marketing/pad-deposit-refunds";
import {
  hidden,
  internalJson,
  requireInternalToken,
  parseOperatorBody,
} from "@/server/services/marketing/pad-deposit-internal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/internal/pad-deposits/:id/reconcile — operator-triggered
 * reconciliation of an in-flight refund against provider truth (the same
 * leased step the background reconciler runs). Never sends a refund under a
 * new provider key. Body { actorId, actorRole, reason? }.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!requireInternalToken(request).ok) return hidden();
  const parsed = await parseOperatorBody(request, { requireReason: false });
  if (!parsed.ok) {
    return NextResponse.json({ outcome: "invalid_request", error: parsed.error }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const { id } = await params;
  const db = await getDb();
  const { outcome, receipt } = await reconcilePadDepositRefund(db, id, parsed.body.actor);
  return internalJson(outcome, receipt);
}
