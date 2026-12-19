import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { requireRole } from "@/lib/auth/session";
import { oneProductFamilyEnabled } from "@/lib/one-product/area-flags";
import { ParentWorkspace } from "@/components/family/FamilyWorkspace";
import { FamilyChoiceProvider } from "@/components/parent/FamilyChoice";
import { ParentShell } from "@/components/parent/ParentShell";
import { FocusRolloutProvider } from "@/components/parent/focus/FocusRolloutContext";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { resolveFocusRolloutUiState } from "./focus/focus-rollout-ui";

export default async function ParentLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole(["parent"]);
  if (!allowed) return <RoleDenied user={user} />;
  // The tenant's Focus rollout decides the navigation entry and the billing
  // add-on card on every parent page, not only inside the Focus Center.
  const focusRollout = await resolveFocusRolloutUiState(user.tenantId ?? "family");
  const family = await oneProductFamilyEnabled();
  const Shell = family ? ParentWorkspace : ParentShell;
  return (
    <FocusRolloutProvider value={focusRollout}>
      <Shell user={user} accessV2={accessEntryEnabled()}>
        <FamilyChoiceProvider enabled={family}>{children}</FamilyChoiceProvider>
      </Shell>
    </FocusRolloutProvider>
  );
}
