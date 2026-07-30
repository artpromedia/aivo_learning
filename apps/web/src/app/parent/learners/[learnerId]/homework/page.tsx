"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Shield, BookOpen } from "lucide-react";
import type { LessonRun } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives/Button";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

export default function HomeworkTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.learnerProfile.homework");
  const ts = useTranslations("tutors.subjects");
  const tc = useTranslations("common");
  const runs = useResult(() => api.listLessonRuns(learnerId), [learnerId]);
  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);

  if (runs.status === "loading" || learner.status === "loading") return <Loading label={tc("states.loading")} />;
  if (runs.status === "error") {
    return <ErrorState onRetry={runs.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }
  const name = learner.data?.firstName ?? tc("aLearner");
  const rows = runs.data ?? [];
  const cta = (s: string) => (s === "completed" ? t("view") : s === "in_progress" ? t("continue") : t("start"));
  // Deep-link the PIN gate with THIS learner + the run's destination so the
  // handoff survives the gate: a completed run reviews on /learner, everything
  // else opens the tutor's stage. signInLearner re-validates returnTo
  // server-side, so the query string is convenience, not authority.
  const pinGateHref = (r: LessonRun) => {
    const qs = new URLSearchParams({ learnerId });
    if (learner.data?.firstName) qs.set("name", learner.data.firstName);
    qs.set("run", r.id);
    qs.set("returnTo", r.status === "completed" ? "/learner" : `/learner/stage/${r.tutorId}`);
    return `/onboarding/pin-gate?${qs.toString()}`;
  };

  return (
    <div>
      <div className="mb-4 flex items-center gap-3 rounded-2xl border border-[#E6DFF6] bg-[#F4F1FB] px-[18px] py-[15px]">
        <Shield className="size-5 shrink-0 text-primary" aria-hidden />
        <div className="text-[13.5px] font-semibold text-[#5B4A86]">{t("note", { name })}</div>
      </div>
      {rows.length === 0 ? (
        <EmptyState title={t("empty")} illustration="coach" variant="compact" />
      ) : (
        <div className="flex flex-col gap-2.5">
          {rows.map((r) => (
            <div key={r.id} className="flex items-center gap-4 rounded-[14px] border border-default bg-card px-[18px] py-[15px]">
              <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-primary/10">
                <BookOpen className="size-[18px] text-primary" aria-hidden />
              </span>
              <div className="flex-1">
                <div className="text-sm font-extrabold text-ink">{r.title}</div>
                <div className="text-[12.5px] text-muted">{ts(r.subject)}</div>
              </div>
              <span
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-extrabold",
                  r.status === "completed" ? "bg-emerald-50 text-emerald-600" : r.status === "in_progress" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-muted-strong",
                )}
              >
                {r.status.replace("_", " ")}
              </span>
              <Button variant="secondary" size="sm" href={pinGateHref(r)}>
                {cta(r.status)}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
