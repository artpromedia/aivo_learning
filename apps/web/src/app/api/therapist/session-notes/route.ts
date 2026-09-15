/**
 * Therapist session notes — LEGACY, READ-ONLY (GL-F06).
 *
 * This route wrote to `therapy_session_notes` in the web BFF's OWN, SEPARATE
 * database (see server/db/client.ts: the BFF keeps its own schema and
 * migration journal, deliberately not the platform services' database).
 *
 * That made it the fourth of four disconnected note paths: by construction it
 * could never clear family-svc's notes-due obligation (which reads
 * `therapy_sessions.notes`), and its notes never appeared in the therapist
 * Notes page's history (a collaboration insight) or the mobile client's (a
 * caregiver observation). A therapist could file a note here and still be
 * told the session needed one.
 *
 * The canonical domain now lives in family-svc
 * (`POST/GET /api/family/therapist/session-notes`) and every client goes
 * there via `api.saveSessionNote` / `api.listSessionNotes` — the web Notes
 * page, the web Sessions surface, and both mobile screens.
 *
 * GET is KEPT so notes already written to this database stay readable — those
 * are clinical records and are not discarded. POST is CLOSED with 410 so no
 * new note can diverge again; the response names where to write instead.
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { createSessionNote, listSessionNotes } from "@/server/services/therapy/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/therapist/session-notes?learnerId=…&sessionId=…
 *
 * Reads the notes ALREADY stored in this database. New reads by the clients
 * go to the canonical family-svc history; this remains so pre-cutover records
 * are not lost.
 */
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

/**
 * POST /api/therapist/session-notes — CLOSED (410).
 *
 * Writing here created a note in a database that could not clear the
 * notes-due obligation and was invisible to the other clients. Callers write
 * to the canonical family-svc endpoint instead, via `api.saveSessionNote`.
 */
export async function POST() {
  return guard(async () => {
    // Authorization is still required to learn anything from this endpoint,
    // including that it has moved.
    const auth = await authorize("progress:write");
    if (auth instanceof NextResponse) return auth;
    return fail(
      "SESSION_NOTE_ROUTE_RETIRED",
      "Session notes are written through family-svc " +
        "(POST /api/family/therapist/session-notes). This route wrote to the " +
        "web app's own database, which could not clear a session's notes-due " +
        "obligation and was invisible to the other clients.",
      410,
    );
  });
}
