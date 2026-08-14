import { getCurrentUser } from "@/lib/auth/session";
import { LivingIEP } from "@/components/iep/LivingIEP";
import { LearnerOverviewCanonical } from "@/components/iep-canonical/LearnerOverviewCanonical";
import { isIepCanonicalEnabledForTenant } from "@/server/services/iep/cutover";

// Where "Back to caseload" returns, per the viewer's role.
const BACK: Record<string, string> = {
  teacher: "/teacher/iep",
  therapist: "/therapist/clients",
  parent: "/parent/learners",
};

/**
 * `/learners/:learnerId/iep` — this is the ONE route the `iep_canonical_cutover`
 * flag cuts over: a tenant that hasn't flipped the flag keeps seeing the
 * exact legacy Living IEP view (byte-for-byte the pre-existing behavior —
 * the flag defaults OFF), and a tenant that has cut over reads the
 * canonical overview from services/iep-svc instead. Same URL, same "Version
 * is part of the route" contract from 01-information-architecture.md — the
 * migration never asks anyone to bookmark a new page.
 */
export default async function StaffIepPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  const role = user?.role ?? "teacher";

  // Fail open to the legacy view on any resolver hiccup — this route must
  // never go blank because a flag lookup failed (matches the resolver's own
  // "loader failure degrades to env defaults" contract, whose default is OFF).
  const canonical = await isIepCanonicalEnabledForTenant(user?.tenantId).catch(() => false);
  if (canonical && role !== "parent") {
    return <LearnerOverviewCanonical learnerId={learnerId} />;
  }

  // currentUserId scopes the signature affordance to the caller's own signer
  // row (signatures are personal legal acts — ADR 0010).
  return <LivingIEP learnerId={learnerId} backHref={BACK[role] ?? "/teacher/iep"} readOnly={role === "parent"} currentUserId={user?.id} />;
}
