"use client";

/**
 * Station 1A route — the family setup home.
 *
 * One read (`getAdaptiveOnboardingProjection`), one truth. The page owns only
 * the fetch and the four honest outcomes the artboard's state strip requires —
 * loading, no learner yet, service unavailable, and the checklist itself —
 * while every progress claim on screen comes from
 * `SetupHomeStation`/`buildSetupChecklist`.
 *
 * The projection is deliberately NOT merged with any local cursor: a device
 * that thinks it finished a step does not get to say so here (the contract
 * note on lib/api/onboarding-projection). Refetching on focus keeps a family
 * that finished a task on their phone from staring at a stale desktop list.
 */
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { getAdaptiveOnboardingProjection } from "@/lib/api/onboarding-projection";
import { useResult } from "@/lib/api/useResult";
import {
  SetupHomeEmpty,
  SetupHomeSkeleton,
  SetupHomeStation,
  SetupHomeUnavailable,
} from "@/components/journey";

export default function SetupHomePage() {
  const t = useTranslations("parent.journey");
  const router = useRouter();
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  const learnerName = params.get("name") || "";
  const [reloadKey, setReloadKey] = React.useState(0);

  const projection = useResult(
    () =>
      learnerId
        ? getAdaptiveOnboardingProjection(learnerId)
        : Promise.resolve({ status: "success" as const, data: null }),
    [learnerId, reloadKey],
  );

  const navigate = React.useCallback((href: string) => router.push(href), [router]);

  if (!learnerId) {
    return (
      <Shell title={t("setupTitle", { name: learnerName || t("genericLearner") })}>
        <SetupHomeEmpty onAddLearner={() => router.push("/onboarding/learner/new")} />
      </Shell>
    );
  }

  const name = learnerName || t("genericLearner");

  return (
    <Shell title={t("setupTitle", { name })}>
      {projection.status === "loading" ? <SetupHomeSkeleton learnerName={name} /> : null}
      {projection.status === "error" || (projection.status === "success" && !projection.data) ? (
        <SetupHomeUnavailable onRetry={() => setReloadKey((k) => k + 1)} />
      ) : null}
      {projection.status === "success" && projection.data ? (
        <SetupHomeStation projection={projection.data} learnerName={name} onNavigate={navigate} />
      ) : null}
    </Shell>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="theme-cool min-h-screen bg-journey-canvas px-4 py-8 font-body-adult text-ink sm:px-6">
      <div className="mx-auto w-full max-w-[1200px]">
        <h1 className="font-display text-3xl font-bold text-journey-ink">{title}</h1>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}
