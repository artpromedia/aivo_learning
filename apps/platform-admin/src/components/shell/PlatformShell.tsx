import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { PlatformNavDrawer } from "./PlatformNavDrawer";
import { PlatformTopbar } from "./PlatformTopbar";
import { ContextNav } from "./WorkflowNav";
import { PlatformSidebar } from "./PlatformSidebar";
import { SectionStateProvider } from "@/components/ui/SectionState";
import { resolvePlatformEnv } from "@/lib/serve-mode/platform-env";
import { hasPermission } from "@aivo/security/permissions";
import { navForRole } from "@/lib/rbac/nav";
import { canManage, navManagePermission } from "@/lib/rbac/roles";
import {
  PALETTE_ACTIONS,
  localizeNavGroups,
  type SerializableNavGroup,
} from "@/components/nav/platform-admin-nav";
import type { PlatformSessionView } from "@/lib/auth/console";
import type { PlatformNotificationFeed } from "./NotificationsMenu";
import type { LanguageAnnouncements } from "@/i18n/announcements";
import { AdminLanguagePicker } from "@/components/language/AdminLanguagePicker";

/**
 * Staff workspace with a sticky topbar and a grouped left rail (icons at
 * 834–1023px, drawer below 834px). Each page's KPIs and lists share one
 * SectionStateProvider so a failed read is explained once. Native document
 * scrolling preserves zoom, find-in-page and scroll restoration.
 *
 * The platform layout passes a verified session. The server filters
 * navigation before sending serialisable groups to the sidebar and
 * palette, which resolve their icons on the client.
 *
 * i18n: every display label is resolved HERE, at the server boundary, from the
 * `shell` catalog namespace — the nav registry carries identifiers only. The
 * environment badge crosses as an ID (`env`) plus a translated label
 * (`envLabel`); downstream code compares the id, never the label.
 */
export function PlatformShell({
  session,
  title,
  notifications,
  announcements,
  children,
}: {
  session: PlatformSessionView;
  title: string;
  notifications: PlatformNotificationFeed;
  announcements: LanguageAnnouncements;
  children: ReactNode;
}) {
  const t = useTranslations("shell");
  const groups: SerializableNavGroup[] = localizeNavGroups(navForRole(session.role, session.permissions), t);
  // Palette actions are filtered to consoles the operator can manage — forbidden
  // actions never reach the browser (the leakage fix the HANDOFF calls out).
  // `settings` no longer sits in the sidebar (operator menu owns it) but every
  // role reaches it, so its palette actions stay available.
  const seen = new Set(groups.flatMap((g) => g.items.map((it) => it.navKey)));
  seen.add("settings");
  const actions = PALETTE_ACTIONS.filter((a) => {
    if (!seen.has(a.navKey)) return false;
    if (!a.manage) return true;
    if (!canManage(session.role, a.navKey)) return false;
    const perm = navManagePermission(a.navKey);
    return !perm || hasPermission(session.permissions, perm);
  }).map((a) => ({ label: t(`palette.actions.${a.actionKey}`), href: a.href }));

  const initials = session.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const stepUpMinutes =
    session.stepUpUntil > Date.now() ? Math.max(1, Math.round((session.stepUpUntil - Date.now()) / 60000)) : undefined;

  // The env value is an ID compared downstream for the badge tone; the label
  // shown to the operator is its translation. Never compare the label.
  const env = resolvePlatformEnv(process.env);

  return (
    <div data-aivo-workspace="staff" className="min-h-screen bg-ws-canvas">
      <a
        href="#platform-main"
        className="sr-only z-[200] rounded-md bg-ws-pill px-4 py-2 text-sm font-bold text-white focus:not-sr-only focus:fixed focus:start-3 focus:top-3"
      >
        {t("skipToContent")}
      </a>
      <header id="platform-header" className="sticky top-0 z-30">
        <PlatformTopbar
          env={env}
          envLabel={t(`env.${env}`)}
          region={process.env.PLATFORM_REGION_LABEL}
          stepUpMinutes={stepUpMinutes}
          notifications={notifications}
          navGroups={groups}
          actions={actions}
          operator={{ name: session.name, email: session.email, initials }}
          role={session.role}
          languageSlot={
            // key silences a React list warning: an element passed through a
            // server→client prop slot is treated as an array position.
            <AdminLanguagePicker
              key="language-picker"
              announcements={announcements}
              variant="light"
              align="end"
              compact="belowSm"
              testIdPrefix="pa-lang-topbar"
            />
          }
          menuSlot={
            <PlatformNavDrawer
              key="nav-drawer"
              groups={groups}
              role={session.role}
              operator={{ name: session.name, email: session.email, initials }}
            />
          }
        />
      </header>
      <div className="flex">
        <PlatformSidebar
          variant="rail"
          groups={groups}
          role={session.role}
          operator={{ name: session.name, email: session.email, initials }}
        />
        <div className="min-w-0 flex-1">
          <ContextNav groups={groups} title={title} />
          <main id="platform-main" tabIndex={-1} className="mx-auto w-full max-w-[1680px] px-4 pb-16 pt-6 outline-none sm:px-6 plane-wide:px-8">
            <SectionStateProvider>{children}</SectionStateProvider>
          </main>
        </div>
      </div>
    </div>
  );
}
