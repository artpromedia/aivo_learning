import { getCurrentUser } from "@/lib/auth/session";
import { IepReadiness } from "@/components/iep/IepReadiness";

// Readiness → generation surface (ADR 0010 §3). Staff act (re-evaluate, waive,
// retry); parents get the honest read-only checklist.
export default async function IepReadinessPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  const role = user?.role ?? "teacher";
  return <IepReadiness learnerId={learnerId} backHref={`/learners/${learnerId}/iep`} readOnly={role === "parent"} />;
}
