"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { isLxEnabled, useLxCapabilities } from "@/lib/api/learning-experience/capabilities";

export function CapabilityLinks({ learnerId, role = "learner" }: { learnerId?: string; role?: "learner" | "parent" }) {
  const t = useTranslations("learningExperience");
  const read = useLxCapabilities(learnerId);
  const projects = isLxEnabled(read, "projects");
  const voice = isLxEnabled(read, "learnerVoice");
  const coLearning = isLxEnabled(read, "coLearning");
  const downloads = isLxEnabled(read, "offlinePackages");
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
