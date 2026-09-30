import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ShieldAlert } from "lucide-react";
import { PlatformNavDrawer } from "./PlatformNavDrawer";
import { PlatformTopbar } from "./PlatformTopbar";
import { ContextNav } from "./WorkflowNav";
import { navForRole } from "@/lib/rbac/nav";
import { canManage } from "@/lib/rbac/roles";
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
 * The control-plane chrome: a sticky header holding the mandatory red
 * internal-use banner and the workspace topbar (identity, role-filtered
 * workflow pills, tools), the contextual second nav level beneath it, then a
 * centred white workspace. The document scrolls — not an inner pane — so
 * zoom, find-in-page and scroll restoration behave natively. Rendered by app/platform/layout.tsx
 * with the verified server session so nav is filtered BEFORE it reaches the
 * client (no "hide after render"). Icons can't cross the RSC boundary, so the
 * sidebar/palette receive serialisable groups and resolve icons client-side.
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
  const groups: SerializableNavGroup[] = localizeNavGroups(navForRole(session.role), t);
  // Palette actions are filtered to consoles the operator can manage — forbidden
  // actions never reach the browser (the leakage fix the HANDOFF calls out).
  // `settings` no longer sits in the sidebar (operator menu owns it) but every
  // role reaches it, so its palette actions stay available.
  const seen = new Set(groups.flatMap((g) => g.items.map((it) => it.navKey)));
  seen.add("settings");
  const actions = PALETTE_ACTIONS.filter(
    (a) => seen.has(a.navKey) && (!a.manage || canManage(session.role, a.navKey)),
  ).map((a) => ({ label: t(`palette.actions.${a.actionKey}`), href: a.href }));

  const initials = session.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const stepUpMinutes =
    session.stepUpUntil > Date.now() ? Math.max(1, Math.round((session.stepUpUntil - Date.now()) / 60000)) : undefined;

  // The env value is an ID compared downstream for the badge tone; the label
  // shown to the operator is its translation. Never compare the label.
  const env = process.env.PLATFORM_ENV_LABEL === "Staging" || process.env.NODE_ENV !== "production" ? "staging" : "production";

  return (
    <div className="min-h-screen bg-ws-canvas">
      <a
        href="#platform-main"
        className="sr-only z-[200] rounded-full bg-ws-pill px-4 py-2 text-[13px] font-bold text-white focus:not-sr-only focus:fixed focus:start-3 focus:top-3"
      >
        {t("skipToContent")}
      </a>
      <header className="sticky top-0 z-30">
        {/* The band's claim is one the system can keep: actions are RECORDED, and
            each action's receipt carries the true delivery status (pending /
            confirmed / delayed / failed). The old "Every action is audited" was
            written when emission was fire-and-forget — an overclaim (D3). */}
        <div className="flex items-center gap-2 bg-internal px-4 py-1.5 text-[12px] font-bold tracking-[0.02em] text-white sm:px-6">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 opacity-95">
            {t("banner.label")} — {t("banner.body")}
          </span>
          <span className="ms-auto hidden shrink-0 font-semibold tracking-[0.04em] opacity-85 md:inline" dir="ltr">
            {t("banner.frameworks")}
          </span>
        </div>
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
      <ContextNav groups={groups} title={title} />
      <main id="platform-main" tabIndex={-1} className="mx-auto w-full max-w-[1680px] px-4 pb-16 pt-8 outline-none sm:px-6 plane-wide:px-8">
        {children}
      </main>
    </div>
  );
}
