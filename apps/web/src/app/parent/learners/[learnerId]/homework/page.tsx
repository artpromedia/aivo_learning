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
import { ParentSectionHeader } from "@/components/parent/inner/ParentSectionHeader";

export default function HomeworkTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.learnerProfile.homework");
  const ts = useTranslations("tutors.subjects");
  const tc = useTranslations("common");
  const tt = useTranslations("parent.learnerProfile.tabs");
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
      <ParentSectionHeader title={tt("homework")} />
      <div className="mb-4 flex items-start gap-3 rounded-card border border-default bg-surface px-4 py-3">
        <Shield className="mt-0.5 size-5 shrink-0 text-action" aria-hidden />
        <p className="text-sm text-ink-2">{t("note", { name })}</p>
      </div>
      {rows.length === 0 ? (
        <EmptyState title={t("empty")} illustration="coach" variant="compact" />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-card border border-default bg-card px-4 py-3 sm:flex-nowrap sm:gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-md border border-subtle bg-surface">
                <BookOpen className="size-[18px] text-action" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-ink">{r.title}</div>
                <div className="text-xs text-muted">{ts(r.subject)}</div>
              </div>
              <span
                className={cn(
                  "rounded-chip border px-2 py-0.5 text-xs font-bold capitalize",
                  r.status === "completed" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : r.status === "in_progress" ? "border-amber-200 bg-amber-50 text-amber-800" : "border-default bg-surface text-muted-strong",
                )}
              >
                {r.status.replace("_", " ")}
              </span>
              <Button variant="secondary" size="sm" href={pinGateHref(r)}>
                {cta(r.status)}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
