import { getCurrentUser } from "@/lib/auth/session";
import { StandardsProgress } from "@/components/progress/StandardsProgress";

export default async function StaffProgressPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  return <StandardsProgress learnerId={learnerId} readOnly={user?.role === "parent"} />;
}
