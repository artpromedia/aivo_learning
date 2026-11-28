import { governanceDeletion } from "@/server/services/compliance/governanceDeletion";
import { serviceBaseUrl } from "@/lib/services/registry";
import { purgeUserLinkage } from "@/server/services/analytics/productAnalytics";
import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import {
  createDeletionRequest,
  getDeletionRequest,
  cancelDeletionRequest,
} from "@/server/services/compliance/accountDeletion";
import { NextResponse } from "next/server";
import type { Actor } from "@/server/core/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  reason: z.string().max(500).optional(),
});

/**
 * Self-serve account deletion requests (Apple 5.1.1(v) + Play account-deletion
 * policy). Gated on `learn:participate` — the least capability EVERY signed-in
 * account holder carries — then learner sessions are excluded explicitly:
 * learner profiles belong to the parent account, so the parent initiates
 * deletion. Creating a request deletes NOTHING (see the compliance service);
 * it queues the account for the admin erasure workflow (30-day SLA).
 */
async function authorizeOwner(): Promise<{ actor: Actor } | NextResponse> {
  const auth = await authorize("learn:participate");
  if (auth instanceof NextResponse) return auth;
  if (auth.actor.role === "learner") {
    return fail(
      "FORBIDDEN",
      "Learner profiles are managed by the parent account. Ask your parent or guardian to request deletion from their Settings.",
      403,
    );
  }
  return auth;
}

/** Queue a deletion request for the signed-in account owner (idempotent). */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorizeOwner();
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    if (serviceBaseUrl("governance")) {
      const result = await governanceDeletion("POST", undefined, { reason: parsed.data.reason });
      if (result.ok) await purgeUserLinkage(db, auth.actor.id);
      return result;
    }
    return ok(await createDeletionRequest(db, auth.actor, { reason: parsed.data.reason }));
  });
}

/** The owner's current open request (pending|processing), or null. */
export async function GET() {
  return guard(async () => {
    const auth = await authorizeOwner();
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    if (serviceBaseUrl("governance")) {
      const current = await governanceDeletion("GET");
      if (!current.ok || (await current.clone().json()).data) return current;
    }
    return ok(await getDeletionRequest(db, auth.actor));
  });
}

/** Cancel the owner's own request — only while still pending. */
export async function DELETE() {
  return guard(async () => {
    const auth = await authorizeOwner();
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    if (serviceBaseUrl("governance")) {
      const current = await governanceDeletion("GET");
      if (!current.ok) return current;
      if ((await current.json()).data) return governanceDeletion("DELETE");
    }
    const cancelled = await cancelDeletionRequest(db, auth.actor);
    if (!cancelled) return fail("NOT_FOUND", "No pending deletion request to cancel", 404);
    return ok(cancelled);
  });
}
