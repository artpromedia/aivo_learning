import { controlPlaneEnabled } from "@/lib/control-plane";
import { ControlPlaneShell } from "@/components/shell/ControlPlaneShell";
import { readWorkforceSession } from "@/lib/auth/session";
import { WorkforceConsole } from "@/components/workforce/console";
import { ScopedClientMessages } from "@/i18n/ScopedClientMessages";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { forbidden } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PlatformShell } from "@/components/shell/PlatformShell";
import { isConsoleAllowed, requirePlatformView } from "@/lib/auth/console";
import { navKeyForPlatformPath, PLATFORM_PATHNAME_HEADER } from "@/lib/auth/route-nav-key";
import { getPlatformNotifications } from "@/lib/platform-api/server";
import { languageAnnouncements } from "@/i18n/announcements";

/**
 * Server layout for every /platform route. Verifies the session (redirects to
 * /login or /login/mfa as needed via requirePlatform), enforces per-console
 * authorization before `loading.tsx`'s Suspense boundary streams HTTP 200 so
 * direct navigation to a forbidden console returns real HTTP 403 in place
 * (D18 T13 / SD-9), then renders the chrome with the role-filtered nav. Each
 * page also calls `requireConsole(navKey)` as defense-in-depth (and for
 * client-side transitions).
 */
export default async function PlatformLayout({ children }: { children: ReactNode }) {
  const workforce = await readWorkforceSession();
  const enabled = controlPlaneEnabled();
  // The workforce console hosts the configuration workspace (task-settings), so its copy ships here.
  if (workforce)
    return (
      <ScopedClientMessages namespaces={enabled ? ["configWork", "operationReceipt", "controlRecords"] : ["configWork", "operationReceipt"]}>
        <WorkforceConsole controlRecords={enabled} />
      </ScopedClientMessages>
    );
  const session = await requirePlatformView();
  let pathname: string | null = null;
  try {
    pathname = (await headers()).get(PLATFORM_PATHNAME_HEADER);
  } catch {
    // Outside a Next.js request context (e.g. direct layout unit tests); real
    // requests always have middleware-stamped headers and page-level requireConsole().
  }
  const navKey = pathname ? navKeyForPlatformPath(pathname) : null;
  if (navKey && !isConsoleAllowed(session, navKey)) {
    forbidden();
  }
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
