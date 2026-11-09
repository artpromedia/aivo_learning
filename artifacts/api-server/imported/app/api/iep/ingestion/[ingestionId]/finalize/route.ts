import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { persistDraftFromAccepted } from "@/server/services/iep/ingestion";
import { getSession } from "@/lib/auth/session";
import { serviceBaseUrl } from "@/lib/services/registry";
import { mintServiceToken } from "@/lib/services/auth";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/iep/ingestion/:id/finalize — promote the reviewed, accepted items
 * into a DRAFT IEP (never active).
 *
 * WS7 split (design choice, documented): the review rows live on
 * assessment-svc next to the stored source document, but the draft
 * iep_profiles tables are WEB-LOCAL — so finalize stays a web route. It
 * (1) asks assessment-svc to finalize the ingestion (auth'd server-to-server
 * with a minted service token; assessment validates access, marks the review
 * done, returns the accepted payload — idempotently), then (2) persists the
 * draft into the web-local tables exactly as the legacy engine did, and
 * (3) reports the resulting draftProfileId back to assessment-svc as an
 * informational pointer. A repeat call returns the already-recorded draft
 * (idempotent). If step (3) fails the draft still exists — the pointer
 * write-back is best-effort metadata, not the success gate.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ ingestionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const { ingestionId } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(ingestionId)) return fail("NOT_FOUND", "Ingestion not found", 404);

    const base = serviceBaseUrl("assessment");
    if (!base) return fail("SERVICE_UNCONFIGURED", "Assessment service is not configured", 503);
    const session = await getSession();
    const token = session ? ((session.accessToken as string | undefined) ?? (await mintServiceToken(session))) : null;
    if (!token) return fail("UNAUTHENTICATED", "Sign in required", 401);

    const finalize = async (draftProfileId?: string) => {
      const res = await fetch(`${base}/api/iep/ingestions/${encodeURIComponent(ingestionId)}/finalize`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify(draftProfileId ? { draftProfileId } : {}),
        signal: AbortSignal.timeout(15_000),
      });
      const body = (await res.json().catch(() => null)) as
        | {
            learnerId?: string;
            alreadyFinalized?: boolean;
            draftProfileId?: string;
            acceptedItems?: Array<{ kind: string; text: string }>;
            code?: string;
            error?: string;
          }
        | null;
      return { status: res.status, body };
    };

    const first = await finalize();
    if (first.status === 404) return fail("NOT_FOUND", "Ingestion not found", 404);
    if (first.status === 400 && first.body?.code === "no_accepted_items") {
      return fail("NO_ACCEPTED_ITEMS", "Accept at least one item before creating the draft", 400);
    }
    if (first.status < 200 || first.status >= 300 || !first.body?.learnerId) {
      return fail("SVC_ERROR", first.body?.error ?? "Could not finalize the review", 502);
    }

    // Idempotent repeat: the draft was already persisted and recorded.
    if (first.body.draftProfileId) {
      return ok({ profileId: first.body.draftProfileId, learnerId: first.body.learnerId, importedCount: 0 });
    }

    const db = await getDb();
    let result;
    try {
      result = await persistDraftFromAccepted(db, auth.actor, {
        ingestionId,
        learnerId: first.body.learnerId,
        acceptedItems: first.body.acceptedItems ?? [],
      });
    } catch (err) {
      if (err instanceof Error && err.message === "no_accepted_items") {
        return fail("NO_ACCEPTED_ITEMS", "Accept at least one item before creating the draft", 400);
      }
      throw err;
    }
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);

    // Best-effort pointer write-back (idempotency anchor for repeat calls).
    await finalize(result.profileId).catch(() => {});

    return ok(result);
  });
}
