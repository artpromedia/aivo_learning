"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, CircleDollarSign, Armchair, UsersRound } from "lucide-react";
import { formatMetricOr, METRIC_FORMATS } from "@aivo/admin-contracts/metric-format";
import type { DashboardValue } from "@aivo/admin-contracts";
import {
  AttentionStrip,
  DashboardState,
  KpiCard,
  KpiRow,
  RankedBars,
  RingChart,
  StackedBar,
  StatusPill,
  valueText,
  type AttentionItem,
} from "@aivo/admin-ui";
import { Button } from "@/components/primitives/Button";
import type { SponsorHomeData } from "@/app/admin/sponsor/sponsor-read";
import { homeLabels } from "./home/labels";
import type { SponsorWords } from "./sponsor-words";
import styles from "./SponsorHome.module.css";

type Ready = Extract<SponsorHomeData, { vm: object }>;
type Props = { locale: string; words: SponsorWords; data: SponsorHomeData };
type Issued = { code: string; redeemUrl: string };
const tones = { redeemed: "ok", issued: "neutral", expired: "warn", revoked: "danger" } as const;

function rank<T extends { value: DashboardValue }>(rows: T[]) {
  const score = ({ value }: T) => (value.state === "ok" ? value.value : -1);
  return [...rows].sort((a, b) => score(b) - score(a));
}

export function SponsorHome({ data, words, locale }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const refresh = () => start(() => router.refresh());
  const retry = (
    <Button variant="secondary" loading={pending} onClick={refresh}>
      {words.retry}
    </Button>
  );
  const { states } = homeLabels(locale);
  if (data.error) {
    return (
      <DashboardState
        state={data.error}
        message={states[data.error]}
        retry={data.error === "unavailable" ? retry : undefined}
      />
    );
  }
  return <Overview {...{ data, words, locale, refresh, pending, retry }} />;
}

function Overview({
  data,
  words: w,
  locale,
  refresh,
  pending,
  retry,
}: Omit<Props, "data"> & {
  data: Ready;
  refresh: () => void;
  pending: boolean;
  retry: React.ReactNode;
}) {
  const { vm, issues, overall, term } = data;
  const { labels, states, change } = homeLabels(locale);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<Issued[]>([]);
  const [result, setResult] = useState<"sent" | "uncertain" | null>(null);
  // The server passes only data and translated copy. Keep format functions
  // on this side of the client boundary for both chart and table views.
  const number = (n: number) => formatMetricOr(n, METRIC_FORMATS.count, locale, states.unavailable);
  const money = (n: number) =>
    formatMetricOr(n, { ...METRIC_FORMATS.usd, precision: 2 }, locale, states.unavailable);
  const percent = (n: number) => formatMetricOr(n, METRIC_FORMATS.percent, locale, states.unavailable);
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  const asOf = (at: string) => ({ at, label: when.format(new Date(at)) + " UTC" });
  const snapshot = { source: w.contract, period: w.snapshot, asOf: asOf(vm.asOf.at) };
  const chart = { states, labels, percent, format: number };
  const report = { ...chart, source: w.impact, period: w.window, asOf: asOf(data.impactAt ?? data.readAt) };
  const base = "/api/bff/billing/api/billing/sponsors/" + encodeURIComponent(vm.scope.tenantId);
  const latest =
    vm.voucherMix.basis.kind === "latest_rows"
      ? w.latest.replace("{n}", number(vm.voucherMix.basis.limit))
      : w.history;

  async function submit(input?: FormData) {
    if (busy || pending) return;
    setBusy(true);
    setResult(null);
    const count = Number(input?.get("count"));
    try {
      const response = await fetch(base + (input ? "/vouchers" : "/renewal-request"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          input
            ? { count, requireEligibilityAttestation: input.has("attest") }
            : { requestedSeats: Math.max(1, data.bought) },
        ),
      });
      if (!response.ok) throw new Error();
      const receipt = await response.json();
      if (input) {
        const issued: Issued[] = receipt?.vouchers;
        if (
          !Array.isArray(issued) ||
          issued.length !== count ||
          !issued.every((item) => typeof item?.code === "string" && typeof item.redeemUrl === "string")
        )
          throw new Error();
        setCodes((old) => [...issued, ...old]);
      } else {
        if (receipt?.ok !== true) throw new Error();
        setResult("sent");
      }
    } catch {
      setResult("uncertain");
    } finally {
      setBusy(false);
      refresh();
    }
  }

  const card = (id: string) => vm.kpis.find((k) => k.id === "sponsor_" + id)!;
  const remaining = term != null && term < 0 ? w.ended : w.term;
  const metrics = [
    [card("assigned_seats"), w.assigned, Armchair, number, w.snapshot],
    [card("active_learners"), w.active, UsersRound, number, w.window],
    [card("cost_per_active"), w.cost, CircleDollarSign, money, w.window],
    term == null
      ? ([card("dormant_seats"), w.dormant, Armchair, number, w.window] as const)
      : ([
          card("term_remaining"),
          remaining,
          CalendarDays,
          (v: number) => number(Math.abs(v)),
          w.snapshot,
        ] as const),
  ] as const;
  const notice = (id: string, label: string, n: number, severity: AttentionItem["severity"]): AttentionItem => ({
    id,
    label,
    count: { state: "ok", value: n },
    severity,
    renderLink: (body) => <a href={"#" + id}>{body}</a>,
  });
  const attention: [AttentionItem, ...AttentionItem[]] = [
    notice("renewal", w.pending, data.renewals, data.renewals ? "warning" : "notice"),
    notice("issue", w.available, data.available, "notice"),
  ];
  const warning = vm.attention.items.find((item) => item.id === "sponsor-term-renewal");
  if (warning && term != null) attention.push(notice("term", remaining, Math.abs(term), warning.severity));
  const attendance = rank(
    vm.cohorts.rows.map(({ id, label, sharePct }) => ({
      id,
      label,
      value: sharePct ?? { state: "unavailable" as const },
    })),
  );
  const failure = (title: string, state: "unavailable" | "permission_limited" | "not_configured") => (
    <DashboardState
      state={state}
      message={title + " · " + states[state]}
      retry={state === "unavailable" ? retry : undefined}
    />
  );

  return (
    <div className={styles.home} data-sponsor-home="v3">
      <header className={styles.header}>
        <div>
          <p>
            {w.title} · {w.window}
          </p>
          <h1>
            <bdi>{data.organization}</bdi>
          </h1>
        </div>
        <div className={styles.controls}>
          <Button variant="secondary" loading={pending} onClick={refresh}>
            {w.refresh}
          </Button>
          <a className={styles.primary} href="#issue">
            {w.issue}
          </a>
        </div>
      </header>
      <AttentionStrip
        {...snapshot}
        states={states}
        title={w.summary}
        format={number}
        severityLabels={{ notice: labels.tone.neutral, warning: labels.tone.warn, critical: labels.tone.danger }}
        result={{ state: "items", items: attention }}
      />
      <section aria-label={w.summary}>
        <KpiRow>
          {metrics.map(([metric, title, Icon, format, period]) => (
            <KpiCard
              key={metric.id}
              {...snapshot}
              {...{ states, labels, change, title, format, period, retry }}
              metric={{ ...metric, asOf: snapshot.asOf }}
              icon={<Icon size={20} aria-hidden />}
              changeUnit="absolute"
              formatChange={format}
            />
          ))}
        </KpiRow>
      </section>
      <div className={styles.pair}>
        {data.impactError ? (
          failure(w.attendance, data.impactError)
        ) : (
          <RankedBars
            {...report}
            title={w.attendance}
            format={percent}
            data={{ ...vm.cohorts, rows: attendance }}
            labels={{ ...labels, value: w.rate, category: w.group }}
          />
        )}
        <RingChart
          {...chart}
          {...snapshot}
          title={w.funded}
          labels={{ ...labels, value: w.assigned, total: w.funded }}
          data={{
            ...vm.seatRing,
            summary:
              w.assigned + " · " + valueText(vm.seatRing.value, number, states) + " / " + number(data.bought),
          }}
        />
      </div>
      <div className={styles.pair}>
        {data.impactError ? (
          failure(w.minutes, data.impactError)
        ) : (
          <RankedBars
            {...report}
            title={w.minutes}
            data={{ ...vm.cohorts, rows: rank(data.minutes) }}
            labels={{ ...labels, value: w.minutes, category: w.group }}
          />
        )}
        {data.voucherError ? (
          failure(w.mix, data.voucherError)
        ) : !issues?.length ? (
          <DashboardState state="empty" message={w.history + " · " + labels.empty} />
        ) : (
          <StackedBar
            {...chart}
            title={w.mix}
            source={w.history}
            period={w.snapshot}
            asOf={asOf(data.readAt)}
            basisLabel={latest}
            data={{
              ...vm.voucherMix,
              segments: vm.voucherMix.segments.map((part) => ({
                ...part,
                label: w[part.id as keyof typeof tones],
              })),
            }}
          />
        )}
      </div>
      <section id="issue" className={styles.panel}>
        <h2>{w.issue}</h2>
        <form
          className={styles.controls}
          onSubmit={(event) => {
            event.preventDefault();
            void submit(new FormData(event.currentTarget));
          }}
        >
          <label>
            {w.amount}
            <input name="count" type="number" required min={1} max={100} defaultValue={1} />
          </label>
          <label>
            <input type="checkbox" name="attest" />
            {w.attest}
          </label>
          <Button type="submit" disabled={busy || pending}>
            {w.submit}
          </Button>
        </form>
        {codes.length > 0 && (
          <ul aria-live="polite" dir="ltr">
            {codes.map(({ code, redeemUrl }) => (
              <li key={code}>
                <strong>{code}</strong> · <bdi>{redeemUrl}</bdi>
              </li>
            ))}
          </ul>
        )}
        {result === "uncertain" && <p role="alert">{w.uncertain}</p>}
      </section>
      <section className={styles.panel} id="renewal">
        <div className={styles.header}>
          <h2 id="term">{w.contract}</h2>
          <Button variant="secondary" disabled={busy || pending} onClick={() => void submit()}>
            {w.renew}
          </Button>
        </div>
        <p>
          {w.pending} · {number(data.renewals)} · {w.waiting} · {number(data.waiting)} · {w.dormant} ·{" "}
          {valueText(card("dormant_seats").figure, number, states)}
        </p>
        {result === "sent" && <p role="status">{w.sent}</p>}
      </section>
      {overall && (
        <section className={styles.panel}>
          <div className={styles.header}>
            <h2>{w.impact}</h2>
            <a href={base + "/impact-report?format=csv"}>{w.export}</a>
          </div>
          <div className={styles.scroll} role="region" aria-label={w.impact} tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>{w.group}</th>
                  <th>{w.learners}</th>
                  <th>{w.minutes}</th>
                  <th>{w.rate}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{w.all}</th>
                  <td>{valueText(overall.learners, number, states)}</td>
                  <td>{valueText(overall.minutes, number, states)}</td>
                  <td>{valueText(overall.attendance, percent, states)}</td>
                </tr>
                {vm.cohorts.rows.map((row, i) => (
                  <tr key={row.id}>
                    <th scope="row">
                      <bdi>{row.label}</bdi>
                    </th>
                    <td>{valueText(row.value, number, states)}</td>
                    <td>{valueText(data.minutes[i].value, number, states)}</td>
                    <td>{row.sharePct && valueText(row.sharePct, percent, states)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {!!issues?.length && (
        <section className={styles.panel}>
          <div className={styles.header}>
            <h2>{latest}</h2>
            {issues.length > 5 && (
              <Button variant="secondary" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                {expanded ? w.less : w.showAll}
              </Button>
            )}
          </div>
          <table>
            <thead>
              <tr>
                <th>{labels.date} (UTC)</th>
                <th>{w.tier}</th>
                <th>{w.mix}</th>
              </tr>
            </thead>
            <tbody>
              {issues.slice(0, expanded ? issues.length : 5).map(({ date, status, tier }, i) => (
                <tr key={i}>
                  <td>
                    <time dateTime={date}>{when.format(new Date(date))}</time>
                  </td>
                  <td>
                    <bdi>{tier}</bdi>
                  </td>
                  <td>
                    <StatusPill tone={tones[status]} label={w[status]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
