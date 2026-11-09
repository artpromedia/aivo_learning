import { StaffActivationReadiness } from "@/components/staff-iep/decide/StaffActivationReadiness";

/**
 * W4 §7.4 — Activation readiness (`/staff/iep/:learnerId/activate`): the
 * real activation-gate read (dry-run of `POST /plans/:id/activate`) and the
 * real human-triggered activation through the same canonical route.
 */
export default async function StaffIepActivatePage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  return <StaffActivationReadiness learnerId={learnerId} />;
}
