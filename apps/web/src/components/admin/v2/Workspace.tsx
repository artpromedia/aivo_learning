import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight, BookOpen, Building2, CalendarCheck, ChevronRight, ClipboardCheck, CloudUpload,
  FileClock, FileText, GraduationCap, KeyRound, LayoutGrid, LifeBuoy, ListChecks, Monitor,
  Rocket, School, Settings2, ShieldCheck, UsersRound, type LucideIcon,
} from "lucide-react";
import { AdminRefreshButton } from "@/components/admin/dashboard/AdminRefreshButton";
import { AdminRefreshScope } from "@/components/admin/dashboard/AdminRefreshScope";
import { launchHref, launchMenu, launchScreens } from "@/components/district-launch/launch-routes";
import { sectionLabel, workspaceHref, type orgSections } from "./sections";
import styles from "./workspace.module.css";

type Group = ReturnType<typeof orgSections>[number];
const icons: Record<string, LucideIcon> = {
  da2: Rocket, sa1: Rocket, readiness: ListChecks, sso: KeyRound, scim: UsersRound,
  integrations: LayoutGrid, provisioning: ClipboardCheck, deployment: Building2,
  devices: Monitor, migration: CloudUpload, settings: Settings2, admins: ShieldCheck,
  schools: School, staff: UsersRound, learners: GraduationCap, import: CloudUpload,
  curriculum: BookOpen, sped: BookOpen, iep: CalendarCheck, reviews: CalendarCheck,
  activity: FileClock, "support-cases": LifeBuoy, safety: ShieldCheck, reports: FileText,
};
const groups: Record<string, [string, string, number]> = {
  setup: ["Launch and access", "District operations", 6],
  people: ["People and access", "Imports", 5],
  learning: ["Reports and curriculum", "Measurement", 4],
  "special-education": ["Plan reviews", "Interventions", 2],
  safety: ["Safety and activity", "Compliance and retention", 4],
};

// Separate unsupported actions from working destinations. Existing record-level
// receipts remain attached to their original verified operations.
function limitations(id: string, district: boolean) {
  switch (id) {
    case "setup": return district ? ["Repair roster sync"] : [];
    case "people": return district ? ["Learner import", "Consent for AI services", "Send reminders"] : [];
    case "special-education": return ["Classroom supports", "Assign follow-up"];
    case "safety": return district ? ["Parent data request", "Year end", "Designated contacts"] : [];
    default: return [];
  }
}

export function Workspace({ current, role, school, locale, organization, children }: {
  current: Group; role: string; school?: string; locale: string; organization: string; children?: ReactNode;
}) {
  const t = (key: string) => sectionLabel(locale, key);
  const district = role === "district_admin";
  const [first, second, split] = groups[current.id];
  const pending = limitations(current.id, district);
  const entries = current.items;
  const rows = current.id === "people" && district
    ? [entries.filter(item => !item.href.endsWith("/import")), entries.filter(item => item.href.endsWith("/import"))]
    : [entries.slice(0,split), entries.slice(split)];
  const sections = !district && current.id !== "special-education" ? [entries] : rows.filter(part => part.length);
  const area = district ? "district" : "school";
  const nav = <div className={styles.grid}>
    {sections.map((items, i) => {
      const title = sections.length === 1 ? t("View details") : t(i ? second : first);
      return <section key={title} className={styles.panel}>
        <h2>{title}</h2>
        <ul>{items.map(({label, href}) => {
          const Icon = icons[href.split("/").at(-1) ?? ""] ?? FileText;
          return <li key={href}>
            <Link prefetch={false} href={workspaceHref(href, school)}>
              <Icon size={19} aria-hidden="true" />
              {label}
              <ChevronRight size={17} aria-hidden="true" className={styles.arrow} />
            </Link>
          </li>;
        })}</ul>
      </section>;
    })}
  </div>;
  return <div className={styles.workspace}>
    <nav aria-label={t("All sections")} className={styles.crumbs}>
      <Link href={workspaceHref("/admin", school)}>{t("Home")}</Link>
      <ChevronRight aria-hidden="true" size={15} className={styles.next} />
      <span aria-current="page">{current.label}</span>
    </nav>
    <div className={styles.title}>
      <div><h1>{current.label}</h1><p><bdi>{organization}</bdi></p></div>
      {current.id !== "safety" && <AdminRefreshScope><AdminRefreshButton /></AdminRefreshScope>}
    </div>
    {current.id === "setup" && nav}
    {children}
    {current.id !== "setup" && nav}
    {current.id === "setup" && <details className={styles.panel}>
      <summary>{t("Guided launch")}</summary>
      <ol>{launchMenu[area].map(id => <li key={id}>
        <Link prefetch={false} href={launchHref(id,{school})}>
          <span>{t(launchScreens[id].title)}</span><ArrowRight size={17} aria-hidden="true" className={styles.arrow} />
        </Link>
      </li>)}</ol>
    </details>}
    {pending.length > 0 && <aside className={styles.limits} aria-labelledby="workspace-limits">
      <h2 id="workspace-limits">{t("Unavailable")}</h2>
      <ul>{pending.map(key => <li key={key}>{t(key)}</li>)}</ul>
    </aside>}
  </div>;
}
