import { getCurrentUser } from "@/lib/auth/session";
import { IepCreateWizard } from "@/components/iep/IepCreateWizard";

// Where "Back" returns, per the viewer's role (mirrors the IEP lifecycle page).
const BACK: Record<string, string> = {
  teacher: "/teacher/iep",
  therapist: "/therapist/clients",
};

export default async function IepCreatePage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  const role = user?.role ?? "teacher";
  return <IepCreateWizard learnerId={learnerId} backHref={BACK[role] ?? "/teacher/iep"} />;
}
