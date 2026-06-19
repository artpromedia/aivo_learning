import { requireRole } from "@/lib/auth/session";
import { LearnerAppShell } from "@/components/learner/LearnerAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";

export default async function LearnerLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole(["learner"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <LearnerAppShell user={user}>{children}</LearnerAppShell>;
}
