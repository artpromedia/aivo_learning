"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ClipboardCheck, Download, PlayCircle, FileText, Image, Type, PenLine, Brain } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { downloadPdf } from "@/lib/download";
import { cn } from "@/lib/cn";
import { Card } from "@/components/primitives/Card";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { useToast } from "@/components/primitives/Toast";

const COLORS = ["#10B981", "#0EA5E9", "#8B5CF6", "#D97706", "#0D9488"];

export default function IepTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.learnerProfile.iep");
  const tov = useTranslations("parent.learnerProfile.overview");
  const tiep = useTranslations("iep");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const iep = useResult(() => api.getIEPForLearner(learnerId), [learnerId]);
  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);

  if (iep.status === "loading" || learner.status === "loading") return <Loading label={tc("states.loading")} />;
  const learnerName = learner.data?.firstName ?? tc("aLearner");
  if (iep.status === "error" || !iep.data) {
    return <ErrorState onRetry={iep.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }
  const data = iep.data;
  if (data.goals.length === 0) {
    return <EmptyState title={t("empty")} body={t("emptyBody", { name: learnerName })} illustration="coach" />;
  }

  const active = data.goals.filter((g) => g.status !== "completed").length;
  const completed = data.goals.filter((g) => g.status === "completed").length;
  const areas = new Set(data.goals.map((g) => g.area)).size;
  const updated = data.updatedAt
    ? new Date(data.updatedAt).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })
    : "—";

  const actDownload = () => {
    const lines: string[] = [
      `Last updated: ${updated}`,
      `Active goals: ${active}    Completed: ${completed}    Goal areas: ${areas}`,
      "",
      "GOALS",
    ];
    data.goals.forEach((g, i) => {
      lines.push(`${i + 1}. ${g.title} (${g.area}) — ${g.progressPct}%`);
      if (g.description) lines.push(`   ${g.description}`);
      lines.push(`   Sessions: ${g.sessionsDone} of ${g.sessionsTotal}    Next review: ${g.nextReview}`);
    });
    lines.push("", "ACTIVE ACCOMMODATIONS");
    if (data.acceptedAccommodations.length > 0) {
      data.acceptedAccommodations.forEach((a) => lines.push(`• ${a}`));
    } else {
      lines.push("None on file");
    }
    downloadPdf("iep-notes.pdf", `IEP — ${learnerName}`, lines);
    toast(tc("states.downloadToast"));
  };

  return (
    <div className="space-y-4">
      {/* glance */}
      <Card className="flex flex-wrap items-center gap-4" padding="md">
        <span className="grid size-12 shrink-0 place-items-center rounded-[13px] bg-teal-50">
          <ClipboardCheck className="size-6 text-teal-600" aria-hidden />
        </span>
        <div className="min-w-[200px] flex-1">
          <div className="font-heading text-[17px] font-bold text-ink">{t("glance")}</div>
          <div className="text-[13px] text-muted">{t("glanceBody", { name: learnerName, date: updated })}</div>
        </div>
        <div className="flex gap-5">
          {[
            { v: active, l: t("active"), c: "text-emerald-500" },
            { v: completed, l: t("completed"), c: "text-primary" },
            { v: areas, l: t("goalAreas"), c: "text-sky-500" },
          ].map((s) => (
            <div key={s.l} className="text-center">
              <div className={`font-heading text-[22px] font-bold ${s.c}`}>{s.v}</div>
              <div className="text-[11px] font-bold text-muted">{s.l}</div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href={`/learners/${learnerId}/iep`}
            className="flex items-center gap-1.5 rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <ClipboardCheck className="size-[15px]" aria-hidden /> {tiep("viewFull")}
          </Link>
          <button
            type="button"
            onClick={actDownload}
            className="flex items-center gap-1.5 rounded-[11px] border-[1.5px] border-primary-light/60 bg-card px-4 py-2.5 text-[13px] font-extrabold text-primary hover:bg-primary/5"
          >
            <Download className="size-[15px]" aria-hidden /> {t("download")}
          </button>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        {/* goals */}
        <div className="flex flex-col gap-3">
          {data.goals.map((g, i) => {
            const color = COLORS[i % COLORS.length];
            return (
              <div key={g.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-default bg-card p-[18px] shadow-card">
                <span className="grid size-11 shrink-0 place-items-center rounded-full" style={{ background: `${color}1A` }}>
                  <ClipboardCheck className="size-5" style={{ color }} aria-hidden />
                </span>
                <div className="min-w-0 flex-[1.5]">
                  <div className="font-heading text-[15px] font-bold text-ink">{g.title}</div>
                  <div className="mt-0.5 text-[12.5px] leading-snug text-muted">{g.description}</div>
                </div>
                <div className="min-w-[120px] flex-1">
                  <div className="text-[11px] font-extrabold text-muted-faint">{t("progress")}</div>
                  <div className="font-heading text-lg font-bold" style={{ color }}>{g.progressPct}%</div>
                  <div className="mt-1 h-[7px] overflow-hidden rounded-full bg-[#F1ECE2]">
                    <div className="h-full rounded-full" style={{ width: `${g.progressPct}%`, background: color }} />
                  </div>
                  <div className="mt-1.5 text-[11px] text-muted-faint">
                    {t("sessions", { done: g.sessionsDone, total: g.sessionsTotal })}
                  </div>
                </div>
                <div className="min-w-[120px] flex-[0.9]">
                  <div className="text-[11px] font-extrabold text-muted-faint">{t("evidence")}</div>
                  <div className="mt-1 flex gap-1.5">
                    {[
                      { icon: PlayCircle, v: g.evidenceCount.sessions },
                      { icon: FileText, v: g.evidenceCount.docs },
                      { icon: Image, v: g.evidenceCount.media },
                    ].map((e, j) => (
                      <span key={j} className="flex items-center gap-1 rounded-md bg-[#F4EFE6] px-1.5 py-1 text-[11px] font-extrabold text-muted-strong">
                        <e.icon className="size-[11px]" aria-hidden /> {e.v}
                      </span>
                    ))}
                  </div>
                  <div className="mt-1.5 text-[11px] text-muted-faint">{t("nextReview")}</div>
                  <div className="text-xs font-extrabold text-primary">{g.nextReview}</div>
                </div>
              </div>
            );
          })}
        </div>

        {/* right rail — derived from the learner's REAL goals, never canned copy */}
        <div className="flex flex-col gap-3.5">
          <Card>
            <div className="mb-3.5 font-heading text-[15px] font-bold text-ink">{t("focusAreas")}</div>
            <div className="flex flex-col gap-3.5">
              {data.goals.slice(0, 3).map((g, i) => {
                const Icon = [Type, PenLine, Brain][i % 3];
                const tint = ["bg-primary/10 text-primary", "bg-teal-50 text-teal-600", "bg-amber-50 text-amber-600"][i % 3];
                return (
                  <div key={g.id} className="flex gap-2.5">
                    <span className={cn("grid size-[34px] shrink-0 place-items-center rounded-[10px]", tint)}>
                      <Icon className="size-[17px]" aria-hidden />
                    </span>
                    <div>
                      <div className="text-[13px] font-extrabold text-ink">{g.area}</div>
                      <div className="text-xs leading-snug text-muted">{g.title}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
          {data.goals.some((g) => g.progressPct >= 50) && (
            <div className="rounded-[18px] border border-emerald-200 bg-emerald-50 p-[18px]">
              <div className="mb-2.5 font-heading text-sm font-bold text-emerald-700">
                {tov("workingWell")}
              </div>
              <div className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-ink-2">
                {[...data.goals]
                  .filter((g) => g.progressPct >= 50)
                  .sort((a, b) => b.progressPct - a.progressPct)
                  .slice(0, 3)
                  .map((g) => (
                    <div key={g.id}>✓ {g.title} — {g.progressPct}%</div>
                  ))}
              </div>
            </div>
          )}
          <Card>
            <div className="mb-2.5 font-heading text-sm font-bold text-ink">{t("accommodations")}</div>
            <div className="flex flex-wrap gap-1.5">
              {data.acceptedAccommodations.map((a) => (
                <span key={a} className="rounded-full bg-primary/10 px-2.5 py-1 text-[11.5px] font-extrabold text-primary-dark">{a}</span>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
