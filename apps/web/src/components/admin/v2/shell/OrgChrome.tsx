"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BookOpen, Building2, ChevronDown, ChevronRight, CircleHelp, HeartHandshake,
  House, Menu, School, Settings2, ShieldCheck, UsersRound, X, type LucideIcon,
} from "lucide-react";
import { AdminJumpPalette } from "@/components/shell/AdminJumpPalette";
import { AdminNotificationsBell } from "@/components/admin/AdminNotificationsBell";
import { AdminScopeSwitcher } from "@/components/admin/AdminScopeSwitcher";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { Modal } from "@/components/primitives/Modal";
import type { Role } from "@/lib/contracts/types";
import { activeSection, commands, currentCampus, scopedHref, type Campus, type Section } from "./navigation";
import type labels from "./labels.json";
import styles from "./shell.module.css";

const icons: Record<string, LucideIcon> = {
  home: House, setup: Settings2, people: UsersRound, learning: BookOpen,
  "special-education": HeartHandshake, safety: ShieldCheck,
};

interface Props {
  sections: readonly Section[];
  words: typeof labels.en;
  name: string;
  role: Role;
  roleLabel: string;
  areaLabel: string;
  orgName: string;
  primary: string | null;
  allowed: readonly string[];
  campuses: readonly Campus[];
  account: ReactNode;
  avatar: ReactNode;
}

type Dialog = "menu" | "scope" | "help" | "account";

export function OrgChrome({
  sections, words, name, role, roleLabel, areaLabel, orgName, primary, allowed, campuses, account, avatar,
}: Props) {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const bell = useRef<HTMLDivElement>(null);
  const active = activeSection(sections, pathname.replace(/^\/[a-z]{2}(-[A-Za-z]+)?(?=\/admin)/, ""));
  const schoolRole = role === "school_admin" || role === "sped_lead";
  const request = schoolRole ? params.get("school")?.trim() : null;
  const campus = currentCampus(primary, allowed, request ?? null);
  const campusName = campuses.find((item) => item.id === campus)?.name ??
    (request && !campus ? words.denied : words.unavailable);
  const period = params.get("period");
  // Keep invalid preferences on navigation until the user chooses a verified
  // campus. Removing one could silently direct a write to the default school.
  const hrefFor = (href: string) => scopedHref(href, request || null, period);
  const home = hrefFor("/admin");
  const Place = schoolRole ? School : Building2;
  const shortcuts = [
    ["Ctrl / ⌘ + K", words.search], ["Alt + H", words.goHome], ["Alt + S", words.scope],
    ["Alt + N", words.alerts], ["Alt + /", words.help], ["Esc", words.close],
  ];

  useEffect(() => { setDialog(null); }, [pathname, request]);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.defaultPrevented || event.repeat || event.isComposing) return;
      if (document.querySelector('[aria-modal="true"]') ||
          (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable=true]"))) return;
      switch (event.key.toLowerCase()) {
        case "s": setDialog("scope"); break;
        case "h": router.push(home); break;
        case "n": bell.current?.querySelector("button")?.click(); break;
        case "/": setDialog("help"); break;
        default: return;
      }
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [home, router]);

  const nav = (
    <nav aria-label={words.admin} className={styles.nav}>
      {sections.map(({ id, href, label }) => {
        const Icon = icons[id] ?? House;
        return (
          <Link key={id} data-e2e="admin-nav-link" href={hrefFor(href)}
            className={styles.link} aria-current={id === active ? "page" : undefined}
            onClick={() => setDialog(null)}>
            <Icon size={20} aria-hidden /><span>{label}</span>
            {id !== "home" && <ChevronRight className={styles.tail} size={15} aria-hidden />}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      <aside data-aivo-primary-rail="" data-e2e="admin-rail" className={styles.rail}>
        <Link href={home} className={styles.logo} aria-label={words.goHome}><AivoLogo /></Link>
        <p title={areaLabel} className={styles.eyebrow}>{words.admin}</p>
        {nav}
      </aside>
      <header data-e2e="admin-topbar" className={styles.header}>
        <div className={styles.row}>
          <button type="button" aria-haspopup="dialog" aria-label={words.menu}
            className={styles.menu} onClick={() => setDialog("menu")}><Menu aria-hidden size={21} /></button>
          <button type="button" aria-haspopup="dialog" aria-keyshortcuts="Alt+S"
            title={words.scope} className={styles.scope} onClick={() => setDialog("scope")}>
            <span className={styles.tile}><Place size={22} aria-hidden /></span>
            <span className={styles.identity}>
              <b>{schoolRole ? campusName : orgName}</b>
              <small>{schoolRole ? orgName : words.all}</small>
            </span>
            <ChevronDown size={16} aria-hidden />
          </button>
          <span className={styles.phoneRole}>{roleLabel}</span>
          <div className={styles.search}>
            <AdminJumpPalette key={campus ?? role} role={role} schoolId={campus}
              workspace={{ destinations: commands(sections), searchLabel: words.search, hrefFor }} />
          </div>
          <div className={styles.bell} ref={bell}><AdminNotificationsBell /></div>
          <button type="button" aria-label={words.help} aria-haspopup="dialog" title={words.help}
            className={styles.help} onClick={() => setDialog("help")}><CircleHelp size={20} aria-hidden /></button>
          <button type="button" className={styles.person} aria-haspopup="dialog"
            aria-label={`${words.account} · ${name} · ${roleLabel}`} onClick={() => setDialog("account")}>
            {avatar}
            <span className={styles.identity}><b>{name}</b><small>{roleLabel}</small></span>
            <ChevronDown size={15} aria-hidden />
          </button>
        </div>
      </header>
      <Modal open={dialog !== null} title={dialog && words[dialog]} onClose={() => setDialog(null)} hideClose>
        <button type="button" aria-label={words.close} className={styles.close}
          onClick={() => setDialog(null)}><X size={19} aria-hidden /></button>
        {dialog === "menu" && nav}
        {dialog === "account" && <div className={styles.details}>
          <b>{name}</b><p>{roleLabel}</p>{account}
        </div>}
        {dialog === "scope" && <div className={styles.details}>
          <b>{orgName}</b>
          <p>{roleLabel}</p>
          <AdminScopeSwitcher />
          <p>{words.year} · {words.unavailable}</p>
          {schoolRole ? (
            <>
              <p>{words.school} · {campusName}</p>
              {campuses.map(({ id, name: label }) => (
                <Link className={styles.link} key={id} aria-current={id === campus ? "true" : undefined}
                  href={scopedHref("/admin", id, period)} onClick={() => setDialog(null)}>
                  <School size={18} aria-hidden />{label}
                </Link>
              ))}
            </>
          ) : <p>{words.all}</p>}
        </div>}
        {dialog === "help" && <dl className={styles.shortcuts}>
          {shortcuts.map(([key, label]) => (
            <div key={key}><dt>{label}</dt><dd><kbd dir="ltr">{key}</kbd></dd></div>
          ))}
        </dl>}
      </Modal>
    </>
  );
}
