import { NextResponse } from "next/server";
import { authorize, failTyped, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import {
  listLocalConfirmations,
  parseConfirmations,
  readIdentityConfirmation,
  readIdentityConfirmationList,
  recordLocalConfirmations,
  type ConfirmationRecord,
} from "@/server/services/family/onboarding-confirmations";
import {
  callIdentity,
  identityRejectedResponse,
  identityUnavailableResponse,
  readIdentityRejection,
} from "@/server/services/family/identity-upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UNAVAILABLE = "We could not confirm this yet. Try again.";

/** identity-svc's rule on both stores: only a signed-in parent records or reads these. */
function parentOnly(role: string) {
  return role === "parent"
    ? null
    : failTyped("PARENT_ONLY", "Only a signed-in parent can record onboarding confirmations.", 403, { retryable: false });
}

/**
 * POST /api/parent/onboarding/confirmations — record the welcome screen's
 * confirmations. Body: `{ kind, documentVersion }` or `{ confirmations:
 * [{ kind, documentVersion }, …] }` with kind `terms` | `guardian_attestation`;
 * every kind becomes its OWN record. Forwards each to identity-svc
 * `/api/users/me/onboarding-confirmations` when configured (4xx passes
 * through, never retryable; 5xx or unreachable is the retryable 503), or
 * writes the web's local table in the identity-unconfigured topology.
 * Answer: `{ confirmations: [{ kind, documentVersion, acceptedAt }] }`.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const denied = parentOnly(auth.actor.role);
    if (denied) return denied;
    const parsed = parseConfirmations(await req.json().catch(() => null));
    if (!parsed.ok) {
      return failTyped(parsed.code, parsed.message, 400, { retryable: false, ...(parsed.detail ? { detail: parsed.detail } : {}) });
    }

    const recorded: ConfirmationRecord[] = [];
    for (const item of parsed.items) {
      const call = await callIdentity(auth.actor, "POST", ["api", "users", "me", "onboarding-confirmations"], { body: item });
      if (call.kind === "unconfigured") {
        if (process.env.NODE_ENV === "production") return identityUnavailableResponse(UNAVAILABLE);
        const db = await getDb();
        return ok({ confirmations: await recordLocalConfirmations(db, auth.actor, parsed.items) });
      }
      if (call.kind === "unavailable") return identityUnavailableResponse(UNAVAILABLE);
      if (call.status >= 400) return identityRejectedResponse(readIdentityRejection(call.status, call.json, call.retryAfter));
      const rec = readIdentityConfirmation(call.json, item);
      if (!rec) return identityUnavailableResponse(UNAVAILABLE);
      recorded.push(rec);
    }
    return ok({ confirmations: recorded });
  });
}

/** GET /api/parent/onboarding/confirmations — the signed-in adult's recorded confirmations. */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const denied = parentOnly(auth.actor.role);
    if (denied) return denied;
    const call = await callIdentity(auth.actor, "GET", ["api", "users", "me", "onboarding-confirmations"]);
    if (call.kind === "unconfigured") {
      if (process.env.NODE_ENV === "production") return identityUnavailableResponse(UNAVAILABLE);
      const db = await getDb();
      return ok({ confirmations: await listLocalConfirmations(db, auth.actor) });
    }
    if (call.kind === "unavailable") return identityUnavailableResponse(UNAVAILABLE);
    if (call.status >= 400) return identityRejectedResponse(readIdentityRejection(call.status, call.json, call.retryAfter));
    const list = readIdentityConfirmationList(call.json);
    if (!list) return identityUnavailableResponse(UNAVAILABLE);
    return ok({ confirmations: list });
  });
}
