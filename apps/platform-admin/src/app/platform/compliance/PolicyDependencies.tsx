import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { AdjustmentPolicies, AdjustmentPolicy } from "@/lib/platform-api/d05-dependencies-server";
import type { D05Read } from "@/lib/platform-api/d05-read-state";

export function PolicyApproval({ policy }: { policy: AdjustmentPolicy }) {
  const t = useTranslations("platformB.complianceWork.dependencies");
  const common = useTranslations("platformB.common");
  if (policy.status === "draft") return t("policyStatus.draft");
  if (policy.status === "retired") return t("policyStatus.retired");
  if (policy.status === "active") {
    const complete = policy.approved_by && policy.proposed_by && policy.approved_by !== policy.proposed_by
      && policy.approved_at && Number.isFinite(Date.parse(policy.approved_at));
    return complete
      ? t("policyStatus.approved", { proposer: policy.approved_by, approvedAt: policy.approved_at })
      : t("policyStatus.activeMissing");
  }
  return t("policyStatus.unknown", { status: common("unknown") });
}

export async function PolicyDependencies({ billing, canModels, canStatus, canRights, canSessions }: {
  billing: D05Read<AdjustmentPolicies>; canModels: boolean; canStatus: boolean; canRights: boolean; canSessions: boolean;
}) {
  const t = await getTranslations("platformB.complianceWork.dependencies");
  const billingReadState: Record<string, string> = {
    permission_limited: t("billingPermissionLimited"),
    unavailable: t("billingUnavailable"),
  };
  const billingOk = billing.state === "ok";
  return <section className="my-6 space-y-4 rounded-xl border border-plane-200 bg-white p-5">
    <h2>{t("title")}</h2>
    <h3>{t("billingHeading")}</h3>
    <p>{t("billingSource", { readAt: billing.readAt })}</p>
    {!billingOk ? <p>{billingReadState[billing.state] ?? t("unknown")}</p> : <>
      <p>{t("proposedDefault", { state: billing.data.proposedDefaultPresent ? t("proposalOnly") : t("notReturned") })}</p>
      {billing.data.policies.length ? <ul>{billing.data.policies.map((policy, i) => <li key={policy.version + i}>{t("version", { version: policy.version })}: <PolicyApproval policy={policy} /></li>)}</ul> : <p>{t("noPolicyVersions")}</p>}
    </>}
    <p>{t("proposalWrites")}</p>
    <h3>{t("providerHeading")}</h3>
    <p>{t("providerBody")}</p>
    <h3>{t("modelHeading")}</h3>
    <p>{t("modelBody")}</p>
    {canModels ? <p><Link href="/platform/model-readiness">{t("modelReadinessLink")}</Link></p> : null}
    {canStatus ? <p><Link href="/platform/intel/campaigns">{t("modelStatusLink")}</Link></p> : null}
    <h3>{t("rightsHeading")}</h3>
    <p>{t("rightsBody")}</p>
    {canRights ? <p><Link href="/platform/intel/licenses">{t("rightsLink")}</Link></p> : null}
    {canSessions ? <p><Link href="/platform/impersonation/support-view-state">{t("supportViewLink")}</Link></p> : null}
  </section>;
}
