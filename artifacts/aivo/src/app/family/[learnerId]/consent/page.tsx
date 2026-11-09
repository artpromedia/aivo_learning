import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { FamilyConsent } from "@/components/family-iep/decide/FamilyConsent";

/**
 * W5 §6.8 — `/family/:learnerId/consent`: the parent/guardian consent
 * surface over the canonical plane (guardian-readable consent rows; the
 * exact stored consentText; grant/decline through the real ConsentControl
 * machinery). Role gate mirrors `/family/:learnerId/iep`; iep-svc
 * re-enforces the guardian relationship and consent-decision authority
 * server-side on every call.
 */
export default async function FamilyConsentPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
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
  return <FamilyConsent learnerId={learnerId} />;
}
