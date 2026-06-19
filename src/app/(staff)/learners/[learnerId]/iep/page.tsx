import { getCurrentUser } from "@/lib/auth/session";
import { LivingIEP } from "@/components/iep/LivingIEP";

// Where "Back to caseload" returns, per the viewer's role.
const BACK: Record<string, string> = {
  teacher: "/teacher/iep",
  therapist: "/therapist/clients",
  parent: "/parent/learners",
};

export default async function StaffIepPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  const role = user?.role ?? "teacher";
  return <LivingIEP learnerId={learnerId} backHref={BACK[role] ?? "/teacher/iep"} readOnly={role === "parent"} />;
}
