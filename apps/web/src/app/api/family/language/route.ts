import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { setFamilyLanguage, setLearnerLanguage } from "@/server/services/family/language";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  // BCP-47 code or a language name ("de", "de-DE", "German", "Deutsch").
  language: z.string().min(1).max(60),
  // When present, set (and lock) just this learner — a per-learner override.
  // Otherwise cascade to every learner in the caller's family.
  learnerId: z.string().min(1).optional(),
  // For a per-learner write: lock against future family cascades (default true).
  lock: z.boolean().optional(),
});

/**
 * Set the language the learner is served in. Family-wide by default (cascades to
 * the caller's guardianship, preserving per-learner overrides); per-learner when a
 * `learnerId` is supplied. The Brain Clone reads this at turn time, so the next
 * tutor turn is delivered in the chosen language.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("brain:read"); // guardians + staff; scope enforced in the service
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    try {
      if (parsed.data.learnerId) {
        return ok(await setLearnerLanguage(db, auth.actor, parsed.data.learnerId, parsed.data.language, parsed.data.lock ?? true));
      }
      return ok(await setFamilyLanguage(db, auth.actor, parsed.data.language));
    } catch (e) {
      const msg = e instanceof Error ? e.message : "error";
      if (msg === "unsupported_language") return fail("VALIDATION", "Unsupported language", 400);
      if (msg === "forbidden") return fail("FORBIDDEN", "Not permitted for this learner", 403);
      throw e;
    }
  });
}
