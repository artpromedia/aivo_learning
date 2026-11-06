"use client";

/**
 * Homework capture + review screens (Aivo redesign W3 phases 1–3), composed
 * by HomeworkIntakeClient. Every screen here is a real state of the real
 * pipeline — the tutor-svc OCR upload, the local subject intake, the billing
 * upgrade-request machine — never a simulated one.
 *
 * Support-profile composition (short title, hidden subtitles, trimmed option
 * count) comes from the SHARED presentation contract
 * (`homeworkCapturePresentation` in components/home/contract.ts), never from
 * per-screen profile checks.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { getTutorShell } from "@aivo/lesson-shell/client";
import * as api from "@/lib/api";
import type { HomeworkAssignment } from "@/lib/contracts/types";
import type { HomeworkCapturePresentation } from "@/components/home/contract";
import { FOCUS_RING, PRIMARY_CTA_STYLE } from "../lesson-shell/identity";
import { LearnerUiIcon, type LearnerUiIconName } from "@/components/learner/LearnerUiIcon";

/* ------------------------------------------------------------------ */
/* Shared copy + registries                                            */
/* ------------------------------------------------------------------ */

/**
 * Translator-owned keys may lag in the other locales — render the English
 * source honestly instead of a raw key path (same pattern the previous
 * intake used).
 */
export function useHomeworkCopy() {
  const t = useTranslations("learner.lesson.homework");
  const msg = React.useCallback(
    (key: string, fallback: string, values?: Record<string, string | number>) => {
      if (t.has(key)) return t(key, values);
      // The fallback is honest English source — interpolate its ICU
      // placeholders too, so "{count} problems" never renders literally.
      return values
        ? Object.entries(values).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v)), fallback)
        : fallback;
    },
    [t],
  );
  return { t, msg };
}

/** The existing REAL local intake's subject chips (chip pick → subject tutor). */
export const SUBJECT_CHIPS = [
  { key: "math", icon: "numbers", labelKey: "subjectMath", fallback: "Math" },
  { key: "reading", icon: "book", labelKey: "subjectReading", fallback: "Reading" },
  { key: "science", icon: "microscope", labelKey: "subjectScience", fallback: "Science" },
  { key: "other", icon: "sparkles", labelKey: "subjectOther", fallback: "Other" },
] as const;

/**
 * tutor-svc's own gate map (SUBJECT_TO_SKU in routes/homework.ts → the tutor
 * catalog's SKU↔key mapping): the subjects the OCR pipeline can detect, and
 * the tutor each one routes to at session start. Mirrored here so the review
 * chip and the upgrade request name the same tutor the server will use.
 */
export const DETECTED_SUBJECT_TO_TUTOR: Record<string, string> = {
  MATH: "nova",
  ELA: "sage",
  SCIENCE: "spark",
  HISTORY: "chrono",
  CODING: "pixel",
};

const DETECTED_SUBJECT_LABELS: Record<string, { key: string; fallback: string }> = {
  MATH: { key: "subjectLabelMath", fallback: "Math" },
  ELA: { key: "subjectLabelEla", fallback: "Reading & writing" },
  SCIENCE: { key: "subjectLabelScience", fallback: "Science" },
  HISTORY: { key: "subjectLabelHistory", fallback: "History" },
  CODING: { key: "subjectLabelCoding", fallback: "Coding" },
};

export function detectedSubjectLabel(
  msg: (key: string, fallback: string) => string,
  detectedSubject: string | null | undefined,
): string {
  const entry = detectedSubject ? DETECTED_SUBJECT_LABELS[detectedSubject.toUpperCase()] : undefined;
  return entry ? msg(entry.key, entry.fallback) : msg("subjectLabelOther", "Homework");
}

/* ------------------------------------------------------------------ */
/* Phase bar (W3 §4.2)                                                 */
/* ------------------------------------------------------------------ */

export type HomeworkPhase = "capture" | "review";

const PHASES = [
  { id: "capture", labelKey: "phaseCapture", fallback: "Capture" },
  { id: "review", labelKey: "phaseReview", fallback: "Review" },
  { id: "plan", labelKey: "phasePlan", fallback: "Plan" },
  { id: "work", labelKey: "phaseWork", fallback: "Work" },
  { id: "reflect", labelKey: "phaseReflect", fallback: "Reflect" },
] as const;

/**
 * The five-phase journey strip. Only Capture/Review live on this route —
 * Plan/Work/Reflect happen on the assignment workspace — so nothing past the
 * current phase ever renders as done.
 */
export function HomeworkPhaseBar({ phase }: { phase: HomeworkPhase }) {
  const { msg } = useHomeworkCopy();
  const currentIndex = PHASES.findIndex((p) => p.id === phase);
  const current = PHASES[currentIndex];
  return (
    <div aria-label={msg("journeyAria", "Homework journey")} role="group" className="mt-4 flex items-center gap-2">
      <div className="flex flex-1 items-center gap-1.5">
        {PHASES.map((p, i) => (
          <span
            key={p.id}
            title={msg(p.labelKey, p.fallback)}
            className="h-[7px] rounded-pill"
            style={{
              flex: i === currentIndex ? 2 : 1,
              background: i < currentIndex ? "#10B981" : i === currentIndex ? "#7C3AED" : "var(--learner-warm-stage-idle)",
            }}
          />
        ))}
      </div>
      <span className="text-xs font-extrabold" style={{ color: "var(--learner-warm-ink-soft)" }}>
        {msg(current.labelKey, current.fallback)}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Processing (W3 §5.5, single real page)                              */
/* ------------------------------------------------------------------ */

/**
 * The upload's real in-flight state. One page — tutor-svc's upload is
 * single-file — with an indeterminate shimmer: no fake per-page percentages,
 * no invented page rows.
 */
export function ProcessingCard({ fileName, vars }: { fileName: string | null; vars: HomeworkCapturePresentation["vars"] }) {
  const { msg } = useHomeworkCopy();
  return (
    <div
      role="status"
      className="mt-5 flex items-center gap-4 border bg-white p-4"
      style={{ borderRadius: vars.radius, borderColor: "var(--learner-warm-card-border)" }}
    >
      <span
        aria-hidden
        className="grid h-[50px] w-[38px] shrink-0 place-items-center rounded-md border text-lg motion-safe:animate-pulse motion-reduce:animate-none"
        style={{ background: "#FBF6EC", borderColor: "var(--learner-warm-stage-idle)" }}
      >
        <LearnerUiIcon name="file" className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-heading font-semibold text-ink" style={{ fontSize: vars.h2 - 3 }}>
          {msg("processingTitle", "Reading your page…")}
        </p>
        {fileName && (
          <p className="truncate text-xs font-bold text-muted" data-visual-mask>
            {fileName}
          </p>
        )}
        <div className="mt-2 h-2 overflow-hidden rounded-pill" style={{ background: "var(--learner-warm-soft-border)" }}>
          <div
            aria-hidden
            className="h-full w-1/3 rounded-pill motion-safe:animate-pulse motion-reduce:animate-none"
            style={{ background: "#7C3AED" }}
          />
        </div>
        <p className="mt-2  font-semibold text-muted">
          {msg("processingBody", "I'm looking for the problems. This can take a few seconds.")}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Offline capture (W3 15b — retained-file retry, honestly)            */
/* ------------------------------------------------------------------ */

/**
 * The learner picked a page while offline. The File is genuinely held in
 * memory and auto-resent on the browser's `online` event — which is why the
 * copy can promise it, and why it must warn that leaving the screen lets go
 * of the page (nothing is persisted).
 */
export function OfflineHeldCard({ onCancel, vars }: { onCancel: () => void; vars: HomeworkCapturePresentation["vars"] }) {
  const { msg } = useHomeworkCopy();
  return (
    <div
      role="status"
      className="mt-5 flex flex-col items-center gap-3 border px-6 py-8 text-center"
      style={{ borderRadius: vars.radius, background: "#FFF7E6", borderColor: "#F4D9A6" }}
    >
      <LearnerUiIcon name="wifiOff" className="size-9" />
      <h2 className="font-heading font-semibold" style={{ fontSize: vars.h2, color: "#8A5A00" }}>
        {msg("offlineHeldTitle", "You're offline — I'm holding your page")}
      </h2>
      <p className="max-w-[380px] text-sm font-bold" style={{ color: "#8A5A00" }}>
        {msg("offlineHeldBody", "It will send by itself the moment you're back online. Keep this screen open.")}
      </p>
      <button
        type="button"
        onClick={onCancel}
        className={`mt-1 inline-flex min-h-12 items-center rounded-pill border-2 bg-white px-5 text-sm font-extrabold ${FOCUS_RING} focus-visible:ring-amber-500`}
        style={{ borderColor: "#F4D9A6", color: "#8A5A00" }}
      >
        {msg("offlineHeldCancel", "Never mind — go back")}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Recognition error (W3 §5.8)                                         */
/* ------------------------------------------------------------------ */

/**
 * The OCR pipeline genuinely failed (assignment FAILED / zero problems /
 * the service's own 502). Both exits are real: retake reopens the OS camera
 * input; the alternate returns to the typed intake (or the subject chips
 * where the profile composes no typed path).
 */
export function RecognitionErrorCard({
  showTypedPath,
  onRetake,
  onAlternate,
  vars,
}: {
  showTypedPath: boolean;
  onRetake: () => void;
  onAlternate: () => void;
  vars: HomeworkCapturePresentation["vars"];
}) {
  const { msg } = useHomeworkCopy();
  return (
    <div
      role="status"
      className="mt-5 flex flex-col items-center gap-3 border bg-white px-6 py-8 text-center"
      style={{ borderRadius: vars.radius, borderColor: "var(--learner-warm-card-border)" }}
    >
      <img src="/assets/cloud-coach.png" alt="" aria-hidden className="h-[70px] w-auto opacity-90" />
      <h2 className="font-heading font-semibold text-ink" style={{ fontSize: vars.h2 }}>
        {msg("ocrErrTitle", "I couldn't read that page")}
      </h2>
      <p className="max-w-[400px] text-sm font-semibold leading-relaxed text-muted">
        {msg(
          "ocrErrBody",
          "The photo didn't come through clearly. This happens! Try again with brighter light and the whole page in the picture — or tell me about it instead.",
        )}
      </p>
      <div className="mt-1 flex flex-wrap justify-center gap-2.5">
        <button
          type="button"
          onClick={onRetake}
          className={`inline-flex items-center rounded-pill px-6 font-heading font-semibold text-white ${FOCUS_RING} focus-visible:ring-[var(--brand-600)]`}
          style={{ ...PRIMARY_CTA_STYLE, minHeight: vars.ctaHeight, fontSize: vars.ctaFont }}
        >
          {msg("ocrErrRetake", "Retake the photo")}
        </button>
        <button
          type="button"
          onClick={onAlternate}
          className={`inline-flex min-h-12 items-center rounded-pill border-2 border-subtle bg-white px-5 text-sm font-extrabold text-ink ${FOCUS_RING} focus-visible:ring-teal-500`}
        >
          {showTypedPath ? msg("ocrErrType", "Type it instead") : msg("ocrErrPick", "Pick the subject instead")}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Locked by subscription (W3 §5.4 / 16b)                              */
/* ------------------------------------------------------------------ */

/**
 * The upload's real SUBSCRIPTION_REQUIRED gate, restyled per §5.4 with the
 * W1 ask-a-grown-up machine: the request goes through the REAL billing-svc
 * upgrade-request API and "sent" renders ONLY on server confirmation —
 * never a toast, never optimistically.
 */
export function SubLockCard({
  learnerId,
  detectedSubject,
  onPickAnother,
  vars,
}: {
  learnerId: string;
  detectedSubject: string | null;
  onPickAnother: () => void;
  vars: HomeworkCapturePresentation["vars"];
}) {
  const { msg } = useHomeworkCopy();
  const [askState, setAskState] = React.useState<"idle" | "sending" | "sent" | "failed">("idle");
  const tutorKey = detectedSubject ? DETECTED_SUBJECT_TO_TUTOR[detectedSubject.toUpperCase()] : undefined;
  const subjectLabel = detectedSubjectLabel(msg, detectedSubject);

  async function askGrownup() {
    if (!tutorKey || askState === "sending") return;
    setAskState("sending");
    const res = await api.requestParentUpgrade(learnerId, { tutorKey });
    // Server-confirmed only: "sent" never renders for a request that failed.
    setAskState(res.status === "success" ? "sent" : "failed");
  }

  return (
    <div
      className="mt-5 flex flex-col items-center gap-3 border bg-white px-6 py-8 text-center"
      style={{ borderRadius: vars.radius, borderColor: "var(--learner-warm-card-border)" }}
    >
      <span aria-hidden className="relative grid size-11 place-items-center">
        <LearnerUiIcon name="file" className="size-10" />
        <span className="absolute -bottom-1 -right-3 grid size-[26px] place-items-center rounded-full border bg-white" style={{ borderColor: "var(--learner-warm-control-border)" }}>
          <LearnerUiIcon name="shield" className="size-4" />
        </span>
      </span>
      {askState !== "sent" && (
        <>
          <h2 className="font-heading font-semibold text-ink" style={{ fontSize: vars.h2 }}>
            {msg("lockTitle", "{subject} homework help isn't in your plan yet", { subject: subjectLabel })}
          </h2>
          <p className="max-w-[400px] text-sm font-semibold leading-relaxed text-muted">
            {msg("lockBody", "A grown-up on your account can turn it on. Your lessons with your tutors still work just like always.")}
          </p>
          {askState === "failed" && (
            <p role="status" className="rounded-lg bg-amber-50 px-4 py-2 text-sm font-bold text-amber-800">
              {msg("lockFailedTitle", "That note didn't send")} {msg("lockFailedBody", "Try again in a moment — nothing was lost.")}
            </p>
          )}
          <div className="mt-1 flex flex-wrap justify-center gap-2.5">
            {tutorKey && (
              <button
                type="button"
                onClick={() => void askGrownup()}
                disabled={askState === "sending"}
                aria-busy={askState === "sending"}
                className={`inline-flex items-center rounded-pill px-6 font-heading font-semibold text-white disabled:opacity-60 ${FOCUS_RING} focus-visible:ring-[var(--brand-600)]`}
                style={{ ...PRIMARY_CTA_STYLE, minHeight: vars.ctaHeight, fontSize: vars.ctaFont }}
              >
                {askState === "sending" ? msg("lockSending", "Sending your note…") : msg("lockAsk", "Ask my grown-up")}
              </button>
            )}
            <button
              type="button"
              onClick={onPickAnother}
              className={`inline-flex min-h-12 items-center rounded-pill border-2 border-subtle bg-white px-5 text-sm font-extrabold text-ink ${FOCUS_RING} focus-visible:ring-teal-500`}
            >
              {msg("lockOther", "Try another subject")}
            </button>
          </div>
        </>
      )}
      {askState === "sent" && (
        <>
          <h2 role="status" className="font-heading font-semibold" style={{ fontSize: vars.h2, color: "#047857" }}>
            {msg("lockSentTitle", "Note sent to your grown-up")} <span aria-hidden>✓</span>
          </h2>
          <p className="max-w-[400px]  font-semibold leading-relaxed text-muted">
            {msg("lockSentBody", "They'll see your request. You can keep going with another subject while you wait.")}
          </p>
          <button
            type="button"
            onClick={onPickAnother}
            className={`mt-1 inline-flex items-center rounded-pill px-6 font-heading font-semibold text-white ${FOCUS_RING} focus-visible:ring-[var(--brand-600)]`}
            style={{ ...PRIMARY_CTA_STYLE, minHeight: vars.ctaHeight, fontSize: vars.ctaFont }}
          >
            {msg("lockOther", "Try another subject")}
          </button>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Reading check & subject (W3 §5.7, over what the wire really has)    */
/* ------------------------------------------------------------------ */

/**
 * After a successful upload, before the workspace: the assignment as tutor-svc
 * really described it — detected subject (with the tutor it routes to) and
 * the problem count. The upload response carries counts, not problem texts,
 * and the only client read that returns the texts (session start) is a
 * metered write — so this screen shows the real counts and the workspace
 * shows every problem. No OCR-edit affordance exists because no endpoint
 * does; "doesn't look right" exits are retake / type-instead, both real.
 */
export function ReviewCheck({
  assignment,
  showTypedPath,
  detecting,
  errorText,
  correctionUnavailable = false,
  confirming = false,
  supportedSubjects = null,
  onConfirm,
  onRetake,
  onTypeInstead,
  onPickSubject,
  vars,
}: {
  assignment: HomeworkAssignment;
  showTypedPath: boolean;
  detecting: boolean;
  /** A failed subject re-run's real error, shown right here. */
  errorText?: string | null;
  correctionUnavailable?: boolean;
  confirming?: boolean;
  supportedSubjects?: string[] | null;
  onConfirm: () => void;
  onRetake: () => void;
  onTypeInstead: () => void;
  onPickSubject: (subject: string) => void;
  vars: HomeworkCapturePresentation["vars"];
}) {
  const { msg } = useHomeworkCopy();
  const [notRightOpen, setNotRightOpen] = React.useState(false);
  const [wrongSubjectOpen, setWrongSubjectOpen] = React.useState(false);
  const subjectLabel = detectedSubjectLabel(msg, assignment.detectedSubject ?? assignment.subject);
  const subjectOptions = supportedSubjects === null
    ? SUBJECT_CHIPS.map((chip) => ({
        key: chip.key,
        label: msg(chip.labelKey, chip.fallback),
        icon: chip.icon,
      }))
    : supportedSubjects.map((subject) => ({
        key: subject,
        label: detectedSubjectLabel(msg, subject),
        icon: SUBJECT_CHIPS.find((chip) => chip.key.toUpperCase() === subject.toUpperCase())?.icon ?? "book",
      }));
  const tutorKey = assignment.detectedSubject
    ? DETECTED_SUBJECT_TO_TUTOR[assignment.detectedSubject.toUpperCase()]
    : undefined;
  const tutorName = tutorKey ? (getTutorShell(tutorKey)?.name ?? tutorKey) : null;

  return (
    <div
      className="mt-5 border bg-white p-5"
      style={{ borderRadius: vars.radius, borderColor: "var(--learner-warm-card-border)" }}
    >
      <p className="text-xs font-extrabold uppercase tracking-[0.05em]" style={{ color: "var(--learner-warm-ink-soft)" }}>
        {msg("reviewEyebrow", "AIVO read your page as")}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h2 className="font-heading font-semibold text-ink" style={{ fontSize: vars.h2 }}>
          {msg("reviewTitle", "{subject} homework", { subject: subjectLabel })}
        </h2>
        {tutorName && (
          <span
            className="inline-flex items-center gap-1.5 rounded-pill py-1 pl-1.5 pr-3 text-sm font-extrabold"
            style={{ background: "#EDE9FE", color: "#5B21B6" }}
          >
            <img src={`/images/tutors/${tutorKey}.png`} alt="" aria-hidden className="size-[26px] rounded-sm object-cover" style={{ background: "#EDE9FE" }} />
            {msg("reviewTutorChip", "{subject} → {tutor}", { subject: subjectLabel, tutor: tutorName })}
          </span>
        )}
      </div>
      <p className="mt-2 text-sm font-bold text-muted">
        {msg("reviewProblems", "Problems I found on your page: {count}", { count: assignment.problemCount })}
      </p>
      <p className="mt-1 text-xs font-semibold text-muted">
        {msg("reviewNote", "You'll see every problem, made easy to read, on the next screen.")}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onConfirm}
          disabled={confirming}
          aria-busy={confirming || undefined}
          className={`inline-flex items-center rounded-pill px-6 font-heading font-semibold text-white ${FOCUS_RING} focus-visible:ring-[var(--brand-600)]`}
          style={{ ...PRIMARY_CTA_STYLE, minHeight: vars.ctaHeight, fontSize: vars.ctaFont }}
        >
          {correctionUnavailable
            ? msg("reviewKeepDetected", "Keep this subject and continue")
            : msg("reviewStart", "Looks right — let's start")}
        </button>
        <button
          type="button"
          aria-expanded={notRightOpen}
          onClick={() => setNotRightOpen((open) => !open)}
          className={`inline-flex min-h-12 items-center rounded-pill border-2 border-subtle bg-white px-5 text-sm font-extrabold text-ink ${FOCUS_RING} focus-visible:ring-teal-500`}
        >
          {msg("reviewNotRight", "This doesn't look right")}
        </button>
        <button
          type="button"
          aria-expanded={wrongSubjectOpen}
          onClick={() => setWrongSubjectOpen((open) => !open)}
          className={`inline-flex min-h-11 items-center px-2 text-xs font-extrabold underline ${FOCUS_RING} focus-visible:ring-[var(--brand-600)]`}
          style={{ color: "var(--brand-700)" }}
        >
          {msg("reviewWrongSubject", "This isn't the right subject")}
        </button>
      </div>

      {notRightOpen && (
        <div className="mt-3 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onRetake}
            className={`inline-flex min-h-12 items-center gap-1.5 rounded-pill border-2 border-teal-300 bg-teal-50/50 px-4 text-sm font-extrabold text-teal-900 ${FOCUS_RING} focus-visible:ring-teal-500`}
          >
            <LearnerUiIcon name="camera" className="size-4" /> {msg("reviewRetake", "Retake the photo")}
          </button>
          {showTypedPath && (
            <button
              type="button"
              onClick={onTypeInstead}
              className={`inline-flex min-h-12 items-center gap-1.5 rounded-pill border-2 border-subtle bg-white px-4 text-sm font-extrabold text-ink ${FOCUS_RING} focus-visible:ring-teal-500`}
            >
              <LearnerUiIcon name="keyboard" className="size-4" /> {msg("reviewTypeInstead", "Type it instead")}
            </button>
          )}
        </div>
      )}

      {errorText && (
        <p role="status" className="mt-3 rounded-lg bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-800">
          {errorText}
        </p>
      )}

      {correctionUnavailable && (
        <div className="mt-3 rounded-lg bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900" role="status">
          <p>{msg("reviewCorrectionUnavailable", "Changing the subject of an uploaded page isn't available yet. Your page is still here. Keep this subject and continue, retake or upload the page again, or type it as a new task.")}</p>
          <div className="mt-3 flex flex-wrap gap-2.5">
            <button type="button" onClick={onRetake} className={`inline-flex min-h-11 items-center rounded-pill border-2 border-amber-200 bg-white px-4 text-sm font-extrabold text-amber-950 ${FOCUS_RING}`}>
              {msg("reviewRetake", "Retake or upload again")}
            </button>
            {showTypedPath && (
              <button type="button" onClick={onTypeInstead} className={`inline-flex min-h-11 items-center rounded-pill border-2 border-amber-200 bg-white px-4 text-sm font-extrabold text-amber-950 ${FOCUS_RING}`}>
                {msg("reviewTypeNewTask", "Type it as a new task")}
              </button>
            )}
          </div>
        </div>
      )}

      {wrongSubjectOpen && (
        <div className="mt-3">
          <p className="text-sm font-semibold text-muted">{msg("reviewPickSubject", "Pick the right one and we'll start from there:")}</p>
          <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4" role="group" aria-label={msg("reviewPickSubject", "Pick the right one and we'll start from there:")}>
            {subjectOptions.map((option) => (
              <button
                key={option.key}
                type="button"
                disabled={detecting}
                onClick={() => onPickSubject(option.key)}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-subtle bg-white px-3 py-2 text-sm font-extrabold text-ink transition hover:border-teal-300 hover:bg-teal-50/40 disabled:opacity-60 ${FOCUS_RING} focus-visible:ring-teal-500`}
              >
                <LearnerUiIcon name={option.icon as LearnerUiIconName} className="size-5" />
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
