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
  // getPlatformNotifications never throws: unavailability comes back as
  // { status: "unavailable" } so the bell renders the distinct unavailable
  // state instead of masquerading as an empty inbox (F5).
  const notifications = await getPlatformNotifications();

  return (
    <PlatformShell session={session} title="Overview" notifications={notifications}>
      {children}
    </PlatformShell>
  );
}
