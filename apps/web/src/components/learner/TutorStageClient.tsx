"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, Volume2, RotateCcw, Mic, Send } from "lucide-react";
import type { Tutor } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { useBeatRunner } from "@/lib/tutor-stage/useBeatRunner";
import { useSpeech, useSpeechRecognition } from "@/lib/useSpeech";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { TutorSurfaceRenderer } from "@/components/learner/TutorSurfaceRenderer";

/**
 * Known session-start gates. The create-403 body carries a structured
 * `reason` (surfaced via runner.errorDetails) — matched FIRST; the message
 * strings learning-svc returns from POST /api/learning/sessions
 * (services/learning-svc/src/routes/sessions.ts) remain the fallback:
 *   - 403 code "brain_not_approved"  → "Brain profile awaiting parent approval before lesson generation"
 *   - 403 reason "quota_exhausted"   → "Weekly learning time reached"
 *   - 403 subscription/SKU gates     → "Tutor not included in current subscription"
 *   - 422 "grade_unresolvable"       → "Learner has no resolvable grade level. …"
 * Anything else stays on the generic retryable error state.
 */
type StageStartGate = "brainApproval" | "quota" | "subscription" | "grade";
function stageStartGate(message: string | null, reason?: string | null): StageStartGate | null {
  if (reason === "quota_exhausted") return "quota";
  const m = (message ?? "").toLowerCase();
  if (m.includes("awaiting parent approval")) return "brainApproval";
  if (m.includes("weekly learning time")) return "quota";
  if (m.includes("not included in current subscription")) return "subscription";
  if (m.includes("no resolvable grade")) return "grade";
  return null;
}

/** Kid-friendly label for when the weekly learning time unlocks again. */
function resetLabel(resetsAt: string | null | undefined): string {
  if (!resetsAt) return "soon";
  const d = new Date(resetsAt);
  if (Number.isNaN(d.getTime())) return "soon";
  return `on ${d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}`;
}

export function TutorStageClient({ learnerId, tutorId }: { learnerId: string; tutorId: string }) {
  const t = useTranslations("learner.stage");
  const tStages = useTranslations("learner.stages");
  const tt = useTranslations("tutors");
  const tc = useTranslations("common");
  const router = useRouter();

  const tutors = useResult(() => api.listTutorsForLearner(learnerId), [learnerId]);
  const tutor: Tutor | undefined = tutors.data?.find((x) => x.id === tutorId);
  const runner = useBeatRunner({ learnerId, tutorId, enabled: Boolean(tutor?.unlocked) });
  const [composer, setComposer] = React.useState("");
  const { speak } = useSpeech();
  const { start: startMic, stop: stopMic, listening, supported: micSupported } = useSpeechRecognition((text) => setComposer(text));

  if (tutors.status === "loading") {
    return <div className="grid place-items-center py-24"><Loading label={tc("states.loading")} /></div>;
  }
  if (tutors.status === "error") {
    return <div className="mx-auto max-w-md py-16"><ErrorState onRetry={tutors.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} /></div>;
  }
  if (!tutor || !tutor.unlocked) {
    return (
      <div className="mx-auto max-w-md py-16">
        <PermissionDenied
          title={tutor ? tStages("lockedTitle", { tutor: tt(tutor.id) }) : tc("states.notFoundTitle")}
          body={tutor ? tStages("lockedBody", { tutor: tt(tutor.id) }) : tc("states.notFoundBody")}
          actionLabel={tStages("back")}
          actionHref="/learner/stages"
        />
      </div>
    );
  }

  const current = runner.currentBeat;
  // Weekly-quota state (Free plan): a gentle chip near the limit, and a kind
  // full-screen state once the time is used up — never a generic error.
  const quota = runner.usage;
  const quotaWarning =
    quota && !quota.exhausted && (quota.warningLevel === "fifteen_minutes" || quota.warningLevel === "five_minutes")
      ? Math.max(1, Math.ceil((quota.remainingSeconds ?? 0) / 60))
      : null;
  const quotaExhausted = quota?.exhausted === true;
  const promptText = current
    ? [current.narration, current.surface.prompt, current.surface.instructions].filter(Boolean).join(" ")
    : "";
  const toggleMic = () => (listening ? stopMic() : startMic());
  const send = () => {
    const text = composer.trim();
    if (!text || !current || runner.thinking || runner.tutorReply) return;
    if (listening) stopMic();
    void runner.capture({ kind: "free_text", value: text });
    setComposer("");
  };

  return (
    <div
      className="pt-2"
      style={{ background: `radial-gradient(ellipse 80% 40% at 50% 0%, color-mix(in srgb, ${tutor.color} 9%, transparent) 0%, transparent 55%)` }}
    >
      <div className="mx-auto max-w-[780px] px-6 pb-16">
        <div className="mb-[18px] flex items-center gap-4 rounded-[18px] border border-subtle bg-white px-5 py-4 shadow-card">
          <Link href="/learner/stages" aria-label={t("back")} className="text-primary">
            <ChevronLeft className="size-5" aria-hidden />
          </Link>
          <div>
            <div className="text-sm font-extrabold" style={{ color: tutor.color }}>
              {tt(tutor.id)} - {tt(`subjects.${tutor.subject}`)}
            </div>
            <div className="text-[12.5px] text-muted-faint">
              {runner.status === "withdrawn"
                ? t("withdrawal.title")
                : runner.status === "complete"
                ? "Complete"
                : `Beat ${Math.min(runner.beatIndex + 1, Math.max(1, runner.beats.length))} of ${Math.max(1, runner.beats.length)}`}
            </div>
          </div>
          {quotaWarning != null && runner.status !== "withdrawn" && (
            <span role="status" className="rounded-pill bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-700">
              {quotaWarning} {quotaWarning === 1 ? "minute" : "minutes"} left this week
            </span>
          )}
          {runner.status !== "withdrawn" && (
            <>
              <div className="ml-auto h-2 w-32 overflow-hidden rounded-pill bg-[#E0DAEE]" aria-hidden>
                <div className="h-full bg-teal-500 transition-all" style={{ width: `${Math.round(runner.progress * 100)}%` }} />
              </div>
              <img src="/assets/cloud-coach.png" alt="" className="h-11 w-auto shrink-0" aria-hidden />
            </>
          )}
        </div>

        {runner.status === "fetching" && (
          <div className="grid place-items-center py-16"><Loading label={tc("states.loading")} /></div>
        )}

        {runner.status === "withdrawn" && runner.withdrawal && (() => {
          const msg = (key: string, fallback: string) => (t.has(key) ? t(key) : fallback);
          const withdrawal = runner.withdrawal;
          const savedWorkKey = withdrawal.savedWorkPolicy === "keep_saved_work"
            ? "withdrawal.keepSaved"
            : withdrawal.savedWorkPolicy === "resubmit_against_replacement"
              ? "withdrawal.tryUpdated"
              : withdrawal.savedWorkPolicy === "review_required"
                ? "withdrawal.teacherReview"
                : null;
          const savedWork = savedWorkKey
            ? msg(savedWorkKey, withdrawal.savedWorkPolicy === "keep_saved_work"
              ? "your work is saved"
              : withdrawal.savedWorkPolicy === "resubmit_against_replacement"
                ? "your work is saved; you can try the updated lesson"
                : "your work is saved; a teacher will take a look")
            : null;
          return (
            <section role="status" className="mx-auto max-w-md rounded-2xl border border-subtle bg-white p-6 text-center shadow-card">
              <h1 className="font-heading text-xl font-bold text-ink">
                {msg("withdrawal.title", "This lesson is getting a refresh")}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                {withdrawal.phase === "complete"
                  ? msg("withdrawal.completeBody", "Your work is saved — this lesson is being updated, so it won't change your progress yet.")
                  : msg("withdrawal.body", "This lesson is being updated. You can come back to it later.")}
              </p>
              {savedWork && <p className="mt-2 text-sm font-semibold text-muted">{savedWork}</p>}
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                {withdrawal.replacementAvailable && (
                  <button type="button" onClick={runner.reload} className="rounded-pill bg-primary px-4 py-2 text-sm font-bold text-white">
                    {msg("withdrawal.tryLesson", "Try the updated lesson")}
                  </button>
                )}
                <Link href="/learner/stages" className="rounded-pill border border-subtle px-4 py-2 text-sm font-bold text-primary">
                  {msg("withdrawal.back", "Back to stages")}
                </Link>
              </div>
            </section>
          );
        })()}

        {runner.status === "error" && (() => {
          // i18n keys under learner.stage.gates.* are new (messages/*.json is
          // translator-owned); until they land, render the English source.
          const msg = (key: string, fallback: string) => (t.has(key) ? t(key) : fallback);
          const gate = stageStartGate(runner.error, runner.errorDetails?.reason);
          return (
            <div className="mx-auto max-w-md py-10">
              {gate === "brainApproval" && (
                <PermissionDenied
                  title={msg("gates.brainTitle", "A grown-up needs to say yes first")}
                  body={msg("gates.brainBody", "Your learning brain is waiting for your grown-up to approve it. Ask them to check their AIVO app — then we can start!")}
                  actionLabel={msg("gates.brainAction", "Check again")}
                  onAction={runner.reload}
                />
              )}
              {gate === "quota" && (
                <PermissionDenied
                  title={msg("gates.quotaTitle", "You've used your learning time for this week")}
                  body={`Amazing work this week! More learning time unlocks ${resetLabel(runner.errorDetails?.resetsAt ?? quota?.resetsAt)}. You can rest in the calm corner while you wait.`}
                  actionLabel={msg("gates.quotaAction", "Visit the calm corner")}
                  actionHref="/learner/calm"
                />
              )}
              {gate === "subscription" && (
                <PermissionDenied
                  title={msg("gates.subscriptionTitle", "This stage needs a grown-up to unlock it")}
                  body={msg("gates.subscriptionBody", "This tutor isn't part of your plan yet. Ask your grown-up to add it — you can send them a note from your stages page.")}
                  actionLabel={msg("gates.subscriptionAction", "Back to my stages")}
                  actionHref="/learner/stages"
                />
              )}
              {gate === "grade" && (
                <PermissionDenied
                  title={msg("gates.gradeTitle", "We need one quick grown-up step")}
                  body={msg("gates.gradeBody", "A grown-up needs to set your grade level before lessons can start. Ask them to update it in their AIVO app.")}
                  actionLabel={msg("gates.gradeAction", "Check again")}
                  onAction={runner.reload}
                />
              )}
              {gate === null && (
                <ErrorState title={tc("states.errorTitle")} onRetry={runner.reload} retryLabel={tc("actions.tryAgain")} />
              )}
            </div>
          );
        })()}

        {/* Weekly time used up mid-lesson — a kind, age-appropriate close-out
            instead of a broken surface or a generic error. */}
        {quotaExhausted && runner.status !== "fetching" && runner.status !== "error" && runner.status !== "complete" && runner.status !== "saving" && runner.status !== "completeError" && runner.status !== "withdrawn" && (
          <div className="mx-auto max-w-md py-10">
            <PermissionDenied
              title="You've used your learning time for this week"
              body={`Amazing work! More learning time unlocks ${resetLabel(quota?.resetsAt)}. You can rest in the calm corner while you wait.`}
              actionLabel="Visit the calm corner"
              actionHref="/learner/calm"
            />
          </div>
        )}

        {!quotaExhausted && runner.status !== "fetching" && runner.status !== "error" && runner.status !== "complete" && runner.status !== "saving" && runner.status !== "completeError" && runner.status !== "withdrawn" && current && (
          <>
            <div className="mb-4 flex gap-3">
              <img src="/assets/cloud-coach.png" alt="" className="size-[46px] shrink-0 self-start" aria-hidden />
              <div className="rounded-[4px_18px_18px_18px] border border-subtle bg-white px-5 py-[18px] shadow-[0_8px_22px_rgba(60,40,110,0.06)]">
                <div className="font-heading text-[19px] font-semibold leading-snug text-ink">
                  {current.narration || current.surface.prompt}
                </div>
                {current.narration && (
                  <div className="mt-1.5 text-base font-semibold text-muted">{current.surface.prompt}</div>
                )}
                <div className="mt-3.5 flex flex-wrap gap-2">
                  <button type="button" onClick={() => speak(promptText)} className="inline-flex items-center gap-1.5 rounded-pill bg-[#F4F1FB] px-3.5 py-1.5 text-[12.5px] font-bold text-primary">
                    <Volume2 className="size-3.5" aria-hidden /> {t("readAloud")}
                  </button>
                  <button type="button" onClick={() => speak(promptText)} className="inline-flex items-center gap-1.5 rounded-pill bg-[#F4F1FB] px-3.5 py-1.5 text-[12.5px] font-bold text-primary">
                    <RotateCcw className="size-3.5" aria-hidden /> {t("hearAgain")}
                  </button>
                </div>
              </div>
            </div>

            <div className="mb-[18px] ml-[58px]">
              <TutorSurfaceRenderer
                beat={current}
                disabled={runner.thinking || Boolean(runner.tutorReply)}
                onCapture={(response) => void runner.capture(response)}
                context={{
                  learnerId,
                  lessonSessionId: runner.session?.sessionId,
                  tutorKey: tutorId,
                  subjectId: tutor?.subject,
                }}
              />
            </div>

            <div className="mb-4 ml-[58px] flex flex-wrap gap-2.5">
              <button type="button" onClick={() => void runner.requestHelp("unsure")} className="rounded-[14px] bg-[#FEF7E6] px-4 py-2.5 text-[13.5px] font-bold text-[#9A6A1F]">
                {t("notSure")}
              </button>
              <button type="button" onClick={() => void runner.requestHelp("explain")} className="rounded-[14px] bg-[#EAF4FE] px-4 py-2.5 text-[13.5px] font-bold text-[#2563EB]">
                {t("explain")}
              </button>
              <button type="button" onClick={() => void runner.next()} className="rounded-[14px] bg-[#EAF7EF] px-4 py-2.5 text-[13.5px] font-bold text-teal-600">
                {t("letsTry")}
              </button>
              <button type="button" onClick={() => router.push("/learner/calm")} className="rounded-[14px] bg-[#F4F1FB] px-4 py-2.5 text-[13.5px] font-bold text-primary">
                {t("needBreak")}
              </button>
            </div>

            {(runner.thinking || runner.tutorReply) && (
              <div className="mb-4 ml-[58px] flex animate-pop-in gap-3">
                <img src="/assets/cloud-coach.png" alt="" className="size-10 shrink-0 self-start" aria-hidden />
                <div className="max-w-[560px] rounded-[4px_16px_16px_16px] border border-[#E6DFF6] bg-[#F6F1FE] px-4 py-3.5 text-[14.5px] font-semibold leading-relaxed text-[#3A2E5E]">
                  {runner.thinking ? "..." : runner.tutorReply}
                  {runner.tutorReply && (
                    <div className="mt-3">
                      <button type="button" onClick={runner.next} className="rounded-[11px] bg-white px-3.5 py-2 text-[13px] font-extrabold text-primary shadow-sm">
                        {t("letsTry")}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="mb-[18px] ml-[58px] flex items-center gap-3.5 rounded-[18px] border border-[#E6DFF6] bg-[#F4F1FB] px-[18px] py-3.5">
              <img src="/assets/cloud-coach.png" alt="" className="h-11 w-auto shrink-0" aria-hidden />
              <div className="flex-1">
                <div className="text-sm font-extrabold text-primary-dark">{t("breakTitle")}</div>
                <div className="text-[13px] text-[#5B4A86]">{t("breakBody")}</div>
              </div>
              <Link href="/learner/calm" className="whitespace-nowrap rounded-[11px] border border-primary-light/60 bg-white px-4 py-2 text-[13px] font-extrabold text-primary">
                {t("takeBreak")}
              </Link>
            </div>

            <div className="ml-[58px] flex items-center gap-3">
              {micSupported && (
                <button
                  type="button"
                  onClick={toggleMic}
                  aria-label="Voice"
                  aria-pressed={listening}
                  className={cn("grid size-12 shrink-0 place-items-center rounded-full bg-gradient-primary", listening && "ring-4 ring-primary/25 motion-safe:animate-pulse")}
                >
                  <Mic className="size-5 text-white" aria-hidden />
                </button>
              )}
              <div className="flex flex-1 items-center gap-2 rounded-pill border border-subtle bg-white py-1.5 pl-[18px] pr-1.5">
                <input
                  value={composer}
                  onChange={(event) => setComposer(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); send(); } }}
                  placeholder={t("composer")}
                  className="h-[38px] flex-1 border-none bg-transparent font-rounded text-[15px] text-ink outline-none placeholder:text-muted-faint"
                />
                <button type="button" onClick={send} aria-label="Send" className="grid size-10 place-items-center rounded-full bg-gradient-primary">
                  <Send className="size-[18px] text-white" aria-hidden />
                </button>
              </div>
            </div>
          </>
        )}

        {runner.status === "saving" && (
          <div className="ml-[58px] grid place-items-center rounded-[20px] border border-subtle bg-white px-6 py-10 shadow-card">
            <Loading label={t("completeSaving")} />
          </div>
        )}

        {/* The completion write failed — be honest instead of celebrating. */}
        {runner.status === "completeError" && (
          <div className="ml-[58px] max-w-md">
            <ErrorState
              title={t("completeErrorTitle")}
              body={t("completeErrorBody")}
              onRetry={runner.retryCompletion}
              retryLabel={tc("actions.tryAgain")}
              helpLabel={tc("actions.getHelp")}
            />
          </div>
        )}

        {runner.status === "complete" && (
          <div className="ml-[58px] rounded-[20px] border border-subtle bg-white px-6 py-7 shadow-card">
            <div className="font-heading text-2xl font-bold text-ink">{t("completeTitle")}</div>
            <p className="mt-2 text-sm font-semibold text-muted">{t("completeBody")}</p>
            <button type="button" onClick={() => router.push("/learner/stages")} className="mt-5 rounded-[12px] bg-gradient-primary px-5 py-2.5 text-sm font-extrabold text-white shadow-purple">
              {tStages("back")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
