import Link from "next/link";
import { Activity, ArrowUpRight, Building2, CalendarDays, CircleCheck, Cpu, GraduationCap, Wallet, TriangleAlert, Users } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { PlatformSessionView } from "@/lib/auth/console";
import { chartModel } from "@/lib/charts/command";
import { readDashboardSources } from "@/lib/dashboard/build-dashboard";
import { commandReaders } from "@/lib/dashboard/command-read";
import { commandModel } from "@/lib/dashboard/command";
import type { RegistryTranslator } from "@/lib/dashboard/registry";
import { ageBetween, utcTime } from "@/lib/dashboard/provenance";
import { PERIODS, type KpiView, type Period } from "@/lib/dashboard/types";
import { Chart } from "./CommandChart";
import { Emblem } from "./Emblem";
import { RecentActivity } from "./RecentActivity";
import { RefreshButton } from "./RefreshButton";
import { RoleWorkQueue } from "./RoleWorkQueue";
import s from "./Command.module.css";

type Stamp = Pick<KpiView, "state"|"source"|"readAt"|"sourceAsOf">;
const symbols: Record<string, typeof Activity> = {
  learners:GraduationCap, "customer-orgs":Building2, "services-healthy":CircleCheck,
  "seat-utilization":Users,mrr:Wallet,"ai-spend":Cpu,
};

export async function CommandHome({session,period}:{session:PlatformSessionView;period:Period}) {
  const [bag,locale,t,registry,common,jobs] = await Promise.all([
    readDashboardSources(session,period,commandReaders), getLocale(), getTranslations("platformOverview"),
    getTranslations("platformB.dashboardRegistry"), getTranslations("platformB.common"),getTranslations("platformB.jobs"),
  ]);
  const copy = (key:string) => (t as unknown as RegistryTranslator)("command."+key);
  const vm = commandModel({
    role:session.role,permissions:session.permissions,operator:{operatorId:session.operatorId,email:session.email},
    period,bag,readAt:new Date().toISOString(),
  },locale,registry as unknown as RegistryTranslator,copy);
  const fmt = new Intl.NumberFormat(locale);
  const reporting = t("snapshotReporting",{reporting:fmt.format(vm.snapshot.reporting),total:fmt.format(vm.snapshot.total)});
  const severity = {critical:t("severityCritical"),high:registry("status.high"),medium:t("severityWatch"),info:t("severityInfo")};
  const states = {
    ok:t("snapshotLive"),empty:t("noDataInWindow"),stale:t("snapshotStale"),partial:t("snapshotPartial"),
    estimated:t("freshnessEstimated"),unavailable:t("snapshotUnavailable"),
    not_configured:t("integrationNotConfigured"),permission_limited:t("dataPermissionLimited"),
  };
  function stamp(item:Stamp) {
    const age = ageBetween(item.sourceAsOf,item.readAt);
    return <div className={s.stamp} data-e2e="provenance" data-state={item.state}>
      <bdi>{item.source}</bdi> · <time dateTime={item.readAt}>{utcTime(item.readAt)} {t("utc")}</time>
      <br/><span data-e2e="age">{age ? copy("age")+" "+age : copy("unknownAge")}</span> · {states[item.state]}
    </div>;
  }
  const snapshot = {live:t("snapshotLive"),partial:t("snapshotPartial"),stale:t("snapshotStale"),unavailable:t("snapshotUnavailable")};
  return <div className={s.home}>
    <header className={s.row}>
      <div><h1>{session.role === "super" ? t("title") : t("teamTitle",{team:t(`team.${session.role}`)})}</h1>
        <div className={s.clock} data-e2e="read-at"><CalendarDays size={15} aria-hidden/>
          <time dateTime={vm.snapshot.readAt}>{new Intl.DateTimeFormat(locale,{timeZone:"UTC",dateStyle:"medium",timeStyle:"short"}).format(Date.parse(vm.snapshot.readAt))} {t("utc")}</time>
          <b>{snapshot[vm.snapshot.state]}</b> · {reporting}
        </div>
      </div>
      <div className={s.tools}>
        {vm.periodAware && <nav aria-label={t("periodLabel")}>{PERIODS.map(p =>
          <Link key={p} aria-current={period === p ? "true" : undefined} href={"/platform?period="+p}>{t(`period.${p}`)}</Link>
        )}</nav>}
        <RefreshButton snapshotLabel={reporting}/>
        {vm.readOnly ? <strong>{common("readOnly")}</strong> : vm.quickActions.map(a =>
          <Link key={a.href} href={a.href}>{a.label} ↗</Link>)}
      </div>
    </header>
    {vm.readOnly && bag.jobs && <p className={s.notice}>{jobs("subtitle")}</p>}
    {bag.support && <p>{copy("scope")}</p>}
    <section>
      <h2>{t("attentionTitle")}{vm.attention.length > 0 && <small>{t("attentionContext",{count:vm.attentionCount})}</small>}</h2>
      {vm.attention.length ? <div className={s.alerts}>{vm.attention.map(a =>
        <article key={a.id} data-e2e="attention-item" className={s.alert}>
          <Emblem href={a.href}/>
          <div><strong><TriangleAlert size={14} aria-hidden/>{severity[a.severity]}</strong> {a.consoleLabel}</div>
          <h3>{a.count != null && <b>{fmt.format(a.count)}</b>}{a.title}</h3>
          {stamp(a)}
          <Link href={a.href} aria-label={a.title+" · "+a.consoleLabel}>{a.consoleLabel}<ArrowUpRight size={20} aria-hidden/></Link>
        </article>)}</div>
        : <p className={s.notice}>{vm.allClear ? t("allClear",{reporting:vm.snapshot.reporting}) : copy("incomplete")}</p>}
    </section>
    {vm.kpis.length > 0 && <section><h2>{t("keyMetrics")}</h2>
      <div className={s.kpis}>{vm.kpis.map(k => {
        const Icon = symbols[k.id] ?? Activity;
        return <article data-e2e="kpi-card" key={k.id}>
          <h3 className={s.row}>{k.href ? <Link href={k.href}>{k.label} ↗</Link> : k.label}<Icon size={17} aria-hidden/></h3>
          <b className={s.amount}>{k.value ?? "—"}</b>
          <small>{k.periodLabel}{k.caption && " · "+k.caption}</small>
          {stamp(k)}
          {k.methodology && <details><summary>{t("methodology")}</summary>{k.methodology}</details>}
        </article>;
      })}</div>
    </section>}
    {vm.panels.length > 0 && <section><h2>{t("trendsDiagnostics")}</h2>
      <div className={s.panels} data-count={vm.panels.length}>
        {vm.panels.map(panel => {
          const model = chartModel(panel,locale);
          return model ? <Chart key={panel.id+"-"+period} title={panel.title} model={model} unit={panel.unit} period={panel.periodLabel}
            table={common("charts.viewTable")} day={common("charts.day")} category={common("charts.category")}
            expand={copy("expand")} collapse={copy("collapse")}>
              {stamp(panel)}
            </Chart> : <article className={s.panel} key={panel.id}><h3>{panel.title}</h3>
              <small>{panel.periodLabel} · {panel.unit}</small>
              <p>{panel.state === "ok" || panel.reasonCode ? common("charts.incomplete") : states[panel.state]}</p>
              {stamp(panel)}
            </article>;
        })}
      </div>
    </section>}
    <div className={s.queues}>
      {vm.queue && <div><RoleWorkQueue queue={vm.queue}/>{stamp(vm.queue)}</div>}
      {vm.activity && <div><RecentActivity activity={vm.activity}/>{stamp(vm.activity)}</div>}
    </div>
    {vm.sources.length > 0 && <details className={s.signals}>
      <summary>{t("allPlatformSignals")}</summary>
      {vm.signals.map(item => <div className={s.row} key={item.label}><b>{item.label} · {item.value}</b>{stamp(item)}</div>)}
      {vm.sources.map((source,index) => <div className={s.row} key={index}>
        {stamp(source)}<bdi>{source.reasonCode ?? source.missingSources?.join(", ")}</bdi>
      </div>)}
    </details>}
  </div>;
}
