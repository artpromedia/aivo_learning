import { CaseManagerHome } from "@/components/staff-iep/CaseManagerHome";

/**
 * `/staff/caseload` — W4 §4.1 case-manager role home
 * (docs/design-implementation/specs/w4-spec.md, route table §3.1).
 *
 * Gating: inherits the `(staff)` group gate (teacher/therapist/parent →
 * RoleAppShell) narrowed by `(staff)/staff/layout.tsx` to teacher +
 * therapist — the same case-manager admission rule as the existing
 * `/staff/me/caseload` command center. A wrong-role visit renders the
 * honest `RoleDenied` permission screen from those layouts, never a blank.
 *
 * Data: `CaseManagerHome` composes the SAME canonical reads as
 * `CaseManagerCenter` (`getStaffCaseload` + `getStaffCaseloadActions`)
 * under the W4 home layout grammar, and cross-links `/staff/me/caseload`
 * for the per-learner evidence fan-out. The existing route keeps working
 * unchanged.
 */
export default function StaffCaseloadHomePage() {
  return <CaseManagerHome />;
}
