import { getTranslations } from "next-intl/server";
import { controlPlaneEnabled } from "@/lib/control-plane";
import { ControlPlaneShell } from "@/components/shell/ControlPlaneShell";
import { PlatformShell } from "@/components/shell/PlatformShell";
import { DeniedState } from "@/components/ui/DeniedState";
import { readOptionalPlatformView } from "@/lib/auth/console";
import { resolveDeniedCopy } from "@/lib/auth/denied-copy";
import { getPlatformNotifications } from "@/lib/platform-api/server";
import { languageAnnouncements } from "@/i18n/announcements";

/**
 * Root HTTP 403 boundary (D18 T13 / SD-9). When `PlatformLayout` triggers
 * `forbidden()` before `app/platform/loading.tsx` streams HTTP 200 headers,
 * Next.js renders this boundary with a real HTTP 403 status at the requested
 * URL. If the operator has a valid platform session, wrap the denied state in
 * the platform shell so their role-filtered navigation stays usable.
 */
export default async function RootForbidden() {
  const [copy, session] = await Promise.all([
    resolveDeniedCopy(),
    readOptionalPlatformView(),
  ]);

  const content = (
    <DeniedState
      title={copy.title}
      subtitle={copy.subtitle}
      body={copy.body}
      backLabel={copy.backLabel}
    />
  );

  if (!session) {
    return <main className="mx-auto max-w-3xl px-6 py-12">{content}</main>;
  }

  if (controlPlaneEnabled()) {
    return <ControlPlaneShell session={session}>{content}</ControlPlaneShell>;
  }

  const [notifications, announcements, tShell] = await Promise.all([
    getPlatformNotifications(),
    languageAnnouncements(),
    getTranslations("shell"),
  ]);

  return (
    <PlatformShell
      session={session}
      title={tShell("nav.items.overview")}
      notifications={notifications}
      announcements={announcements}
    >
      {content}
    </PlatformShell>
  );
}
