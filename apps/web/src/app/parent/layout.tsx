import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { requireRole } from "@/lib/auth/session";
import { ParentShell } from "@/components/parent/ParentShell";
import { RoleDenied } from "@/components/shell/RoleDenied";

export default async function ParentLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole(["parent"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <ParentShell user={user} accessV2={accessEntryEnabled()}>{children}</ParentShell>;
}
