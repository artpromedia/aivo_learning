"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { BrainCircuit, ShieldCheck, Lightbulb, Send, GitMerge, CheckCircle2 } from "lucide-react";
import * as api from "@/lib/api";
import type { CloneFleetRow } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Tabs } from "@/components/primitives/Tabs";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

const STATUS_TONE: Record<string, string> = {
  approved: "bg-emerald-50 text-emerald-600", amended: "bg-emerald-50 text-emerald-600",
  pending_parent_review: "bg-amber-50 text-amber-700", declined: "bg-red-50 text-error",
};

/** AivoBrain master-engine console (brain handoff PROMPT 1): Master Brain · Clone fleet · Improvement
 * pipeline, all wired to the admin-svc brain composite (real brain_states / recommendations / master
 * templates) — admin role-gated, all loading/empty/error states. */
export function AivoBrainView() {
  const t = useTranslations("admin.brain");
  const tc = useTranslations("common");
  const [tab, setTab] = React.useState<"master" | "fleet" | "pipeline">("master");

  const master = useResult(() => api.getMasterBrain(), []);
  const fleet = useResult(() => api.getCloneFleet(), []);
  const pipeline = useResult(() => api.getImprovementPipeline(), []);

  return (
    <div>
      <div className="mb-1 flex items-center gap-2.5">
        <span className="grid size-10 place-items-center rounded-[12px] bg-primary/10 text-primary"><BrainCircuit className="size-6" aria-hidden /></span>
        <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
      </div>
      <p className="mb-5 text-sm text-muted-faint">{t("sub")}</p>

      <Tabs
        className="mb-6"
        value={tab}
        onValueChange={(v) => setTab(v as typeof tab)}
        aria-label={t("title")}
        items={[
          { id: "master", label: t("tabs.master") },
          { id: "fleet", label: t("tabs.fleet") },
          { id: "pipeline", label: t("tabs.pipeline") },
        ]}
      />

      {/* ── Master Brain ── */}
      {tab === "master" && (
        master.status === "loading" ? <Loading label={tc("states.loading")} /> :
        master.status === "error" ? <ErrorState title={t("error")} onRetry={master.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} /> :
        (() => {
          const m = master.data!;
          return (
            <div className="grid gap-4">
              <div className="grid gap-3.5 sm:grid-cols-3">
                <Stat label={t("modelVersion")} value={m.modelVersion} />
                <Stat label={t("domains")} value={String(m.domains.length)} />
                <Stat label={t("levels")} value={String(m.functioningLevels.length)} />
              </div>
              <div className="rounded-[16px] border border-default bg-card p-[18px] shadow-card">
                <div className="mb-3 font-heading text-[15.5px] font-bold text-ink">{t("knowledgeDomains")}</div>
                {m.domains.length === 0 ? <p className="text-[13px] text-muted">{t("emptyMaster")}</p> : (
                  <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                    {m.domains.map((d) => (
                      <div key={d.name} className="flex items-center gap-2.5 rounded-[11px] border border-subtle bg-surface px-3.5 py-2.5">
                        <span className="size-2.5 rounded-sm bg-primary" />
                        <span className="text-[13.5px] font-extrabold capitalize text-ink">{d.name}</span>
                        <span className="ml-auto text-[11.5px] font-bold text-muted-faint">{t("levelsCovered", { n: d.levelsCovered })}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-3.5 flex flex-wrap gap-2">
                  {m.functioningLevels.map((l) => (
                    <span key={l.level} className="rounded-pill bg-primary/10 px-2.5 py-1 text-[11.5px] font-extrabold text-primary-dark">{l.label} · v{l.version}</span>
                  ))}
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-[16px] border border-emerald-200 bg-emerald-50/60 p-[18px]">
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden />
                <div>
                  <div className="text-[13.5px] font-extrabold text-emerald-800">{t("privacyTitle")}</div>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-emerald-900/80">{m.privacy || t("privacyDefault")}</p>
                </div>
              </div>
            </div>
          );
        })()
      )}

      {/* ── Clone fleet ── */}
      {tab === "fleet" && (
        <div className="overflow-hidden rounded-[18px] border border-default bg-card">
          <div className="grid grid-cols-[2fr_1.4fr_1.1fr_1fr_1fr] gap-2.5 border-b border-subtle px-5 py-3.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
            <span>{t("col.learner")}</span><span>{t("col.tenant")}</span><span>{t("col.level")}</span><span>{t("col.mastery")}</span><span>{t("col.pending")}</span>
          </div>
          {fleet.status === "loading" && <div className="p-4"><Loading label={tc("states.loading")} card={false} /></div>}
          {fleet.status === "error" && <div className="p-4"><ErrorState title={t("error")} onRetry={fleet.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} /></div>}
          {fleet.status === "success" && fleet.data!.length === 0 && <div className="p-6 text-center text-[13px] text-muted">{t("emptyFleet")}</div>}
          {fleet.status === "success" && fleet.data!.map((c: CloneFleetRow) => (
            <div key={c.id} className="grid grid-cols-[2fr_1.4fr_1.1fr_1fr_1fr] items-center gap-2.5 border-b border-subtle px-5 py-3.5 last:border-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-[12px] font-extrabold text-primary"><BrainCircuit className="size-[18px]" aria-hidden /></span>
                <div className="min-w-0"><div className="truncate text-[13.5px] font-extrabold text-ink">{c.name}</div>
                  <span className={cn("rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold", STATUS_TONE[c.approvalStatus] ?? "bg-surface text-muted-strong")}>{c.approvalStatus.replace(/_/g, " ")}</span>
                </div>
              </div>
              <span className="truncate text-[13px] text-muted-strong">{c.tenant}</span>
              <span className="text-[13px] font-bold text-ink">{c.functioningLevel}</span>
              <span className="text-[13px] font-extrabold text-ink">{c.masteryPct}%</span>
              <span>{c.pendingRecs > 0 ? <span className="rounded-pill bg-amber-50 px-2.5 py-1 text-[11.5px] font-extrabold text-amber-700">{t("pendingN", { n: c.pendingRecs })}</span> : <span className="text-[12.5px] text-muted-faint">—</span>}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Improvement pipeline ── */}
      {tab === "pipeline" && (
        pipeline.status === "loading" ? <Loading label={tc("states.loading")} /> :
        pipeline.status === "error" ? <ErrorState title={t("error")} onRetry={pipeline.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} /> :
        (() => {
          const p = pipeline.data!;
          const STAGES = [
            { key: "proposes", icon: Lightbulb, n: p.stages.proposes, tint: "bg-indigo-50 text-indigo-600" },
            { key: "reported", icon: Send, n: p.stages.reported, tint: "bg-sky-50 text-sky-600" },
            { key: "decided", icon: CheckCircle2, n: p.stages.decided, tint: "bg-amber-50 text-amber-700" },
            { key: "merged", icon: GitMerge, n: p.stages.merged, tint: "bg-emerald-50 text-emerald-600" },
          ] as const;
          return (
            <div className="grid gap-4">
              <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
                {STAGES.map((s) => (
                  <div key={s.key} className="rounded-[16px] border border-default bg-card p-[18px] shadow-card">
                    <span className={cn("mb-2.5 grid size-9 place-items-center rounded-[10px]", s.tint)}><s.icon className="size-5" aria-hidden /></span>
                    <div className="font-heading text-[26px] font-bold text-ink">{s.n}</div>
                    <div className="text-[12.5px] font-bold text-muted-faint">{t(`stage.${s.key}`)}</div>
                  </div>
                ))}
              </div>
              <div className="rounded-[18px] border border-default bg-card">
                <div className="border-b border-subtle px-5 py-3.5 font-heading text-[15.5px] font-bold text-ink">{t("queue")}</div>
                {p.queue.length === 0 ? <div className="p-6 text-center text-[13px] text-muted">{t("emptyQueue")}</div> : p.queue.map((q) => (
                  <div key={q.id} className="flex items-center gap-3 border-b border-subtle px-5 py-3.5 last:border-0">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-extrabold text-ink">{q.text}</div>
                      <div className="text-[12px] text-muted-faint">{q.learner} · <span className="capitalize">{q.domain.replace(/_/g, " ")}</span></div>
                    </div>
                    {q.proposedChange && <span className="hidden max-w-[40%] truncate rounded-pill bg-surface px-2.5 py-1 text-[11.5px] font-bold text-muted-strong sm:inline">{q.proposedChange}</span>}
                    <span className="rounded-pill bg-sky-50 px-2.5 py-1 text-[11px] font-extrabold text-sky-700">{t(`stage.${q.stage}`)}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })()
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[16px] border border-default bg-card p-[18px] shadow-card">
      <div className="text-[12px] font-extrabold uppercase tracking-wide text-muted-faint">{label}</div>
      <div className="mt-1.5 font-heading text-[24px] font-bold text-ink">{value}</div>
    </div>
  );
}
