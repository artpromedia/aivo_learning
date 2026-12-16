"use client";

import { SetupFrame, useSetupPresentation } from "@/components/onboarding/SetupFrame";

import styles from "@/components/assessment/FlowSurface.module.css";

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
import { afterSubmitHref, decideAfterSubmit, isLegacyDraft } from "./submit-gate";

/**
 * Parent onboarding assessment.
 *
 * Fresh family rounds start on the scoped preparation board. Existing drafts and
 * explicit post-baseline editing flows stay on their pinned instrument. A legacy
 * draft with answers under the original instrument keeps its AssessmentRunner
 * and blocking submit gate.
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
  const team = useTranslations("parent.team");
  const switched = useSetupPresentation();
  const discovery = useTranslations("todayTasks");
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
  const firstOwned = owned.data?.length === 1 ? owned.data[0] : undefined;

  const learnerId = qpLearnerId || firstOwned?.id || "";
  const tOnboarding = useTranslations("onboarding");
  // The translated stand-in is copy for this page; links carry only a real name.
  const givenName = params.get("name") || firstOwned?.firstName || "";
  const name = givenName || tOnboarding("yourChild");
  // Optional post-submit destination for callers whose baseline is already
  // complete (first-run checklist, learner brain watch) — chaining those into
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

  // The contributor step comes next for every family; it requires nobody and
  // can be skipped, so "just you is enough" still holds (see afterSubmitHref).
  const routeAfterSubmit = React.useCallback(() => {
    router.push(afterSubmitHref(returnTo, learnerId, givenName));
  }, [returnTo, router, learnerId, givenName]);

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

  // Question runners already own a main landmark and their save-and-exit
  // action. Only the picker and interstitials need a main here.
  const panel = (content: React.ReactNode) => (
    <SetupFrame main progress={{ current: "assessment" }} exit={gate.phase === "idle" ? undefined : null}>
      {content}
    </SetupFrame>
  );

  // A fresh family round MAY begin with the coordinator’s named request list
  // (discovery preparation). Preparation is optional (owner decision): the
  // parent's own assessment below stays the default path, and the preparation
  // board is offered beside it, never forced. Historical and explicit
  // post-baseline editing flows retain their original instrument.
  const currentDraft = draft.status === "success" && draft.data?.learnerId === learnerId ? draft.data : null;
  const freshRound = Boolean(learnerId && currentDraft && !returnTo
    && !currentDraft.submitted && Object.keys(currentDraft.answers ?? {}).length === 0);
  if (!qpLearnerId && owned.status === "error") return panel(<ErrorState onRetry={owned.reload} />);
  if (!qpLearnerId && (owned.data?.length ?? 0) > 1) {
    return panel(
      <section data-setup-picker={switched || undefined}>
        <h1>{switched ? team("selectLearner") : "Choose a learner"}</h1>
        <ul>
          {owned.data?.map((child) => {
            const search = new URLSearchParams(params.toString());
            search.set("learnerId", child.id);
            if (child.firstName) search.set("name", child.firstName);
            return (
              <li key={child.id}>
                <Link className="inline-flex min-h-11 items-center font-bold text-action underline"
                  href={"/onboarding/assessment?" + search.toString()}>{child.firstName}</Link>
              </li>
            );
          })}
        </ul>
      </section>,
    );
  }
  if (learnerId && draft.status === "success" && draft.data && !currentDraft) {
    return panel(<ErrorState onRetry={draft.reload} />);
  }

  // Wait for learner + draft resolution before rendering (avoids a flash of
  // the "add a learner first" empty state / the wrong instrument).
  if ((!qpLearnerId && owned.status === "loading") || (learnerId && draft.status === "loading")) {
    return panel(
      <div data-workspace-theme="warm" className={`${styles.surface} grid min-h-[60vh] place-items-center px-6`}>
        <Loading />
      </div>
    );
  }
  if (learnerId && draft.status === "error") {
    return panel(
      <div data-workspace-theme="warm" className={`${styles.surface} grid min-h-[60vh] place-items-center px-6`}>
        <div className="w-full max-w-md">
          <ErrorState onRetry={draft.reload} />
        </div>
      </div>
    );
  }

  // ── submit-gate interstitials (legacy path) ────────────────────────────────
  if (gate.phase === "submitting") {
    return panel(
      <div data-workspace-theme="warm" className={`${styles.surface} grid min-h-[60vh] place-items-center px-6`}>
        <Loading label={t("submitting")} />
      </div>
    );
  }
  if (gate.phase !== "idle") {
    return panel(
      <div data-workspace-theme="warm" className={`${styles.surface} font-sans grid min-h-screen place-items-center bg-canvas px-6 text-ink`}>
        <div className="w-full max-w-[520px] animate-pop-in rounded-lg bg-white px-8 py-9 text-center ">
          {gate.phase === "submitted" && (
            <>
              <h1 className="font-heading text-2xl font-bold text-ink">{t("submittedGateTitle")}</h1>
              <p className="mx-auto mt-3 max-w-sm text-base leading-relaxed text-muted">
                {t("submittedGateBody", { name })}
              </p>
              <span
                className={`mt-4 inline-flex items-center gap-1.5 rounded-sm px-3.5 py-1.5 text-sm font-bold ${gate.syncing ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}
              >
                <CloudUpload className="size-4" aria-hidden />
                {gate.syncing ? t("submittedSyncing") : t("submittedConfirmed")}
              </span>
              <button
                type="button"
                onClick={() => void routeAfterSubmit()}
                className="mt-6 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-lg bg-action hover:bg-action-hover font-heading text-lg font-semibold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
              >
                {t("continueCta")} <ArrowRight className="size-[18px]" aria-hidden />
              </button>
            </>
          )}
          {gate.phase === "sync_failed" && (
            <>
              <div className="mx-auto mb-3.5 grid size-[64px] place-items-center rounded-full bg-red-50">
                <ShieldAlert className="size-[32px] text-[var(--journey-status-failure-fg)]" aria-hidden />
              </div>
              <h1 className="font-heading text-2xl font-bold text-ink">{t("submitSyncFailedTitle")}</h1>
              <p className="mx-auto mt-3 max-w-sm text-base leading-relaxed text-muted">
                {t("submitSyncFailedBody")}
              </p>
              <button
                type="button"
                onClick={() => void submitNow()}
                disabled={gate.retrying}
                className="mt-6 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-lg bg-action hover:bg-action-hover font-heading text-lg font-semibold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {gate.retrying ? (
                  <>
                    <Loader2 className="size-[18px] animate-spin" aria-hidden /> {t("submitting")}
                  </>
                ) : (
                  t("submitSyncFailedRetry")
                )}
              </button>
              <Link href="/parent/home" className="mt-3 inline-block text-base font-bold text-muted">
                {t("saveExit")}
              </Link>
            </>
          )}
          {gate.phase === "incomplete" && (
            <>
              <h1 className="font-heading text-2xl font-bold text-ink">{t("submitIncompleteTitle")}</h1>
              <p className="mx-auto mt-3 max-w-sm text-base leading-relaxed text-muted">
                {t("submitIncompleteBody", { count: gate.missing.length })}
              </p>
              <button
                type="button"
                onClick={() => backToMissingSection(gate.step)}
                className="mt-6 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-lg bg-action hover:bg-action-hover font-heading text-lg font-semibold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
              >
                {t("submitIncompleteCta")} <ArrowRight className="size-[18px]" aria-hidden />
              </button>
            </>
          )}
          {gate.phase === "error" && (
            <>
              <div className="mx-auto mb-3.5 grid size-[64px] place-items-center rounded-full bg-red-50">
                <ShieldAlert className="size-[32px] text-[var(--journey-status-failure-fg)]" aria-hidden />
              </div>
              <h1 className="font-heading text-2xl font-bold text-ink">{t("submitFailedTitle")}</h1>
              <p className="mx-auto mt-3 max-w-sm text-base leading-relaxed text-muted">
                {t("submitFailedBody")}
              </p>
              <button
                type="button"
                onClick={() => void submitNow()}
                className="mt-6 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-lg bg-action hover:bg-action-hover font-heading text-lg font-semibold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
              >
                {t("submitFailedRetry")}
              </button>
              <Link href="/parent/home" className="mt-3 inline-block text-base font-bold text-muted">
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

  // WS8 A — two different things, said once before the questions: what the
  // learner is ENROLLED in (sets the curriculum) and what the adult has
  // NOTICED (shapes presentation; never lowers the goal; stored as reported,
  // never as a score, a level or a diagnosis).
  const splitNote = (
    <section
      role="note"
      aria-label={t("split.label")}
      className="mx-auto mb-4 max-w-2xl rounded-lg border border-violet-100 bg-violet-50/60 px-4 py-3 text-sm leading-relaxed text-ink"
    >
      <p>{t("split.body", { name })}</p>
      <p className="mt-1 text-xs text-muted">{t("split.reportedNote", { name })}</p>
      {freshRound ? (
        <p className="mt-2">
          <Link
            className="inline-flex min-h-11 items-center font-bold text-action underline"
            href={`/discovery-preparation/${encodeURIComponent(learnerId)}?source=family`}
          >
            {switched ? discovery("discovery") : "Prepare discovery"}
          </Link>
        </p>
      ) : null}
    </section>
  );

  if (!legacy) {
    // Role instrument: the runner owns sections → review → attest → gated
    // submit (422 jumps back; sync_failed blocks with retry on its submitted
    // panel). Continue is explicit and carries the honest sync status.
    return (
      <SetupFrame progress={{ current: "assessment" }} exit={null}>
        {splitNote}
        <RoleAssessmentRunner
          adultFlow={switched}
          learnerId={learnerId}
          learnerName={name}
          role="parent"
          saveExitHref="/parent/home"
          onContinue={() => void routeAfterSubmit()}
        />
      </SetupFrame>
    );
  }

  return (
    <SetupFrame main={!learnerId} progress={{ current: "assessment" }} exit={learnerId ? null : undefined}>
      {splitNote}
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
    </SetupFrame>
  );
}
