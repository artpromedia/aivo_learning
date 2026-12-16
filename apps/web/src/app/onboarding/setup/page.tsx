"use client";

import { SetupFrame } from "@/components/onboarding/SetupFrame";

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
 *
 * Which learner is shown comes from the parent's scoped roster
 * (lib/onboarding/setup-roster): a link without a target asks the parent to
 * choose — never the first child — and a target that is not on the roster is
 * refused rather than swapped for a sibling.
 */
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { listLearnersForParent } from "@/lib/api";
import { getAdaptiveOnboardingProjection, getAdultNextAction } from "@/lib/api/onboarding-projection";
import { ownObligationsFrom } from "@/lib/journey/setup-checklist";
import { resolveSetupTarget, setupHomeHref, setupRosterFrom, type SetupRosterChild } from "@/lib/onboarding/setup-roster";
import { useResult } from "@/lib/api/useResult";
import {
  SetupHomeChildSelector,
  SetupHomeEmpty,
  SetupHomeNotOnRoster,
  SetupHomeSiblingSwitcher,
  SetupHomeSkeleton,
  SetupHomeStation,
  SetupHomeUnavailable,
} from "@/components/journey";

export default function SetupHomePage() {
  return (
    <SetupFrame main>
      <SetupHomePageContent />
    </SetupFrame>
  );
}

function SetupHomePageContent() {
  const t = useTranslations("parent.journey");
  const router = useRouter();
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  const learnerName = params.get("name") || "";
  const [reloadKey, setReloadKey] = React.useState(0);
  const [rosterKey, setRosterKey] = React.useState(0);

  const roster = setupRosterFrom(useResult(() => listLearnersForParent(""), [rosterKey]));
  const target = resolveSetupTarget(roster, learnerId);

  const projection = useResult(
    () =>
      learnerId
        ? getAdaptiveOnboardingProjection(learnerId)
        : Promise.resolve({ status: "success" as const, data: null }),
    [learnerId, reloadKey],
  );

  // Which rows are THIS adult's own: the canonical service's answer, read
  // beside the projection. When it cannot be read the page falls back to the
  // checklist's own heuristics; it never guesses a row into "yours".
  const nextAction = useResult(
    () =>
      learnerId
        ? getAdultNextAction(learnerId)
        : Promise.resolve({ status: "success" as const, data: null }),
    [learnerId, reloadKey],
  );
  const ownObligations = React.useMemo(
    () => (nextAction.status === "success" && nextAction.data ? ownObligationsFrom(nextAction.data.obligations) : null),
    [nextAction],
  );
  const navigate = React.useCallback((href: string) => router.push(href), [router]);
  const choose = React.useCallback((child: SetupRosterChild) => router.push(setupHomeHref(child)), [router]);
  const addLearner = React.useCallback(() => router.push("/onboarding/learner/new"), [router]);

  if (!learnerId) {
    const title = t("setupTitle", { name: t("genericLearner") });
    if (roster.kind === "loading") {
      return (
        <Shell title={title}>
          <SetupHomeSkeleton learnerName={t("genericLearner")} />
        </Shell>
      );
    }
    if (roster.kind === "unavailable") {
      return (
        <Shell title={title}>
          <SetupHomeUnavailable onRetry={() => setRosterKey((k) => k + 1)} />
        </Shell>
      );
    }
    if (roster.kind === "empty") {
      return (
        <Shell title={title}>
          <SetupHomeEmpty onAddLearner={addLearner} />
        </Shell>
      );
    }
    return (
      <Shell title={title}>
        <SetupHomeChildSelector learners={roster.children} onChoose={choose} onAddLearner={addLearner} />
      </Shell>
    );
  }

  if (target.kind === "notOnRoster") {
    return (
      <Shell title={t("setupTitle", { name: t("genericLearner") })}>
        <SetupHomeNotOnRoster learners={target.children} onChoose={choose} onAddLearner={addLearner} />
      </Shell>
    );
  }

  const name = (target.kind === "resolved" && target.child.name) || learnerName || t("genericLearner");

  return (
    <Shell title={t("setupTitle", { name })}>
      {target.kind === "resolved" ? <SetupHomeSiblingSwitcher siblings={target.siblings} onChoose={choose} /> : null}
      {projection.status === "loading" ? <SetupHomeSkeleton learnerName={name} /> : null}
      {projection.status === "error" || (projection.status === "success" && !projection.data) ? (
        <SetupHomeUnavailable onRetry={() => setReloadKey((k) => k + 1)} />
      ) : null}
      {projection.status === "success" && projection.data ? (
        <SetupHomeStation
          projection={projection.data}
          learnerName={name}
          ownObligations={ownObligations}
          onNavigate={navigate}
        />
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
