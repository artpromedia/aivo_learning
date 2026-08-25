import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { RequestChangeWizard } from "@/components/family-iep/engage/RequestChangeWizard";

/**
 * `/family/:learnerId/request` — W5 §6.4 "Request a change" (3-step
 * prepare-and-bring wizard). Parent-role-gated like `/family/:learnerId/iep`.
 * No family-scoped request write exists on the canonical plane, so the
 * wizard composes printable/discussable content plus the real governed-agent
 * entry — it never fakes a submit (see RequestChangeWizard's doc comment and
 * backend-dependency-ledger.md).
 */
export default async function FamilyRequestChangePage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "parent") {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title="This area is for parents and guardians"
          body="Sign in as the learner's parent or guardian to prepare a change request."
          actionLabel="Go home"
          actionHref="/"
        />
      </div>
    );
  }
  return <RequestChangeWizard learnerId={learnerId} />;
}
