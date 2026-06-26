import type { ReactNode } from "react";
import { requirePlatform } from "@/lib/auth/session";
import { PlatformShell } from "@/components/shell/PlatformShell";

/**
 * Every /platform/** route is guarded here: no valid, audience-pinned, MFA'd
 * platform session → redirect to /login (or /login/mfa). This is the app-RBAC
 * link in the security chain, independent of Cloudflare Access at the edge.
 */
export default async function PlatformLayout({ children }: { children: ReactNode }) {
  const { user, actor } = await requirePlatform();
  return (
    <PlatformShell user={user} actor={actor}>
      {children}
    </PlatformShell>
  );
}
