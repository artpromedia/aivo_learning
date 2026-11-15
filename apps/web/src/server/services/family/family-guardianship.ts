/**
 * Canonical guardianship check against family-svc.
 *
 * The web-BFF's local `learners` table is dev/seed + lazily-mirrored data; in
 * production a parent's learners can exist ONLY in family-svc (the roster
 * route already adapts its canonical list for exactly that reason). Surfaces
 * that authorize with `assertCanReadLearner` alone therefore deny legitimate
 * parents whose learner has no local row. This helper answers the same
 * question from the canonical store: is `learnerId` on this guardian's
 * family-svc roster?
 *
 * Fail-closed: any miss — unconfigured service, no session/token, transport
 * error, learner not on the list — returns false. Never throws.
 */
import { getSession } from "@/lib/auth/session";
import { mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import { isGuardianRosterEntry } from "@/lib/api/wire/family";

export async function verifyFamilyGuardianship(
  actor: { id: string; role: string },
  learnerId: string,
): Promise<boolean> {
  const base = serviceBaseUrl("family");
  if (!base) return false;
  const session = await getSession();
  if (!session) return false;
  const token = session.accessToken ?? (await mintServiceToken(session));
  if (!token) return false;
  const url = buildUpstreamUrl(base, ["api", "family", "activity-feed", actor.id], "");
  try {
    const res = await fetch(url, {
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
        "x-aivo-user": actor.id,
        "x-aivo-active-role": actor.role,
      },
    });
    if (!res.ok) return false;
    const wire = (await res.json()) as { learners?: Array<{ id: string; relationship?: string }> };
    // D10: a co-parent seat on the roster is not guardianship — its authority
    // is its own permission profile — so only owner (or pre-D10) entries count.
    return (wire.learners ?? []).some((l) => l.id === learnerId && isGuardianRosterEntry(l));
  } catch {
    return false;
  }
}
