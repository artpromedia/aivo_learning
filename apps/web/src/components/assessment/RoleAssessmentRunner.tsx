"use client";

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
  ROLE_PROVENANCE,
  SETTINGS_BY_ROLE,
  SUPPORT_OPTIONS,
  WHEN_OPTIONS,
  isConstructAnswered,
  optSlug,
  roleInstrument,
  validateRoleSubmission,
  type AssessorRole,
  type ConstructAnswer,
  type ConstructQuestion,
  type ConstructSection,
  type RoleAssessmentAnswers,
} from "@/lib/assessment/constructs";
import {
  EducationContextSection,
  parseSubjectMap,
  summarizeSchoolBinding,
} from "@/components/assessment/EducationContextSection";

export interface RoleAssessmentRunnerProps {
  learnerId: string;
  learnerName: string;
  role: AssessorRole;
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
  parent: "bg-pink-50 text-pink-700",
  caregiver: "bg-amber-50 text-amber-700",
  teacher: "bg-cyan-50 text-cyan-700",
  therapist: "bg-emerald-50 text-emerald-700",
};

const SYNC_STATUS_COPY: Record<string, { labelKey: string; tone: string }> = {
  synced: { labelKey: "syncSynced", tone: "bg-emerald-50 text-emerald-700" },
  sync_pending: { labelKey: "syncPending", tone: "bg-amber-50 text-amber-700" },
  sync_failed: { labelKey: "syncFailed", tone: "bg-red-50 text-red-700" },
  submitted: { labelKey: "syncSubmitted", tone: "bg-emerald-50 text-emerald-700" },
};


export function RoleAssessmentRunner({
  learnerId,
  learnerName,
  role,
  saveExitHref,
  onDone,
  onContinue,
}: RoleAssessmentRunnerProps) {
  const t = useTranslations("assessmentEcosystem.roleRunner");
  const ti = useTranslations("assessmentEcosystem.instrument");
  const sections = React.useMemo(() => roleInstrument(role, learnerName), [role, learnerName]);
  const totalSteps = sections.length + 1; // + review

  const loaded = useResult(() => api.getOrCreateParentAssessment(learnerId), [learnerId]);
  const [answers, setAnswers] = React.useState<RoleAssessmentAnswers>({});
  const [step, setStep] = React.useState(1);
  const [ctxOpen, setCtxOpen] = React.useState<Record<string, boolean>>({});
  const [attested, setAttested] = React.useState(false);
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

  if (loaded.status === "loading") {
    return (
      <div className="grid min-h-[60vh] place-items-center px-6">
        <Loading label={t("loading")} />
      </div>
    );
  }
  if (loaded.status === "error") {
    return (
      <div className="grid min-h-[60vh] place-items-center px-6">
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
      <div className="theme-cool font-rounded grid min-h-screen place-items-center bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,#ECE7FB_0%,transparent_60%)] px-6 text-ink">
        <div className="w-full max-w-[520px] animate-pop-in rounded-[26px] bg-white px-8 py-9 text-center shadow-[0_24px_60px_-28px_rgb(var(--brand-600-rgb)/0.3)]">
          <div className="mx-auto mb-3.5 grid size-[74px] place-items-center rounded-full bg-emerald-50">
            <Check className="size-[38px] text-emerald-500" strokeWidth={2.4} aria-hidden />
          </div>
          <h1 className="font-heading text-[26px] font-bold text-ink">{t("submittedTitle")}</h1>
          <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">
            {t("submittedBody", { provenance: ROLE_PROVENANCE[role], name: learnerName })}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-bold", status.tone)}>
              <CloudUpload className="size-4" aria-hidden /> {t(status.labelKey)}
            </span>
            <span className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-bold", ROLE_BADGE_TINT[role])}>
              {ROLE_PROVENANCE[role]}
            </span>
          </div>
          <p className="mx-auto mt-4 max-w-sm text-[13px] leading-relaxed text-muted-faint">
            {t("submittedBoundary")}
          </p>
          {onContinue && submitState.syncStatus === "sync_failed" ? (
            <>
              {/* Gate: a failed sync must not silently advance the flow — the
                  parent retries (re-arming the durable outbox) or exits. */}
              <p className="mx-auto mt-3 max-w-sm text-[14px] font-semibold leading-relaxed text-error">
                {t("syncFailedBlockedBody")}
              </p>
              <button
                type="button"
                onClick={retrySync}
                disabled={submitState.retrying}
                className="mt-4 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[16px] bg-gradient-primary font-heading text-[17px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {submitState.retrying ? (
                  <>
                    <Loader2 className="size-[18px] animate-spin" aria-hidden /> {t("submitting")}
                  </>
                ) : (
                  t("retrySync")
                )}
              </button>
              <Link href={saveExitHref} className="mt-3 inline-block text-[15px] font-bold text-muted">
                {t("backToDashboard")}
              </Link>
            </>
          ) : onContinue ? (
            <>
              <button
                type="button"
                onClick={() => submitState.phase === "submitted" && onContinue(submitState.syncStatus)}
                className="mt-5 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[16px] bg-gradient-primary font-heading text-[17px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {t("continueCta")} <ArrowRight className="size-[18px]" aria-hidden />
              </button>
              <Link href={saveExitHref} className="mt-3 inline-block text-[15px] font-bold text-muted">
                {t("backToDashboard")}
              </Link>
            </>
          ) : (
            <Link
              href={saveExitHref}
              className="mt-5 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[16px] bg-gradient-primary font-heading text-[17px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("backToDashboard")} <ArrowRight className="size-[18px]" aria-hidden />
            </Link>
          )}
        </div>
      </div>
    );
  }

  const answeredCount = (sec: ConstructSection) =>
    sec.questions.filter((q) => isConstructAnswered(q, getCell(sec.key, q.id))).length;

  const validation = validateRoleSubmission(role, answers, learnerName);

  return (
    <div className="theme-cool font-rounded flex min-h-screen flex-col bg-[radial-gradient(ellipse_80%_50%_at_70%_0%,#ECE7FB_0%,transparent_60%)] text-ink">
      {/* ── sticky header: wordmark · role badge · section dots · save & exit ── */}
      <header className="sticky top-0 z-20 border-b border-subtle bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-[1400px] items-center justify-between px-6 sm:px-9">
          <div className="flex items-center gap-3">
            <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[30px] w-auto" />
            <span className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-bold", ROLE_BADGE_TINT[role])}>
              {ROLE_PROVENANCE[role]}
            </span>
          </div>
          <div className="hidden gap-1.5 sm:flex" aria-label={`Section ${step} of ${totalSteps}`}>
            {Array.from({ length: totalSteps }).map((_, i) => (
              <span key={i} className={cn("h-[7px] w-[34px] rounded-full", i < step ? "bg-primary" : "bg-[#E2DCF0]")} />
            ))}
          </div>
          <Link href={saveExitHref} className="text-[15px] font-bold text-muted">
            {t("saveExit")}
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1400px] flex-1 px-6 pb-[130px] pt-10 sm:px-9">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,680px)_1fr]">
          {/* ── question column ── */}
          <div>
            {isReview ? (
              <ReviewPane
                sections={sections}
                answers={answers}
                role={role}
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
                  learnerName={learnerName}
                  getCell={getCell}
                  setCell={setCell}
                  ctxOpen={ctxOpen}
                  setCtxOpen={setCtxOpen}
                />
              )
            )}
            {submitState.phase === "error" && (
              <p className="mt-4 flex items-center gap-2 text-[15px] font-bold text-error">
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
              <div className="animate-pop-in rounded-[20px_20px_20px_4px] bg-white p-5 text-[15px] font-semibold leading-relaxed text-[#4B4364] shadow-[0_12px_30px_rgba(60,40,110,0.1)]">
                {isReview
                  ? t("coachReview")
                  : section?.coach
                    ? ti(`sections.${role}.${section.key}.coach`, { name: learnerName })
                    : t("coachDefault")}
              </div>
              <img src="/assets/cloud-coach.png" alt="" className="mx-auto -mt-1.5 block h-auto w-[130px] animate-floaty" aria-hidden />
            </div>
            <nav className="w-[300px] rounded-[20px] bg-white p-4 shadow-[0_12px_30px_rgba(60,40,110,0.07)]" aria-label={t("sectionsNav")}>
              {sections.map((sec, i) => {
                const done = answeredCount(sec) === sec.questions.length;
                return (
                  <button
                    key={sec.key}
                    type="button"
                    onClick={() => setStep(i + 1)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-[12px] px-3 py-2 text-left text-[14px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      i + 1 === step ? "bg-primary/10 text-primary-dark" : "text-muted hover:bg-[#F4F1FB]",
                    )}
                  >
                    <span>{ti(`sections.${role}.${sec.key}.eyebrow`, { name: learnerName })}</span>
                    <span className={cn("text-[12px]", done ? "text-emerald-600" : "text-muted-faint")}>
                      {answeredCount(sec)}/{sec.questions.length}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setStep(totalSteps)}
                className={cn(
                  "mt-1 flex w-full items-center justify-between rounded-[12px] px-3 py-2 text-left text-[14px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  isReview ? "bg-primary/10 text-primary-dark" : "text-muted hover:bg-[#F4F1FB]",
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
        <div className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-4 sm:px-9">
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
              <span className="flex items-center gap-1.5 text-green-600">
                <CheckCircle2 className="size-[17px]" aria-hidden /> {t("autosaved")}
              </span>
            ) : saveState === "error" ? (
              <span className="text-error">{t("saveFailed")}</span>
            ) : null}
            <span className="hidden text-muted-faint sm:inline">
              {t("minutesLeft", { count: Math.max(1, totalSteps - step) })}
            </span>
          </div>
          {isReview ? (
            <button
              type="button"
              onClick={submit}
              disabled={!attested || submitState.phase === "submitting"}
              className={cn(
                "flex items-center gap-2.5 rounded-full px-8 py-3.5 text-[17px] font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                attested ? "bg-gradient-primary shadow-purple" : "cursor-not-allowed bg-[#C9BEE8]",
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
              className="flex items-center gap-2.5 rounded-full bg-gradient-primary px-8 py-3.5 text-[17px] font-bold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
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
  learnerName,
  getCell,
  setCell,
  ctxOpen,
  setCtxOpen,
}: {
  section: ConstructSection;
  role: AssessorRole;
  learnerName: string;
  getCell: (sectionKey: string, qId: string) => ConstructAnswer;
  setCell: (sectionKey: string, qId: string, patch: Partial<ConstructAnswer>) => void;
  ctxOpen: Record<string, boolean>;
  setCtxOpen: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
}) {
  const ti = useTranslations("assessmentEcosystem.instrument");
  const sk = (field: string) => ti(`sections.${role}.${section.key}.${field}`, { name: learnerName });
  return (
    <div>
      <span className="mb-5 inline-block rounded-full bg-teal-50 px-[18px] py-2 text-sm font-bold text-teal-600">
        {sk("eyebrow")}
      </span>
      <h1 className="font-heading text-[36px] font-bold leading-[1.05] tracking-tight text-ink sm:text-[44px]">
        {sk("title")}
      </h1>
      <p className="mb-6 mt-4 max-w-[560px] text-lg leading-relaxed text-muted">{sk("sub")}</p>
      {section.info && (
        <div className="mb-8 flex max-w-[620px] gap-3 rounded-[18px] bg-primary/5 p-5">
          <Info className="mt-0.5 size-[22px] shrink-0 text-primary" aria-hidden />
          <p className="text-[15px] leading-relaxed text-[#4B4364]">{sk("info")}</p>
        </div>
      )}

      {section.questions.map((q) => (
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

  return (
    <div className="mb-7 rounded-[22px] border-[1.5px] border-subtle bg-white p-6 shadow-[0_3px_10px_rgba(60,40,110,0.04)]">
      <div className="mb-2 flex items-center gap-2.5">
        <span className="rounded-md bg-[#F4F1FB] px-2 py-0.5 font-mono text-[12px] font-bold text-primary-dark">
          {q.id}
        </span>
        <span className="text-[13px] font-bold text-muted-faint">
          {ti(`q.${role}.${sectionKey}.${q.id}.label`, { name: learnerName })}
        </span>
      </div>
      <h3 className="font-heading text-[21px] font-semibold leading-snug text-ink">
        {ti(`q.${role}.${sectionKey}.${q.id}.stem`, { name: learnerName })}
      </h3>

      {q.type === "text" ? (
        <textarea
          value={(cell.v as string) ?? ""}
          onChange={(e) => setCell({ v: e.target.value, k: null })}
          rows={3}
          className="mt-4 w-full rounded-[14px] border-[1.5px] border-subtle bg-[#FBFAFE] p-3.5 text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
                  "flex min-h-[52px] w-full items-center gap-3 rounded-[14px] border-[1.5px] px-4 py-3 text-left text-[15px] font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  selected ? "border-primary bg-[#F6F0FF] text-primary-dark" : "border-subtle bg-white text-ink hover:border-primary-light",
                )}
              >
                <span
                  className={cn(
                    "grid size-[22px] shrink-0 place-items-center border-2",
                    multi ? "rounded-[6px]" : "rounded-full",
                    selected ? "border-primary bg-primary" : "border-[#D8D0EA] bg-white",
                  )}
                >
                  {selected && <Check className="size-3 text-white" strokeWidth={3.5} aria-hidden />}
                </span>
                {ti(`opts.${optSlug(opt)}`)}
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
                "rounded-full border-[1.5px] px-4 py-2 text-[13.5px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                selected
                  ? "border-primary bg-[#F6F0FF] text-primary-dark"
                  : "border-dashed border-[#C9BEE8] bg-white text-muted",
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
        className="mt-3.5 text-[14px] font-bold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {ctxOpen ? t("hideContext") : hasContext ? t("editContext") : t("addContext")}
      </button>
      {ctxOpen && (
        <div className="mt-3 rounded-[16px] bg-[#FBFAFE] p-4">
          <p className="mb-2 text-[13px] font-bold text-muted">{t("contextWhere")}</p>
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
                    "rounded-full border-[1.5px] px-3.5 py-1.5 text-[13px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    selected ? "border-primary bg-[#F6F0FF] text-primary-dark" : "border-subtle bg-white text-muted",
                  )}
                >
                  {ti(`settings.${optSlug(sl)}`)}
                </button>
              );
            })}
          </div>
          <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-[13px] font-bold text-muted">
              {t("contextWhen")}
              <select
                value={cell.when ?? ""}
                onChange={(e) => setCell({ when: e.target.value })}
                className="mt-1 w-full rounded-[12px] border-[1.5px] border-subtle bg-white p-2.5 text-[14px] font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <option value="">{t("choose")}</option>
                {WHEN_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {ti(`when.${o.id}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[13px] font-bold text-muted">
              {t("contextSupport")}
              <select
                value={cell.support ?? ""}
                onChange={(e) => setCell({ support: e.target.value })}
                className="mt-1 w-full rounded-[12px] border-[1.5px] border-subtle bg-white p-2.5 text-[14px] font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
          <label className="block text-[13px] font-bold text-muted">
            {t("contextExample")}
            <textarea
              value={cell.example ?? ""}
              onChange={(e) => setCell({ example: e.target.value })}
              rows={2}
              className="mt-1 w-full rounded-[12px] border-[1.5px] border-subtle bg-white p-2.5 text-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
  learnerName,
  attested,
  onAttest,
  onEdit,
  missing,
}: {
  sections: ConstructSection[];
  answers: RoleAssessmentAnswers;
  role: AssessorRole;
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
  const displayOpt = (q: ConstructQuestion, v: string) => ti(`opts.${optSlug(v)}`);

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
      <span className="mb-5 inline-block rounded-full bg-teal-50 px-[18px] py-2 text-sm font-bold text-teal-600">
        {t("reviewEyebrow")}
      </span>
      <h1 className="font-heading text-[36px] font-bold leading-[1.05] tracking-tight text-ink sm:text-[44px]">
        {t("reviewTitle")}
      </h1>
      <p className="mb-7 mt-4 max-w-[560px] text-lg leading-relaxed text-muted">
        {t("reviewSub", { provenance: ROLE_PROVENANCE[role], name: learnerName })}
      </p>

      {sections.map((sec, idx) => (
        <div key={sec.key} className="mb-4 rounded-[18px] border-[1.5px] border-subtle bg-white p-5">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-heading text-[18px] font-semibold text-ink">
              {ti(`sections.${role}.${sec.key}.eyebrow`, { name: learnerName })}
            </h3>
            <button
              type="button"
              onClick={() => onEdit(idx)}
              className="flex items-center gap-1.5 text-[14px] font-bold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Pencil className="size-3.5" aria-hidden /> {t("edit")}
            </button>
          </div>
          {sec.questions.map((q) => {
            const cell = answers[`${sec.key}.${q.id}`] ?? {};
            const isMissing = missingSet.has(`${sec.key}.${q.id}`);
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
                <span className="flex items-center gap-2 text-[14px] font-bold text-muted">
                  <span className="rounded bg-[#F4F1FB] px-1.5 py-0.5 font-mono text-[11px] text-primary-dark">{q.id}</span>
                  {ti(`q.${role}.${sec.key}.${q.id}.label`, { name: learnerName })}
                </span>
                <span className={cn("max-w-[55%] text-right text-[14px] font-semibold", isMissing ? "text-error" : cell.k ? "italic text-muted-faint" : "text-ink")}>
                  {isMissing ? t("needsAnswer") : display}
                </span>
              </div>
            );
          })}
        </div>
      ))}

      {/* AttestationBar — gates submit. */}
      <label className="mt-6 flex cursor-pointer items-start gap-3.5 rounded-[18px] border-[1.5px] border-subtle bg-white p-5">
        <input
          type="checkbox"
          checked={attested}
          onChange={onAttest}
          className="mt-0.5 size-[22px] accent-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
        <span className="text-[15px] leading-relaxed text-[#4B4364]">
          {t("attestation", { name: learnerName })}
        </span>
      </label>
    </div>
  );
}
