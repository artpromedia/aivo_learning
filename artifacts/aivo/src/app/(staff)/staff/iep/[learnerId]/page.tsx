import { IepCaseWorkspace } from "@/components/staff-iep/case/IepCaseWorkspace";

/**
 * `/staff/iep/:learnerId` — the W4 §5 learner IEP case workspace: the
 * unified five-tab case view (Overview · Plan · Progress & Evidence ·
 * Team & Decisions · History & Notices) plus the agent panel, composed
 * entirely over the canonical IEP plane.
 *
 * Route relationship, recorded: the pre-existing cutover route
 * `/learners/:learnerId/iep` KEEPS WORKING unchanged (it remains the one
 * URL the `iep_canonical_cutover` flag switches between the legacy Living
 * IEP and the canonical overview — W6 never breaks a working route). This
 * route is the W4 information architecture layered over the SAME
 * components and reads; the two coexist, no redirect. The deeper canonical
 * feature routes (`/learners/:learnerId/iep/goals/:goalId`, `/meetings/:id`,
 * `/notices/:id`, `/evidence`, `/agent`, `/recommendations/:id`) stay the
 * shared destinations both entry points link into.
 *
 * Access: `(staff)/staff/layout.tsx` already narrows this segment to
 * teacher/therapist (parents excluded — a caseload-style staff surface).
 * Per-learner authorization is enforced by iep-svc on every read; a 403/404
 * renders the honest permission screen inside the workspace (§7.6), with
 * existence never leaked.
 */
export default async function StaffIepCasePage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  return <IepCaseWorkspace learnerId={learnerId} />;
}
