"use client";

import { useRef, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams, useSelectedLayoutSegment } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown, CircleHelp, PanelLeftClose, PanelLeftOpen, School, X } from "lucide-react";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { AdminJumpPalette } from "@/components/shell/AdminJumpPalette";
import type { Role } from "@/lib/contracts/types";
import { AdminAccountMenu } from "../../AdminAccountMenu";
import { AdminNotificationsBell } from "../../AdminNotificationsBell";
import { AdminScopeSwitcher } from "../../AdminScopeSwitcher";
import { AdminNavDrawer } from "../../shell/AdminNavDrawer";
import { commands, currentCampus, scopedHref, type Campus, type Section } from "../../v2/shell/navigation";
import type labels from "../../v2/shell/labels.json";
import { ConsoleNav } from "./ConsoleNav";
import { useConsoleShellPreferences } from "./useConsoleShellPreferences";
import styles from "./console.module.css";

interface Props {
  role: Role;
  words: typeof labels.en & { home: string };
  sections: readonly Section[];
  orgName?: string;
  personId?: string;
  organizationId?: string | null;
  primary: string | null;
  allowed: readonly string[];
  campuses: readonly Campus[];
  name: string;
  avatar: ReactNode;
  account: ReactNode;
  skipLink: ReactNode;
  fallback: ReactNode;
  children: ReactNode;
}

// Native named disclosures keep identity and language controls outside menu
// semantics. The browser supplies the invoker relationship and light dismissal;
// we also restore focus to the invoker when dismissed via Escape or close.
function Panel({ panel, label, trigger, children, className }: {
  panel: "organization" | "help" | "account";
  label: string;
  trigger: ReactNode;
  children: ReactNode;
  className: string;
}) {
  // One frame per document. Like the rail, each panel has a fixed target
  // independent of its position in the server and browser component trees.
  const id = `admin-dashboard-${panel}`;
  const close = useTranslations("common.actions");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef(false);
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={className}
        aria-haspopup="dialog"
        aria-label={label}
        popoverTarget={id}
        aria-controls={id}
        onClick={() => {
          const el = dialogRef.current;
          if (el?.matches?.(":popover-open")) {
            restoreFocusRef.current = true;
          }
        }}
      >
        {trigger}
      </button>
      <div
        ref={dialogRef}
        popover="auto"
        id={id}
        role="dialog"
        aria-label={label}
        className={styles.panel}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            restoreFocusRef.current = true;
            const el = dialogRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null;
            try {
              el?.hidePopover?.();
            } catch {
              // Popover already closed or unsupported in jsdom.
            }
            triggerRef.current?.focus();
          }
        }}
        onToggle={(event) => {
          const nextState = (event as unknown as { newState?: string }).newState;
          if (nextState === "open") {
            restoreFocusRef.current = false;
            return;
          }
          if (nextState === "closed") {
            const shouldRestore =
              restoreFocusRef.current ||
              (document.activeElement !== null && dialogRef.current?.contains(document.activeElement) === true);
            restoreFocusRef.current = false;
            if (shouldRestore) {
              triggerRef.current?.focus();
            }
          }
        }}
      >
        <div className={styles.panelHead}>
          <strong>{label}</strong>
          <button
            type="button"
            popoverTarget={id}
            popoverTargetAction="hide"
            className={styles.icon}
            aria-label={close("close")}
            onClick={() => {
              restoreFocusRef.current = true;
              triggerRef.current?.focus();
            }}
          >
            <X size={20} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}

export function ConsoleFrame({
  role, words, orgName, personId, organizationId, sections, name, primary, campuses, allowed, skipLink, avatar,
  account, children, fallback,
}: Props) {
  const segment = useSelectedLayoutSegment();
  const path = usePathname().replace(/^\/[a-z]{2}(-[A-Za-z]+)?(?=\/admin)/, "").replace(/\/$/, "");
  const params = useSearchParams();
  const t = useTranslations();
  // This layout survives client navigation. A server header would go stale.
  // Neither the segment nor this selection grants access to a page.
  const sponsor = segment === "sponsor";
  const school = !sponsor && (role === "school_admin" || role === "sped_lead");
  const consoleScope: "district" | "school" | "sponsor" = sponsor ? "sponsor" : school ? "school" : "district";

  const sponsorTitle = t("admin.consoleShell.sponsor");
  const home = sponsor ? "/admin/sponsor" : "/admin";
  // Only these two sponsor routes have shipped. Do not mix the district
  // directory or its recent destinations into the sponsor command palette.
  const groups: readonly Section[] = sponsor ? [
    { id: "home", href: home, label: words.home, items: [] },
    { id: "facilitators", href: "/admin/sponsor/facilitators", label: t("admin.nav.facilitators"), items: [] },
  ] : role === "district_admin"
    ? [...sections, { id: "sponsor", href: "/admin/sponsor", label: sponsorTitle, items: [] }]
    : sections;

  const navigation = sponsor && orgName && role === "district_admin"
    ? [...groups, { id: "district", href: "/admin", label: words.district, items: [] }]
    : groups;
  const navDestinations = commands(navigation);
  const { pins, railOpen, setRailOpen, groups: groupCollapse } = useConsoleShellPreferences(
    consoleScope,
    navDestinations.map((d) => d.href),
    { personId, organizationId },
  );

  if (!sponsor && !orgName) return fallback;

  const request = school ? params.get("school")?.trim() || null : null;
  const period = params.get("period");
  const campus = currentCampus(primary, allowed, request);
  const campusName = campuses.find(c => c.id === campus)?.name ??
    (request && !campus ? words.denied : words.unavailable);
  const hrefFor = (href: string) => scopedHref(href, request, period);
  const roleLabel = sponsor ? words.admin
    : role === "district_admin" ? t("admin.roles.district_admin")
    : role === "school_admin" ? t("admin.roles.school_admin")
    : role === "sped_lead" ? t("admin.roles.sped_lead")
    : words.admin;
  const search = t("admin.consoleShell.search");
  const destinations = commands(groups);
  const nav = (onNavigate?: () => void) => (
    <ConsoleNav groups={navigation} path={path} label={sponsor ? sponsorTitle : words.admin}
      hrefFor={hrefFor} onNavigate={onNavigate} pins={pins} groupCollapse={groupCollapse} />
  );

  return (
    <div className={`theme-workspace ${styles.shell}`} data-aivo-workspace="admin"
      data-admin-dashboard-v3={consoleScope}>
      {skipLink}
      <header className={styles.topbar} data-e2e="admin-topbar">
        <AdminNavDrawer role={role} className={styles.drawer} navigation={nav} />
        <details
          className={styles.railToggle}
          open={railOpen}
          onToggle={(event) => setRailOpen((event.currentTarget as HTMLDetailsElement).open)}
        >
          <summary className={styles.icon} aria-controls="admin-dashboard-sidebar" aria-expanded={railOpen}>
            <span><PanelLeftClose size={22} aria-hidden /><span className="sr-only">{t("nav.collapseSidebar")}</span></span>
            <span><PanelLeftOpen size={22} aria-hidden /><span className="sr-only">{t("nav.expandSidebar")}</span></span>
          </summary>
        </details>
        {orgName ? (
          <Panel panel="organization" key={path + request} className={styles.identity}
            label={[orgName, roleLabel, school ? campusName : null, words.scope].filter(Boolean).join(" · ")} trigger={
            <>
              <span><bdi>{orgName}</bdi><small>{roleLabel}</small>{school && <small>{campusName}</small>}</span>
              <ChevronDown size={18} aria-hidden />
            </>
          }>
            <AdminScopeSwitcher />
            {!school && !sponsor && <p>{words.all}</p>}
            {school && campuses.map(c => (
              <Link key={c.id} href={scopedHref(home, c.id, period)}
                className={styles.action} aria-current={c.id === campus ? "true" : undefined}>
                <School size={18} aria-hidden />{c.name}
              </Link>
            ))}
          </Panel>
        ) : (
          <div className={styles.identity}>
            <div>
              <AdminAccountMenu workspaceName={t("admin.scope.organizationUnavailable")} />
              <small>{roleLabel}</small>
            </div>
          </div>
        )}
        <div className={styles.search}>
          <AdminJumpPalette key={sponsor ? "sponsor" : campus ?? role} role={role} schoolId={campus}
            workspace={{ destinations, searchLabel: search, hrefFor }} />
        </div>
        <div className={styles.bell}><AdminNotificationsBell /></div>
        <Panel panel="help" className={styles.icon} label={words.help} trigger={<CircleHelp size={22} aria-hidden />}>
          <dl className={styles.keys}>
            <div><dt>{search}</dt><dd><kbd dir="ltr">Ctrl / ⌘ + K</kbd></dd></div>
            <div><dt>{words.close}</dt><dd><kbd>Esc</kbd></dd></div>
          </dl>
        </Panel>
        <Panel panel="account" className={styles.icon} label={`${words.account} · ${name}`} trigger={avatar}>
          {account}
        </Panel>
      </header>
      <aside className={styles.sidebar} id="admin-dashboard-sidebar" data-aivo-primary-rail="" data-e2e="admin-rail">
        <Link className={styles.logo} href={hrefFor(home)} aria-label={words.goHome}><AivoLogo /></Link>
        {sponsor && <p className={styles.caption}>{sponsorTitle}</p>}
        {nav()}
      </aside>
      <main id="main" tabIndex={-1} className={styles.main}>{children}</main>
    </div>
  );
}
