"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { AssessmentRunner } from "@/components/assessment/AssessmentRunner";
import { Loading } from "@/components/states/Loading";
import { ASSESSMENT_TOTAL as TOTAL } from "@/lib/assessment/instrument";

/**
 * Parent onboarding assessment — the parent fills out the shared learner
 * instrument for the child they just added. The same instrument is served to
 * invited teachers / caregivers / therapists at /assessment/[learnerId].
 *
 * The learner is normally passed via ?learnerId (the add-learner flow links it),
 * but a parent who already has a learner can land here without it (nav, deep
 * link, refresh). In that case resolve their existing learner instead of dead-
 * ending on "add a learner first" — only show that when they truly have none.
 */
export default function AssessmentPage() {
  const router = useRouter();
  const params = useSearchParams();
  const qpLearnerId = params.get("learnerId") ?? "";
  const initialStep = Math.min(Math.max(Number.parseInt(params.get("step") ?? "1", 10) || 1, 1), TOTAL);

  // Only fetch when the URL didn't carry a learner; "" is the session-scoped
  // local endpoint (/api/parent/learners) so no parentId is needed.
  const owned = useResult(
    () => (qpLearnerId ? Promise.resolve({ status: "success" as const, data: [] }) : api.listLearnersForParent("")),
    [qpLearnerId],
  );
  const firstOwned = owned.data?.[0];

  const learnerId = qpLearnerId || firstOwned?.id || "";
  const name = params.get("name") || firstOwned?.firstName || "your child";
  // Optional post-submit destination for callers whose baseline is already
  // complete (first-run checklist, Brain Clone watch) — chaining those into
  // the baseline runner would mint a duplicate session. Same-origin paths
  // only; anything else falls back to the baseline chain.
  const rawReturnTo = params.get("returnTo") ?? "";
  const returnTo = rawReturnTo.startsWith("/") && !rawReturnTo.startsWith("//") ? rawReturnTo : "";

  const syncStep = (n: number) => {
    const sp = new URLSearchParams(Array.from(params.entries()));
    sp.set("step", String(n));
    router.replace(`/onboarding/assessment?${sp.toString()}`, { scroll: false });
  };

  // Wait for learner resolution before rendering (avoids a flash of the
  // "add a learner first" empty state for a parent who actually has one).
  if (!qpLearnerId && owned.status === "loading") {
    return (
      <div className="grid min-h-[60vh] place-items-center px-6">
        <Loading />
      </div>
    );
  }

  return (
    <AssessmentRunner
      learnerId={learnerId}
      name={name}
      initialStep={initialStep}
      onStepChange={syncStep}
      saveExitHref="/parent/home"
      finalCtaKey="startDiscovery"
      onComplete={async () => {
        // Explicit final submission (ADR 0009 §3): atomically sets
        // submitted=true and enqueues the durable role-aware canonical sync.
        // Best-effort here — an incomplete/failed submit never blocks the
        // baseline handoff; the parent can re-submit from their dashboard and
        // the visible sync status stays honest.
        try {
          await api.submitAssessment(learnerId, { relationship: "parent" });
        } catch {
          /* submission is retryable; the draft is already saved */
        }
        // The caller said the baseline is already complete — return there
        // instead of chaining into a duplicate baseline session.
        if (returnTo) {
          router.push(returnTo);
          return;
        }
        // Topology-aware baseline routing: the adaptive runner hard-requires
        // assessment-svc. Ask the server (the same signal behind the BFF's
        // SERVICE_UNCONFIGURED envelope) BEFORE routing; when the service is
        // unconfigured (self-contained topology) go to the legacy local
        // baseline, which persists via the web BFF. Probe failure keeps the
        // adaptive default — the adaptive page itself falls back on a
        // SERVICE_UNCONFIGURED/SERVICE_UNREACHABLE start error.
        let adaptive = true;
        let allowLegacy = true;
        try {
          const res = await fetch("/api/onboarding/baseline-config", { headers: { accept: "application/json" } });
          const json = (await res.json()) as { data?: { adaptive?: boolean; allowLegacy?: boolean } };
          adaptive = json?.data?.adaptive !== false;
          allowLegacy = json?.data?.allowLegacy !== false;
        } catch {
          /* probe unreachable → keep the adaptive default */
        }
        // When the legacy quiz is not allowed (production without the
        // self-contained opt-in), always route to the adaptive runner — a
        // misconfigured assessment-svc then surfaces an honest error card
        // instead of silently downgrading the baseline to a 4-question quiz.
        const target = adaptive || !allowLegacy ? "/onboarding/baseline-adaptive" : "/onboarding/baseline";
        router.push(`${target}?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(name)}`);
      }}
    />
  );
}
