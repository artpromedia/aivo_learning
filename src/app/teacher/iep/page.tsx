"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

const LEARNER = "liam";
const AREA_COLOR: Record<string, { text: string; bg: string; bar: string }> = {
  Reading: { text: "text-sky-600", bg: "bg-sky-50", bar: "#0EA5E9" },
  Math: { text: "text-emerald-600", bg: "bg-emerald-50", bar: "#10B981" },
  Language: { text: "text-primary-dark", bg: "bg-primary/10", bar: "#7C3AED" },
};
const areaColor = (a: string) => AREA_COLOR[a] ?? { text: "text-primary-dark", bg: "bg-primary/10", bar: "#7C3AED" };

export default function TeacherIepPage() {
  const t = useTranslations("teacher.iep");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const iep = useResult(() => api.getIEPForLearner(LEARNER), []);

  const accom = ["extendedTime", "readAloud", "visualSchedule"] as const;
  const signoff = [
    { key: "teacher", status: t("drafting"), tone: "text-emerald-500" },
    { key: "slp", status: t("awaiting"), tone: "text-muted-faint" },
    { key: "parent", status: t("awaiting"), tone: "text-muted-faint" },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-[30px] font-bold text-ink">{t("title", { name: "Liam Hill" })}</h1>
          <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>
        </div>
        <div className="flex gap-2.5">
          <button type="button" onClick={() => toast(t("savedToast"), { tone: "success" })} className="rounded-[11px] border border-subtle bg-card px-[18px] py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface">{t("saveDraft")}</button>
          <button type="button" onClick={() => toast(t("submittedToast"), { tone: "success" })} className="rounded-[11px] bg-gradient-primary px-[18px] py-2.5 text-[13.5px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("submit")}</button>
        </div>
      </div>

      {iep.status === "loading" && <Loading label={tc("states.loading")} />}
      {iep.status === "error" && (
        <ErrorState title={t("errorTitle")} onRetry={iep.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />
      )}
      {iep.status === "success" && iep.data && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex flex-col gap-3.5">
            <div className="rounded-[16px] border border-default bg-card p-5">
              <div className="mb-3.5 font-heading text-base font-bold text-ink">{t("goalAreas")}</div>
              <div className="flex flex-col gap-3">
                {iep.data.goals.map((g) => {
                  const c = areaColor(g.area);
                  return (
                    <div key={g.id} className="rounded-[13px] border border-subtle p-4">
                      <div className="mb-2 flex items-center justify-between">
                        <span className={cn("rounded-pill px-2.5 py-1 text-[11px] font-extrabold", c.bg, c.text)}>{g.area}</span>
                        <span className="text-xs font-bold text-muted-faint">{g.sessionsDone}/{g.sessionsTotal} {t("target").toLowerCase()}</span>
                      </div>
                      <div className="text-sm font-semibold leading-snug text-ink">{g.title}</div>
                      <div className="mt-2.5 flex items-center gap-2.5">
                        <div className="h-[7px] flex-1 overflow-hidden rounded-full bg-[#F1ECE2]">
                          <div className="h-full rounded-full" style={{ width: `${g.progressPct}%`, background: c.bar }} />
                        </div>
                        <span className={cn("text-xs font-extrabold", c.text)}>{g.progressPct}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <button type="button" onClick={() => toast(t("addGoal"))} className="mt-3.5 w-full rounded-xl border-[1.5px] border-dashed border-default bg-surface py-3 text-[13.5px] font-extrabold text-primary hover:bg-primary/5">{t("addGoal")}</button>
            </div>

            <div className="rounded-[16px] border border-default bg-card p-5">
              <div className="mb-2 font-heading text-base font-bold text-ink">{t("accommodations")}</div>
              <div className="flex flex-wrap gap-2">
                {accom.map((a) => (
                  <span key={a} className="rounded-pill bg-primary/10 px-3 py-1.5 text-xs font-extrabold text-primary-dark">{t(`accom.${a}`)} ✓</span>
                ))}
                <button type="button" onClick={() => toast(t("add"))} className="rounded-pill bg-surface px-3 py-1.5 text-xs font-extrabold text-muted-strong hover:bg-card">{t("add")}</button>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3.5">
            <div className="rounded-[16px] border border-[#E6DFF6] bg-[#F4F1FB] p-[18px]">
              <div className="mb-1.5 flex items-center gap-2 text-[13.5px] font-extrabold text-primary-dark">
                <Sparkles className="size-4 text-primary" aria-hidden /> {t("suggestionsTitle")}
              </div>
              <p className="mb-3 text-[12.5px] leading-relaxed text-[#5B4A86]">{t("suggestionBody", { name: "Liam" })}</p>
              <button type="button" onClick={() => toast(t("addSuggested"), { tone: "success" })} className="w-full rounded-[10px] border border-primary-light/60 bg-card py-2.5 text-[12.5px] font-extrabold text-primary hover:bg-primary/5">{t("addSuggested")}</button>
            </div>
            <div className="rounded-[16px] border border-default bg-card p-[18px]">
              <div className="mb-2.5 font-heading text-sm font-bold text-ink">{t("signoffTitle")}</div>
              <div className="flex flex-col gap-2.5 text-[12.5px]">
                {signoff.map((s) => (
                  <div key={s.key} className="flex justify-between">
                    <span className="font-semibold text-ink">{t(`signoff.${s.key}`)}</span>
                    <span className={cn("font-extrabold", s.tone)}>{s.status}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
