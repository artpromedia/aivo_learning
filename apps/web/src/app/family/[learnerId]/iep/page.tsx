import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { oneProductIepEnabled } from "@/lib/one-product/area-flags";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { FamilyIepWorkspace } from "@/components/iep-canonical/FamilyIepWorkspace";
import { isIepCanonicalEnabledForTenant } from "@/server/services/iep/cutover";

export default async function FamilyIepPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "parent") {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title="This area is for parents and guardians"
          body="Sign in as the learner's parent or guardian to view this plan."
          actionLabel="Go home"
          actionHref="/"
        />
      </div>
    );
  }
  if (!(await isIepCanonicalEnabledForTenant(user.tenantId))) redirect(`/parent/learners/${encodeURIComponent(learnerId)}/iep`);
  return <FamilyIepWorkspace key={learnerId} learnerId={learnerId} rebuilt={await oneProductIepEnabled()} />;
}
