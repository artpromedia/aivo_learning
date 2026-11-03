"use client";

/**
 * AIVO Brain console (S3) — builds AivoBrain.dc.html on the real backend. Three tabs:
 * Master Brain (stats + 14-domain map), Clone fleet (per-learner clones), Improvement pipeline
 * (stage counts + the live queue). The improvement loop NEVER auto-applies — approve / amend (edit
 * the value) / deny via @/lib/api. Admin-gated (brain:read / brain:manage). All strings i18n.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  Activity, BookOpen, Calculator, Check, ChevronLeft, Clock, Code2, Cog, Compass, FlaskConical, Globe, Heart, Languages, Mic, Music, Palette, Brain, Search, ChevronDown, Pencil, X, ShieldCheck, TrendingUp, MessageSquare, GitMerge, Sparkles, Cpu, type LucideIcon,
} from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { MasterBrain, BrainClone, BrainPipeline, BrainImprovement, Personalization } from "@/lib/contracts/types";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const TABS = ["master", "fleet", "pipeline", "personalization"] as const;
type Tab = (typeof TABS)[number];

const DOMAIN_ICONS: Record<string, LucideIcon> = {
  nova: Calculator,
  sage: BookOpen,
  spark: FlaskConical,
  chrono: Clock,
  pixel: Code2,
  echo: Mic,
  harmony: Heart,
  atlas: Globe,
  cadence: Music,
  vigor: Activity,
  lingua: Languages,
  forge: Cog,
  compass: Compass,
  muse: Palette,
};

const masteryColor = (p: number) => (p >= 75 ? "text-emerald-600" : p >= 55 ? "text-sky-600" : "text-amber-600");

export function AivoBrainConsole({ backHref = "/admin" }: { backHref?: string }) {
  const t = useTranslations("brain.console");
  const [tab, setTab] = React.useState<Tab>("master");
  return (
    <div className="-mx-5 -my-7 min-h-screen bg-surface sm:-mx-6 sm:-my-8">
      <header className="border-b border-default bg-card">
        <div className="mx-auto max-w-[1300px] px-7 py-4">
          <Link href={backHref} className="mb-2.5 inline-flex items-center gap-1.5 rounded text-sm font-extrabold text-muted-faint hover:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            <ChevronLeft className="size-4" aria-hidden /> {t("back")}
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid size-[46px] place-items-center rounded-lg bg-gradient-to-br from-primary to-purple-800 shadow-purple"><Brain className="size-6 text-white" aria-hidden /></span>
              <div>
                <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
                <p className="mt-0.5 text-sm text-muted-faint">{t("subtitle")}</p>
              </div>
            </div>
            <div role="tablist" aria-label={t("title")} className="flex gap-1 overflow-x-auto">
              {TABS.map((id) => (
                <button key={id} role="tab" aria-selected={tab === id} type="button" onClick={() => setTab(id)}
                  className={cn("shrink-0 rounded-md px-3.5 py-2 text-sm font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                    tab === id ? "bg-primary text-white" : "text-muted hover:bg-primary/5")}>{t(`tab.${id}` as "tab.master")}</button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1300px] px-7 pb-16 pt-6">
        {tab === "master" && <MasterTab />}
        {tab === "fleet" && <FleetTab />}
        {tab === "pipeline" && <PipelineTab />}
        {tab === "personalization" && <PersonalizationTab />}
      </main>
    </div>
  );
}

function MasterTab() {
  const t = useTranslations("brain.console");
  const tc = useTranslations("common");
  const r = useResult<MasterBrain>(() => api.getMasterBrain(), []);
  if (r.status === "loading") return <Loading label={tc("states.loading")} />;
  if (r.status === "error" || !r.data) return <ErrorState title={tc("states.errorTitle")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} />;
  const m = r.data;
  const STEPS = [1, 2, 3, 4] as const;
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <Stat value={String(m.domains)} label={t("stat.domains")} sub={t("stat.domainsSub")} tint="text-primary" />
        <Stat value={String(m.skillsMapped)} label={t("stat.skills")} sub={t("stat.skillsSub")} tint="text-sky-500" />
        <Stat value={String(m.activeClones)} label={t("stat.clones")} sub={t("stat.clonesSub", { count: m.clonesThisWeek })} tint="text-emerald-500" />
        <Stat value={m.modelVersion} label={t("stat.version")} sub={t("stat.versionSub")} tint="text-amber-600" />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="relative overflow-hidden rounded-lg bg-slate-900 p-6 text-white">
          <div className="mb-1 flex items-center gap-2 font-heading text-base font-bold">🧠 {t("master.title")}</div>
          <p className="mb-4 max-w-[60ch] text-xs leading-relaxed text-white/60">{t("master.body")}</p>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {m.domainList.map((d) => {
              const Icon = DOMAIN_ICONS[d.key] ?? Brain;
              return (
                <li key={d.key} className="flex items-center gap-2.5 rounded-md border border-white/10 bg-white/[0.06] px-3 py-2.5">
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1"><span className="block text-xs font-extrabold">{d.tutor}</span><span className="block text-xs text-white/50">{d.subject}</span></span>
                  <span className="font-mono text-xs font-semibold" style={{ color: d.tint }}>{d.skills}</span>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="flex flex-col gap-3.5">
          <div className="rounded-2xl border border-default bg-card p-5">
            <div className="font-heading text-base font-bold text-ink">{t("cloning.title")}</div>
            <p className="mb-3.5 mt-1 text-xs text-muted-faint">{t("cloning.sub")}</p>
            {STEPS.map((n) => (
              <div key={n} className="flex items-start gap-3 pb-3.5">
                <span className="grid size-[26px] shrink-0 place-items-center rounded-lg bg-primary/10 text-xs font-extrabold text-primary">{n}</span>
                <div>
                  <div className="text-sm font-extrabold text-ink">{t(`cloning.step${n}Title` as "cloning.step1Title")}</div>
                  <div className="text-xs leading-snug text-muted">{t(`cloning.step${n}Detail` as "cloning.step1Detail")}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-[18px]">
            <div className="mb-1.5 flex items-center gap-2 font-heading text-sm font-bold text-teal-700"><ShieldCheck className="size-4" aria-hidden /> {t("privacy.title")}</div>
            <p className="text-xs leading-relaxed text-teal-800/80">{t("privacy.body")}</p>
          </div>
        </div>
      </div>
    </>
  );
}

function Stat({ value, label, sub, tint }: { value: string; label: string; sub: string; tint: string }) {
  return (
    <div className="rounded-2xl border border-default bg-card p-4">
      <div className="text-xs font-extrabold text-muted-faint">{label}</div>
      <div className={cn("mt-0.5 font-heading text-2xl font-bold", tint)}>{value}</div>
      <div className="text-xs font-bold text-muted-faint">{sub}</div>
    </div>
  );
}

function FleetTab() {
  const t = useTranslations("brain.console");
  const tc = useTranslations("common");
  const r = useResult<BrainClone[]>(() => api.listBrainClones(), []);
  return (
    <>
      <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-md border border-default bg-card px-3.5 py-2.5 text-sm text-muted-faint">
          <Search className="size-4" aria-hidden /> {t("fleet.search")}
        </div>
        <div className="flex items-center gap-2 rounded-md border border-default bg-card px-3.5 py-2.5 text-sm font-bold text-muted">{t("fleet.allTenants")} <ChevronDown className="size-3.5" aria-hidden /></div>
      </div>
      {r.status === "loading" && <Loading label={tc("states.loading")} />}
      {r.status === "error" && <ErrorState title={tc("states.errorTitle")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} />}
      {r.status === "success" && (r.data!.length === 0 ? <EmptyState title={t("fleet.empty")} /> : (
        <div className="overflow-hidden rounded-2xl border border-default bg-card px-5 shadow-sm">
          <div className="grid grid-cols-[1.4fr_1.2fr_0.8fr_0.9fr_1fr_0.6fr] gap-3 border-b border-default py-3 text-xs font-extrabold uppercase tracking-wide text-muted-faint">
            <span>{t("fleet.colLearner")}</span><span>{t("fleet.colTenant")}</span><span>{t("fleet.colLevel")}</span><span>{t("fleet.colMastery")}</span><span>{t("fleet.colRecs")}</span><span />
          </div>
          {r.data!.map((c) => (
            <div key={c.learnerId} className="grid grid-cols-[1.4fr_1.2fr_0.8fr_0.9fr_1fr_0.6fr] items-center gap-3 border-b border-default/60 py-3 text-sm last:border-0">
              <span className="flex items-center gap-2.5"><span className="grid size-[30px] shrink-0 place-items-center rounded-lg bg-primary/10 text-sm" aria-hidden>🧠</span><span className="font-bold text-ink">{c.name}</span></span>
              <span className="text-muted">{c.tenant}</span>
              <span><span className="rounded-md bg-surface px-2 py-0.5 text-xs font-extrabold text-muted">{c.level}</span></span>
              <span className={cn("font-extrabold", masteryColor(c.masteryPct))}>{c.masteryPct}%</span>
              <span>{c.pendingRecs > 0 ? <span className="rounded-pill bg-amber-50 px-2.5 py-0.5 text-xs font-extrabold text-amber-700">{t("fleet.pending", { count: c.pendingRecs })}</span> : <span className="text-muted-faint">—</span>}</span>
              <Link href={`/learners/${c.learnerId}/iep`} className="rounded text-xs font-extrabold text-primary-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("fleet.view")}</Link>
            </div>
          ))}
        </div>
      ))}
    </>
  );
}

function PipelineTab() {
  const t = useTranslations("brain.console");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const r = useResult<BrainPipeline>(() => api.getBrainPipeline(), []);
  const [data, setData] = React.useState<BrainPipeline | null>(null);
  React.useEffect(() => { if (r.status === "success" && r.data) setData(r.data); }, [r.status, r.data]);

  async function decide(id: string, decision: "approve" | "amend" | "deny", amendedValue?: string) {
    const res = await api.decideBrainImprovement(id, decision, amendedValue);
    if (res.status !== "success" || !res.data) { toast(t("errors.decide"), { tone: "error" }); return; }
    const updated = res.data;
    setData((prev) => prev ? recompute({ ...prev, queue: prev.queue.map((q) => (q.id === id ? updated : q)) }) : prev);
  }

  if (r.status === "loading" && !data) return <Loading label={tc("states.loading")} />;
  if ((r.status === "error" && !data) || !data) return <ErrorState title={tc("states.errorTitle")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} />;

  const STAGES: Array<[keyof BrainPipeline["stages"], React.ReactNode, string, string]> = [
    ["proposed", <TrendingUp key="i" className="size-4 text-primary" aria-hidden />, t("stage.proposes"), t("stage.proposesDetail")],
    ["reported", <MessageSquare key="i" className="size-4 text-blue-600" aria-hidden />, t("stage.reported"), t("stage.reportedDetail")],
    ["decided", <Check key="i" className="size-4 text-amber-600" aria-hidden />, t("stage.decide"), t("stage.decideDetail")],
    ["merged", <GitMerge key="i" className="size-4 text-emerald-600" aria-hidden />, t("stage.updates"), t("stage.updatesDetail")],
  ];

  return (
    <>
      <div className="mb-4 flex gap-3 rounded-lg border border-indigo-100 bg-gradient-to-r from-primary/5 to-blue-50 px-5 py-4">
        <TrendingUp className="mt-px size-5 shrink-0 text-indigo-600" aria-hidden />
        <div>
          <div className="font-heading text-base font-bold text-indigo-900">{t("pipeline.bannerTitle")}</div>
          <p className="mt-0.5 max-w-[680px] text-sm leading-snug text-indigo-700">{t("pipeline.bannerBody")}</p>
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {STAGES.map(([key, icon, name, detail]) => (
          <div key={key} className="rounded-2xl border border-default bg-card p-4">
            <div className="mb-2 flex items-center gap-2"><span className="grid size-7 place-items-center rounded-lg bg-surface">{icon}</span><span className="font-mono text-xs font-semibold text-muted-faint">{data.stages[key]}</span></div>
            <div className="text-sm font-extrabold text-ink">{name}</div>
            <div className="mt-0.5 text-xs leading-snug text-muted">{detail}</div>
          </div>
        ))}
      </div>

      <div className="mb-3 font-heading text-base font-bold text-ink">{t("queue.title")}</div>
      {data.queue.length === 0 ? <EmptyState title={t("queue.empty")} /> : (
        <div className="flex flex-col gap-3">{data.queue.map((q) => <QueueRow key={q.id} q={q} onDecide={decide} />)}</div>
      )}
    </>
  );
}

function recompute(p: BrainPipeline): BrainPipeline {
  const decided = p.queue.filter((q) => q.status !== "open").length;
  const merged = p.queue.filter((q) => q.status === "approved" || q.status === "amended").length;
  return { stages: { proposed: p.queue.length, reported: p.queue.length, decided, merged }, queue: p.queue };
}

function PersonalizationTab() {
  const t = useTranslations("brain.console");
  const tc = useTranslations("common");
  const r = useResult<BrainClone[]>(() => api.listBrainClones(), []);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState("");
  const clones = (r.data ?? []).filter((c) => `${c.name} ${c.tenant}`.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <>
      <div className="mb-4 flex gap-3 rounded-lg border border-indigo-100 bg-gradient-to-r from-primary/5 to-blue-50 px-5 py-4">
        <Sparkles className="mt-px size-5 shrink-0 text-indigo-600" aria-hidden />
        <div>
          <div className="font-heading text-base font-bold text-indigo-900">{t("personalization.bannerTitle")}</div>
          <p className="mt-0.5 max-w-[760px] text-sm leading-snug text-indigo-700">{t("personalization.bannerBody")}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[0.85fr_1.4fr]">
        <div className="rounded-2xl border border-default bg-card p-3">
          <div className="mb-2 flex items-center gap-2 rounded-md border border-default bg-surface px-3 py-2 text-sm text-muted-faint">
            <Search className="size-4 shrink-0" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("personalization.pickLearner")} className="w-full bg-transparent text-ink placeholder:text-muted-faint focus:outline-none" />
          </div>
          {r.status === "loading" && <Loading label={tc("states.loading")} />}
          {r.status === "error" && <ErrorState title={tc("states.errorTitle")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} />}
          {r.status === "success" && (clones.length === 0 ? <EmptyState title={t("fleet.empty")} /> : (
            <ul className="flex flex-col gap-1">
              {clones.map((c) => (
                <li key={c.learnerId}>
                  <button type="button" onClick={() => setSelected(c.learnerId)} aria-pressed={selected === c.learnerId}
                    className={cn("flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                      selected === c.learnerId ? "bg-primary/10 ring-1 ring-primary/30" : "hover:bg-primary/5")}>
                    <span className="grid size-[30px] shrink-0 place-items-center rounded-lg bg-primary/10 text-sm" aria-hidden>🧠</span>
                    <span className="min-w-0 flex-1"><span className="block truncate font-bold text-ink">{c.name}</span><span className="block truncate text-xs text-muted-faint">{c.tenant}</span></span>
                    <span className="shrink-0 rounded-md bg-surface px-2 py-0.5 text-xs font-extrabold text-muted">{c.level}</span>
                  </button>
                </li>
              ))}
            </ul>
          ))}
        </div>

        {selected ? <PersonalizationDetail key={selected} learnerId={selected} /> : (
          <div className="grid min-h-[220px] place-items-center rounded-2xl border border-dashed border-default bg-card p-6">
            <EmptyState title={t("personalization.selectPrompt")} />
          </div>
        )}
      </div>
    </>
  );
}

function adapterTone(status: string): string {
  switch (status) {
    case "ready": return "bg-emerald-50 text-emerald-700";
    case "training": return "bg-sky-50 text-sky-700";
    case "failed": return "bg-red-50 text-red-700";
    default: return "bg-slate-100 text-slate-500";
  }
}

function PersonalizationDetail({ learnerId }: { learnerId: string }) {
  const t = useTranslations("brain.console");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const r = useResult<Personalization>(() => api.getPersonalization(learnerId), [learnerId]);
  const [busy, setBusy] = React.useState(false);

  async function train() {
    setBusy(true);
    const res = await api.trainLearnerAdapter(learnerId);
    setBusy(false);
    if (res.status !== "success" || !res.data) { toast(t("personalization.result.error"), { tone: "error" }); return; }
    const s = res.data.status;
    toast(t(`personalization.result.${s}` as "personalization.result.submitted"), { tone: s === "submitted" ? "success" : s === "error" ? "error" : "default" });
    r.reload();
  }

  if (r.status === "loading") return <Loading label={tc("states.loading")} />;
  if (r.status === "error" || !r.data) return <ErrorState title={t("errors.load")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} />;

  const p = r.data;
  const f = p.facts;
  const rd = p.readiness;
  const pct = Math.min(100, Math.round((rd.accepted / Math.max(1, rd.threshold)) * 100));
  const onAdapter = p.adapter?.status === "ready";

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cn("inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-xs font-extrabold", onAdapter ? "bg-violet-50 text-violet-700" : "bg-emerald-50 text-emerald-700")}>
          {onAdapter ? <Cpu className="size-3.5" aria-hidden /> : <Sparkles className="size-3.5" aria-hidden />}
          {onAdapter ? t("personalization.servingAdapter") : t("personalization.servingClaude")}
        </span>
        <span className="font-mono text-xs text-muted-faint">{t("personalization.profile.title")} · {t("personalization.profile.version", { version: p.version })}</span>
      </div>

      {/* Readiness + train */}
      <section className="rounded-2xl border border-default bg-card p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="font-heading text-base font-bold text-ink">{t("personalization.readiness.title")}</div>
          <span className={cn("rounded-pill px-2.5 py-1 text-xs font-extrabold", rd.ready ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700")}>
            {rd.ready ? t("personalization.readiness.ready") : t("personalization.readiness.collecting")}
          </span>
        </div>
        <div className="mb-1.5 h-2.5 overflow-hidden rounded-pill bg-surface" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className={cn("h-full rounded-pill", rd.ready ? "bg-emerald-500" : "bg-primary")} style={{ width: `${pct}%` }} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted">
          <span className="font-extrabold text-ink">{t("personalization.readiness.accepted", { accepted: rd.accepted, threshold: rd.threshold })}</span>
          <span>{t("personalization.readiness.samples", { samples: rd.samples, minReward: rd.minReward })}</span>
        </div>
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <button type="button" onClick={train} disabled={busy || !rd.ready}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            <Cpu className="size-3.5" aria-hidden /> {busy ? t("personalization.train.busy") : t("personalization.train.button")}
          </button>
          {!rd.ready && <span className="text-xs text-muted-faint">{t("personalization.train.notReadyHint")}</span>}
        </div>
      </section>

      {/* Adapter status */}
      <section className="rounded-2xl border border-default bg-card p-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="font-heading text-base font-bold text-ink">{t("personalization.adapter.title")}</div>
          {p.adapter && <span className={cn("rounded-pill px-2.5 py-1 text-xs font-extrabold", adapterTone(p.adapter.status))}>{t(`personalization.adapter.${p.adapter.status}` as "personalization.adapter.ready")}</span>}
        </div>
        {p.adapter ? (
          <div className="flex flex-col gap-1 text-xs text-muted">
            {p.adapter.adapterId && <span className="font-mono text-xs text-muted-faint">{t("personalization.adapter.model", { id: p.adapter.adapterId })}</span>}
            {p.adapter.baseModel && <span>{t("personalization.adapter.base", { model: p.adapter.baseModel })}</span>}
            <span>{t("personalization.adapter.dataset", { count: p.adapter.datasetSize })}</span>
          </div>
        ) : <p className="text-xs text-muted-faint">{t("personalization.adapter.none")}</p>}
      </section>

      {/* Cached context profile */}
      <section className="rounded-2xl border border-default bg-card p-5">
        <div className="mb-3 font-heading text-base font-bold text-ink">{t("personalization.profile.title")}</div>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          <Fact label={t("personalization.profile.functioningLevel")}>{f.functioningLevel || t("personalization.profile.none")}</Fact>
          <Fact label={t("personalization.profile.subjects")}>{f.subjects.length ? f.subjects.join(", ") : t("personalization.profile.none")}</Fact>
          <Fact label={t("personalization.profile.accommodations")}>{f.accommodations.length ? f.accommodations.join("; ") : t("personalization.profile.none")}</Fact>
          <Fact label={t("personalization.profile.strategies")}>
            {f.strategies.length ? (
              <ul className="flex flex-col gap-0.5">{f.strategies.map((x) => <li key={x.action} className="font-mono text-xs">{t("personalization.profile.strategyItem", { action: x.action, rate: Math.round(x.successRate * 100), samples: x.samples })}</li>)}</ul>
            ) : t("personalization.profile.none")}
          </Fact>
          <Fact label={t("personalization.profile.goals")} full>
            {f.goals.length ? (
              <ul className="flex flex-col gap-0.5">{f.goals.map((g, i) => <li key={i}>[{g.domain}] {g.text}{g.target ? ` (${g.target})` : ""}</li>)}</ul>
            ) : t("personalization.profile.none")}
          </Fact>
          {f.memories.length > 0 && (
            <Fact label={t("personalization.profile.memories")} full>
              <ul className="flex flex-col gap-0.5">{f.memories.map((m, i) => <li key={i}>{m}</li>)}</ul>
            </Fact>
          )}
        </dl>
      </section>
    </div>
  );
}

function Fact({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <div className={cn(full && "sm:col-span-2")}>
      <dt className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">{label}</dt>
      <dd className="mt-0.5 text-sm leading-snug text-slate-700">{children}</dd>
    </div>
  );
}

function QueueRow({ q, onDecide }: { q: BrainImprovement; onDecide: (id: string, d: "approve" | "amend" | "deny", v?: string) => void }) {
  const t = useTranslations("brain.console");
  const [editing, setEditing] = React.useState(false);
  const [val, setVal] = React.useState(q.changeTo);
  const open = q.status === "open";
  const badge = q.status === "approved" ? { label: t("badge.approved"), cls: "bg-emerald-50 text-emerald-700" }
    : q.status === "amended" ? { label: t("badge.amended"), cls: "bg-primary/10 text-primary-dark" }
    : q.status === "denied" ? { label: t("badge.denied"), cls: "bg-slate-100 text-slate-500" }
    : { label: q.audience === "teacher" ? t("badge.awaitingTeacher") : t("badge.awaitingParent"), cls: "bg-amber-50 text-amber-700" };

  return (
    <div className="rounded-2xl border border-default bg-card p-[18px] shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3.5">
        <div className="min-w-[220px] flex-1">
          <div className="mb-1.5 flex items-center gap-2">
            <span className="grid size-[26px] place-items-center rounded-md bg-primary/10 text-sm" aria-hidden>🧠</span>
            <span className="text-sm font-extrabold text-ink">{q.learner}</span>
            <span className="font-mono text-xs text-muted-faint">{q.domain}</span>
          </div>
          <div className="text-sm leading-snug text-slate-700">{q.text}</div>
          <div className="mt-2 flex items-center gap-2 text-xs text-muted">
            {t("queue.proposedChange")}
            <span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary-dark">{q.changeFrom} → {q.status === "amended" || q.status === "approved" ? q.appliedValue : q.changeTo}</span>
          </div>
        </div>
        <div className="text-right">
          <span className={cn("rounded-pill px-2.5 py-1 text-xs font-extrabold", badge.cls)}>{badge.label}</span>
          {!open && q.appliedValue && q.status !== "denied" && <div className="mt-1.5 text-xs text-muted-faint">{t("queue.applied", { value: q.appliedValue })}</div>}
          {open && q.signal && <div className="mt-1.5 text-xs text-muted-faint">{q.signal}</div>}
        </div>
      </div>

      {open && (editing ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label htmlFor={`amend-${q.id}`} className="sr-only">{t("queue.amend")}</label>
          <input id={`amend-${q.id}`} value={val} onChange={(e) => setVal(e.target.value)} placeholder={t("queue.amendPlaceholder")} className="min-w-[160px] flex-1 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          <button type="button" onClick={() => { onDecide(q.id, "amend", val); setEditing(false); }} className="rounded-md bg-primary px-4 py-2 text-xs font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("queue.save")}</button>
          <button type="button" onClick={() => { setVal(q.changeTo); setEditing(false); }} className="rounded px-2.5 py-2 text-xs font-extrabold text-muted-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("queue.cancel")}</button>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => onDecide(q.id, "approve")} className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-4 py-2 text-xs font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><Check className="size-3.5" aria-hidden /> {t("queue.approve")}</button>
          <button type="button" onClick={() => { setVal(q.changeTo); setEditing(true); }} className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-card px-3.5 py-2 text-xs font-extrabold text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><Pencil className="size-3.5" aria-hidden /> {t("queue.amend")}</button>
          <button type="button" onClick={() => onDecide(q.id, "deny")} className="inline-flex items-center gap-1.5 rounded px-2.5 py-2 text-xs font-extrabold text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><X className="size-3.5" aria-hidden /> {t("queue.deny")}</button>
        </div>
      ))}
    </div>
  );
}
