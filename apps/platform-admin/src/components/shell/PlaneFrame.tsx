"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useFocusTrap } from "@aivo/overlay-kit";
import {
  ArrowRight, Bell, BookOpen, BrainCircuit, Building2, ChevronDown, Clock, CreditCard, LayoutGrid,
  LockKeyhole, Menu, Minus, PanelLeft, Plus, Search, Settings2, ShieldCheck, SlidersHorizontal,
  TriangleAlert, X,
} from "lucide-react";
import type { NavigationCounts } from "@/lib/platform-api/workspace-badges";
import type { PlaneNavigation, WorkspaceId } from "@/components/nav/control-plane-nav";
import type { PlatformEnv } from "@/lib/serve-mode/platform-env";
import { isNavItemActive } from "@/lib/nav-active";
import { CommandPalette } from "./CommandPalette";
import styles from "./PlaneFrame.module.css";

const icons = {
  command: LayoutGrid, customers: Building2, revenue: CreditCard, learning: BookOpen,
  models: BrainCircuit, trust: ShieldCheck, platform: SlidersHorizontal,
};
type FrameProps = {
  navigation: PlaneNavigation;
  searchKinds?: readonly ("tenant" | "case")[];
  counts?: NavigationCounts;
  env: PlatformEnv;
  region?: string;
  operator: { name: string; email: string; role: string; initials: string };
  stepUpUntil: number;
  observedAt: number;
  language: ReactNode;
  sessionBand: ReactNode;
  children: ReactNode;
};

// Only the presentation clock ticks here. Never use the timer to authorize
// requests, refresh grants, or send a proof token.
function Elevation({ until, observedAt }: { until: number; observedAt: number }) {
  const t = useTranslations("shell.controlPlane");
  const [now, setNow] = useState(observedAt);
  useEffect(() => {
    if (!until) return;
    const sync = () => setNow(Date.now());
    sync();
    const timer = window.setInterval(() => {
      sync();
      if (Date.now() >= until) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [until]);
  if (!until) return null;
  const remaining = Math.ceil((until - now) / 1000);
  const digits = (n: number) => String(n).padStart(2, "0");
  return remaining > 0 ? (
    <span className={styles.timer} role="timer">
      <Clock size={14} aria-hidden /> {t("stepUp")} <bdi dir="ltr">{digits(Math.floor(remaining / 60))}:{digits(remaining % 60)}</bdi>
    </span>
  ) : <span role="status">{t("expired")}</span>;
}

function closeDisclosure(event: MouseEvent<HTMLAnchorElement>) {
  const details = event.currentTarget.closest("details");
  if (details) details.open = false;
}

function Disclosure({ summary, label, children }: { summary: ReactNode; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const outside = (e: Event) => {
      if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, []);
  return <details ref={ref} onKeyDown={(event) => {
    if (event.key === "Escape" && ref.current?.open) {
      ref.current.open = false;
      ref.current.querySelector("summary")?.focus();
    }
  }}>
    <summary aria-label={label}>{summary}<ChevronDown size={13} aria-hidden /></summary>
    <div className={styles.popover}>{children}</div>
  </details>;
}

export function PlaneFrame({ navigation, searchKinds, counts = {}, env, region, operator, stepUpUntil, observedAt, language, sessionBand, children }: FrameProps) {
  const t = useTranslations("shell");
  const path = usePathname();
  const { groups, settings } = navigation;
  const links = groups.flatMap((group) => group.items.map((item) => ({ group, item })));
  const active = links.filter(({ item }) => isNavItemActive(path, item.href))
    .sort((a, b) => b.item.href.length - a.item.href.length)[0];
  const current = active?.group.groupKey;
  const child = active && navigation.children[active.item.navKey]?.find((item) => isNavItemActive(path, item.href));
  const home = links.find(({ item }) => item.navKey === "overview")?.item;
  const notifications = links.find(({ item }) => item.navKey === "notifications")?.item;
  const withCount = (item: { navKey: string; label: string }) => {
    const badge = counts[item.navKey];
    return badge ? item.label + " · " + badge.label + " " + badge.count : item.label;
  };
  const [expanded, setExpanded] = useState<WorkspaceId | null>(current ?? null);
  const [collapsed, setCollapsed] = useState(false);
  const [density, setDensity] = useState<"compact" | "comfortable">("compact");
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const modal = useFocusTrap<HTMLDivElement>({ active: drawer, onClose: () => setDrawer(false) });
  const closeDrawer = () => setDrawer(false);
  useEffect(() => {
    setExpanded(current ?? null);
    setDrawer(false);
    setPalette(false);
  }, [current, path]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !event.isComposing) {
        if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
        event.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const logo = <Image src="/assets/aivo-logo-white-sm.png" alt={t("logoAlt")} width={136} height={55} priority unoptimized />;
  const brand = home ? <Link href={home.href} onClick={closeDrawer}>{logo}</Link> : logo;
  const openGroup = (id: WorkspaceId) => { setExpanded(id); setDrawer(true); };
  const rail = (mobile: boolean) => (
    <div className={styles.railInner}>
      <div className={styles.brand}>
        {brand}
        {mobile ? (
          <button type="button" onClick={closeDrawer} aria-label={t("drawer.close")}><X size={19} aria-hidden /></button>
        ) : (
          <button type="button" className={styles.fold} onClick={() => setCollapsed(!collapsed)}
            aria-label={t(collapsed ? "controlPlane.expand" : "controlPlane.collapse")} aria-expanded={!collapsed}>
            <PanelLeft size={18} aria-hidden />
          </button>
        )}
      </div>
      <div className={styles.caption}>{t("breadcrumbRoot")}</div>
      <nav className={styles.routes} aria-label={t("drawer.navLabel")}>
        {groups.map((group) => {
          const id = group.groupKey;
          const Icon = icons[id];
          const only = group.items.length === 1 ? group.items[0] : undefined;
          const isExpanded = expanded === id;
          return only ? (
            <Link className={styles.group} key={id} title={withCount(only)} aria-label={withCount(only)}
              href={only.href} onClick={closeDrawer} aria-current={id === current ? "page" : undefined}>
              <Icon size={18} aria-hidden /><span>{withCount(only)}</span>
            </Link>
          ) : (
            <div key={id}>
              {!mobile && <button type="button" title={group.label} aria-label={group.label} aria-haspopup="dialog"
                className={styles.flyout} data-active={current === id} onClick={() => openGroup(id)}>
                <Icon size={18} aria-hidden />
              </button>}
              <div className={styles.fullGroup}>
                <button type="button" className={styles.group} data-active={current === id}
                  aria-expanded={isExpanded} onClick={() => setExpanded(isExpanded ? null : id)}>
                  <Icon size={18} aria-hidden /><span>{group.label}</span>
                  {isExpanded ? <Minus size={13} aria-hidden /> : <Plus size={13} aria-hidden />}
                </button>
                {isExpanded && <div className={styles.items}>{group.items.map((item) => {
                  const selected = active?.item.navKey === item.navKey;
                  // Intelligence has its own pipeline header on the page.
                  const nested = selected && item.navKey !== "intel-overview" ? navigation.children[item.navKey] : undefined;
                  const here = selected && !(child && nested);
                  return <div key={item.navKey}>
                    <Link href={item.href} onClick={closeDrawer} aria-current={here ? "page" : undefined}>
                      {withCount(item)}
                      {here && <ArrowRight size={17} aria-hidden />}
                    </Link>
                    {nested?.map((sub) => <Link key={sub.navKey} className={styles.nested}
                      href={sub.href} onClick={closeDrawer} aria-current={sub === child ? "page" : undefined}>
                      {sub.label}
                      {sub === child && <ArrowRight size={17} aria-hidden />}
                    </Link>)}
                  </div>;
                })}</div>}
              </div>
            </div>
          );
        })}
      </nav>
      {settings && <div className={styles.foot}>
        <Link href={settings.href} title={settings.label} aria-label={settings.label} onClick={closeDrawer}
          className={styles.group} aria-current={path === settings.href ? "page" : undefined}>
          <Settings2 size={18} aria-hidden /><span>{settings.label}</span>
        </Link>
      </div>}
    </div>
  );
  const paletteGroups = groups.map((group) => ({
    ...group,
    items: group.items.flatMap((item) => [{ ...item, label: withCount(item) }, ...(navigation.children[item.navKey] ?? [])]),
  }));
  if (settings && paletteGroups.length) paletteGroups[0].items.push(settings);
  return (
    <div className={styles.frame} data-control-plane="v2" data-density={density} data-collapsed={collapsed}>
      <a href="#platform-main" className={styles.skip}>{t("skipToContent")}</a>
      <aside className={styles.rail}>{rail(false)}</aside>
      <div className={styles.stage}>
        <header id="platform-header" className={styles.header}>
          <div className={styles.banner}>
            <button type="button" className={styles.mobile} onClick={() => setDrawer(true)}
              aria-label={t("drawer.menu")} aria-expanded={drawer} aria-haspopup="dialog"><Menu size={20} aria-hidden /></button>
            <div className={styles.mobile}>{brand}</div>
            <LockKeyhole size={14} aria-hidden />
            <span>{t("banner.label")} · {t("banner.body")}</span>
          </div>
          {sessionBand}
          <div className={styles.toolbar}>
            <div className={styles.switcher}>
              <Disclosure label={t("topbar.workflows")} summary={active?.group.label ?? t("breadcrumbRoot")}>
                {groups.map((g) => <Link key={g.groupKey} href={g.items[0].href} onClick={closeDisclosure}>{g.items.length === 1 ? g.items[0].label : g.label}</Link>)}
              </Disclosure>
            </div>
            <button type="button" className={styles.find} aria-haspopup="dialog" aria-keyshortcuts="Control+k Meta+k"
              aria-label={t("topbar.jump")} onClick={() => setPalette(true)}>
              <Search size={17} aria-hidden /><span>{t("controlPlane.jump")}</span><kbd>{t("controlPlane.shortcut")}</kbd>
            </button>
            <div className={styles.context}>
              <span data-env={env} className={styles.env} aria-label={t("env.chipLabel", { env: t("env." + env) })}>
                {env === "production" && <TriangleAlert size={14} aria-hidden />}{t("env." + env)}
              </span>
              <bdi>{region || t("controlPlane.regionUnknown")}</bdi>
              <Elevation until={stepUpUntil} observedAt={observedAt} />
            </div>
            {notifications && <Link href={notifications.href} prefetch={false} title={withCount(notifications)} aria-label={withCount(notifications)} className={styles.bell}>
              <Bell size={18} aria-hidden />
              {counts.notifications && <bdi aria-hidden>{counts.notifications.count}</bdi>}
            </Link>}
            {language}
            <div className={styles.profile}>
              <Disclosure label={t("operator.menuLabel", { name: operator.name })} summary={<>
                <bdi className={styles.initials}>{operator.initials}</bdi><span>{operator.role}</span>
              </>}>
                <strong>{operator.name}</strong><bdi>{operator.email}</bdi><span>{operator.role}</span>
                {settings && <Link href={settings.href} onClick={closeDisclosure}>{settings.label}</Link>}
                <label>{t("controlPlane.density")}
                  <select value={density} onChange={(e) => setDensity(e.target.value === "comfortable" ? "comfortable" : "compact")}>
                    <option value="compact">{t("controlPlane.compact")}</option>
                    <option value="comfortable">{t("controlPlane.comfortable")}</option>
                  </select>
                </label>
                <form action="/api/auth/logout" method="post"><button type="submit">{t("operator.signOut")}</button></form>
              </Disclosure>
            </div>
          </div>
        </header>
        <main id="platform-main" tabIndex={-1} className={styles.main}>
          <nav className={styles.crumb} aria-label={t("breadcrumbLabel")}>
            {active ? <>
              <span>{active.group.label}</span><span aria-hidden>/</span>
              {child ? <><Link href={active.item.href}>{active.item.label}</Link><span aria-hidden>/</span></> : null}
              <span aria-current="page">{child?.label ?? active.item.label}</span>
            </> : <span aria-current="page">{path === settings?.href ? settings.label : t("breadcrumbRoot")}</span>}
          </nav>
          {children}
        </main>
      </div>
      {drawer && <div className={`${styles.overlay} flex`} role="dialog" aria-modal="true" aria-label={t("drawer.navLabel")}
        ref={modal}>
        {rail(true)}
        <button type="button" className="flex-1" aria-label={t("drawer.close")} onClick={closeDrawer} />
      </div>}
      {palette && <div className={styles.palette}>
        <CommandPalette groups={paletteGroups} actions={navigation.actions} recordKinds={searchKinds} recordNotice={searchKinds?.length ? undefined : t("controlPlane.noRecords")} onClose={() => setPalette(false)} />
      </div>}
    </div>
  );
}
