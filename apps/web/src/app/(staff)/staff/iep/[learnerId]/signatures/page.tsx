import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { StaffSignaturesView } from "@/components/staff-iep/decide/StaffSignaturesView";

/**
 * W4 §7.3 — Signatures, staff view (`/staff/iep/:learnerId/signatures`).
 * The signed-in viewer's identity comes from the SERVER session here so the
 * client can mark only their own required line as signable; signing
 * authority is still enforced server-side on the capture call.
 */
export default async function StaffIepSignaturesPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <StaffSignaturesView learnerId={learnerId} viewer={{ id: String(user.id), name: user.name }} />;
}
