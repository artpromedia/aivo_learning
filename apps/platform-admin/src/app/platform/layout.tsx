import { controlPlaneEnabled } from "@/lib/control-plane";
import { ControlPlaneShell } from "@/components/shell/ControlPlaneShell";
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
  const enabled = controlPlaneEnabled();
  // The workforce console hosts the configuration workspace (task-settings), so its copy ships here.
  if (workforce) {
    const access = enabled && ["SUPPORT","CUSTOMER_CARE"].includes(workforce.role)
      ? await (await import("@/lib/auth/case-access")).caseAccess(workforce) : undefined;
    const flagInventory = enabled && ["PLATFORM_ADMIN","ENGINEERING","DEVOPS"].includes(workforce.role)
      ? await (await import("@/components/workforce/FlagInventory")).flagInventoryPanel(workforce) : undefined;
    return (
      <ScopedClientMessages namespaces={enabled ? ["configWork", "operationReceipt", "controlRecords", ...(access?.learner ? ["assignedLearner"] : []), ...(access?.status ? ["ownView"] : [])] : ["configWork", "operationReceipt"]}>
        <WorkforceConsole controlRecords={enabled} caseAccess={access} flagInventory={flagInventory} />
      </ScopedClientMessages>
    );
  }
  const session = await requirePlatformView();
  // The new shell waits for the scoped feed. Never fetch unfiltered events
  // or mount the legacy polling client when the control plane is enabled.
  if (enabled) {
    return <ControlPlaneShell session={session}>{children}</ControlPlaneShell>;
  }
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
