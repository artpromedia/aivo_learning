"use client";

/**
 * FX02 path map: the trail of bands for one tutor (mastered / current /
 * next) from BX04 levels, skinned with the learner's special-interest theme
 * pack. The current node is highlighted; an unavailable read says so.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTutorShell } from "@aivo/lesson-shell/client";
import { getThemePack } from "@aivo/stage-engine";
import * as api from "@/lib/api";
import { listLearnerPathProgress } from "@/lib/api/adaptive-learning";
import type { Result } from "@/lib/contracts/types";
import type { LearnerSkillProgress as Skill } from "@/lib/lesson-shell/skill-progress";
import { LearnerSkillProgress } from "./LearnerSkillProgress";
import { buildPathTrail, type PathNode } from "@/lib/levels/pathTrail";
import { SubjectIcon } from "@/components/learner/stage/SubjectIcon";
import { subjectKeyForTutor } from "@/components/learner/stage/subject-identity";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import { cn } from "@/lib/cn";

export function PathMapView({
  subjectName,
  tutorName,
  nodes,
  caughtUp,
  themeKey,
  status,
  progress,
}: {
  subjectName?: string;
  tutorName?: string;
  nodes: PathNode[];
  caughtUp: boolean;
  themeKey?: string;
  status: "loading" | "ready" | "unavailable";
  progress?: { skills: Skill[]; partial: boolean };
}) {
  const t = useTranslations("learner.progress");
  const pack = getThemePack(themeKey);
  const label = subjectName ?? tutorName ?? "";
  return (
    <section aria-labelledby="path-title" data-testid="path-map" className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <header className="mb-6 border-b border-subtle pb-6">
      <h1 id="path-title" className="font-heading text-xl font-bold text-ink">
        {t("pathTitle", { subject: label })}
      </h1>
      <p className="mt-2 max-w-prose text-sm text-muted">{t("purpose")}</p>
      </header>
      {progress && <LearnerSkillProgress {...progress} />}
      {status === "unavailable" ? (
        <p role="status" data-testid="path-unavailable" className="mt-4 rounded-lg border border-subtle bg-card p-5 text-sm font-semibold text-muted">{t("pathUnavailable")}</p>
      ) : status === "loading" ? (
        <p role="status" className="mt-4 text-sm font-semibold text-muted">…</p>
      ) : nodes.length === 0 ? (
        <p data-testid="path-empty" className="mt-4 text-sm font-semibold text-muted">{t("pathEmpty", { subject: label })}</p>
      ) : (
        <ol className="mt-5 flex flex-col gap-3 rounded-panel border border-subtle bg-card p-4 sm:p-6" aria-label={t("pathTitle", { subject: label })}>
          {nodes.map((n) => (
            <li
              key={n.band}
              data-testid={`path-node-${n.band}`}
              data-state={n.state}
              aria-current={n.state === "current" ? "step" : undefined}
              className={cn(
                "flex min-h-12 items-center gap-3 rounded-lg border px-4 py-2.5",
                n.state === "current" ? "border-2 bg-white shadow-none" : "border-subtle bg-surface",
              )}
              style={n.state === "current" ? { borderColor: pack.accent } : undefined}
            >
              <span aria-hidden className="text-xl">
                {n.state === "earlier" ? pack.stops[0] : n.state === "current" ? pack.mover : pack.stops[2]}
              </span>
              <span className="flex-1 text-sm font-extrabold text-ink">{t("pathNode", { band: n.band === "PreK" ? "PreK" : n.band })}</span>
              <span className="text-xs font-bold text-muted">{t(`pathState.${n.state}`)}</span>
            </li>
          ))}
          {caughtUp && (
            <li data-testid="path-caught-up" className="text-center text-sm font-extrabold text-emerald-700">{t("caughtUp")}</li>
          )}
        </ol>
      )}
      <Link href="/learner/stages" className="mt-6 inline-flex min-h-12 items-center text-sm font-bold text-primary">
        {t("pathBack")}
      </Link>
    </section>
  );
}

export function PathMapClient({ learnerId, tutorId }: { learnerId: string; tutorId: string }) {
  return <ScopedPathMap key={JSON.stringify([learnerId, tutorId])} learnerId={learnerId} tutorId={tutorId} />;
}

function ScopedPathMap({ learnerId, tutorId }: { learnerId: string; tutorId: string }) {
  const tSubject = useTranslations("subjectNames");
  const shell = getTutorShell(tutorId);
  const rawSubject = subjectKeyForTutor(tutorId) ?? shell?.subject ?? tutorId;
  const subjectName = subjectDisplayName(rawSubject, tSubject);
  const [levels, setLevels] = React.useState<Result<api.TutorLevel[]> | null>(null);
  const [progress, setProgress] = React.useState<{ skills: Skill[]; partial: boolean }>();
  React.useEffect(() => {
    let live = true;
    void api.getLearnerLevels(learnerId).then((r) => live && setLevels(r));
    return () => { live = false; };
  }, [learnerId]);
  React.useEffect(() => {
    let live = true;
    void listLearnerPathProgress(learnerId, tutorId).then((result) => {
      if (live) setProgress(result.status === "success" && result.data ? result.data : { skills: [], partial: true });
    }, () => { if (live) setProgress({ skills: [], partial: true }); });
    return () => { live = false; };
  }, [learnerId, tutorId]);
  const level = levels?.status === "success" ? (levels.data ?? []).find((l: api.TutorLevel) => l.tutorSlug === tutorId) : undefined;
  const status = levels === null ? "loading" : levels.status === "success" ? "ready" : "unavailable";
  return (
    <PathMapView
      subjectName={subjectName}
      nodes={level ? buildPathTrail(level.deliveryBand, level.gradeBand) : []}
      caughtUp={Boolean(level?.caughtUp)}
      status={status}
      progress={progress}
    />
  );
}
