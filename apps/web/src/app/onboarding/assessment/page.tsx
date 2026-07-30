"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, CloudUpload, Loader2, ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { AssessmentRunner } from "@/components/assessment/AssessmentRunner";
import { RoleAssessmentRunner } from "@/components/assessment/RoleAssessmentRunner";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import {
  ASSESSMENT_SECTIONS as SECTIONS,
  ASSESSMENT_TOTAL as TOTAL,
} from "@/lib/assessment/instrument";
import { decideAfterSubmit, isLegacyDraft } from "./submit-gate";

/**
 * Parent onboarding assessment.
 *
 * Instrument-version pinning (W-01): an EMPTY draft (or one already on the
 * role instrument) runs the role-aware RoleAssessmentRunner for role="parent"
 * — sections → review → attest → gated submit, the same flow invited adults
 * get. An in-flight LEGACY draft (plain answers under the shared instrument)
 * keeps the legacy AssessmentRunner so no saved progress is lost, and gains
 * an explicit BLOCKING submit gate here instead.
 *
 * The submit gate (both paths): only a successful POST /submit advances to
 * the baseline chain. 422 INCOMPLETE routes back into the runner at the first
 * missing section; sync_failed blocks with retry; sync_pending may proceed
 * but is labeled "Submitted — syncing", never as confirmed.
 */

type GateState =
  | { phase: "idle" }
  | { phase: "submitting" }
  | { phase: "submitted"; syncStatus: "synced" | "submitted" | "sync_pending"; syncing: boolean }
  | { phase: "sync_failed"; retrying: boolean }
  | { phase: "incomplete"; missing: string[]; step: number }
  | { phase: "error"; code: string };

const SECTION_KEYS = SECTIONS.map((s) => s.key);

export default function AssessmentPage() {
  const t = useTranslations("onboarding.assessment");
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

  // Load the draft ONCE up front to pick the pinned instrument (legacy vs role).
  const draft = useResult(
    () =>
      learnerId
        ? api.getOrCreateParentAssessment(learnerId)
        : Promise.resolve({ status: "success" as const, data: null }),
    [learnerId],
  );

  const [gate, setGate] = React.useState<GateState>({ phase: "idle" });
  // Remount target for the legacy runner after a 422 routes back to a section.
  const [runnerKey, setRunnerKey] = React.useState(0);
  const [runnerStep, setRunnerStep] = React.useState<number | null>(null);

  const syncStep = (n: number) => {
    const sp = new URLSearchParams(Array.from(params.entries()));
    sp.set("step", String(n));
    router.replace(`/onboarding/assessment?${sp.toString()}`, { scroll: false });
  };

  /** Post-submit routing — unchanged topology-aware baseline chain. */
  const routeAfterSubmit = React.useCallback(async () => {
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
  }, [returnTo, router, learnerId, name]);

  /**
   * BLOCKING submit (W-01, legacy-instrument path): the flow advances only on
   * an inspected success envelope — a thrown fetch, an INCOMPLETE 422 or a
   * parked sync can never silently drop the submission and move on.
   */
  const submitNow = React.useCallback(async () => {
    setGate((g) => (g.phase === "sync_failed" ? { phase: "sync_failed", retrying: true } : { phase: "submitting" }));
    const res = await api.submitAssessment(learnerId, { relationship: "parent" });
    const decision = decideAfterSubmit(res, SECTION_KEYS);
    switch (decision.kind) {
      case "advance":
        setGate({ phase: "submitted", syncStatus: decision.syncStatus, syncing: decision.syncing });
        return;
      case "blocked_sync_failed":
        setGate({ phase: "sync_failed", retrying: false });
        return;
      case "incomplete":
        setGate({ phase: "incomplete", missing: decision.missing, step: decision.step });
        return;
      case "error":
        setGate({ phase: "error", code: decision.code });
        return;
    }
  }, [learnerId]);

  const backToMissingSection = (step: number) => {
    setRunnerStep(step);
    setRunnerKey((k) => k + 1);
    setGate({ phase: "idle" });
    syncStep(step);
  };

  // Wait for learner + draft resolution before rendering (avoids a flash of
  // the "add a learner first" empty state / the wrong instrument).
  if ((!qpLearnerId && owned.status === "loading") || (learnerId && draft.status === "loading")) {
    return (
      <div className="grid min-h-[60vh] place-items-center px-6">
        <Loading />
      </div>
    );
  }
  if (learnerId && draft.status === "error") {
    return (
      <div className="grid min-h-[60vh] place-items-center px-6">
        <div className="w-full max-w-md">
          <ErrorState onRetry={draft.reload} />
        </div>
      </div>
    );
  }

  // ── submit-gate interstitials (legacy path) ────────────────────────────────
  if (gate.phase === "submitting") {
    return (
      <div className="grid min-h-[60vh] place-items-center px-6">
        <Loading label={t("submitting")} />
      </div>
    );
  }
  if (gate.phase !== "idle") {
    return (
      <div className="theme-cool font-rounded grid min-h-screen place-items-center bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,#ECE7FB_0%,transparent_60%)] px-6 text-ink">
        <div className="w-full max-w-[520px] animate-pop-in rounded-[26px] bg-white px-8 py-9 text-center shadow-[0_24px_60px_-28px_rgba(124,58,237,0.3)]">
          {gate.phase === "submitted" && (
            <>
              <h1 className="font-heading text-[26px] font-bold text-ink">{t("submittedGateTitle")}</h1>
              <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-muted">
                {t("submittedGateBody", { name })}
              </p>
              <span
                className={`mt-4 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-bold ${gate.syncing ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}
              >
                <CloudUpload className="size-4" aria-hidden />
                {gate.syncing ? t("submittedSyncing") : t("submittedConfirmed")}
              </span>
              <button
                type="button"
                onClick={() => void routeAfterSubmit()}
                className="mt-6 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[16px] bg-gradient-primary font-heading text-[17px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {t("continueCta")} <ArrowRight className="size-[18px]" aria-hidden />
              </button>
            </>
          )}
          {gate.phase === "sync_failed" && (
            <>
              <div className="mx-auto mb-3.5 grid size-[64px] place-items-center rounded-full bg-red-50">
                <ShieldAlert className="size-[32px] text-error" aria-hidden />
              </div>
              <h1 className="font-heading text-[26px] font-bold text-ink">{t("submitSyncFailedTitle")}</h1>
              <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-muted">
                {t("submitSyncFailedBody")}
              </p>
              <button
                type="button"
                onClick={() => void submitNow()}
                disabled={gate.retrying}
                className="mt-6 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[16px] bg-gradient-primary font-heading text-[17px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {gate.retrying ? (
                  <>
                    <Loader2 className="size-[18px] animate-spin" aria-hidden /> {t("submitting")}
                  </>
                ) : (
                  t("submitSyncFailedRetry")
                )}
              </button>
              <Link href="/parent/home" className="mt-3 inline-block text-[15px] font-bold text-muted">
                {t("saveExit")}
              </Link>
            </>
          )}
          {gate.phase === "incomplete" && (
            <>
              <h1 className="font-heading text-[26px] font-bold text-ink">{t("submitIncompleteTitle")}</h1>
              <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-muted">
                {t("submitIncompleteBody", { count: gate.missing.length })}
              </p>
              <button
                type="button"
                onClick={() => backToMissingSection(gate.step)}
                className="mt-6 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[16px] bg-gradient-primary font-heading text-[17px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {t("submitIncompleteCta")} <ArrowRight className="size-[18px]" aria-hidden />
              </button>
            </>
          )}
          {gate.phase === "error" && (
            <>
              <div className="mx-auto mb-3.5 grid size-[64px] place-items-center rounded-full bg-red-50">
                <ShieldAlert className="size-[32px] text-error" aria-hidden />
              </div>
              <h1 className="font-heading text-[26px] font-bold text-ink">{t("submitFailedTitle")}</h1>
              <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-muted">
                {t("submitFailedBody")}
              </p>
              <button
                type="button"
                onClick={() => void submitNow()}
                className="mt-6 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[16px] bg-gradient-primary font-heading text-[17px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {t("submitFailedRetry")}
              </button>
              <Link href="/parent/home" className="mt-3 inline-block text-[15px] font-bold text-muted">
                {t("saveExit")}
              </Link>
            </>
          )}
        </div>
      </div>
    );
  }

  // ── instrument pinning ─────────────────────────────────────────────────────
  const legacy = learnerId
    ? isLegacyDraft((draft.data?.answers as Record<string, unknown> | undefined) ?? null)
    : true; // no learner → the legacy runner renders the "add a learner first" state

  if (!legacy) {
    // Role instrument: the runner owns sections → review → attest → gated
    // submit (422 jumps back; sync_failed blocks with retry on its submitted
    // panel). Continue is explicit and carries the honest sync status.
    return (
      <RoleAssessmentRunner
        learnerId={learnerId}
        learnerName={name}
        role="parent"
        saveExitHref="/parent/home"
        onContinue={() => void routeAfterSubmit()}
      />
    );
  }

  return (
    <AssessmentRunner
      key={runnerKey}
      learnerId={learnerId}
      name={name}
      initialStep={runnerStep ?? initialStep}
      onStepChange={syncStep}
      saveExitHref="/parent/home"
      finalCtaKey="startDiscovery"
      onComplete={() => void submitNow()}
    />
  );
}
