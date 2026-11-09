import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { FamilyConsentDecline } from "@/components/family-iep/decide/FamilyConsentDecline";

/**
 * W5 §6.9 — `/family/:learnerId/consent/decline`: the SAME-WEIGHT decline
 * surface. Declining calls the same decision route granting uses; this page
 * exists so the "what declining does — and doesn't do" facts have a home,
 * not to add friction (the consent page's own decline button is equally
 * one step). `?consent=<id>` preselects a request; nothing auto-declines.
 */
export default async function FamilyConsentDeclinePage({
  params,
  searchParams,
}: {
  params: Promise<{ learnerId: string }>;
  searchParams: Promise<{ consent?: string }>;
}) {
  const { learnerId } = await params;
  const { consent } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "parent") {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title="This area is for parents and guardians"
          body="Sign in as the learner's parent or guardian to see and decide consent requests."
          actionLabel="Go home"
          actionHref="/"
        />
      </div>
    );
  }
  return <FamilyConsentDecline learnerId={learnerId} preselectConsentId={consent ?? null} />;
}
