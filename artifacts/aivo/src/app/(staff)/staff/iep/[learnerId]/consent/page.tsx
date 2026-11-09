import { StaffConsentView } from "@/components/staff-iep/decide/StaffConsentView";

/**
 * W4 §7.2 — Consent, staff view (`/staff/iep/:learnerId/consent`): real
 * consent reads plus the staff request action. Staff can never decide —
 * see `StaffConsentView`.
 */
export default async function StaffIepConsentPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  return <StaffConsentView learnerId={learnerId} />;
}
