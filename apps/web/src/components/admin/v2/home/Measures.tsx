import { cache } from "react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Activity, ArrowUpRight, BookOpen, CalendarDays, NotebookText } from "lucide-react";
import { isReadable } from "@aivo/admin-contracts";
import { scopedHref } from "@/lib/admin-dashboard/navigation";
import type { KpiView } from "@/lib/admin-dashboard/types";
import { AdminProvenance, stateKeyOf } from "@/components/admin/dashboard/AdminProvenance";
import { ft } from "@/components/admin/dashboard/intl";
import { readMastery } from "../learning/readMastery";
import type { Cell } from "../learning/mastery";
import { directReviews, learningLimitations, type Dashboard, type Labels } from "./model";
import styles from "./Home.module.css";

type Props = { vm: Dashboard; labels: Labels };

// React's cache is server-request-local. A briefing and its school comparison
// must share one authorized report, including the service's suppression flags.
const districtSnapshot = cache(() => readMastery("district_admin"));

function Provenance({ kpi }: { kpi: KpiView }) {
  return (
    <AdminProvenance
      state={kpi.state}
      sourceCategory={kpi.sourceCategory}
      readAt={kpi.readAt}
      sourceAsOf={kpi.sourceAsOf}
      snapshotAt={kpi.snapshotAt}
    />
  );
}

function LearningMeasures({ vm, labels }: Props) {
  const school = vm.role === "school_admin" ? vm.scope.schoolId : null;
  const href = school
    ? `/admin/workspace/learning?school=${encodeURIComponent(school)}`
    : "/admin/workspace/learning";
  return (
    <section className={styles.card}>
      <h3 className={styles.kicker}>
        <BookOpen size={20} aria-hidden />
        {labels["Learning measures"]}
      </h3>
      {learningLimitations.map(([measure, reason]) => (
        <details key={measure} className={styles.measure}>
          <summary>
            <span>
              {labels[measure]}
              {reason === "levelGap" && <small> · {labels["By subject"]}</small>}
            </span>
            <span>{labels["Not available yet"]}</span>
          </summary>
          <p>{labels[reason]}</p>
          <Link href={href} className={styles.link}>
            {labels["Learning"]}
            <ArrowUpRight size={16} aria-hidden />
          </Link>
        </details>
      ))}
    </section>
  );
}

async function PlanReviews({ vm, labels }: Props) {
  const [t, format] = await Promise.all([getTranslations(), getFormatter()]);
  const kpi = vm.kpis.find((item) => item.id === "iep-reviews");
  const windows = directReviews(kpi);
  return (
    <section className={styles.card}>
      <h3 className={styles.kicker}>
        <CalendarDays size={20} aria-hidden />
        {labels["Plan reviews"]} · IEP
      </h3>
      {windows ? (
        <dl className={styles.reviews}>
          <div>
            <dt>{labels["Due in 30 days"]}</dt>
            <dd>{format.number(windows.due30)}</dd>
          </div>
          <div>
            <dt>{labels["Overdue"]}</dt>
            <dd data-late={windows.overdue > 0}>{format.number(windows.overdue)}</dd>
          </div>
        </dl>
      ) : (
        <p className={styles.notice}>
          {kpi && !isReadable(kpi.state) ? t(stateKeyOf(kpi.state)) : labels["Unavailable"]}
        </p>
      )}
      {kpi && (
        <details className={styles.source}>
          <summary>{labels["Source and limits"]}</summary>
          {windows && (
            <p>
              {windows.reviewMethod === "districtIep.canonical"
                ? labels["Annual IEP review"]
                : kpi.methodology && ft(t, kpi.methodology)}
            </p>
          )}
          <p>
            {ft(t, kpi.scope)} · {ft(t, kpi.period)}
          </p>
          {kpi.href && kpi.state !== "permission_limited" && (
            <Link href={kpi.href} className={styles.link}>
              {labels["Review deadlines"]}
            </Link>
          )}
        </details>
      )}
      {kpi && <Provenance kpi={kpi} />}
    </section>
  );
}

function Rollout({ vm, labels }: Props) {
  const district = vm.role === "district_admin";
  // The roster coverage ratio and unassigned count are not sync health.
  // Point to the authoritative consoles instead of implying a passing test.
  const checks = [
    { label: labels["Staff sign-in"], href: district ? "/admin/district/sso" : null },
    {
      label: labels["Roster sync"],
      href: district ? "/admin/district/integrations" : scopedHref("/admin/school/integrations", vm.scope),
    },
    { label: labels["Devices"], href: district ? "/admin/district/devices" : null },
  ];
  return (
    <section className={styles.card}>
      <h3 className={styles.kicker}>
        <Activity size={20} aria-hidden />
        {labels["Rollout health"]}
      </h3>
      <ul>
        {checks.map((row) => (
          <li key={row.label} className={styles.check}>
            <span>{row.label}</span>
            {row.href ? (
              <Link
                href={row.href}
                className={styles.link}
                aria-label={`${labels["View source"]} · ${row.label}`}
              >
                {labels["View source"]}
                <ArrowUpRight size={16} aria-hidden />
              </Link>
            ) : (
              <small>{labels["Not available yet"]}</small>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Headlines(props: Props) {
  return (
    <section className={styles.group}>
      <h2>{props.labels["Key figures"]}</h2>
      <div className={styles.headlines}>
        <LearningMeasures {...props} />
        <PlanReviews {...props} />
        <Rollout {...props} />
      </div>
    </section>
  );
}

async function masteryCopy() {
  const [result, t, format] = await Promise.all([districtSnapshot(), getTranslations(), getFormatter()]);
  const value = (cell?: Cell) =>
    typeof cell === "number"
      ? format.number(cell)
      : t(
          cell === "suppressed"
            ? "admin.dashboard.freshness.suppressedGroups"
            : "admin.dashboard.state.unavailable",
        );
  const stamp =
    result.state === "ready"
      ? [
          result.delayed && t("admin.dashboard.state.stale"),
          result.partial && t("admin.dashboard.state.partial"),
          t("admin.dashboard.freshness.dataFrom", {
            time: format.dateTime(new Date(result.generatedAt), { dateStyle: "medium", timeStyle: "short" }),
          }),
        ]
          .filter(Boolean)
          .join(" · ")
      : t(stateKeyOf(result.state));
  return { result, stamp, value };
}

export async function SchoolComparison({ labels }: { labels: Labels }) {
  const { result, stamp, value } = await masteryCopy();
  const rows = result.state === "ready" ? result.rows.filter((row) => row.label !== null) : [];
  return (
    <section className={styles.card} aria-labelledby="home-by-school">
      <h2 id="home-by-school">{labels["Learning by school"]}</h2>
      <p className={styles.notice}>{stamp}</p>
      {rows.length > 0 ? (
        <div className={styles.report} role="region" aria-labelledby="home-by-school" tabIndex={0}>
          <table>
            <caption>{labels.masteryDescription}</caption>
            <thead>
              <tr>
                <th scope="col">{labels.School}</th>
                <th scope="col">{labels.Independent}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  <th scope="row">
                    <bdi>{row.label}</bdi>
                  </th>
                  <td>{value(row.independent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        result.state === "ready" && <p className={styles.notice}>{labels.Unavailable}</p>
      )}
      {result.state !== "permission_limited" && (
        <Link className={styles.link} href="/admin/workspace/learning">
          {labels["View source"]}
        </Link>
      )}
    </section>
  );
}

export async function Briefing({ vm, labels }: Props) {
  const [{ result, stamp, value }, t, format] = await Promise.all([
    masteryCopy(),
    getTranslations(),
    getFormatter(),
  ]);
  const district = result.state === "ready" ? result.rows.find((row) => row.label === null) : null;
  const reviews = vm.kpis.find((k) => k.id === "iep-reviews");
  const windows = directReviews(reviews);
  const roster = vm.kpis.find((k) => k.id === "roster-health");
  return (
    <details className={styles.brief}>
      <summary>
        <NotebookText size={18} aria-hidden />
        {labels["District briefing"]}
      </summary>
      <div className={styles.pair}>
        <section className={styles.card}>
          <h3>{labels["Learning measures"]}</h3>
          <p>
            {result.state === "ready" && <strong>{value(district?.independent)} · </strong>}
            {labels.masteryDescription}
          </p>
          <p className={styles.notice}>{stamp}</p>
          {result.state !== "permission_limited" && (
            <Link href="/admin/workspace/learning" className={styles.link}>
              {labels.Learning}
            </Link>
          )}
        </section>
        <section className={styles.card}>
          <h3>{labels["Learners not measured yet"]}</h3>
          <p>
            {labels["Not available yet"]} · {labels.measurementGap}
          </p>
          <Link href="/admin/district/analytics" className={styles.link}>
            {labels["View source"]}
          </Link>
        </section>
        <section className={styles.card}>
          <h3>{labels["Plan reviews"]} · IEP</h3>
          {windows ? (
            <p>
              {labels["Due in 30 days"]} · {format.number(windows.due30)}
              <br />
              {labels.Overdue} · {format.number(windows.overdue)}
            </p>
          ) : (
            <p>{labels.Unavailable}</p>
          )}
          {reviews && <Provenance kpi={reviews} />}
          {reviews?.href && reviews.state !== "permission_limited" && (
            <Link href={reviews.href} className={styles.link}>
              {labels["Review deadlines"]}
            </Link>
          )}
        </section>
        <section className={styles.card}>
          <h3>{roster ? ft(t, roster.label) : labels["Rollout health"]}</h3>
          {roster && isReadable(roster.state) && roster.value !== null ? (
            <p>
              <bdi>{roster.value}</bdi> {roster.caption && ft(t, roster.caption)}
            </p>
          ) : (
            <p>{labels.Unavailable}</p>
          )}
          {roster && <Provenance kpi={roster} />}
          {roster?.href && roster.state !== "permission_limited" && (
            <Link href={roster.href} className={styles.link}>
              {labels["View source"]}
            </Link>
          )}
        </section>
      </div>
    </details>
  );
}
