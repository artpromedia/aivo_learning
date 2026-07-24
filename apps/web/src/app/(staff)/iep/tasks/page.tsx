import { getCurrentUser } from "@/lib/auth/session";
import { IepTaskCenter } from "@/components/iep/IepTaskCenter";

// The caller's own deep-linked IEP task inbox (ADR 0010 §6).
export default async function IepTasksPage() {
  const user = await getCurrentUser();
  const role = user?.role ?? "teacher";
  return <IepTaskCenter staffRoster={role !== "parent"} />;
}
