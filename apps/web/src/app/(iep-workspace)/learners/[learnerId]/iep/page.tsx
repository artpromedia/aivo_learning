import { getLocale } from "next-intl/server";
import { oneProductIepEnabled } from "@/lib/one-product/area-flags";
import { iepPresentation } from "@/app/(iep-workspace)/presentation";
import { redirect } from "next/navigation";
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
  searchParams?: Promise<{ returnTo?: string; tab?: string }>;
}) {
  const { learnerId } = await params;
  const sp = searchParams ? await searchParams : undefined;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { role } = user;
  if (await isIepCanonicalEnabledForTenant(user.tenantId)) {
    if (role === "parent") redirect(`/family/${encodeURIComponent(learnerId)}/iep`);
    // Pick the staff view only after the existing cutover and family redirect.
    if (await oneProductIepEnabled()) {
      return <LearnerOverviewCanonical learnerId={learnerId} presentation={iepPresentation(await getLocale(), sp?.tab)} />;
    }
    return <LearnerOverviewCanonical learnerId={learnerId} />;
  }

  const backHref = safeReturnHref(sp?.returnTo, iepWorkspaceBackHref(user?.role, learnerId));

  // currentUserId scopes the signature affordance to the caller's own signer
  // row (signatures are personal legal acts — ADR 0010).
  return <LivingIEP learnerId={learnerId} backHref={backHref} readOnly={role === "parent"} currentUserId={user?.id} />;
}
