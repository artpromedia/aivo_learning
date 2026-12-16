import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { SetupPresentation } from "@/components/onboarding/SetupFrame";
import { requireRole } from "@/lib/auth/session";
import { RoleDenied } from "@/components/shell/RoleDenied";

// Onboarding is parent-driven; the kid-facing steps run inside the parent session.
export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole(["parent"]);
  if (!allowed) return <RoleDenied user={user} />;
  if (oneProductAccessEnabled()) return <SetupPresentation>{children}</SetupPresentation>;
  return <>{children}</>;
}
