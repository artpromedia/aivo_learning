import { StaffIepChooser } from "@/components/staff-iep/author/StaffIepChooser";

/**
 * W4 §6.1 — Create or import chooser (`/staff/iep/new`). Inherits the
 * teacher/therapist gate from `(staff)/staff/layout.tsx` (parents are
 * excluded one level up). Every entry composes a real existing flow — see
 * `StaffIepChooser`.
 */
export default function StaffIepNewPage() {
  return <StaffIepChooser />;
}
