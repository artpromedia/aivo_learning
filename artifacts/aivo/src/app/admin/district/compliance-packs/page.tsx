import { CompliancePackAdmin } from "@/components/iep-canonical/CompliancePackAdmin";

/**
 * `/admin/district/compliance-packs` — design_handoff_iep_agent
 * `01-information-architecture.md` "Compliance Packs" district-scope route.
 * Role gating (district admin / compliance officer) and the enterprise-mode
 * deployment gate are enforced by `app/admin/district/layout.tsx`, same as
 * every other `/admin/district/*` console.
 */
export default function CompliancePacksPage() {
  return <CompliancePackAdmin />;
}
