"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  isLearningExperienceDisabled,
  learningExperienceDisabledEventName,
  type LearningExperienceFeature,
  type LearningExperienceFlags,
} from "@/lib/learning-experience/feature-disabled";

export function CapabilityLinks({
  learnerId: _learnerId,
  role = "learner",
  flags,
}: {
  learnerId?: string;
  role?: "learner" | "parent";
  flags: LearningExperienceFlags;
}) {
  const t = useTranslations("learningExperience");
  const [disabled, setDisabled] = useState<Partial<Record<LearningExperienceFeature, boolean>>>({});
  useEffect(() => {
    const syncStored = () => {
      setDisabled(Object.fromEntries(
        (["coLearning", "projects", "classroom", "offline", "learnerVoice"] as const)
          .filter((feature) => isLearningExperienceDisabled(feature))
          .map((feature) => [feature, true]),
      ));
    };
    const onDisabled = (event: Event) => {
      const feature = (event as CustomEvent<LearningExperienceFeature>).detail;
      setDisabled((current) => ({ ...current, [feature]: true }));
    };
    syncStored();
    const eventName = learningExperienceDisabledEventName();
    window.addEventListener(eventName, onDisabled);
    return () => window.removeEventListener(eventName, onDisabled);
  }, []);
  const projects = flags.learnerProjectsPortfolio && !disabled.projects;
  const voice = flags.learnerVoice && !disabled.learnerVoice;
  const coLearning = flags.coLearningCoach && !disabled.coLearning;
  const downloads = flags.offlineLearningPackages && !disabled.offline;
  if (!projects && !voice && !coLearning && !downloads) return null;

  const projectHref = role === "parent" ? "/parent/portfolio" : "/learner/projects";
  const voiceHref = role === "parent" ? "/parent/support-requests" : "/learner/voice";
  if (role === "parent") {
    return (
      <nav aria-label={t("links.parentNavLabel")} className="mt-4 flex flex-wrap gap-2">
        {coLearning && <Link href="/parent/co-learning" className="inline-flex min-h-11 items-center rounded-full border border-default bg-card px-4 font-bold text-primary hover:bg-surface">{t("entryPoints.helpChildLearn")}</Link>}
        {projects && <Link href={projectHref} className="inline-flex min-h-11 items-center rounded-full border border-default bg-card px-4 font-bold text-primary hover:bg-surface">{t("links.sharedWork")}</Link>}
        {voice && <Link href={voiceHref} className="inline-flex min-h-11 items-center rounded-full border border-default bg-card px-4 font-bold text-primary hover:bg-surface">{t("links.supportRequests")}</Link>}
      </nav>
    );
  }
  return (
    <nav aria-label={t("links.learnerNavLabel")} className="mt-4 flex flex-wrap gap-2">
      {projects && <Link href={projectHref} className="inline-flex min-h-11 items-center rounded-full border border-default bg-card px-4 font-bold text-primary hover:bg-surface">{t("links.projects")}</Link>}
      {voice && <Link href={voiceHref} className="inline-flex min-h-11 items-center rounded-full border border-default bg-card px-4 font-bold text-primary hover:bg-surface">{t("links.myGoals")}</Link>}
      {downloads && <Link href="/learner/downloads" className="inline-flex min-h-11 items-center rounded-full border border-default bg-card px-4 font-bold text-primary hover:bg-surface">{t("entryPoints.downloads")}</Link>}
    </nav>
  );
}
