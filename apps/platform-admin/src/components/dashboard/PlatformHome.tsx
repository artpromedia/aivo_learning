import { KpiRow, StatusPill } from "@aivo/admin-ui";
import { Activity, ArrowRight, Building2, Cpu, GraduationCap, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { chartModel } from "@/lib/charts/command";
import { freshnessOf, isReadable, utcTime } from "@/lib/dashboard/provenance";
import type { AttentionItem, DashboardViewModel, KpiView, QueueView } from "@/lib/dashboard/types";
import { FreshnessBadge } from "@/components/ui/FreshnessBadge";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { Chart } from "./CommandChart";
import { DashboardToolbar, QuickActions } from "./DashboardToolbar";
import { DataProvenance } from "./DataProvenance";
import { InsightPanel } from "./InsightPanel";
import { RecentActivity } from "./RecentActivity";
import { RoleWorkQueue } from "./RoleWorkQueue";
import { SecondarySignals } from "./SecondarySignals";
import s from "./PlatformHome.module.css";

const symbols: Record<string, typeof Activity> = {
  learners: GraduationCap, "customer-orgs": Building2, "seat-utilization": Users,
  mrr: Wallet, "ai-spend": Cpu,
};

// The registry supplies display strings, including currencies and ratios.
// Never parse them back into numbers or manufacture a comparison or series.
function Measure({ kpi }: { kpi: KpiView }) {
  const t = useTranslations("platformOverview");
  const Icon = symbols[kpi.id] ?? Activity;
  const value = isReadable(kpi.state) ? kpi.value : null;
  const missing = kpi.state === "permission_limited" ? t("kpiNotIncluded")
    : kpi.state === "not_configured" ? t("integrationNotConfigured") : t("kpiUnavailable");
  return (
    <article className={`adu-base adu-card adu-kpi ${s.metric}`} data-e2e="kpi-card" data-status={kpi.status}>
      <h3>
        <span className="adu-icon"><Icon aria-hidden /></span>
        {kpi.href ? <Link href={kpi.href}>{kpi.label}<ArrowRight size={16} aria-hidden /></Link> : kpi.label}
      </h3>
      <div className="adu-figure">
        {value == null ? <span className="adu-unread">{missing}</span> : <strong><bdi>{value}</bdi></strong>}
      </div>
      <small>{kpi.periodLabel}{value != null && kpi.caption && <> · {kpi.caption}</>}</small>
      <details className={s.source} data-e2e="provenance">
        <summary>
          <FreshnessBadge freshness={freshnessOf(kpi.state)}
            asOf={kpi.sourceAsOf ? utcTime(kpi.sourceAsOf) : undefined} />
          <bdi>{kpi.source}</bdi>
        </summary>
        <small>{t("readFromSource", { time: utcTime(kpi.readAt) })} {t("utc")}</small>
        {kpi.sourceAsOf && <small>{t("source", { source: utcTime(kpi.sourceAsOf) })} {t("utc")}</small>}
        {kpi.methodology && <p>{kpi.methodology}</p>}
      </details>
    </article>
  );
}

function Alert({ item }: { item: AttentionItem }) {
  const t = useTranslations("platformOverview");
  const locale = useLocale();
  const severity = {
    critical: t("severityCritical"), high: t("severityWarning"),
    medium: t("severityWatch"), info: t("severityInfo"),
  };
  return (
    <li data-e2e="attention-item">
      <Link href={item.href}>
        <StatusPill label={severity[item.severity]}
          tone={item.severity === "critical" ? "danger" : item.severity === "high" ? "warn" : "neutral"} />
        <span>
          <strong>{item.title}{item.count != null && <> · <bdi>{new Intl.NumberFormat(locale).format(item.count)}</bdi></>}</strong>
          <small data-e2e="age">{item.consoleLabel} · {item.source}{item.age && <> · {item.age}</>}</small>
        </span>
        <ArrowRight size={18} aria-hidden />
      </Link>
    </li>
  );
}

// Case subjects and incident titles are free text. Keep the approved destination and status,
// but reserve the subject for the authorized case detail, including in ARIA.
function homeQueue(vm: DashboardViewModel, locale: string): QueueView | null {
  const { queue } = vm;
  if (!queue || (vm.role !== "support" && vm.role !== "care" && vm.role !== "security")) return queue;
  const ordinal = new Intl.NumberFormat(locale);
  return {
    ...queue,
    rows: queue.rows.map((row, index) => ({
      ...row,
      cells: row.cells.map((cell, column) => column === queue.identityColumn
        ? { ...cell, text: queue.columns[column] + " " + ordinal.format(index + 1) }
        : cell),
    })),
  };
}

export function PlatformHome({ vm, team }: { vm: DashboardViewModel; team: string }) {
  const t = useTranslations("platformOverview");
  const charts = useTranslations("platformB.common.charts");
  const locale = useLocale();
  const queue = homeQueue(vm, locale);
  const more = vm.attention.slice(3);
  const clear = vm.allClear && vm.snapshot.state === "live" && vm.snapshot.reporting > 0;
  return (
    <div className={s.home} data-platform-home="v3">
      <header className={s.header}>
        <h1>{vm.role === "super" ? t("title") : t("teamTitle", { team })}</h1>
        {vm.readOnly && <ReadOnlyPill />}
        <div className={s.actions}><QuickActions vm={vm} /></div>
      </header>
      <DashboardToolbar vm={vm} team={team} />
      <section className={s.attention}>
        <h2>{t("attentionTitle")}</h2>
        {vm.attention.length ? (
          <ul>{vm.attention.slice(0, 3).map(item => <Alert item={item} key={item.id} />)}</ul>
        ) : <p role="status">{clear ? t("allClear", { reporting: vm.snapshot.reporting }) : t("command.incomplete")}</p>}
        {more.length > 0 && (
          <details>
            <summary>{t("attentionTitle")} <bdi>+{new Intl.NumberFormat(locale).format(more.length)}</bdi></summary>
            <ul>{more.map(item => <Alert item={item} key={item.id} />)}</ul>
          </details>
        )}
      </section>
      {vm.kpis.length > 0 && (
        <section className={s.metrics}>
          <h2 className="sr-only">{t("keyMetrics")}</h2>
          <KpiRow>{vm.kpis.slice(0, 4).map(kpi => <Measure key={kpi.id} kpi={kpi} />)}</KpiRow>
        </section>
      )}
      {vm.panels.length > 0 && (
        <section>
          <h2 className="sr-only">{t("trendsDiagnostics")}</h2>
          <div className={s.panels}>
            {vm.panels.map(panel => {
              const model = !panel.reasonCode && chartModel(panel, locale);
              if (!model) return <InsightPanel key={panel.id} panel={panel} />;
              return (
                <Chart key={panel.id + vm.period} model={model} title={panel.title}
                  unit={panel.unit} period={panel.periodLabel} table={charts("viewTable")}
                  category={charts("category")} day={charts("day")}
                  expand={t("command.expand")} collapse={t("command.collapse")}>
                  <div className={s.insight}>
                    <span>{panel.insight}</span>
                    {panel.drill && <Link href={panel.drill.href}>{panel.drill.label}</Link>}
                  </div>
                  <DataProvenance className={s.stamp} state={panel.state} source={panel.source}
                    readAt={panel.readAt} sourceAsOf={panel.sourceAsOf} methodology={panel.methodology} />
                </Chart>
              );
            })}
          </div>
        </section>
      )}
      {vm.kpis.length > 4 && (
        <section className={s.metrics}>
          <h2 className="sr-only">{t("keyMetrics")}</h2>
          <KpiRow>{vm.kpis.slice(4).map(kpi => <Measure key={kpi.id} kpi={kpi} />)}</KpiRow>
        </section>
      )}
      {(queue || vm.activity) && (
        <div className={s.work}>
          {queue && <RoleWorkQueue queue={queue} />}
          {vm.activity && <RecentActivity activity={vm.activity} />}
        </div>
      )}
      <SecondarySignals signals={vm.signals} />
    </div>
  );
}
