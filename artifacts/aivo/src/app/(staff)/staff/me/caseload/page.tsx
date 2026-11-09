import { CaseManagerCenter } from "@/components/iep-canonical/CaseManagerCenter";

/**
 * Case-manager command center — design_handoff_iep_agent
 * `01-information-architecture.md` `/staff/me/caseload`.
 *
 * Lives under the `(staff)` route group (so it inherits `RoleAppShell` /
 * `(staff)/layout.tsx`'s outer teacher-therapist-parent gate) but nested
 * inside a literal `staff/` segment — a route group's parens are stripped
 * from the URL, but a plain folder inside one is not, so this resolves to
 * `/staff/me/caseload` while `(staff)/staff/layout.tsx` narrows the gate
 * further to teacher/therapist (parent excluded — see that file).
 *
 * `CaseManagerCenter` is entirely client-fetched against the canonical IEP
 * plane and renders the honest "canonical plane not enabled" state itself
 * when `iep_canonical_cutover` is off for the tenant.
 */
export default function StaffCaseloadPage() {
  return <CaseManagerCenter />;
}
