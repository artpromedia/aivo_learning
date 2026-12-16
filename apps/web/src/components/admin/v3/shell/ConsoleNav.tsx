import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  BookOpen, Building2, CalendarCheck, ChartNoAxesColumn, ChevronDown, ClipboardCheck,
  CloudUpload, FileText, Gauge, GraduationCap, HandHelping,
  HeartHandshake, House, KeyRound, LayoutGrid, LifeBuoy, ListChecks, Mail, Monitor, Pin,
  PinOff, Rocket, School, Settings2, UserPlus,
  ShieldCheck, UsersRound, type LucideIcon,
} from "lucide-react";
import { isAdminNavItemActive } from "../../shell/nav-active";
import { commands, type Section } from "../../v2/shell/navigation";
import styles from "./console.module.css";

const icons: Record<string, LucideIcon> = {
  home: House, setup: Settings2, people: UsersRound, learning: BookOpen,
  "special-education": HeartHandshake, safety: ShieldCheck,
  district: Building2, sponsor: HandHelping, facilitators: UsersRound, schools: School, staff: UsersRound,
  classes: LayoutGrid, learners: GraduationCap, invitations: Mail, sso: KeyRound,
  reports: FileText, deployment: Building2, compliance: ClipboardCheck, pinned: Pin,
  import: CloudUpload, classrooms: LayoutGrid, provision: UserPlus, families: HeartHandshake,
  da2: Rocket, sa1: Rocket, readiness: ListChecks, devices: Monitor, "support-cases": LifeBuoy,
  iep: CalendarCheck, reviews: CalendarCheck, usage: Gauge, analytics: ChartNoAxesColumn,
};

type Destination = { href: string; label: string };

// The input layer owns preferences. Resolve stored hrefs only against this
// console's authorized destinations, never against URLs from browser storage.
export interface PinBinding {
  hrefs: readonly string[];
  toggle: (href: string) => void;
}

export interface NavGroupCollapseBinding {
  openById: Readonly<Record<string, boolean>>;
  setOpen: (groupId: string, open: boolean) => void;
}

export function ConsoleNav({ groups, path, label, hrefFor, onNavigate, pins, groupCollapse }: {
  groups: readonly Section[];
  path: string;
  label: string;
  hrefFor: (href: string) => string;
  onNavigate?: () => void;
  pins?: PinBinding;
  groupCollapse?: NavGroupCollapseBinding;
}) {
  const t = useTranslations();
  const destinations = commands(groups);
  const pinned = destinations.filter(({ href }) => pins?.hrefs.includes(href));
  const current = path === "/admin/district/overview" ? "/admin"
    : path.replace(/\/launch\/[^/]+$/, path.startsWith("/admin/district/") ? "/launch/da2" : "/launch/sa1");
  const active = (item: Destination) => isAdminNavItemActive(current, item, destinations);

  function link(item: Destination, fallback: string, shortcut = false, groupLabel?: string) {
    const { href, label: title } = item;
    const page = groupLabel ? `${title} · ${groupLabel}` : title;
    const Icon = icons[href.split("/").at(-1) ?? ""] ?? icons[fallback] ?? FileText;
    const saved = pinned.some(p => p.href === href);
    const Toggle = saved ? PinOff : Pin;
    return (
      <div key={href} className={styles.row}>
        <Link href={hrefFor(href)} aria-label={groupLabel ? page : undefined}
          className={styles.item} data-e2e="admin-nav-link"
          prefetch={false} aria-current={!shortcut && active(item) ? "page" : undefined} onClick={onNavigate}>
          <Icon size={20} aria-hidden /><span>{title}</span>
        </Link>
        {pins && <button type="button" className={styles.icon} aria-pressed={saved}
          aria-label={t(saved ? "admin.consoleShell.unpin" : "admin.consoleShell.pin", { page })}
          onClick={() => pins.toggle(href)}><Toggle size={17} aria-hidden /></button>}
      </div>
    );
  }

  return (
    <nav className={styles.nav} aria-label={label}>
      {pinned.length > 0 && (
        <details open className={styles.pinned} aria-label={t("admin.consoleShell.pinned")}>
          <summary><Pin size={19} aria-hidden /><span>{t("admin.consoleShell.pinned")}</span>
            <ChevronDown size={16} aria-hidden /></summary>
          {pinned.map(item => link(item, "pinned", true))}
        </details>
      )}
      {groups.map(group => {
        if (!group.items.length) return link(group, group.id);
        const Icon = icons[group.id] ?? LayoutGrid;
        const selected = active(group) || group.items.some(active);
        const isOpen = groupCollapse && group.id in groupCollapse.openById
          ? groupCollapse.openById[group.id]
          : selected;
        return (
          <details
            key={group.id}
            aria-label={group.label}
            open={isOpen}
            data-current={selected || undefined}
            onToggle={(event) => groupCollapse?.setOpen(group.id, (event.currentTarget as HTMLDetailsElement).open)}
          >
            <summary>
              <Icon size={20} aria-hidden /><span>{group.label}</span><ChevronDown size={16} aria-hidden />
            </summary>
            {link({ href: group.href, label: t("admin.nav.overview") }, group.id, false, group.label)}
            {group.items.map(item => link(item, group.id))}
          </details>
        );
      })}
    </nav>
  );
}
