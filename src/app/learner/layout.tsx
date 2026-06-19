import { requireRole } from "@/lib/auth/session";
import { LearnerShell } from "@/components/shell/LearnerShell";
import { RoleDenied } from "@/components/shell/RoleDenied";

export default async function LearnerLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole(["learner"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <LearnerShell user={user}>{children}</LearnerShell>;
}
