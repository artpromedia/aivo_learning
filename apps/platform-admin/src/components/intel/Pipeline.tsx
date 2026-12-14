import type { PlatformPipelineStage } from "@aivo/admin-contracts";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import {
  Activity, ArrowRight, Box, ClipboardCheck, Database, Flag, Layers,
  LayoutGrid, LineChart, RefreshCw, ScrollText, ShieldCheck, TriangleAlert,
} from "lucide-react";
import type { PlatformSessionView } from "@/lib/auth/console";
import { intelAccess } from "@/lib/platform-api/intel-access";
import { IntelOrigin } from "./IntelOrigin";
import { readPipeline } from "@/lib/platform-api/intel-counts";
import { readStage, type Evidence } from "@/lib/platform-api/intel-pipeline";
import css from "./Pipeline.module.css";

const icons = {
  sources: Database, sync: RefreshCw, review: ClipboardCheck, licenses: ScrollText,
  datasets: Layers, campaigns: Flag, evals: LineChart, deployments: Box,
  policy: ShieldCheck, alerts: TriangleAlert,
};

export async function IntelTabs({ current }: { current: "pipeline" | "adaptive-health" | "capabilities" }) {
  const t = await getTranslations("platformB.pipeline");
  return <nav aria-label={t("title")} className={css.tabs}>
    <Link href="/platform/intel" prefetch={false} aria-current={current === "pipeline" ? "page" : undefined}>{t("pipeline")}</Link>
    <Link href="/platform/intel/adaptive-health" prefetch={false} aria-current={current === "adaptive-health" ? "page" : undefined}>
      <Activity aria-hidden size={18} />{t("health")}
    </Link>
    <Link href="/platform/intel/capabilities" prefetch={false} aria-current={current === "capabilities" ? "page" : undefined}>
      <LayoutGrid aria-hidden size={18} />{t("capabilities")}
    </Link>
  </nav>;
}

export async function PipelineHeader({ view, selected }: {
  view: PlatformSessionView; selected: PlatformPipelineStage;
}) {
  const t = await getTranslations("platformB.pipeline");
  const table = await getTranslations("platformB.common.charts");
  const access = intelAccess(view);
  const items = await readPipeline(access);
  const copy = await getTranslations("platformB.pipelineSummary");
  return <div className={css.root}>
    <IntelTabs current="pipeline" />
    <form method="get" action="/platform/intel" aria-label={t("pipeline")} className={css.stages}>
      {items.map(({stage, result}) => {
        const Icon = icons[stage];
        return <div className={css.step} data-current={selected === stage} key={stage}>
          <button type="submit" id={`intel-${stage}`} name="stage" value={stage}
            formAction={`/platform/intel#intel-${stage}`} aria-pressed={stage === selected}>
            <span><Icon size={19} aria-hidden /></span>{t(stage)}
          </button>
          <strong>{result.data?.count ?? "—"}</strong>
          <small data-state={result.state}>{result.data?.worst ? copy(result.data.worst) : t(result.state)}</small>
        </div>;
      })}
    </form>
    <details className={css.summary}>
      <summary>{copy("coverage")} <span>{table("viewTable")}</span></summary>
      <table className={css.grid} aria-label={t("pipeline")}>
        <thead><tr><th scope="col">{t("stage")}</th><th scope="col">{table("count")}</th>
          <th scope="col">{t("risk")}</th><th scope="col">{t("state")}</th></tr></thead>
        <tbody>{items.map(({stage, result}) => <tr key={stage}>
          <th scope="row">{t(stage)}</th><td data-label={table("count")}>{result.data?.count ?? "—"}</td>
          <td data-label={t("risk")}>{result.data?.worst ? copy(result.data.worst) : "—"}</td>
          <td data-label={t("state")}><IntelOrigin result={result}/></td>
        </tr>)}</tbody>
      </table>
    </details>
  </div>;
}

export async function EvidenceTable({ read, title }: { read: Evidence; title: string }) {
  const t = await getTranslations("platformB.pipeline");
  const overview = await getTranslations("platformOverview");
  const audit = await getTranslations("platformB.intelPages.alerts.audit.cols");
  const headings = ["record", ...read.labels].map((field) => field === "actor" ? audit("actor") : t(field));
  return <section className={css.evidence} data-state={read.state}>
    <h2>{title}</h2>
    <p className={css.meta}>
      {t(read.state)} · <bdi>{read.source}</bdi> · <bdi>{overview("readFromSource", {time: read.readAt})}</bdi>
      {" · "}{t("age")} <bdi>{read.age ?? "—"}</bdi>
      {read.sourceAsOf && <> · <bdi>{read.sourceAsOf}</bdi></>}
      {read.reasonCode && <> · <bdi>{read.reasonCode}</bdi></>}
      {read.missingSources?.map((s) => <bdi key={s}> · {s}</bdi>)}
    </p>
    {read.rows.length > 0 && <table aria-label={title} className={css.grid}>
      <thead><tr>{headings.map((label, i) => <th key={i} scope="col">{label}</th>)}</tr></thead>
      <tbody>{read.rows.map(([id,...values], index) => <tr key={index}>
        <th scope="row"><bdi>{id || "—"}</bdi></th>
        {values.map((value, i) => <td key={i} data-label={headings[i + 1]}><bdi>{value || "—"}</bdi></td>)}
      </tr>)}</tbody>
    </table>}
  </section>;
}

export async function IntelGap({ kind, code }: {
  kind: "healthGap" | "policyGap" | "evalGap" | "permission_limited" | "unavailable";
  code?: string;
}) {
  const t = await getTranslations("platformB.pipeline");
  const state = kind === "permission_limited" || kind === "unavailable" ? kind : "not_configured";
  return <section className={css.gap} data-state={state}>
    <strong>{t(state)}</strong>
    {state !== kind && <p>{t(kind)}</p>}
    {code && <code><bdi>{code}</bdi></code>}
  </section>;
}

export async function IntelligencePipeline({ view, stage }: {
  view: PlatformSessionView; stage: PlatformPipelineStage;
}) {
  const t = await getTranslations("platformB.pipeline");
  const pages = await getTranslations("platformB.intelPages");
  const nav = await getTranslations("shell.nav.items");
  const read = await readStage(view, stage);
  const Icon = icons[stage];
  const first = read.rows[0];
  const title = nav(`intel-${stage}`);
  const access = intelAccess(view);
  const mayOpen = access.canSummarize(stage) || (stage === "alerts" && access.audit) ||
    (access.models && ["sources", "review", "licenses"].includes(stage));
  return <div className={css.root}>
    <h1 className={css.title}>{t("title")}</h1>
    <PipelineHeader view={view} selected={stage} />
    <section className={css.hero} data-state={read.state}>
      <div>
        <p className={css.caption}>{t(stage)} / {t(read.state)}</p>
        <h2>{first ? <bdi>{first[0]}</bdi> : title}</h2>
        <p>{first && stage !== "policy" ? t("pageOnly") : t(read.state)}</p>
        {mayOpen && <Link href={`/platform/intel/${stage}`} prefetch={false}>
          {pages("alerts.openConsole")} · {t(stage)}<ArrowRight aria-hidden size={17} />
        </Link>}
      </div>
      {first && <div className={css.diagram} aria-hidden="true">
        <div className={css.disc}><Icon size={25}/><bdi>{first[0]}</bdi></div>
        <svg className={css.paths} viewBox="0 0 120 240" preserveAspectRatio="none">
          <path d="M0 114 C50 114 61 40 120 40 M0 120 H120 M0 126 C50 126 61 200 120 200" />
        </svg>
        <dl>{read.labels.map((field, i) => <div key={field}>
          <dt>{t(field)}</dt><dd><bdi>{first[i+1] || "—"}</bdi></dd>
        </div>)}</dl>
      </div>}
    </section>
    <EvidenceTable read={read} title={title}/>
  </div>;
}

export async function RestrictedStage({view, stage}: {
  view: PlatformSessionView; stage: PlatformPipelineStage;
}) {
  const t = await getTranslations("platformB.pipeline");
  const cards = intelAccess(view).models && ["sources", "review", "licenses"].includes(stage);
  return <>
    <PipelineHeader view={view} selected={stage} />
    <h1 className={css.title}>{t(stage)}</h1>
    <p>{t("reader")}</p>
    <IntelGap kind="permission_limited"/>
    {cards && <EvidenceTable read={await readStage(view,stage)} title={t("rights")} />}
  </>;
}
