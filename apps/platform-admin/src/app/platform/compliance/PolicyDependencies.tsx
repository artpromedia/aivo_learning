import Link from "next/link";
import type { AdjustmentPolicies, AdjustmentPolicy } from "@/lib/platform-api/d05-dependencies-server";
import type { D05Read } from "@/lib/platform-api/d05-read-state";

export function PolicyApproval({ policy }: { policy: AdjustmentPolicy }) {
  if (policy.status === "draft") return <>Proposed — pending independent approval</>;
  if (policy.status === "retired") return <>Retired</>;
  if (policy.status === "active") {
    const complete = policy.approved_by && policy.proposed_by && policy.approved_by !== policy.proposed_by
      && policy.approved_at && Number.isFinite(Date.parse(policy.approved_at));
    return complete ? <>Approved (proposer ≠ approver enforced server-side) by {policy.approved_by} at {policy.approved_at}</> : <>Active — approval evidence missing</>;
  }
  return <>Unknown policy state: {policy.status}</>;
}
export function PolicyDependencies({ billing, canModels, canStatus, canRights, canSessions }: {
  billing: D05Read<AdjustmentPolicies>; canModels: boolean; canStatus: boolean; canRights: boolean; canSessions: boolean;
}) {
  return <section className="my-6 space-y-4 rounded-xl border p-5">
    <h2>Policy &amp; qualification dependencies</h2>
    <h3>Billing/refund adjustment policy</h3>
    <p>billing-svc · /api/billing/admin/adjustment-policies · read at {billing.readAt}</p>
    {billing.state !== "ok" ? <p>{billing.state === "permission_limited" ? "Permission-limited: PLATFORM_ADMIN only" : "Unavailable — needs a successful billing adjustment-policy evidence read."}</p> : <>
      <p>proposedDefault: {billing.data.proposedDefaultPresent ? "present — proposal, not approval" : "not returned"}</p>
      {billing.data.policies.length ? <ul>{billing.data.policies.map((policy, i) => <li key={policy.version + i}>{policy.version}: <PolicyApproval policy={policy} /></li>)}</ul> : <p>No policy versions returned; no approval inferred.</p>}
    </>}
    <p>Proposal/approval writes exist but are not exposed here.</p>
    <h3>Provider routing policy — Unavailable</h3>
    <p>Needs an approved provider-routing-policy read with version, independent decision and effective scope. /health/llm is configuration observation only; /api/ai/routing/* is internal-auth only, not proxied.</p>
    <h3>Model qualification</h3>
    <p>sourceComplete / realTrainingProven / servingQualified / productionAuthorized are tracked separately in the model operator surfaces; they are not release approval here. Needs candidate-bound release-decision evidence (B00/B09).</p>
    {canModels ? <p><Link href="/platform/model-readiness">Model readiness</Link></p> : null}
    {canStatus ? <p><Link href="/platform/intel/campaigns">Model operator status</Link></p> : null}
    <h3>Media/model rights — blanket decision evidence unavailable</h3>
    <p>Source/curriculum rights are not blanket media/model rights. pending_second_approval remains pending. Needs a media/model rights decision read with asset/model scope, Legal owner, decision, expiry and evidence (Legal + B08/B09).</p>
    {canRights ? <p><Link href="/platform/intel/licenses">Source/curriculum rights</Link></p> : null}
    {canSessions ? <p><Link href="/platform/impersonation/support-view-state">Read-only support-view state</Link></p> : null}
  </section>;
}
