import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { FamilySignatureDone } from "@/components/family-iep/decide/FamilySignatureDone";

/**
 * W5 §6.11 — `/family/:learnerId/signature/done`: renders the REAL recorded
 * signature facts from the capture call's own server response (who / when /
 * what it bound to), handed off per-tab by the signature screen. When no
 * response was handed off (deep link, new tab), it says so honestly —
 * family accounts cannot re-read the signature record from the server yet.
 */
export default async function FamilySignatureDonePage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "parent") {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title="This area is for parents and guardians"
          body="Sign in as the learner's parent or guardian to see your signature confirmation."
          actionLabel="Go home"
          actionHref="/"
        />
      </div>
    );
  }
  return <FamilySignatureDone learnerId={learnerId} />;
}
