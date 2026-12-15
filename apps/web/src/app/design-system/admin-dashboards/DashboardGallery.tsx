"use client";

import { useState } from "react";
import { LOCALE_NATIVE_NAMES, SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import type { DashboardValue, KpiSeries, SharedKpiFields } from "@aivo/admin-contracts/dashboard";
import { formatMetricOr, METRIC_FORMATS } from "@aivo/admin-contracts/metric-format";
import {
  AttentionStrip,
  Board,
  BoardCard,
  CountTiles,
  DashboardState,
  DonutChart,
  KpiCard,
  KpiRow,
  RankedBars,
  RingChart,
  StackedBar,
  StatusPill,
  TableHeader,
  Tabs,
  TrendChart,
} from "@aivo/admin-ui";
import { catalogs } from "./catalog";
import "./gallery.css";

// Internal demonstration only. No reads, tenant data, writes or stored preferences.
type Locale = keyof typeof catalogs;
const galleryLocales = SUPPORTED_LOCALES.filter((code) => code in catalogs);
const ok = (value: number): DashboardValue => ({ state: "ok", value });
const days = [
  "2026-12-04",
  "2026-12-05",
  "2026-12-06",
  "2026-12-07",
  "2026-12-08",
  "2026-12-09",
  "2026-12-10",
];
const weekly = (values: number[]): KpiSeries => ({
  granularity: "day",
  labels: days,
  points: values.map(ok),
});
const noComparison = { kind: "none", reason: "no_historical_snapshot" } as const;
const icons = {
  group:
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21v-2a7 5 0 0 1 14 0v2M16 3a4 4 0 0 1 0 8M18 14a6 6 0 0 1 4 6",
  school: "M2 20h20M4 20V9l8-5 8 5v11M10 20v-6h4v6M12 4V1M7 11h1m8 0h1",
  risk: "M12 3 2 21h20L12 3Zm0 7v4m0 3v.1",
  check: "M21 12a9 9 0 1 1-9-9h2M8 11l4 4 9-10",
};
function icon(id: keyof typeof icons) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[id]} />
    </svg>
  );
}

export default function DashboardGallery() {
  const [locale, setLocale] = useState<Locale>("en");
  const { copy: t } = catalogs[locale];
  return (
    <div className="adu-gallery" lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <header>
        <div>
          <strong>{t.sample}</strong>
          <h1>{t.heading}</h1>
        </div>
        <label>
          {t.language}
          <select value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
            {galleryLocales.map((code) => (
              <option lang={code} key={code} value={code}>
                {LOCALE_NATIVE_NAMES[code]}
              </option>
            ))}
          </select>
        </label>
      </header>
      <Examples key={locale} locale={locale} />
    </div>
  );
}

// These local examples replace their own action buttons on success. Keep
// keyboard users at the heading of the example they just changed.
function focusExample(button: HTMLButtonElement) {
  const heading = button.closest("figure, article, section")?.querySelector<HTMLElement>("h2, h3");
  if (heading) {
    heading.tabIndex = -1;
    heading.focus();
  }
}

// The sample has one allowed move. Its trigger disappears in the final stage.
function focusReset(button: HTMLButtonElement | null) {
  button?.focus();
}

function Examples({ locale }: { locale: Locale }) {
  const { states, labels, copy: t, change } = catalogs[locale];
  const [filter, setFilter] = useState("all");
  const [filterOpen, setFilterOpen] = useState(true);
  const [tab, setTab] = useState("notifications");
  const [moved, setMoved] = useState(false);
  const [recovered, setRecovered] = useState(false);
  const [hasCapacity, setHasCapacity] = useState(false);

  const number = (v: number) => formatMetricOr(v, METRIC_FORMATS.count, locale, states.unavailable);
  const percent = (v: number) => formatMetricOr(v, METRIC_FORMATS.percent, locale, states.unavailable);
  const date = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(iso));
  const dates = days.map((day) => date(day, { month: "short", day: "numeric" }));
  const period = `${dates[0]} – ${dates[6]} (UTC)`;
  const asOf = (at: string) => ({
    at,
    label: `${t.asOf} ${date(at, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })} UTC`,
  });
  const source = { source: t.roster, period, asOf: asOf("2026-12-11T09:12:00Z") };
  const frame = { ...source, labels, states, format: number, percent };
  const severityLabels = { critical: t.critical, warning: t.warning, notice: t.notice };
  const attention = {
    ...source,
    source: t.register,
    states,
    severityLabels,
    format: number,
    title: t.attention,
  };
  const earlier = {
    kind: "real",
    windowStart: "2026-11-27T00:00:00Z",
    windowEnd: "2026-12-04T00:00:00Z",
    periodLabel: `${t.earlier} (UTC)`,
  } as const;
  const completion = weekly([66, 77, 74, 82, 71, 84, 88]);
  const cards: Array<{ title: string; glyph: keyof typeof icons; metric: SharedKpiFields }> = [
    {
      title: t.enrolled,
      glyph: "group",
      metric: { figure: ok(8640), direction: "neutral", comparison: noComparison },
    },
    {
      title: t.active,
      glyph: "school",
      metric: { figure: ok(12), direction: "neutral", comparison: noComparison },
    },
    {
      title: t.risk,
      glyph: "risk",
      metric: {
        figure: ok(8),
        direction: "down_good",
        comparison: { ...earlier, previousValue: 5, deltaAbsolute: 3, deltaPct: 60 },
        series: weekly([4, 5, 6, 4, 9, 8, 8]),
      },
    },
    {
      title: t.complete,
      glyph: "check",
      metric: {
        figure: ok(80),
        direction: "up_good",
        comparison: { ...earlier, previousValue: 75, deltaAbsolute: 5, deltaPct: 6.666666666666667 },
        series: completion,
      },
    },
  ];
  const exampleFigures: Array<{
    title: string;
    source: string;
    glyph: keyof typeof icons;
    figure: DashboardValue;
  }> = [
    {
      title: t.enrolled,
      source: t.roster,
      glyph: "group",
      figure: { state: "withheld", reason: "small_group" },
    },
    {
      title: t.complete,
      source: t.lessons,
      glyph: "check",
      figure: { state: "withheld", reason: "protects_other_group" },
    },
    {
      title: t.overdue,
      source: t.register,
      glyph: "risk",
      figure: { state: "withheld", reason: "below_source_threshold" },
    },
    {
      title: t.active,
      source: t.roster,
      glyph: "school",
      figure: recovered ? ok(12) : { state: "unavailable" },
    },
    { title: t.assigned, source: t.roster, glyph: "group", figure: { state: "estimated", value: 1080 } },
    { title: t.placement, source: t.register, glyph: "risk", figure: { state: "permission_limited" } },
    { title: t.vouchers, source: t.vouchers, glyph: "school", figure: { state: "not_configured" } },
  ];
  const retry = (
    <button
      type="button"
      onClick={(event) => {
        focusExample(event.currentTarget);
        setRecovered(true);
      }}
    >
      {t.retry}
    </button>
  );
  const stages = [
    { id: "planning", label: t.planning },
    { id: "launch", label: t.launch },
  ];
  const rows = [
    { id: "overdue", label: t.overdue, count: 12 },
    { id: "soon", label: t.soon, count: 18 },
  ];
  return (
    <>
      <section className="adu-exhibit" aria-label={t.admin}>
        <AttentionStrip
          {...attention}
          result={{
            state: "items",
            items: [
              {
                id: "late",
                severity: "critical",
                count: ok(12),
                label: t.overdue,
                renderLink: (body) => <a href="#queue">{body}</a>,
              },
              {
                id: "soon",
                severity: "warning",
                count: ok(18),
                label: t.soon,
                renderLink: (body) => <a href="#queue">{body}</a>,
              },
            ],
          }}
        />
        <KpiRow>
          {cards.map(({ title, glyph, metric }) => (
            <KpiCard
              key={glyph}
              {...frame}
              source={glyph === "check" ? t.lessons : source.source}
              icon={icon(glyph)}
              title={title}
              metric={metric}
              change={change}
              dates={dates}
              format={glyph === "check" ? percent : number}
              changeUnit={glyph === "check" ? "percent" : "absolute"}
              formatChange={(v, unit) =>
                unit === "percent"
                  ? formatMetricOr(v, METRIC_FORMATS.percent1, locale, states.unavailable)
                  : number(v)
              }
            />
          ))}
        </KpiRow>
        <div className="adu-main-pair">
          <TrendChart
            {...frame}
            source={t.lessons}
            title={t.trend}
            dates={dates}
            format={percent}
            data={{
              kind: "trend",
              variant: "area",
              granularity: "day",
              labels: days,
              series: [
                { id: "completion", label: t.complete, points: completion.points, direction: "up_good" },
                {
                  id: "onTrack",
                  label: t.onTrack,
                  points: [ok(46), ok(51), { state: "empty" }, ok(54), ok(50), ok(61), ok(66)],
                  direction: "up_good",
                },
              ],
            }}
          />
          <RingChart
            {...frame}
            title={t.capacity}
            data={{
              kind: "ring",
              value: ok(8640),
              total: ok(10800),
              pct: ok(80),
              summary: `${t.assigned} · \u2066${number(8640)} / ${number(10800)}\u2069`,
            }}
          />
        </div>
        <div className="adu-pair">
          <RankedBars
            {...frame}
            title={t.bySchool}
            data={{
              kind: "ranked_rows",
              direction: "neutral",
              rows: [
                { id: "a", label: "Maple Ridge", value: ok(1080) },
                { id: "b", label: "Northgate", value: ok(994) },
                { id: "c", label: "Birch Hill", value: ok(937) },
                { id: "d", label: "Oak Falls", value: ok(874) },
              ],
            }}
          />
          <DonutChart
            {...frame}
            title={t.classes}
            basisLabel={labels.total}
            data={{
              kind: "stacked_bar",
              total: ok(24),
              basis: { kind: "complete" },
              segments: [
                { id: "ok", label: t.onTrack, value: ok(13), tone: "ok" },
                { id: "risk", label: t.risk, value: ok(8), tone: "warn" },
                { id: "help", label: t.support, value: ok(3), tone: "danger" },
              ],
            }}
          />
          <StackedBar
            {...frame}
            title={t.vouchers}
            source={t.vouchers}
            basisLabel={t.latest}
            data={{
              kind: "stacked_bar",
              basis: { kind: "latest_rows", limit: 200 },
              total: ok(200),
              segments: [
                { id: "redeemed", label: t.redeemed, value: ok(154), tone: "ok" },
                { id: "available", label: t.available, value: ok(46), tone: "neutral" },
              ],
            }}
          />
          <RingChart
            {...frame}
            title={t.placement}
            retry={
              !hasCapacity && (
                <button
                  type="button"
                  onClick={(event) => {
                    focusExample(event.currentTarget);
                    setHasCapacity(true);
                  }}
                >
                  {t.retry}
                </button>
              )
            }
            data={
              hasCapacity
                ? {
                    kind: "ring",
                    value: ok(582),
                    total: ok(600),
                    pct: ok(97),
                    summary: `${t.assigned} · \u2066${number(582)} / ${number(600)}\u2069`,
                  }
                : {
                    kind: "ring",
                    value: ok(582),
                    total: { state: "unavailable" },
                    pct: { state: "unavailable" },
                    summary: "",
                  }
            }
          />
        </div>
      </section>
      <section className="adu-exhibit" id="queue" aria-label={t.reviews}>
        <TableHeader
          title={t.reviews}
          filter={{
            label: t.filter,
            controls: "review-options",
            expanded: filterOpen,
            onToggle: () => setFilterOpen(!filterOpen),
          }}
          seeAll={
            <button
              type="button"
              onClick={() => {
                setFilterOpen(true);
                setFilter("all");
              }}
            >
              {t.see}
            </button>
          }
        />
        <div id="review-options" hidden={!filterOpen}>
          <CountTiles
            label={t.reviews}
            selected={filter}
            allId="all"
            onSelect={setFilter}
            states={states}
            format={number}
            items={[
              { id: "all", label: t.all, count: ok(30) },
              ...rows.map((row) => ({ ...row, count: ok(row.count) })),
            ]}
          />
        </div>
        <div className="adu-gallery-status" aria-live="polite">
          {rows
            .filter((row) => filter === "all" || filter === row.id)
            .map((row) => (
              <StatusPill
                key={row.id}
                tone={row.id === "overdue" ? "danger" : "warn"}
                label={`${row.label} · ${number(row.count)}`}
              />
            ))}
        </div>
        <section>
          <Board
            title={t.rollout}
            empty={labels.empty}
            announcement={moved ? `Birch Hill · ${t.launch}` : undefined}
            stages={stages.map((stage, i) => {
              const here = moved === Boolean(i);
              return {
                ...stage,
                count: number(here ? 1 : 0),
                cards: here
                  ? [
                      <BoardCard
                        key="birch"
                        title="Birch Hill"
                        move={
                          moved
                            ? undefined
                            : {
                                label: t.move,
                                accessibleLabel: `${t.move} · Birch Hill`,
                                destinations: [stages[1]],
                                onMove: () => setMoved(true),
                              }
                        }
                      >
                        <StatusPill label={stage.label} tone={moved ? "ok" : "neutral"} />
                      </BoardCard>,
                    ]
                  : [],
              };
            })}
          />
          {moved && (
            <button
              ref={focusReset}
              className="adu-reset"
              type="button"
              onClick={(event) => {
                focusExample(event.currentTarget);
                setMoved(false);
              }}
            >
              {t.reset}
            </button>
          )}
        </section>
        <Tabs
          label={t.settings}
          selected={tab}
          onSelect={setTab}
          items={[
            {
              id: "notifications",
              label: t.notifications,
              panel: (
                <label>
                  <input type="checkbox" defaultChecked /> {t.overdue}
                </label>
              ),
            },
            { id: "privacy", label: t.privacy, panel: <p>{states.protects_other_group}</p> },
          ]}
        />
      </section>
      <section className="adu-exhibit" aria-label={t.states}>
        <h2>{t.states}</h2>
        <AttentionStrip
          {...attention}
          title={t.attention + " · " + t.states}
          result={{ state: "clear", message: t.clear }}
        />
        <KpiRow>
          {exampleFigures.map(({ title, source, glyph, figure }) => (
            <KpiCard
              {...frame}
              key={title}
              title={title}
              source={source}
              icon={icon(glyph)}
              change={change}
              formatChange={number}
              changeUnit="absolute"
              retry={retry}
              metric={{
                direction: "neutral",
                comparison:
                  figure.state === "withheld"
                    ? { kind: "none", reason: "window_withheld" }
                    : figure.state === "ok" || figure.state === "estimated"
                      ? noComparison
                      : { kind: "none", reason: "source_unreadable" },
                figure,
              }}
            />
          ))}
        </KpiRow>
        <DashboardState state="empty" message={states.empty} />
        <DashboardState state="partial" message={states.partial} {...source}>
          <StatusPill label={t.roster} tone="ok" />
        </DashboardState>
        <DashboardState
          state="stale"
          message={states.stale}
          {...source}
          asOf={asOf("2026-12-09T11:32:00Z")}
        >
          <StatusPill label={t.register} tone="warn" />
        </DashboardState>
        {recovered ? (
          <button
            className="adu-reset"
            type="button"
            onClick={(event) => {
              focusExample(event.currentTarget);
              setRecovered(false);
            }}
          >
            {t.reset}
          </button>
        ) : (
          <DashboardState state="unavailable" message={states.unavailable} retry={retry} />
        )}
        <DashboardState state="loading" message={t.loading} />
      </section>
    </>
  );
}
