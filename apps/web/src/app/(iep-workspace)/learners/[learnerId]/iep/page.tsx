import { getCurrentUser } from "@/lib/auth/session";
import { LivingIEP } from "@/components/iep/LivingIEP";
import { LearnerOverviewCanonical } from "@/components/iep-canonical/LearnerOverviewCanonical";
import { isIepCanonicalEnabledForTenant } from "@/server/services/iep/cutover";
import { iepWorkspaceBackHref } from "@/lib/iep/workspaceAccess";

/**
 * `/learners/:learnerId/iep` — this is the ONE route the `iep_canonical_cutover`
 * flag cuts over: a tenant that hasn't flipped the flag keeps seeing the
 * exact legacy Living IEP view (byte-for-byte the pre-existing behavior —
 * the flag defaults OFF), and a tenant that has cut over reads the
 * canonical overview from services/iep-svc instead. Same URL, same "Version
 * is part of the route" contract from 01-information-architecture.md — the
 * migration never asks anyone to bookmark a new page.
 */
function safeReturnHref(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  if (/^\/(parent|family|teacher|therapist|admin)\//.test(raw) && !raw.includes("//")) {
    return raw;
  }
  return fallback;
}

export default async function StaffIepPage({
  params,
  searchParams,
}: {
  params: Promise<{ learnerId: string }>;
  searchParams?: Promise<{ returnTo?: string }>;
}) {
  const { learnerId } = await params;
  const sp = searchParams ? await searchParams : undefined;
  const user = await getCurrentUser();
  const role = user?.role ?? "teacher";

  // Fail open to the legacy view on any resolver hiccup — this route must
  // never go blank because a flag lookup failed (matches the resolver's own
  // "loader failure degrades to env defaults" contract, whose default is OFF).
  const canonical = await isIepCanonicalEnabledForTenant(user?.tenantId).catch(() => false);
  if (canonical && role !== "parent") {
    return <LearnerOverviewCanonical learnerId={learnerId} />;
  }

  const backHref = safeReturnHref(sp?.returnTo, iepWorkspaceBackHref(user?.role, learnerId));

  // currentUserId scopes the signature affordance to the caller's own signer
  // row (signatures are personal legal acts — ADR 0010).
  return <LivingIEP learnerId={learnerId} backHref={backHref} readOnly={role === "parent"} currentUserId={user?.id} />;
}
