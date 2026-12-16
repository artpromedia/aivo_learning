"use client";

import { Activity, BookOpen, CalendarClock, GraduationCap, School, Users } from "lucide-react";
import {
  formatMetric,
  METRIC_FORMATS,
  RETURN_PARAM,
  withParams,
  type AdminReadState,
  type DashboardValue,
} from "@aivo/admin-contracts";
import { KpiCard, KpiRow, RankedBars, RingChart, StackedBar, TrendChart, valueText } from "@aivo/admin-ui";
import type {
  RebuiltDistrictHomeViewModel,
  RebuiltSchoolHomeViewModel,
  RebuiltSpedHomeViewModel,
} from "@/lib/admin-dashboard/rebuilt-homes";
import type { CustomerAdminScope } from "@/lib/admin-dashboard/types";
import { dashboardReturnPath, recordPath, scopedHref } from "@/lib/admin-dashboard/navigation";
import { homeCopy } from "./copy";
import { homeLabels } from "./labels";
import styles from "./Overview.module.css";

type Model = RebuiltDistrictHomeViewModel | RebuiltSchoolHomeViewModel | RebuiltSpedHomeViewModel;
type Props = {
  model: Model;
  scope: CustomerAdminScope;
  period: string;
  locale: string;
  trendState?: AdminReadState;
  rowsState?: AdminReadState;
  sessions?: boolean;
  windows?: boolean;
  completeMix?: boolean;
  reviewDays?: number[];
};

const names = {
  enrolled_learners: "enrolled",
  active_learners: "active",
  new_learners: "newLearners",
  active_schools: "schools",
  seat_utilization: "seats",
  compliance_score: "compliance",
  school_learners: "enrolled",
  school_active_learners: "active",
  school_completion_rate: "completion",
  school_teachers: "staff",
  school_overdue_reviews: "overdue",
  sped_active_ieps: "ieps",
  sped_reviews_overdue: "overdue",
  sped_reviews_due_30d: "due30",
  sped_active_interventions: "interventions",
  sped_consent_active: "consents",
  "district-sped-reviews": "upcoming",
  "district-roster-gaps": "roster",
  "district-compliance-setup": "setup",
  "school-overdue-iep": "overdue",
  "school-classes-support": "support",
  "sped-overdue": "overdue",
  "sped-due-7d": "due7",
  "sped-consent-pending": "consentGaps",
  mastery: "mastery",
  on_track: "onTrack",
  completion_rate: "completion",
  overdue: "late",
  due_7d: "week",
  due_30d: "month",
  due_120d: "later",
} as const satisfies Record<string, keyof ReturnType<typeof homeCopy>>;

const live = new Set(["active_learners", "new_learners", "school_active_learners", "school_completion_rate"]);
const needsWindows = new Set([
  "sped_active_ieps",
  "sped_reviews_overdue",
  "sped_reviews_due_30d",
  "school_overdue_reviews",
]);
const icons = [Users, Activity, BookOpen, School, CalendarClock, GraduationCap];
const unknown: DashboardValue = { state: "unavailable" };
export function Overview({
  model,
  scope,
  period,
  locale,
  trendState,
  rowsState,
  sessions,
  windows,
  completeMix,
  reviewDays,
}: Props) {
  const c = homeCopy(locale);
  const { states, labels, change } = homeLabels(locale);
  const label = (id: string) => c[names[id as keyof typeof names]] ?? states.unavailable;
  const count = (n: number) => formatMetric(n, METRIC_FORMATS.count, locale) ?? states.unavailable;
  const percent = (n: number) => formatMetric(n, METRIC_FORMATS.percent1, locale) ?? states.unavailable;
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const stamp = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
  const asOf = { at: model.asOf.at, label: stamp.format(new Date(model.asOf.at)) + " UTC" };
  const dates = (keys: readonly string[]) =>
    keys.map((key) => (Number.isFinite(Date.parse(key)) ? date.format(new Date(key)) : states.unavailable));
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const frame = { labels, states, asOf, period, source: c.analytics };
  const snapshot = { ...frame, period: c.snapshot };
  const queue =
    model.home === "district" ? undefined : recordPath("/admin/school", model.schoolId, "/sped?tab=deadlines");
  const from = dashboardReturnPath(scope, model.period);
  function destination(path?: string) {
    if (!path) return;
    if (path.startsWith("/admin/school/sped/reviews")) {
      const filter = new URLSearchParams(path.split("?")[1]).get("filter");
      return queue && filter ? queue + "&filter=" + encodeURIComponent(filter) : queue;
    }
    if (path === "/admin/district/billing" || path === "/admin/school/sped/consent") return;
    return scopedHref(path === "/admin/district/compliance" ? "/admin/compliance" : path, scope);
  }
  function link(path: string | undefined, text: string) {
    const href = destination(path);
    return href ? <a href={href}>{text}</a> : text;
  }
  function note(state?: AdminReadState) {
    return state && state !== "ok" ? states[state] : states.unavailable;
  }
  function cards(start: number, end: number) {
    return model.kpis.slice(start, end).map((k, i) => {
      const Icon = icons[start + i] ?? Activity;
      const isPlan = needsWindows.has(k.id);
      const title = sessions && k.id === "school_active_learners" ? c.sessions : label(k.id);
      const metric = {
        ...k,
        asOf,
        figure: isPlan && !windows && "value" in k.figure ? unknown : k.figure,
        comparison: k.comparison.kind === "real" ? { ...k.comparison, periodLabel: c.previous } : k.comparison,
        // Mastery percentages cannot represent a series of learner counts.
        series: k.id === "school_completion_rate" ? k.series : undefined,
      };
      const fmt = k.unit === "percent" ? percent : count;
      return (
        <KpiCard
          key={k.id}
          {...(live.has(k.id) ? frame : snapshot)}
          source={isPlan || model.home === "sped" ? c.records : c.analytics}
          {...{ metric, title, change }}
          format={fmt}
          icon={<Icon size={20} aria-hidden />}
          dates={metric.series && dates(metric.series.labels)}
          renderLink={(text) => link(k.href, text)}
          changeUnit="percent"
          formatChange={(n, unit) => (unit === "percent" ? percent(n) : fmt(n))}
        />
      );
    });
  }
  function rows() {
    if (model.home === "sped") return null;
    const district = model.home === "district";
    const title = district ? c.bySchool : c.classes;
    const panel = district ? model.learnersBySchool : model.classHealth;
    const data = {
      ...panel,
      rows: panel.rows.map((r) => ({
        ...r,
        label: district && !r.href ? c.other : r.label === "Unnamed school" ? c.unnamed : r.label,
        href: r.href && recordPath(district ? "/admin/district/schools" : "/admin/school/classes", r.id),
      })),
    };
    return rowsState === "ok" || rowsState === "empty" ? (
      <RankedBars
        {...snapshot}
        title={title}
        data={data}
        format={district ? count : percent}
        percent={percent}
        renderLink={(href, text) => (
          <a href={withParams(scopedHref(href, scope), { [RETURN_PARAM]: from })}>{text}</a>
        )}
      />
    ) : (
      <section className={styles.card}>
        <h2>{title}</h2>
        <p>{note(rowsState)}</p>
      </section>
    );
  }
  const attention = model.attention.items.filter((item) => windows || item.id !== "school-overdue-iep");
  const preview = model.home === "district" ? null : model.planReviewsQueue;
  return (
    <>
      {!!attention.length && (
        <section className={styles.strip} aria-label={c.attention}>
          <h2>{c.attention}</h2>
          {attention.map((a) => (
            <span key={a.id} data-severity={a.severity}>
              {link(a.href, label(a.id))}
              {a.count != null && <strong> · {count(a.count)}</strong>}
            </span>
          ))}
        </section>
      )}
      <KpiRow>{cards(0, 4)}</KpiRow>
      <div className={styles.grid}>
        {model.home !== "sped" &&
          (trendState === "ok" || trendState === "empty" ? (
            <TrendChart
              {...frame}
              title={model.home === "district" ? c.participation : c.completion}
              data={{ ...model.trend, series: model.trend.series.map((s) => ({ ...s, label: label(s.id) })) }}
              dates={dates(model.trend.labels)}
              format={percent}
            />
          ) : (
            <section className={styles.card}>
              <h2>{model.home === "district" ? c.participation : c.completion}</h2>
              <p>{note(trendState)}</p>
            </section>
          ))}
        {model.home === "district" ? (
          <RingChart
            {...snapshot}
            title={c.seats}
            data={{ ...model.seatRing, summary: c.seats }}
            format={count}
            percent={percent}
          />
        ) : model.home === "school" ? (
          rows()
        ) : completeMix ? (
          <StackedBar
            {...snapshot}
            title={c.deadlines}
            source={c.records}
            data={{
              ...model.reviewDeadlineMix,
              segments: model.reviewDeadlineMix.segments.map((s) => ({ ...s, label: label(s.id) })),
            }}
            basisLabel={c.queue}
            format={count}
            percent={percent}
          />
        ) : (
          <section className={styles.card}>
            <h2>{c.deadlines}</h2>
            <p>{states.unavailable}</p>
          </section>
        )}
        {model.home === "district" && rows()}
        {preview && (
          <section className={styles.card}>
            <h2>{c.queue}</h2>
            <p>
              {labels.total} ·{" "}
              {valueText(
                !windows && "value" in preview.totalObligations ? unknown : preview.totalObligations,
                count,
                states,
              )}
            </p>
            {preview.rows.length > 0 && (
              <ul className={styles.list}>
                {preview.rows.map((row, index) => {
                  const days = reviewDays?.[index];
                  const when =
                    typeof days === "number" && Number.isFinite(days)
                      ? relative.format(days, "day")
                      : states.unavailable;
                  return (
                    <li key={row.id}>
                      {link(row.href, c.review)}
                      <span data-tone={row.tone}>{when}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            {queue && (
              <a className={styles.open} href={queue}>
                {c.open}
              </a>
            )}
            <p>
              {c.records} · <time dateTime={asOf.at}>{asOf.label}</time>
            </p>
          </section>
        )}
        {model.kpis.length > 4 && <div className={styles.more}>{cards(4, model.kpis.length)}</div>}
      </div>
    </>
  );
}
