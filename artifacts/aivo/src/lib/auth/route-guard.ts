import { redirect } from "next/navigation";
import { getCurrentUser } from "./session";
import { roleHome } from "./roles";

/**
 * Auth-route session guard (design contract 03 gate 6, workstream 7).
 *
 * History scrub has two halves: the exchange navigates with router.replace,
 * and every auth STEP page refuses to render for an already-signed-in user —
 * so Back after a successful sign-in can never land on a live verification
 * screen (acceptance #3: "visiting /signin with live session redirects
 * forward"). /signin itself already guards inline; this helper covers every
 * wizard step page (email, phone, their verify steps, password, verify/MFA,
 * sso, recovery, callback). Deliberately NOT applied to /signin/learner (a
 * signed-in parent legitimately hands the device to a learner at the
 * tile+PIN gate) or to /signin/legacy (the rollback door). This guard runs
 * only when a document is actually REQUESTED — the BFCache re-entry vector
 * (Back restoring a cached auth page with no request) is owned by
 * AuthRouteReentryGuard + the /signin no-store headers (middleware).
 *
 * getCurrentUser() verifies the sealed cookie AND — for Clerk-backed
 * sessions — the live Clerk session, so a stale cookie without Clerk backing
 * falls through to the normal sign-in render, never a redirect loop.
 */
export async function redirectForwardIfSignedIn(): Promise<void> {
  const user = await getCurrentUser();
  if (user) redirect(roleHome(user.role));
}
