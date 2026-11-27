import { getCurrentUser } from "@/lib/auth/session";
import { IepIngestionFlow } from "@/components/iep/IepIngestionFlow";

// Where "Back" returns, per the viewer's role (mirrors the IEP lifecycle page).
const BACK: Record<string, string> = {
  teacher: "/teacher/iep",
  therapist: "/therapist/clients",
};

export default async function IepIngestionPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  const role = user?.role ?? "teacher";
  if (role === "parent") return <IepIngestionFlow learnerId={learnerId} finalizeVia="privateFamily" backHref={`/parent/learners/${learnerId}/iep`} />;
  return <IepIngestionFlow learnerId={learnerId} backHref={BACK[role] ?? "/teacher/iep"} />;
}
