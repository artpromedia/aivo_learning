import { StaffVersionCompare } from "@/components/staff-iep/decide/StaffVersionCompare";

/**
 * W4 §7.5 — Version comparison (`/staff/iep/:learnerId/versions/compare`)
 * over the real canonical version reads; the field-level diff is computed
 * from the two real payloads, never fabricated.
 */
export default async function StaffIepVersionComparePage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  return <StaffVersionCompare learnerId={learnerId} />;
}
