import { WholeLearnerPolicyAdmin } from "@/components/admin/whole-learner/WholeLearnerPolicyAdmin";

/**
 * `/admin/district/whole-learner-content` — district approval of sensitive
 * health & SEL topics (docs/redesign/whole-learner-district-policy.md §7).
 * Role gating and the enterprise-mode gate come from
 * `app/admin/district/layout.tsx`, like every `/admin/district/*` console.
 */
export default function WholeLearnerContentPage() {
  return <WholeLearnerPolicyAdmin />;
}
