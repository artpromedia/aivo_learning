import { notFound } from "next/navigation";
import { WholeLearnerPolicyAdmin } from "@/components/admin/whole-learner/WholeLearnerPolicyAdmin";
import { WHOLE_LEARNER_POLICY_API_SHIPPED } from "@/lib/api/whole-learner-policy-shipped";

/**
 * `/admin/district/whole-learner-content` — district approval of sensitive
 * health & SEL topics (docs/redesign/whole-learner-district-policy.md §7).
 * Role gating and the enterprise-mode gate come from
 * `app/admin/district/layout.tsx`, like every `/admin/district/*` console.
 * Hidden (404) until identity-svc ships the policy routes.
 */
export default function WholeLearnerContentPage() {
  if (!WHOLE_LEARNER_POLICY_API_SHIPPED) notFound();
  return <WholeLearnerPolicyAdmin />;
}
