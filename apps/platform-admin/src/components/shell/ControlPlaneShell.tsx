import type { ReactNode } from "react";
import { navigationCounts } from "@/lib/platform-api/workspace-badges";
import { getLocale, getTranslations } from "next-intl/server";
import { controlPlaneNavigation } from "@/components/nav/control-plane-nav";
import { AdminLanguagePicker } from "@/components/language/AdminLanguagePicker";
import { SectionStateProvider } from "@/components/ui/SectionState";
import type { PlatformSessionView } from "@/lib/auth/console";
import { roleLabel } from "@/lib/rbac/role-labels";
import { resolvePlatformEnv } from "@/lib/serve-mode/platform-env";
import { languageAnnouncements } from "@/i18n/announcements";
import { PlaneFrame } from "./PlaneFrame";
import { ActiveSupportBand } from "./ActiveSupportBand";

export async function ControlPlaneShell({ session, children }: { session: PlatformSessionView; children: ReactNode }) {
  const [t, roleCopy, announcements, locale] = await Promise.all([
    getTranslations(), getTranslations("settings"), languageAnnouncements(), getLocale(),
  ]);
  const navigation = controlPlaneNavigation(session.role, session.permissions, t);
  const env = resolvePlatformEnv(process.env);
  return (
    <PlaneFrame
      navigation={navigation}
      counts={await navigationCounts(session, locale, t)}
      env={env}
      region={process.env.PLATFORM_REGION_LABEL}
      stepUpUntil={session.stepUpUntil}
      observedAt={Date.now()}
      operator={{
        name: session.name,
        email: session.email,
        initials: session.name.trim().split(/\s+/u).map((w) => Array.from(w)[0]).slice(0, 2).join("").toUpperCase(),
        role: roleLabel(roleCopy, session.wireRole),
      }}
      language={<AdminLanguagePicker announcements={announcements} variant="light" compact align="end" testIdPrefix="pa-lang-topbar" />}
      sessionBand={<ActiveSupportBand session={session} />}
    >
      <SectionStateProvider>{children}</SectionStateProvider>
    </PlaneFrame>
  );
}
