"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { isLxEnabled, useLxCapabilities } from "@/lib/api/learning-experience/capabilities";

export function CapabilityLinks({ learnerId, role = "learner" }: { learnerId?: string; role?: "learner" | "parent" }) {
  const t = useTranslations("learningExperience");
  const read = useLxCapabilities(learnerId);
  const projects = isLxEnabled(read, "projects");
  const voice = isLxEnabled(read, "learnerVoice");
  if (!projects && !voice) return null;

  const projectHref = role === "parent" ? "/parent/portfolio" : "/learner/projects";
  const voiceHref = role === "parent" ? "/parent/support-requests" : "/learner/voice";
  return (
    <nav aria-label={role === "parent" ? t("links.parentNavLabel") : t("links.learnerNavLabel")} className="mt-4 flex flex-wrap gap-2">
      {projects ? <Link href={projectHref} className="inline-flex min-h-11 items-center rounded-full border border-default bg-card px-4 font-bold text-primary hover:bg-surface">{role === "parent" ? t("links.sharedWork") : t("links.projects")}</Link> : null}
      {voice ? <Link href={voiceHref} className="inline-flex min-h-11 items-center rounded-full border border-default bg-card px-4 font-bold text-primary hover:bg-surface">{role === "parent" ? t("links.supportRequests") : t("links.myGoals")}</Link> : null}
    </nav>
  );
}
