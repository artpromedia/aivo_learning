import type { ReactNode } from "react";
import { PlatformShell } from "@/components/shell/PlatformShell";
import { requirePlatformView } from "@/lib/auth/console";
import { getPlatformNotifications } from "@/lib/platform-api/server";

/**
 * Server layout for every /platform route. Verifies the session (redirects to
 * /login or /login/mfa as needed via requirePlatform), then renders the chrome
 * with the role-filtered nav. Per-console authorization is enforced in each page
 * via requireConsole(navKey).
 */
export default async function PlatformLayout({ children }: { children: ReactNode }) {
  const session = await requirePlatformView();
  const notifications = await getPlatformNotifications().catch(() => []);

  return (
    <PlatformShell session={session} title="Overview" notifications={notifications}>
      {children}
    </PlatformShell>
  );
}
