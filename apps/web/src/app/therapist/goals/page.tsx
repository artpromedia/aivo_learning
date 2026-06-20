"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const CLIENT = "liam";
const AREA_COLOR: Record<string, { text: string; bg: string; bar: string }> = {
  Articulation: { text: "text-pink-700", bg: "bg-pink-50", bar: "#EC4899" },
  Language: { text: "text-primary-dark", bg: "bg-primary/10", bar: "#8B5CF6" },
  Fluency: { text: "text-teal-700", bg: "bg-teal-50", bar: "#0D9488" },
};
const areaColor = (a: string) => AREA_COLOR[a] ?? { text: "text-pink-700", bg: "bg-pink-50", bar: "#EC4899" };

export default function TherapistGoalsPage() {
  const t = useTranslations("therapist.goals");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const goals = useResult(() => api.listTherapyGoals(CLIENT), []);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-[30px] font-bold text-ink">{t("title", { name: "Liam Hill" })}</h1>
          <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>
        </div>
        <div className="flex gap-2.5">
          <button type="button" onClick={() => toast(t("savedToast"), { tone: "success" })} className="rounded-[11px] border border-subtle bg-card px-[18px] py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface">{t("save")}</button>
          <button type="button" onClick={() => api.contributeToIep(CLIENT).then(() => toast(t("contributedToast"), { tone: "success" }))} className="rounded-[11px] bg-pink-700 px-[18px] py-2.5 text-[13.5px] font-extrabold text-white hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("contribute")}</button>
        </div>
      </div>

      {goals.status === "loading" && <Loading label={tc("states.loading")} />}
      {goals.status === "error" && (
        <ErrorState title={t("errorTitle")} onRetry={goals.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />
      )}
      {goals.status === "success" && (goals.data?.length ?? 0) === 0 && <EmptyState title={t("empty")} variant="compact" />}
      {goals.status === "success" && (goals.data?.length ?? 0) > 0 && (
        <div className="flex flex-col gap-3">
          {goals.data!.map((g) => {
            const c = areaColor(g.area);
            return (
              <div key={g.id} className="rounded-[14px] border border-default bg-card p-5 shadow-card">
                <div className="mb-2 flex items-center justify-between">
                  <span className={cn("rounded-pill px-2.5 py-1 text-[11px] font-extrabold", c.bg, c.text)}>{g.area}</span>
                  <span className="text-xs font-bold text-muted-faint">{g.sessionsDone} of {g.sessionsTotal} trials</span>
                </div>
                <div className="text-sm font-semibold leading-relaxed text-ink">{g.title}</div>
                <div className="mt-3 flex items-center gap-2.5">
                  <div className="h-[7px] flex-1 overflow-hidden rounded-full bg-[#F1ECE2]">
                    <div className="h-full rounded-full" style={{ width: `${g.progressPct}%`, background: c.bar }} />
                  </div>
                  <span className={cn("text-xs font-extrabold", c.text)}>{g.progressPct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
