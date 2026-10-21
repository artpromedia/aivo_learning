import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { EvidenceMap } from "@/components/iep-canonical/EvidenceMap";

/**
 * `/learners/:learnerId/iep/evidence` — the Evidence Map (design_handoff_iep_agent
 * `01-information-architecture.md` Learner IEP scope). Same `(staff)` route
 * group and flag gating as the sibling canonical IEP routes
 * (`/learners/:learnerId/iep`, `/learners/:learnerId/iep/agent`, …) — the
 * proxy itself renders the honest "canonical plane not enabled" state when
 * `iep_canonical_cutover` is off, so no separate flag check is needed here.
 *
 * Evidence correction/exclusion/assignment is a staff+provider capability
 * (02-roles-and-permissions.md capability matrix — "Add / correct evidence"
 * has no `parent` column entry beyond family input); `getIepEvidenceReadiness`
 * itself is `requireStaffOnLearner`-gated, so a parent session would 403 on
 * every read. Denying here renders that honestly instead of a confusing
 * generic error screen.
 */
export default async function EvidenceMapPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (user?.role === "parent") {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title="Evidence map is for the IEP team"
          body="This screen shows observation and measurement-plan detail your team uses to build the IEP. Ask your case manager if you have a question about a specific goal."
          actionLabel="Back to your IEP"
          actionHref={`/parent/learners/${encodeURIComponent(learnerId)}/iep`}
        />
      </div>
    );
  }
  return <EvidenceMap learnerId={learnerId} />;
}
