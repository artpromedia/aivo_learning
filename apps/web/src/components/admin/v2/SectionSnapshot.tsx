import "server-only";
import Link from "next/link";
import type { AdminReadState, AdminSourceResult } from "@aivo/admin-contracts";
import { sourcesForRoleAndScope, type CustomerSourceKey } from "@/lib/admin-dashboard/registry";
import type { ResolvedCustomerAdmin } from "@/lib/admin-dashboard/scope";
import { readDistrictSources } from "@/lib/admin-dashboard/sources/district";
import { readSchoolSources } from "@/lib/admin-dashboard/sources/school";
import { readSpedSources } from "@/lib/admin-dashboard/sources/sped";
import type { SessionData } from "@/lib/auth/session";
import { sectionLabel, workspaceHref } from "./sections";
import styles from "./workspace.module.css";

type Fact = { label: string; value: unknown; href: string };
type Reading = { source?: AdminSourceResult<unknown>; facts: Fact[] };
const states: Record<AdminReadState, string> = {
  ok: "Live", empty: "No results", partial: "Partial", stale: "As of",
  unavailable: "Unavailable", estimated: "Estimated",
  not_configured: "Not set up", permission_limited: "Not permitted",
};

// Only the approved role-specific source gets requested. Keep raw response
// objects, case managers and any upcoming review detail on the server.
async function snapshot(session: SessionData, resolved: ResolvedCustomerAdmin, setup: boolean): Promise<Reading | null> {
  const { role, scope } = resolved;
  const allowed = sourcesForRoleAndScope(role, scope);
  const key: CustomerSourceKey = setup
    ? role === "district_admin" ? "setupSignals" : "rosterHealth"
    : role === "district_admin" ? "districtIep" : role === "school_admin" ? "schoolIep" : "reviewDeadlines";
  if (session.role !== role || session.tenantId !== scope.tenantId || !allowed.includes(key)) return null;
  if (role === "district_admin") {
    const bag = await readDistrictSources(session, scope.tenantId, setup ? ["setupSignals"] : ["districtIep"]);
    if (setup) {
      // The service names the invitation count adminsCount. It is not a staff count.
      const source = bag.setupSignals;
      return { source, facts: [
        { label: "Schools", value: source?.data?.schoolsCount, href: "/admin/district/schools" },
        { label: "Invitations", value: source?.data?.adminsCount, href: "/admin/district/invitations" },
      ] };
    }
    const source = bag.districtIep;
    return { source, facts: [
      { label: "Overdue", value: source?.data?.overdue, href: "/admin/district/iep" },
      { label: "Due in 30 days", value: source?.data?.reviewsDueIn30Days, href: "/admin/district/iep" },
    ] };
  }
  if (!scope.schoolId) return null;
  if (setup && role === "school_admin") {
    const { rosterHealth: source } = await readSchoolSources(session, scope.schoolId, ["rosterHealth"], "school");
    return { source, facts: [
      { label: "Learners", value: source?.data?.total, href: "/admin/school/learners" },
    ] };
  }
  const source = role === "sped_lead"
    ? (await readSpedSources(session, scope.schoolId, ["reviewDeadlines"])).reviewDeadlines
    : (await readSchoolSources(session, scope.schoolId, ["schoolIep"], "school")).schoolIep;
  return { source, facts: [
    { label: "Overdue", value: source?.data?.windows?.reviewsOverdue, href: "/admin/school/sped/reviews" },
    { label: "Due in 30 days", value: source?.data?.windows?.reviewsDue30, href: "/admin/school/sped/reviews" },
  ] };
}

export async function SectionSnapshot({ session, resolved, setup, locale }: {
  session: SessionData; resolved: ResolvedCustomerAdmin; setup: boolean; locale: string;
}) {
  const t = (key: string) => sectionLabel(locale, key);
  const reading = await snapshot(session, resolved, setup).catch(() => null);
  const source = reading?.source;
  const stamp = source?.snapshotAt ?? source?.sourceAsOf;
  const date = stamp && Number.isFinite(Date.parse(stamp)) ? new Date(stamp) : null;
  const visible = source && (source.state === "ok" || source.state === "partial" ||
    source.state === "estimated" || (source.state === "stale" && date));
  return <section className={styles.panel}>
    <h2>{t(setup ? "Setup checklist" : "Plan review timeline")}</h2>
    {!reading && <p role="status">{t("Unavailable")}</p>}
    <div className={styles.snapshot}>
      {reading?.facts.map(({label,value,href}) => {
        const known = visible && typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
        const state = !source || (!known && (source.state === "ok" || source.state === "stale"))
          ? "unavailable" : source.state;
        return <Link key={label} prefetch={false} href={workspaceHref(href, resolved.scope.schoolId ?? undefined)}>
          <span>{t(label)}</span>
          {known && <strong>{value.toLocaleString(locale)}</strong>}
          <span>{t(states[state])} {date && known && <time dateTime={date.toISOString()}>
            {date.toLocaleString(locale, {dateStyle:"medium", timeStyle:"short",timeZone:"UTC"})} UTC
          </time>}</span>
          <b>{t("View source")}</b>
        </Link>;
      })}
    </div>
  </section>;
}
