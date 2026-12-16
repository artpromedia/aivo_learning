"use client";

import styles from "@/components/assessment/FlowSurface.module.css";

/**
 * RoleAssessmentRunner — the role-aware adult assessment flow (design handoff
 * `AivoAssessmentAdult`, ADR 0009 §3 + design SPECS §1).
 *
 * Shared construct IDs across every respondent; ROLE-SPECIFIC wording and
 * modules (consistency = comparable semantics, not identical questions).
 * First-class "Not yet observed / Doesn't apply / I'm not sure" — an adult is
 * never forced to guess outside their direct knowledge. Every answer can
 * carry evidence context (setting chips, recency, support level, an example).
 * Autosave per section → review → attest → explicit SUBMIT (atomic
 * submitted=true + durable role-routed canonical sync), with the visible
 * sync status surfaced on the submitted panel.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  CloudUpload,
  Info,
  Loader2,
  Pencil,
  ShieldAlert,
} from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import {
  KNOWLEDGE_STATES,
  SETTINGS_BY_ROLE,
  SUPPORT_OPTIONS,
  WHEN_OPTIONS,
  isConstructAnswered,
  isQuestionVisible,
  optSlug,
  roleInstrument,
  validateRoleSubmission,
  type AssessorRole,
  type ConstructAnswer,
  type ConstructQuestion,
  type ConstructSection,
  type LearnerAgeBand,
  type RoleAssessmentAnswers,
} from "@/lib/assessment/constructs";
import {
  EducationContextSection,
  parseSubjectMap,
  summarizeSchoolBinding,
} from "@/components/assessment/EducationContextSection";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { ContributionNextSteps } from "@/components/assessment/ContributionNextSteps";

export interface RoleAssessmentRunnerProps {
  adultFlow?: boolean;
  learnerId: string;
  learnerName: string;
  role: AssessorRole;
  /** Optional learner age band (`early_childhood` | `elementary` | `middle` | `high`) for age-specific prompts. */
  ageBand?: LearnerAgeBand;
  /** Where "Save & exit" links. */
  saveExitHref: string;
  /** Called after a successful submit (the submitted panel shows first). */
  onDone?: () => void;
  /**
   * Flow continuation (onboarding): when provided, the submitted panel gates
   * on the VISIBLE sync status — `sync_failed` blocks with a retry (the
   * durable outbox is re-armed by re-submitting) while `synced`/`sync_pending`
   * offer an explicit Continue button invoking this with the honest status.
   * `sync_pending` may proceed (the durable server-side outbox keeps
   * retrying) but is labeled as still syncing, never as confirmed.
   */
  onContinue?: (syncStatus: string) => void;
}

const ROLE_BADGE_TINT: Record<AssessorRole, string> = {
  parent: "border border-default bg-surface text-muted-strong",
  caregiver: "border border-default bg-surface text-muted-strong",
  teacher: "border border-default bg-surface text-muted-strong",
  therapist: "border border-default bg-surface text-muted-strong",
};

const SYNC_STATUS_COPY: Record<string, { labelKey: string; tone: string }> = {
  synced: { labelKey: "syncSynced", tone: "border border-default bg-surface text-muted-strong" },
  sync_pending: { labelKey: "syncPending", tone: "border border-default bg-surface text-muted-strong" },
  sync_failed: { labelKey: "syncFailed", tone: "bg-red-50 text-red-700" },
  submitted: { labelKey: "syncSubmitted", tone: "border border-default bg-surface text-muted-strong" },
};


export function RoleAssessmentRunner({
  learnerId,
  learnerName,
  role,
  ageBand,
  saveExitHref,
  onDone,
  onContinue,
  adultFlow = false,
}: RoleAssessmentRunnerProps) {
  const t = useTranslations("assessmentEcosystem.roleRunner");
  const ti = useTranslations("assessmentEcosystem.instrument");
  const sections = React.useMemo(
    () => roleInstrument(role, learnerName, { ageBand }),
    [role, learnerName, ageBand],
  );
  const totalSteps = sections.length + 1; // + review

  const loaded = useResult(() => api.getOrCreateParentAssessment(learnerId), [learnerId]);
  const [answers, setAnswers] = React.useState<RoleAssessmentAnswers>({});
  const [step, setStep] = React.useState(1);
  const [ctxOpen, setCtxOpen] = React.useState<Record<string, boolean>>({});
  const [attested, setAttested] = React.useState(false);
  const [editingSubmitted, setEditingSubmitted] = React.useState(false);
  const [saveState, setSaveState] = React.useState<"idle" | "saving" | "saved" | "error">("idle");
  const [submitState, setSubmitState] = React.useState<
    | { phase: "idle" }
    | { phase: "submitting" }
    | { phase: "submitted"; syncStatus: string; retrying?: boolean }
    | { phase: "incomplete"; missing: string[] }
    | { phase: "error"; code?: string }
  >({ phase: "idle" });

  React.useEffect(() => {
    if (loaded.status === "success" && loaded.data) {
      const bag = loaded.data.answers as Record<string, unknown>;
      const cells: RoleAssessmentAnswers = {};
      for (const [k, v] of Object.entries(bag)) {
        if (v && typeof v === "object" && !Array.isArray(v) && ("v" in (v as object) || "k" in (v as object))) {
          cells[k] = v as ConstructAnswer;
        } else if (typeof v === "string" || Array.isArray(v)) {
          // Legacy plain values rehydrate as cells so prior drafts survive.
          cells[k] = { v: v as string | string[] };
        }
      }
      setAnswers(cells);
      if (loaded.data.submitted) {
        setSubmitState({ phase: "submitted", syncStatus: (loaded.data as { syncStatus?: string }).syncStatus ?? "submitted" });
      }
    }
  }, [loaded.status, loaded.data]);

  const isReview = step === totalSteps;
  const section: ConstructSection | undefined = isReview ? undefined : sections[step - 1];

  const cellKey = (sectionKey: string, qId: string) => `${sectionKey}.${qId}`;
  const getCell = (sectionKey: string, qId: string): ConstructAnswer => answers[cellKey(sectionKey, qId)] ?? {};
  const setCell = (sectionKey: string, qId: string, patch: Partial<ConstructAnswer>) => {
    setAnswers((prev) => ({
      ...prev,
      [cellKey(sectionKey, qId)]: { ...(prev[cellKey(sectionKey, qId)] ?? {}), ...patch },
    }));
  };

  const saveSection = async (sec: ConstructSection) => {
    // PATCH body keys are bare question ids; the server namespaces them as
    // `${section}.${id}`. Values are the full ConstructAnswer cells.
    const body: Record<string, ConstructAnswer> = {};
    for (const q of sec.questions) {
      if (!isQuestionVisible(q, answers, ageBand)) continue;
      const cell = getCell(sec.key, q.id);
      if (Object.keys(cell).length > 0) body[q.id] = cell;
    }
    setSaveState("saving");
    const res = await api.patchAssessmentSection(learnerId, sec.key, body);
    setSaveState(res.status === "success" ? "saved" : "error");
    return res.status === "success";
  };

  const advance = async () => {
    if (!section) return;
    if (!(await saveSection(section))) return;
    setStep((s) => Math.min(s + 1, totalSteps));
    window.scrollTo({ top: 0 });
  };

  const doSubmit = async () => {
    const res = await api.submitAssessment(learnerId, { relationship: role });
    if (res.status === "success") {
      setEditingSubmitted(false);
      setSubmitState({ phase: "submitted", syncStatus: (res.data as { syncStatus?: string }).syncStatus ?? "submitted" });
      onDone?.();
      return;
    }
    const err = (res as { error?: { missing?: string[]; code?: string } }).error;
    if (Array.isArray(err?.missing) && err.missing.length) {
      setSubmitState({ phase: "incomplete", missing: err.missing });
      // Jump to the first section containing a missing answer.
      const firstMissingSection = err.missing[0]?.split(".")[0];
      const idx = sections.findIndex((s) => s.key === firstMissingSection);
      if (idx >= 0) setStep(idx + 1);
      return;
    }
    setSubmitState({ phase: "error", code: err?.code });
  };

  const reviewAndUpdateObservations = () => {
    setEditingSubmitted(true);
    setAttested(false);
    setStep(totalSteps);
    setSubmitState({ phase: "idle" });
  };

  const submit = async () => {
    if (!attested) return;
    setSubmitState({ phase: "submitting" });
    await doSubmit();
  };

  // Re-submit from the submitted panel (sync_failed): re-arms the durable
  // outbox (submissionVersion bump) and refreshes the visible status honestly.
  const retrySync = async () => {
    setSubmitState({ phase: "submitted", syncStatus: "sync_failed", retrying: true });
    await doSubmit();
  };

  // "Check again" on a still-syncing submission: re-read the server's
  // visible status instead of leaving the submitter on a status that never
  // moves (a permanently failed outbox row surfaces as sync_failed + retry).
  const [checking, setChecking] = React.useState(false);
  const checkSync = async () => {
    setChecking(true);
    const res = await api.getOrCreateParentAssessment(learnerId);
    setChecking(false);
    if (res.status === "success" && res.data?.submitted) {
      setSubmitState({ phase: "submitted", syncStatus: (res.data as { syncStatus?: string }).syncStatus ?? "submitted" });
    }
  };

  if (loaded.status === "loading") {
    return (
      <div data-workspace-theme="warm" className={`${styles.surface} grid min-h-[60vh] place-items-center px-6`}>
        <Loading label={t("loading")} />
      </div>
    );
  }
  if (loaded.status === "error") {
    return (
      <div data-workspace-theme="warm" className={`${styles.surface} grid min-h-[60vh] place-items-center px-6`}>
        <div className="w-full max-w-md">
          <ErrorState onRetry={loaded.reload} />
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------- submitted
  if (submitState.phase === "submitted") {
    const status = SYNC_STATUS_COPY[submitState.syncStatus] ?? SYNC_STATUS_COPY.submitted;
    return (
      <div data-workspace-theme="warm" className={`${styles.surface} font-sans grid min-h-screen place-items-center bg-canvas px-6 text-ink`}>
        <div className="w-full max-w-[520px] animate-pop-in rounded-lg bg-white px-8 py-9 text-center ">
          <div className="mx-auto mb-3.5 grid size-[74px] place-items-center rounded-full bg-emerald-50">
            <Check className="size-[38px] text-emerald-700" strokeWidth={2.4} aria-hidden />
          </div>
          <h1 className="font-heading text-2xl font-bold text-ink">{t("submittedTitle")}</h1>
          <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-muted">
            {t("submittedBody", { provenance: t(`provenance.${role}`), name: learnerName })}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <span
              data-testid="role-assessment-sync-status"
              data-sync-status={submitState.syncStatus}
              className={cn("inline-flex items-center gap-1.5 rounded-sm px-3.5 py-1.5 text-sm font-bold", status.tone)}
            >
              <CloudUpload className="size-4" aria-hidden /> {t(status.labelKey)}
            </span>
            <span className={cn("rounded-sm px-3.5 py-1.5 text-sm font-bold", ROLE_BADGE_TINT[role])}>
              {t(`provenance.${role}`)}
            </span>
          </div>
          <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-muted">
            {t("submittedBoundary")}
          </p>
          {role !== "parent" ? (
            <ContributionNextSteps learnerId={learnerId} learnerName={learnerName} role={role} />
          ) : null}
          {submitState.syncStatus === "sync_failed" ? (
            <>
              {/* A failed sync is never silent: every submitter (onboarding
                  parent or invited adult) sees a plain message and a retry
                  that re-arms the durable outbox. In onboarding it also gates
                  the flow — a failed sync must not silently advance. */}
              <p
                role="alert"
                className="mx-auto mt-3 max-w-sm text-sm font-semibold leading-relaxed text-[var(--journey-status-failure-fg)]"
              >
                {t("syncFailedBlockedBody")}
              </p>
              <button
                type="button"
                onClick={retrySync}
                disabled={submitState.retrying}
                data-testid="role-assessment-retry-sync"
                className="mt-4 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-lg bg-action hover:bg-action-hover font-heading text-lg font-semibold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {submitState.retrying ? (
                  <>
                    <Loader2 className="size-[18px] animate-spin" aria-hidden /> {t("submitting")}
                  </>
                ) : (
                  t("retrySync")
                )}
              </button>
              <Link href={saveExitHref} className="mt-3 inline-block text-base font-bold text-muted">
                {t("backToDashboard")}
              </Link>
            </>
          ) : (
            <>
              {submitState.syncStatus === "sync_pending" || submitState.syncStatus === "submitted" ? (
                <button
                  type="button"
                  onClick={checkSync}
                  disabled={checking}
                  data-testid="role-assessment-check-sync"
                  className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-sm border border-default bg-white px-4 text-sm font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  {checking ? t("checkingSync") : t("checkSync")}
                </button>
              ) : null}
              {onContinue ? (
                <>
                  <button
                    type="button"
                    onClick={() => submitState.phase === "submitted" && onContinue(submitState.syncStatus)}
                    className="mt-5 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-lg bg-action hover:bg-action-hover font-heading text-lg font-semibold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                  >
                    {t("continueCta")} <ArrowRight className="size-[18px]" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={reviewAndUpdateObservations}
                    data-testid="role-assessment-review-update"
                    className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-default bg-white px-4 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                  >
                    <Pencil className="size-4" aria-hidden /> Review or update my observations
                  </button>
                  <Link href={saveExitHref} className="mt-3 inline-block text-base font-bold text-muted">
                    {t("backToDashboard")}
                  </Link>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={reviewAndUpdateObservations}
                    data-testid="role-assessment-review-update"
                    className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-default bg-white px-4 text-base font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                  >
                    <Pencil className="size-4" aria-hidden /> Review or update my observations
                  </button>
                  <Link
                    href={saveExitHref}
                    className="mt-3 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-lg bg-action hover:bg-action-hover font-heading text-lg font-semibold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
                  >
                    {t("backToDashboard")} <ArrowRight className="size-[18px]" aria-hidden />
                  </Link>
                </>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  const visibleQuestionsOf = (sec: ConstructSection) =>
    sec.questions.filter((q) => isQuestionVisible(q, answers, ageBand));
  const answeredCount = (sec: ConstructSection) =>
    visibleQuestionsOf(sec).filter((q) => isConstructAnswered(q, getCell(sec.key, q.id))).length;

  const validation = validateRoleSubmission(role, answers, learnerName, { ageBand });

  return (
    <div data-workspace-theme="warm" className={`${styles.surface} font-sans flex min-h-screen flex-col bg-canvas text-ink`}>
      {/* ── sticky header: wordmark · role badge · section dots · save & exit ── */}
      {adultFlow ? (
        <div data-assessment-progress="">
          <strong>{t(`provenance.${role}`)}</strong>
          <span>{t("sectionProgress", { step, total: totalSteps })}</span>
          <Link href={saveExitHref}>{t("saveExit")}</Link>
        </div>
      ) : (
        <header className="sticky top-0 z-20 border-b border-subtle bg-white/95 backdrop-blur">
          <div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between px-6 sm:px-9">
            <div className="flex items-center gap-3">
              <AivoLogo className="h-[30px] w-auto" />
              <span className={cn("rounded-sm px-3.5 py-1.5 text-sm font-bold", ROLE_BADGE_TINT[role])}>
                {t(`provenance.${role}`)}
              </span>
            </div>
            <div role="group" className="hidden items-center gap-3 sm:flex" aria-label={t("sectionProgress", { step, total: totalSteps })}>
              <span className="text-sm font-semibold text-muted">{t("sectionProgress", { step, total: totalSteps })}</span>
              <div className="flex gap-1" aria-hidden>
              {Array.from({ length: totalSteps }).map((_, i) => (
                <span key={i} className={cn("h-1.5 w-3 rounded-sm", i < step ? "bg-action" : "bg-surface-hover")} />
              ))}
              </div>
            </div>
            <Link href={saveExitHref} className="text-base font-bold text-muted">
              {t("saveExit")}
            </Link>
          </div>
        </header>
      )}

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-6 pb-[130px] pt-10 sm:px-9">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,760px)_300px]">
          {/* ── question column ── */}
          <div>
            {editingSubmitted && (
              <div
                role="status"
                data-testid="role-assessment-editing-submitted"
                className="mb-5 rounded-lg border border-default bg-surface px-4 py-3 text-sm font-semibold text-ink"
              >
                Reviewing your submitted observations ({t(`provenance.${role}`)}). Edit any section, then confirm your attestation below to save updates.
              </div>
            )}
            {isReview ? (
              <ReviewPane
                sections={sections}
                answers={answers}
                role={role}
                ageBand={ageBand}
                learnerName={learnerName}
                attested={attested}
                onAttest={() => setAttested((a) => !a)}
                onEdit={(idx) => setStep(idx + 1)}
                missing={submitState.phase === "incomplete" ? submitState.missing : validation.missing}
              />
            ) : section && section.key === "educationContext" ? (
              /* CTX program: the education-context section renders its own
                 structured capture UI (mode chips, embedded school details
                 form, hybrid subject grid, explicit confirmation) while
                 EDU-RHYTHM / EDU-FRAME stay standard construct cards. */
              <EducationContextSection
                section={section}
                learnerId={learnerId}
                learnerName={learnerName}
                getCell={getCell}
                setCell={setCell}
                renderQuestion={(q) => (
                  <ConstructCard
                    key={q.id}
                    sectionKey={section.key}
                    q={q}
                    role={role}
                    learnerName={learnerName}
                    cell={getCell(section.key, q.id)}
                    setCell={(patch) => setCell(section.key, q.id, patch)}
                    ctxOpen={!!ctxOpen[`${section.key}.${q.id}`]}
                    toggleCtx={() =>
                      setCtxOpen((c) => ({
                        ...c,
                        [`${section.key}.${q.id}`]: !c[`${section.key}.${q.id}`],
                      }))
                    }
                  />
                )}
              />
            ) : (
              section && (
                <SectionPane
                  section={section}
                  role={role}
                  ageBand={ageBand}
                  answers={answers}
                  learnerName={learnerName}
                  getCell={getCell}
                  setCell={setCell}
                  ctxOpen={ctxOpen}
                  setCtxOpen={setCtxOpen}
                />
              )
            )}
            {submitState.phase === "error" && (
              <p className="mt-4 flex items-center gap-2 text-base font-bold text-[var(--journey-status-failure-fg)]">
                <ShieldAlert className="size-[18px]" aria-hidden />{" "}
                {/* A blocked context projection is its own honest message:
                    NOTHING was submitted; the parent retries. */}
                {submitState.code === "CONTEXT_PROJECTION_FAILED"
                  ? t("contextProjectionFailed")
                  : t("submitFailed")}
              </p>
            )}
          </div>

          {/* ── coach rail + section map ── */}
          <div className="sticky top-24 hidden flex-col items-center gap-5 pt-2.5 lg:flex">
            <div className="relative w-[300px]">
              <div className="animate-pop-in rounded-lg border border-default bg-white p-5 text-base font-semibold leading-relaxed text-muted-strong ">
                {isReview
                  ? t("coachReview")
                  : section?.coach
                    ? ti(`sections.${role}.${section.key}.coach`, { name: learnerName })
                    : t("coachDefault")}
              </div>
              <Info className="mx-auto mt-4 size-5 text-action" strokeWidth={1.75} aria-hidden />
            </div>
            <nav className="w-[300px] rounded-lg bg-white p-4 " aria-label={t("sectionsNav")}>
              {sections.map((sec, i) => {
                const visibleLen = visibleQuestionsOf(sec).length;
                const done = answeredCount(sec) === visibleLen;
                return (
                  <button
                    key={sec.key}
                    type="button"
                    onClick={() => setStep(i + 1)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
                      i + 1 === step ? "bg-action/10 text-action" : "text-muted hover:bg-surface",
                    )}
                  >
                    <span>{ti(`sections.${role}.${sec.key}.eyebrow`, { name: learnerName })}</span>
                    <span className={cn("text-xs", done ? "text-emerald-700" : "text-muted")}>
                      {answeredCount(sec)}/{visibleLen}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setStep(totalSteps)}
                className={cn(
                  "mt-1 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
                  isReview ? "bg-action/10 text-action" : "text-muted hover:bg-surface",
                )}
              >
                <span>{t("reviewNav")}</span>
              </button>
            </nav>
          </div>
        </div>
      </main>

      {/* ── fixed footer ── */}
      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-subtle bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between px-6 py-4 sm:px-9">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className={cn("flex items-center gap-2 text-base font-bold text-muted", step === 1 && "invisible")}
          >
            <ChevronLeft className="size-[18px]" aria-hidden /> {t("back")}
          </button>
          <div aria-live="polite" className="flex items-center gap-3 text-sm font-bold">
            {saveState === "saving" ? (
              <span className="flex items-center gap-1.5 text-muted">
                <Loader2 className="size-4 animate-spin" aria-hidden /> {t("saving")}
              </span>
            ) : saveState === "saved" ? (
              <span className="flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="size-[17px]" aria-hidden /> {t("autosaved")}
              </span>
            ) : saveState === "error" ? (
              <span className="text-[var(--journey-status-failure-fg)]">{t("saveFailed")}</span>
            ) : null}
            <span className="hidden text-muted sm:inline">
              {t("minutesLeft", { count: Math.max(1, totalSteps - step) })}
            </span>
          </div>
          {isReview ? (
            <button
              type="button"
              onClick={submit}
              disabled={!attested || submitState.phase === "submitting"}
              className={cn(
                "flex items-center gap-2.5 rounded-sm px-8 py-3.5 text-lg font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2",
                attested ? "bg-action hover:bg-action-hover " : "cursor-not-allowed bg-[#C9BEE8]",
              )}
            >
              {submitState.phase === "submitting" ? (
                <>
                  <Loader2 className="size-[19px] animate-spin" aria-hidden /> {t("submitting")}
                </>
              ) : (
                <>
                  {t("submit")} <ArrowRight className="size-[19px]" aria-hidden />
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={advance}
              className="flex items-center gap-2.5 rounded-sm bg-action hover:bg-action-hover px-8 py-3.5 text-lg font-bold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
            >
              {t("saveContinue")} <ArrowRight className="size-[19px]" aria-hidden />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────── section pane

function SectionPane({
  section,
  role,
  ageBand,
  answers,
  learnerName,
  getCell,
  setCell,
  ctxOpen,
  setCtxOpen,
}: {
  section: ConstructSection;
  role: AssessorRole;
  ageBand?: LearnerAgeBand;
  answers: RoleAssessmentAnswers;
  learnerName: string;
  getCell: (sectionKey: string, qId: string) => ConstructAnswer;
  setCell: (sectionKey: string, qId: string, patch: Partial<ConstructAnswer>) => void;
  ctxOpen: Record<string, boolean>;
  setCtxOpen: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
}) {
  const ti = useTranslations("assessmentEcosystem.instrument");
  const sk = (field: string) => ti(`sections.${role}.${section.key}.${field}`, { name: learnerName });
  const visibleQuestions = section.questions.filter((q) => isQuestionVisible(q, answers, ageBand));
  return (
    <div>
      <span className="mb-5 inline-block rounded-sm bg-teal-50 px-[18px] py-2 text-sm font-bold text-action">
        {sk("eyebrow")}
      </span>
      <h1 className="font-heading text-3xl font-bold leading-[1.05] tracking-tight text-ink sm:text-4xl">
        {sk("title")}
      </h1>
      <p className="mb-6 mt-4 max-w-[560px] text-lg leading-relaxed text-muted">{sk("sub")}</p>
      {section.info && (
        <div className="mb-8 flex max-w-[620px] gap-3 rounded-lg bg-action/5 p-5">
          <Info className="mt-0.5 size-[22px] shrink-0 text-action" aria-hidden />
          <p className="text-base leading-relaxed text-muted-strong">{sk("info")}</p>
        </div>
      )}

      {visibleQuestions.map((q) => (
        <ConstructCard
          key={q.id}
          sectionKey={section.key}
          q={q}
          role={role}
          learnerName={learnerName}
          cell={getCell(section.key, q.id)}
          setCell={(patch) => setCell(section.key, q.id, patch)}
          ctxOpen={!!ctxOpen[`${section.key}.${q.id}`]}
          toggleCtx={() =>
            setCtxOpen((c) => ({ ...c, [`${section.key}.${q.id}`]: !c[`${section.key}.${q.id}`] }))
          }
        />
      ))}
    </div>
  );
}

/**
 * One construct question card: mono construct chip, role-worded stem, options,
 * the KnowledgeRow (dashed — selecting clears the value), and the "+ Add
 * context" accordion (role setting chips, recency + support selects, example).
 */
function ConstructCard({
  sectionKey,
  q,
  role,
  learnerName,
  cell,
  setCell,
  ctxOpen,
  toggleCtx,
}: {
  sectionKey: string;
  q: ConstructQuestion;
  role: AssessorRole;
  learnerName: string;
  cell: ConstructAnswer;
  setCell: (patch: Partial<ConstructAnswer>) => void;
  ctxOpen: boolean;
  toggleCtx: () => void;
}) {
  const t = useTranslations("assessmentEcosystem.roleRunner");
  const ti = useTranslations("assessmentEcosystem.instrument");
  const multi = q.type === "multi";
  const vals = multi ? ((cell.v as string[]) ?? []) : cell.v;
  const isConditional = Boolean(q.when || (q.ageBands && q.ageBands.length > 0));

  const pick = (opt: string) => {
    if (multi) {
      const cur = (cell.v as string[]) ?? [];
      setCell({ v: cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt], k: null });
    } else {
      setCell({ v: cell.v === opt ? null : opt, k: null });
    }
  };

  const hasContext =
    (cell.settings?.length ?? 0) > 0 || !!cell.when || !!cell.support || !!cell.example;

  const qLabel = isConditional
    ? q.label
    : ti(`q.${role}.${sectionKey}.${q.id}.label`, { name: learnerName });
  const qStem = isConditional
    ? q.stem
    : ti(`q.${role}.${sectionKey}.${q.id}.stem`, { name: learnerName });
  const optText = (opt: string) =>
    isConditional ? (q.optLabels?.[opt] ?? opt) : ti(`opts.${optSlug(opt)}`);

  return (
    <div className="mb-7 rounded-lg border border-subtle bg-white p-6 " data-construct-id={q.id}>
      <div className="mb-2 flex items-center gap-2.5">
        <span className="rounded-md bg-surface px-2 py-0.5 font-mono text-xs font-bold text-action">
          {q.id}
        </span>
        <span className="text-sm font-bold text-muted">{qLabel}</span>
      </div>
      <h3 className="font-heading text-xl font-semibold leading-snug text-ink">{qStem}</h3>

      {q.type === "text" ? (
        <textarea
          value={(cell.v as string) ?? ""}
          onChange={(e) => setCell({ v: e.target.value, k: null })}
          rows={3}
          className="mt-4 w-full rounded-lg border border-subtle bg-surface p-3.5 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          placeholder={t("textPlaceholder")}
        />
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(q.opts ?? []).map((opt) => {
            const selected = multi ? (vals as string[]).includes(opt) : vals === opt;
            return (
              <button
                key={opt}
                type="button"
                aria-pressed={selected}
                onClick={() => pick(opt)}
                className={cn(
                  "flex min-h-[52px] w-full items-center gap-3 rounded-lg border px-4 py-3 text-left text-base font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
                  selected ? "border-action bg-action/5 text-action" : "border-subtle bg-white text-ink hover:border-action",
                )}
              >
                <span
                  className={cn(
                    "grid size-[22px] shrink-0 place-items-center border-2",
                    multi ? "rounded-sm" : "rounded-full",
                    selected ? "border-action bg-action" : "border-default bg-white",
                  )}
                >
                  {selected && <Check className="size-3 text-white" strokeWidth={3.5} aria-hidden />}
                </span>
                {optText(opt)}
              </button>
            );
          })}
        </div>
      )}

      {/* KnowledgeRow — first-class declared-missing-data; selecting clears the value. */}
      <div className="mt-3.5 flex flex-wrap gap-2">
        {KNOWLEDGE_STATES.map((ks) => {
          const selected = cell.k === ks.id;
          return (
            <button
              key={ks.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setCell({ k: selected ? null : ks.id, v: multi ? [] : null })}
              className={cn(
                "rounded-sm border px-4 py-2 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
                selected
                  ? "border-action bg-action/5 text-action"
                  : "border-dashed border-default bg-white text-muted",
              )}
            >
              {ti(`knowledge.${ks.id}`)}
            </button>
          );
        })}
      </div>

      {/* EvidenceContextRow — setting / recency / support / example. */}
      <button
        type="button"
        onClick={toggleCtx}
        aria-expanded={ctxOpen}
        className="mt-3.5 text-sm font-bold text-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
      >
        {ctxOpen ? t("hideContext") : hasContext ? t("editContext") : t("addContext")}
      </button>
      {ctxOpen && (
        <div className="mt-3 rounded-lg bg-surface p-4">
          <p className="mb-2 text-sm font-bold text-muted">{t("contextWhere")}</p>
          <div className="mb-3 flex flex-wrap gap-2">
            {SETTINGS_BY_ROLE[role].map((sl) => {
              const cur = cell.settings ?? [];
              const selected = cur.includes(sl);
              return (
                <button
                  key={sl}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    setCell({ settings: selected ? cur.filter((x) => x !== sl) : [...cur, sl] })
                  }
                  className={cn(
                    "rounded-sm border px-3.5 py-1.5 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
                    selected ? "border-action bg-action/5 text-action" : "border-subtle bg-white text-muted",
                  )}
                >
                  {ti(`settings.${optSlug(sl)}`)}
                </button>
              );
            })}
          </div>
          <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-sm font-bold text-muted">
              {t("contextWhen")}
              <select
                value={cell.when ?? ""}
                onChange={(e) => setCell({ when: e.target.value })}
                className="mt-1 w-full rounded-lg border border-subtle bg-white p-2.5 text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
              >
                <option value="">{t("choose")}</option>
                {WHEN_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {ti(`when.${o.id}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-bold text-muted">
              {t("contextSupport")}
              <select
                value={cell.support ?? ""}
                onChange={(e) => setCell({ support: e.target.value })}
                className="mt-1 w-full rounded-lg border border-subtle bg-white p-2.5 text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
              >
                <option value="">{t("choose")}</option>
                {SUPPORT_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {ti(`support.${o.id}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-sm font-bold text-muted">
            {t("contextExample")}
            <textarea
              value={cell.example ?? ""}
              onChange={(e) => setCell({ example: e.target.value })}
              rows={2}
              className="mt-1 w-full rounded-lg border border-subtle bg-white p-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
              placeholder={t("contextExamplePlaceholder")}
            />
          </label>
        </div>
      )}
    </div>
  );
}

// ───────────────────────────────────────────────────────────────── review pane

function ReviewPane({
  sections,
  answers,
  role,
  ageBand,
  learnerName,
  attested,
  onAttest,
  onEdit,
  missing,
}: {
  sections: ConstructSection[];
  answers: RoleAssessmentAnswers;
  role: AssessorRole;
  ageBand?: LearnerAgeBand;
  learnerName: string;
  attested: boolean;
  onAttest: () => void;
  onEdit: (sectionIndex: number) => void;
  missing: string[];
}) {
  const t = useTranslations("assessmentEcosystem.roleRunner");
  const ti = useTranslations("assessmentEcosystem.instrument");
  const te = useTranslations("assessmentEcosystem.educationSection");
  const missingSet = new Set(missing);
  const displayOpt = (q: ConstructQuestion, v: string) =>
    q.when || (q.ageBands && q.ageBands.length > 0) ? (q.optLabels?.[v] ?? v) : ti(`opts.${optSlug(v)}`);

  /** Structured education-context cells review as human summaries, not JSON. */
  const structuredDisplay = (secKey: string, qId: string, v: unknown): string | null => {
    if (secKey !== "educationContext") return null;
    if (qId === "EDU-SCHOOL") return summarizeSchoolBinding(v) ?? "—";
    if (qId === "EDU-SUBJECTS") {
      const entries = parseSubjectMap(v);
      if (!entries.length) return "—";
      return entries
        .map((e) => `${ti(`opts.${e.subject}`)} — ${te(e.source === "school" ? "subjectSchool" : "subjectHome")}`)
        .join(", ");
    }
    if (qId === "EDU-YEAR" && typeof v === "string") return v.replace("-", "–");
    return null;
  };
  return (
    <div>
      <span className="mb-5 inline-block rounded-sm bg-teal-50 px-[18px] py-2 text-sm font-bold text-action">
        {t("reviewEyebrow")}
      </span>
      <h1 className="font-heading text-3xl font-bold leading-[1.05] tracking-tight text-ink sm:text-4xl">
        {t("reviewTitle")}
      </h1>
      <p className="mb-7 mt-4 max-w-[560px] text-lg leading-relaxed text-muted">
        {t("reviewSub", { provenance: t(`provenance.${role}`), name: learnerName })}
      </p>

      {sections.map((sec, idx) => {
        const visibleQs = sec.questions.filter((q) => isQuestionVisible(q, answers, ageBand));
        return (
          <div key={sec.key} className="mb-4 rounded-lg border border-subtle bg-white p-5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-heading text-lg font-semibold text-ink">
                {ti(`sections.${role}.${sec.key}.eyebrow`, { name: learnerName })}
              </h3>
              <button
                type="button"
                onClick={() => onEdit(idx)}
                className="flex items-center gap-1.5 text-sm font-bold text-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
              >
                <Pencil className="size-3.5" aria-hidden /> {t("edit")}
              </button>
            </div>
            {visibleQs.map((q) => {
              const cell = answers[`${sec.key}.${q.id}`] ?? {};
              const isMissing = missingSet.has(`${sec.key}.${q.id}`);
              const isCond = Boolean(q.when || (q.ageBands && q.ageBands.length > 0));
              const display = cell.k
                ? ti(`knowledge.${cell.k}`)
                : (structuredDisplay(sec.key, q.id, cell.v) ??
                  (Array.isArray(cell.v)
                    ? cell.v.map((v) => displayOpt(q, v)).join(", ")
                    : cell.v
                      ? q.type === "text"
                        ? String(cell.v)
                        : displayOpt(q, String(cell.v))
                      : "—"));
              return (
                <div key={q.id} className="flex items-start justify-between gap-4 border-t border-subtle py-2.5 first:border-t-0">
                  <span className="flex items-center gap-2 text-sm font-bold text-muted">
                    <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-xs text-action">{q.id}</span>
                    {isCond ? q.label : ti(`q.${role}.${sec.key}.${q.id}.label`, { name: learnerName })}
                  </span>
                  <span className={cn("max-w-[55%] text-right text-sm font-semibold", isMissing ? "text-[var(--journey-status-failure-fg)]" : cell.k ? "italic text-muted" : "text-ink")}>
                    {isMissing ? t("needsAnswer") : display}
                  </span>
                </div>
              );
            })}
          </div>
        );
      })}

      {/* AttestationBar — gates submit. */}
      <label className="mt-6 flex cursor-pointer items-start gap-3.5 rounded-lg border border-subtle bg-white p-5">
        <input
          type="checkbox"
          checked={attested}
          onChange={onAttest}
          className="mt-0.5 size-[22px] accent-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        />
        <span className="text-base leading-relaxed text-muted-strong">
          {t("attestation", { name: learnerName })}
        </span>
      </label>
    </div>
  );
}
