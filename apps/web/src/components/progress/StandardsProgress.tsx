"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ChevronLeft, ChevronDown, Activity, Brain, ClipboardCheck, Check, TrendingUp, Info, Flag, GraduationCap, Download,
} from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type {
  LearnerProgress, ProgressMonitoring, StandardAlignmentRow, DecisionTrace, DecisionTraceStep, TraceStageKind, BktSeries,
} from "@/lib/contracts/types";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { PermissionDenied } from "@/components/states/PermissionDenied";

const TABS = ["progress", "align", "trace"] as const;
type Tab = (typeof TABS)[number];

const stColor = (p: number) => (p >= 75 ? "#10B981" : p >= 50 ? "#0EA5E9" : "#D97706");

export function StandardsProgress({ learnerId, readOnly = false }: { learnerId: string; readOnly?: boolean }) {
  const t = useTranslations("progress");
  const tc = useTranslations("common");
  const r = useResult(() => api.getLearnerProgress(learnerId), [learnerId]);
  const [tab, setTab] = React.useState<Tab>("progress");

  React.useEffect(() => {
    if (r.status === "success" && r.data) {
      void api.auditLog({ action: "view_progress", subjectId: learnerId, resource: "progress" });
    }
  }, [r.status, r.data, learnerId]);

  if (r.status === "loading") return <div className="mx-auto max-w-[1280px] p-7"><Loading label={tc("states.loading")} /></div>;
  if (r.status === "error") return <div className="mx-auto max-w-[1280px] p-7"><ErrorState title={t("states.errorTitle")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} /></div>;
  if (!r.data) return <div className="mx-auto max-w-[760px] p-7"><PermissionDenied title={t("states.denyTitle")} body={t("states.denyBody")} actionLabel={t("back")} actionHref={`/learners/${learnerId}/iep`} /></div>;
  const p = r.data;

  return (
    <div className="-mx-5 -my-7 min-h-screen bg-[#F7F8FB] sm:-mx-6 sm:-my-8">
      <header className="border-b border-[#ECECF3] bg-white">
        <div className="mx-auto max-w-[1280px] px-7 py-4">
          <Link href={`/learners/${learnerId}/iep`} className="mb-2.5 inline-flex items-center gap-1.5 text-[13px] font-extrabold text-slate-400 hover:text-slate-600">
            <ChevronLeft className="size-4" aria-hidden /> {t("back")}
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-heading text-2xl font-bold text-slate-900">{t("title")}</h1>
              <p className="mt-0.5 text-[13.5px] text-slate-400">{t("subtitle", { name: p.learnerName })}</p>
            </div>
            <div role="tablist" className="flex gap-1 overflow-x-auto">
              {TABS.map((id) => (
                <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                  className={cn("shrink-0 whitespace-nowrap rounded-[10px] px-[15px] py-2.5 text-[13px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    tab === id ? "bg-primary text-white" : "text-slate-500 hover:bg-slate-100")}>
                  {t(`tabs.${id}`)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-7 pb-16 pt-6">
        {tab === "progress" && <ProgressTab m={p.monitoring} learnerId={learnerId} />}
        {tab === "align" && <AlignTab p={p} />}
        {tab === "trace" && <TraceTab learnerId={learnerId} trace={p.trace} readOnly={readOnly} />}
      </main>
    </div>
  );
}

/* ============================ BKT calibrated mastery (S8 enrichment) ============================ */
function BktCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("progress.mon");
  const r = useResult<BktSeries[]>(() => api.getLearnerBkt(learnerId), [learnerId]);
  if (r.status !== "success" || !r.data || r.data.length === 0) return null;
  return (
    <Card className="mb-4">
      <div className="mb-1 flex items-center gap-2 font-heading text-base font-bold text-slate-900"><Brain className="size-[18px] text-primary" aria-hidden /> {t("bktTitle")}</div>
      <p className="mb-3 text-[12.5px] text-slate-400">{t("bktSub")}</p>
      <div className="flex flex-col gap-2.5">
        {r.data.map((b) => (
          <div key={b.seriesId} className="flex items-center gap-3">
            <span className="w-24 shrink-0 text-[13px] font-bold text-slate-800">{b.subject}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-pill bg-slate-100"><div className="h-full rounded-pill bg-primary" style={{ width: `${b.pKnown}%` }} /></div>
            <span className="w-10 shrink-0 text-right font-mono text-[12px] font-extrabold text-primary-dark">{b.pKnown}%</span>
            <span className="w-20 shrink-0 text-right text-[11px] text-slate-400">{t("bktObs", { count: b.observations })}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ============================ tab: PROGRESS MONITORING ============================ */
function ProgressTab({ m, learnerId }: { m: ProgressMonitoring; learnerId: string }) {
  const t = useTranslations("progress.mon");
  return (
    <>
      <div className="mb-[18px] grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        <Kpi label={t("kpiTrend")} value={m.trendSlope} note={m.trendNote} color="text-emerald-500" noteColor="text-emerald-600" />
        <Kpi label={t("kpiProbes")} value={String(m.probesCollected)} note={m.cadence} color="text-primary" />
        <Kpi label={t("kpiRule")} value={m.decisionRule} note={m.decisionRuleNote} color="text-sky-500" />
        <Kpi label={t("kpiProjection")} value={m.projection} note={m.projectionNote} color="text-[#D97706]" />
      </div>

      <BktCard learnerId={learnerId} />

      <Card className="mb-4">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="font-heading text-base font-bold text-slate-900">{m.chartTitle}</div>
          <div className="flex gap-3.5 text-xs font-bold text-slate-500">
            <span className="flex items-center gap-1.5"><span className="h-2 w-3.5 rounded-[2px] bg-primary" />{t("legendScore")}</span>
            <span className="flex items-center gap-1.5"><span className="w-3.5 border-t-2 border-dashed border-slate-400" />{t("legendAim")}</span>
            <span className="flex items-center gap-1.5"><span className="h-[3px] w-3.5 rounded-[2px] bg-emerald-500" />{t("legendTrend")}</span>
          </div>
        </div>
        <p className="mb-3 text-[12.5px] text-slate-400">{t("chartSub")}</p>
        <CbmChart scores={m.scores} baseline={m.baseline} goal={m.goal} />
        <div className="flex justify-between pl-1 font-mono text-[10.5px] text-slate-400">
          {m.weeks.map((w) => <span key={w}>{w}</span>)}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>{t("recentProbes")}</CardTitle>
          {m.probes.map((pr) => (
            <div key={pr.id} className="flex items-center gap-3 border-b border-[#F4F5F8] py-2.5 last:border-0">
              <div className="w-[54px] shrink-0 font-mono text-xs text-slate-400">{pr.date}</div>
              <div className="flex-1 text-[13px] font-semibold text-slate-800">{pr.task}</div>
              <div className="font-heading text-[15px] font-bold" style={{ color: pr.score >= 75 ? "#10B981" : "#0EA5E9" }}>{pr.score}</div>
            </div>
          ))}
        </Card>
        <div className="rounded-[16px] border border-[#C7F0DE] bg-[linear-gradient(135deg,#ECFDF5,#F0F7F5)] p-5">
          <div className="mb-2.5 flex items-center gap-2 font-heading text-[15px] font-bold text-[#0D7E72]">
            <TrendingUp className="size-[18px] text-teal-600" aria-hidden /> {t("validity")}
          </div>
          <dl className="flex flex-col gap-2.5 text-[13px] text-[#2A2723]">
            <MRow k={t("instrument")} v={m.method.instrument} />
            <MRow k={t("cadence")} v={m.method.cadence} />
            <MRow k={t("decisionRule")} v={m.method.decisionRule} />
            <MRow k={t("reliability")} v={m.method.reliability} />
            <MRow k={t("normSource")} v={m.method.normSource} />
          </dl>
        </div>
      </div>
    </>
  );
}

function CbmChart({ scores, baseline, goal }: { scores: number[]; baseline: number; goal: number }) {
  const W = 1000, H = 220, yMin = 40, yMax = 100, n = scores.length;
  const xAt = (i: number) => (i / (n - 1)) * W;
  const yAt = (v: number) => H - ((v - yMin) / (yMax - yMin)) * H;
  const pts = scores.map((v, i) => [xAt(i), yAt(v)] as const);
  // least-squares trend
  const xs = scores.map((_, i) => i);
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = scores.reduce((a, b) => a + b, 0) / n;
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (scores[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const b0 = my - slope * mx;
  return (
    <div className="relative my-2.5 h-60 border-b-2 border-l-2 border-slate-200">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        {[40, 55, 70, 85, 100].map((v) => <line key={v} x1={0} x2={W} y1={yAt(v)} y2={yAt(v)} stroke="#F1F5F9" strokeWidth={1} />)}
        <line x1={0} y1={yAt(baseline)} x2={W} y2={yAt(goal)} stroke="#94A3B8" strokeWidth={2} strokeDasharray="7 6" />
        <line x1={0} y1={yAt(b0)} x2={W} y2={yAt(b0 + slope * (n - 1))} stroke="#10B981" strokeWidth={3} />
        <polyline points={pts.map((pt) => pt.join(",")).join(" ")} fill="none" stroke="#7C3AED" strokeWidth={3} strokeLinejoin="round" />
        {pts.map((pt, i) => <circle key={i} cx={pt[0]} cy={pt[1]} r={5} fill="#fff" stroke="#7C3AED" strokeWidth={3} />)}
      </svg>
    </div>
  );
}

/* ============================ tab: STANDARDS ALIGNMENT ============================ */
function AlignTab({ p }: { p: LearnerProgress }) {
  const t = useTranslations("progress.align");
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <FilterChip label={t("chipFramework", { f: p.framework })} />
        <FilterChip label={t("chipGrade", { grade: p.grade })} />
        <FilterChip label={t("chipSubject", { subject: p.subject })} />
        <span className="ml-auto rounded-pill bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-slate-600">{p.frameworks}</span>
      </div>
      <div className="mb-4 flex gap-3 rounded-[14px] border border-[#DBEAFE] bg-[#EFF6FF] px-[18px] py-[15px]">
        <Info className="mt-0.5 size-5 shrink-0 text-[#2563EB]" aria-hidden />
        <div className="text-[13px] leading-relaxed text-[#1E40AF]">{t("banner")}</div>
      </div>
      <Card>
        <div className="grid grid-cols-[1.2fr_2fr_0.9fr_1fr_0.7fr] gap-2.5 border-b border-[#EEF0F4] py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-400">
          <span>{t("colStandard")}</span><span>{t("colDescription")}</span><span>{t("colLessons")}</span><span>{t("colMastery")}</span><span>{t("colIep")}</span>
        </div>
        {p.standards.map((x) => <StandardRow key={x.id} x={x} goalTag={t("goalTag")} />)}
      </Card>
    </>
  );
}
function StandardRow({ x, goalTag }: { x: StandardAlignmentRow; goalTag: string }) {
  const c = stColor(x.pct);
  return (
    <div className="grid grid-cols-[1.2fr_2fr_0.9fr_1fr_0.7fr] items-center gap-2.5 border-b border-[#F4F5F8] py-3 text-[13px] last:border-0">
      <span className="font-mono text-xs font-semibold text-primary">{x.code}</span>
      <span className="text-slate-600">{x.desc}</span>
      <span className="text-slate-500">{x.lessons}</span>
      <div className="flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-pill bg-slate-100"><div className="h-full rounded-pill" style={{ width: `${x.pct}%`, background: c }} /></div>
        <span className="text-xs font-extrabold" style={{ color: c }}>{x.pct}%</span>
      </div>
      <span>{x.iep && <span className="rounded-[6px] bg-brand-wash px-1.5 py-0.5 text-[10px] font-extrabold text-violet-700">{goalTag}</span>}</span>
    </div>
  );
}
function FilterChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-[11px] border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] font-bold text-slate-600">
      {label}<ChevronDown className="size-3.5 text-slate-400" aria-hidden />
    </span>
  );
}

/* ============================ tab: DECISION TRACE ============================ */
const TRACE_STYLE: Record<TraceStageKind, { Icon: React.ComponentType<{ className?: string }>; color: string; bg: string }> = {
  signal: { Icon: Activity, color: "#2563EB", bg: "#EFF6FF" },
  profile: { Icon: Brain, color: "var(--brand-600)", bg: "#F3EEFE" },
  rule: { Icon: ClipboardCheck, color: "#B45309", bg: "#FEF7E6" },
  action: { Icon: Check, color: "#10B981", bg: "#ECFDF5" },
};
function TraceTab({ learnerId, trace, readOnly }: { learnerId: string; trace: DecisionTrace; readOnly?: boolean }) {
  const t = useTranslations("progress.trace");
  const { toast } = useToast();
  return (
    <>
      <div className="mb-[18px] flex flex-wrap items-start gap-4 rounded-[18px] border border-[#EFE7DB] bg-[linear-gradient(120deg,#F3EEFE,#FBF4EA)] p-[22px]">
        <span className="grid size-[50px] shrink-0 place-items-center rounded-[14px] bg-white shadow-[0_4px_12px_rgb(var(--brand-600-rgb)/0.12)]"><Brain className="size-[26px] text-primary" aria-hidden /></span>
        <div className="min-w-[240px] flex-1">
          <div className="font-heading text-lg font-bold text-[var(--learner-warm-ink)]">{t("heroTitle")}</div>
          <p className="mt-1 text-[13.5px] leading-relaxed text-[#6B6256]">{t("heroBody")}</p>
        </div>
        <span className="self-center rounded-pill bg-[#EDE4FB] px-3 py-1.5 text-[11px] font-extrabold text-violet-700">{t("humanReviewable")}</span>
      </div>

      <Card className="mb-4">
        <div className="font-heading text-[15px] font-bold text-slate-900">{t("decisionAt", { time: trace.time })}</div>
        <div className="mb-[18px] mt-1 text-sm font-bold text-slate-800">{trace.decision}</div>
        {trace.steps.map((step, i) => <TraceStep key={step.id} step={step} last={i === trace.steps.length - 1} />)}
      </Card>

      {!readOnly && (
        <div className="flex flex-wrap gap-2.5">
          <TraceBtn icon={<Flag className="size-[15px]" aria-hidden />} label={t("flag")} onClick={() => { void api.flagDecision(learnerId, "d1"); toast(t("toast.flagged")); }} />
          <TraceBtn icon={<GraduationCap className="size-[15px]" aria-hidden />} label={t("override")} onClick={() => { void api.overrideDecision(learnerId, "d1"); toast(t("toast.overridden"), { tone: "success" }); }} />
          <TraceBtn icon={<Download className="size-[15px]" aria-hidden />} label={t("exportTrace")} onClick={async () => {
            // Await the real artifact download and gate feedback on the confirmed
            // result — never fire-and-forget with an unconditional success toast
            // (RS-P1-01). The server already audits the export.
            const res = await api.exportTrace(learnerId);
            if (res.status === "success") toast(t("toast.exported"), { tone: "success" });
            // A failed export is reported as a failed export: never the raw
            // backend message, and never the success copy with an error tone.
            else toast(t("toast.exportFailed"), { tone: "error" });
          }} />
        </div>
      )}
    </>
  );
}
function TraceStep({ step, last }: { step: DecisionTraceStep; last: boolean }) {
  const s = TRACE_STYLE[step.kind];
  return (
    <div className="flex gap-3.5">
      <div className="flex flex-none flex-col items-center">
        <span className="z-[2] grid size-[34px] place-items-center rounded-full" style={{ background: s.bg }}><s.Icon className="size-4" /></span>
        {!last && <span className="min-h-[14px] w-0.5 flex-1 bg-slate-200" />}
      </div>
      <div className="flex-1 pb-5">
        <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-400">{step.stage}</div>
        <div className="my-0.5 text-[13.5px] font-extrabold text-slate-800">{step.title}</div>
        <div className="text-[12.5px] leading-relaxed text-slate-500">{step.detail}</div>
      </div>
    </div>
  );
}
function TraceBtn({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1.5 rounded-[11px] border border-slate-200 bg-white px-4 py-2.5 text-[13px] font-extrabold text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
      {icon}{label}
    </button>
  );
}

/* ============================ shared ============================ */
function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]", className)}>{children}</div>;
}
function CardTitle({ children }: { children: React.ReactNode }) {
  return <div className="mb-3 font-heading text-[15px] font-bold text-slate-900">{children}</div>;
}
function Kpi({ label, value, note, color, noteColor = "text-slate-400" }: { label: string; value: string; note: string; color: string; noteColor?: string }) {
  return (
    <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-4">
      <div className="text-xs font-extrabold text-slate-400">{label}</div>
      <div className={cn("mt-0.5 font-heading text-2xl font-bold", color)}>{value}</div>
      <div className={cn("text-[11px] font-bold", noteColor)}>{note}</div>
    </div>
  );
}
function MRow({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between"><span className="text-[#3F6B63]">{k}</span><span className="font-bold">{v}</span></div>;
}
