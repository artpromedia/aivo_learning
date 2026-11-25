import { readWorkforceSession } from "@/lib/auth/session";
import { WorkforceConsole } from "@/components/workforce/console";
import { ScopedClientMessages } from "@/i18n/ScopedClientMessages";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { PlatformShell } from "@/components/shell/PlatformShell";
import { requirePlatformView } from "@/lib/auth/console";
import { getPlatformNotifications } from "@/lib/platform-api/server";
import { languageAnnouncements } from "@/i18n/announcements";

/**
 * Server layout for every /platform route. Verifies the session (redirects to
 * /login or /login/mfa as needed via requirePlatform), then renders the chrome
 * with the role-filtered nav. Per-console authorization is enforced in each page
 * via requireConsole(navKey).
 */
export default async function PlatformLayout({ children }: { children: ReactNode }) {
  const workforce = await readWorkforceSession();
  // The workforce console hosts the configuration workspace (task-settings), so its copy ships here.
  if (workforce)
    return (
      <ScopedClientMessages namespaces={["configWork", "operationReceipt"]}>
        <WorkforceConsole />
      </ScopedClientMessages>
    );
  const session = await requirePlatformView();
  // getPlatformNotifications never throws: unavailability comes back as
  // { status: "unavailable" } so the bell renders the distinct unavailable
  // state instead of masquerading as an empty inbox (F5).
  const [notifications, announcements, t] = await Promise.all([
    getPlatformNotifications(),
    languageAnnouncements(),
    getTranslations("shell"),
  ]);

  return (
    <PlatformShell
      session={session}
      title={t("nav.items.overview")}
      notifications={notifications}
      announcements={announcements}
    >
      {children}
    </PlatformShell>
  );
}
