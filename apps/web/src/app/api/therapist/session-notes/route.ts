/**
 * Therapist session notes (F-37b). Real persistence behind the Sessions surface:
 * POST writes a note for one of the therapist's assigned learners; GET lists them.
 *
 * Deny-by-default: `authorize` gates on progress:read/write, and the service layer
 * additionally enforces learner relationship scope (a therapist may only touch
 * notes for learners on their caseload).
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { createSessionNote, listSessionNotes } from "@/server/services/therapy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/therapist/session-notes?learnerId=…&sessionId=… — the learner's notes. */
export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;

    const url = new URL(req.url);
    const learnerId = (url.searchParams.get("learnerId") ?? "").trim();
    const sessionId = url.searchParams.get("sessionId")?.trim() || undefined;
    if (!learnerId) return fail("INVALID_LEARNER", "A learnerId is required", 400);

    const db = await getDb();
    const notes = await listSessionNotes(db, auth.actor, learnerId, { sessionId });
    if (notes === null) return fail("FORBIDDEN", "You don’t have access to this learner", 403);
    return ok(notes);
  });
}

/** POST /api/therapist/session-notes — persist a note for an assigned learner. */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("progress:write");
    if (auth instanceof NextResponse) return auth;

    const body = (await req.json().catch(() => null)) as
      | { learnerId?: string; sessionId?: string; body?: string; kind?: string }
      | null;
    const learnerId = String(body?.learnerId ?? "").trim();
    const sessionId = String(body?.sessionId ?? "").trim();
    const text = String(body?.body ?? "").trim();
    if (!learnerId) return fail("INVALID_LEARNER", "A learnerId is required", 400);
    if (!sessionId) return fail("INVALID_SESSION", "A sessionId is required", 400);
    if (!text) return fail("EMPTY_NOTE", "The note cannot be empty", 400);

    const db = await getDb();
    const note = await createSessionNote(db, auth.actor, {
      learnerId,
      sessionId,
      body: text,
      kind: body?.kind === "prep" ? "prep" : "note",
    });
    if (note === null) return fail("FORBIDDEN", "You don’t have access to this learner", 403);
    return ok(note);
  });
}
