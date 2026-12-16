"use client";

import { Activity, BookOpen, CalendarClock, GraduationCap, Users } from "lucide-react";
import { formatMetric, METRIC_FORMATS } from "@aivo/admin-contracts";
import { KpiCard, KpiRow, StackedBar, valueText } from "@aivo/admin-ui";
import type { RebuiltSpedHomeViewModel } from "@/lib/admin-dashboard/rebuilt-homes/sped-home";
import type { CustomerAdminScope } from "@/lib/admin-dashboard/types";
import { recordPath, scopedHref } from "@/lib/admin-dashboard/navigation";
import { homeCopy } from "./copy";
import { homeLabels } from "./labels";
import styles from "./Overview.module.css";

type Props = {
  model: RebuiltSpedHomeViewModel;
  scope: CustomerAdminScope;
  locale: string;
  completeMix: boolean;
  reviewDays: number[];
  asOf: string;
};

const names = {
  sped_active_ieps: "ieps",
  sped_reviews_overdue: "overdue",
  sped_reviews_due_30d: "due30",
  sped_active_interventions: "interventions",
  sped_consent_active: "consents",
  "sped-overdue": "overdue",
  "sped-due-7d": "due7",
  "sped-consent-pending": "consentGaps",
  overdue: "late",
  due_7d: "week",
  due_30d: "month",
  due_120d: "later",
} as const satisfies Record<string, keyof ReturnType<typeof homeCopy>>;

const icons = [Users, CalendarClock, BookOpen, Activity, GraduationCap];

export function Overview({ model, scope, locale, completeMix, reviewDays, asOf }: Props) {
  const c = homeCopy(locale);
  const { states, labels, change } = homeLabels(locale);
  const label = (id: string) => c[names[id as keyof typeof names]] ?? states.unavailable;
  const count = (n: number) => formatMetric(n, METRIC_FORMATS.count, locale) ?? states.unavailable;
  const percent = (n: number) => formatMetric(n, METRIC_FORMATS.percent1, locale) ?? states.unavailable;
  const stamp = new Intl.DateTimeFormat(locale, {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  });
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const snapshot = {
    labels, states, period: c.snapshot, source: c.records,
    asOf: { at: asOf, label: stamp.format(new Date(asOf)) + " UTC" },
  };
  const queue = recordPath("/admin/school", model.schoolId, "/sped?tab=deadlines");
  function destination(path?: string) {
    if (!path) return;
    if (path.startsWith("/admin/school/sped/reviews")) {
      const filter = new URLSearchParams(path.split("?")[1]).get("filter");
      return queue && filter ? queue + "&filter=" + encodeURIComponent(filter) : queue;
    }
    return scopedHref(path, scope);
  }
  function link(path: string | undefined, text: string) {
    const href = destination(path);
    return href ? <a href={href}>{text}</a> : text;
  }
  const cards = model.kpis.map((k, i) => {
    const Icon = icons[i] ?? Activity;
    const at = k.figure.state === "stale" ? k.figure.snapshotAt : (k.asOf?.at ?? model.asOf.at);
    return (
      <KpiCard
        key={k.id}
        {...snapshot}
        title={label(k.id)}
        metric={{ ...k, asOf: { at, label: stamp.format(new Date(at)) + " UTC" } }}
        format={count}
        change={change}
        icon={<Icon size={20} aria-hidden />}
        renderLink={(text) => link(k.href, text)}
        changeUnit="absolute"
        formatChange={count}
      />
    );
  });
  const attention = model.attention.items.filter((item) => completeMix || item.id === "sped-consent-pending");
  const preview = model.planReviewsQueue;
  const total = valueText(preview.totalObligations, count, states);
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
      <KpiRow>{cards.slice(0, 4)}</KpiRow>
      <div className={styles.grid}>
        {completeMix ? (
          <StackedBar
            {...snapshot}
            title={c.deadlines}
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
            <p>{preview.totalObligations.state === "ok" ? states.unavailable : total}</p>
          </section>
        )}
        <section className={styles.card}>
          <h2>{c.queue}</h2>
          <p>{labels.total} · {total}</p>
          {preview.rows.length > 0 && (
            <ul className={styles.list}>
              {preview.rows.map((row, index) => {
                const days = reviewDays[index];
                const overdue = days < 0;
                const when = !Number.isFinite(days) ? states.unavailable
                  : overdue && days > -1 ? c.overdueStatus : relative.format(Math.round(days), "day");
                return (
                  <li key={row.id}>
                    {link(overdue ? preview.queueHref + "?filter=overdue" : row.href, c.review)}
                    <span data-tone={overdue ? "danger" : row.tone}>{when}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {queue && <a className={styles.open} href={queue}>{c.open}</a>}
          <p>{c.records} · <time dateTime={asOf}>{snapshot.asOf.label}</time></p>
        </section>
        {cards.length > 4 && <div className={styles.more}>{cards.slice(4)}</div>}
      </div>
    </>
  );
}
