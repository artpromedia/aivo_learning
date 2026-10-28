import { requireRole } from "@/lib/auth/session";
import { LearnerAppShell } from "@/components/learner/LearnerAppShell";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { resolveWorkspaceTheme } from "@/lib/theme/workspace-theme";

// (app) route group: the signed-in learner surface (session-gated shell).
// /learner/pin and /learner/exit live OUTSIDE the group — the PIN gate must
// render for anonymous visitors (ADR 0022 Phase 6 / design contract H2-H3),
// and a route-group is the only way to scope this layout away from them
// without changing any URL.

export default async function LearnerLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole(["learner"]);
  if (!allowed) return <RoleDenied user={user} />;
  return (
    <LearnerAppShell user={user} workspaceTheme={resolveWorkspaceTheme()}>
      {children}
    </LearnerAppShell>
  );
}
