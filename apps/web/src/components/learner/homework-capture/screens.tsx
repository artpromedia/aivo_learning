"use client";

/**
 * Homework capture + review screens (Aivo redesign W3 phases 1–3), composed
 * by HomeworkIntakeClient. Every screen here is a real state of the real
 * pipeline — the tutor-svc OCR upload + unmetered recognition preview, the
 * local/learning-svc 16-domain intake, and the billing upgrade-request machine.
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
import type { HomeworkAssignment, HomeworkRecognizedQuestion } from "@/lib/contracts/types";
import type { HomeworkCapturePresentation } from "@/components/home/contract";
import { FOCUS_RING, PRIMARY_CTA_STYLE } from "../lesson-shell/identity";
import { LearnerUiIcon, type LearnerUiIconName } from "@/components/learner/LearnerUiIcon";
import {
  DETECTED_SUBJECT_TO_TUTOR_ALL,
  HOMEWORK_DOMAIN_CATALOG,
  resolveHomeworkStudioDomain,
} from "@/components/learner/homework/homeworkStudioModel";

/* ------------------------------------------------------------------ */
/* Shared copy + registries                                            */
/* ------------------------------------------------------------------ */

export function useHomeworkCopy() {
  const t = useTranslations("learner.lesson.homework");
  const msg = React.useCallback(
    (key: string, fallback: string, values?: Record<string, string | number>) => {
      if (t.has(key)) return t(key, values);
      return values
        ? Object.entries(values).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v)), fallback)
        : fallback;
    },
    [t],
  );
  return { t, msg };
}

/**
 * All 16 canonical homework experiences across AIVO's 14 tutors (HWI-04).
 */
export const SUBJECT_CHIPS = HOMEWORK_DOMAIN_CATALOG.map((domain) => ({
  key: domain.domainKey,
  icon: domain.webIcon as LearnerUiIconName,
  labelKey: `subject_${domain.domainKey}`,
  fallback: domain.label,
  tutorSlug: domain.tutorSlug,
}));

/**
 * Canonical subject → tutor map across all 16 domains / 14 tutors (HWI-04).
 */
export const DETECTED_SUBJECT_TO_TUTOR: Record<string, string> = {
  ...DETECTED_SUBJECT_TO_TUTOR_ALL,
};

const DETECTED_SUBJECT_LABELS: Record<string, { key: string; fallback: string }> = {
  MATH: { key: "subjectLabelMath", fallback: "Math" },
  ELA: { key: "subjectLabelEla", fallback: "Reading & writing" },
  READING: { key: "subject_reading", fallback: "Reading" },
  WRITING: { key: "subject_writing", fallback: "Writing & Grammar" },
  SCIENCE: { key: "subjectLabelScience", fallback: "Science" },
  HISTORY: { key: "subjectLabelHistory", fallback: "History" },
  SOCIAL_STUDIES: { key: "subjectLabelHistory", fallback: "History & Civics" },
  GEOGRAPHY: { key: "subject_geography", fallback: "Geography & Cultures" },
  CODING: { key: "subjectLabelCoding", fallback: "Coding" },
  COMPUTER_SCIENCE: { key: "subjectLabelCoding", fallback: "Coding & CS" },
  ENGINEERING: { key: "subject_engineering", fallback: "Engineering & STEM" },
  ART: { key: "subject_art", fallback: "Art & Design" },
  MUSIC: { key: "subject_music", fallback: "Music" },
  SPEECH: { key: "subject_speech", fallback: "Speech & Communication" },
  WORLD_LANGUAGES: { key: "subject_world_languages", fallback: "World Languages" },
  SEL: { key: "subject_sel", fallback: "Feelings & SEL" },
  SOCIAL: { key: "subject_sel", fallback: "Feelings & SEL" },
  PE_HEALTH: { key: "subject_pe_health", fallback: "PE & Health" },
  PHYSICAL_EDUCATION: { key: "subject_pe_health", fallback: "PE & Health" },
  LIFE_SKILLS: { key: "subject_life_skills", fallback: "Life Skills" },
  LIFE: { key: "subject_life_skills", fallback: "Life Skills" },
  EXECUTIVE_FUNCTION: { key: "subject_executive_function", fallback: "Study & Planning (EF)" },
};

export function detectedSubjectLabel(
  msg: (key: string, fallback: string) => string,
  detectedSubject: string | null | undefined,
): string {
  if (!detectedSubject) return msg("subjectLabelOther", "Homework");
  const normalized = detectedSubject.trim().toUpperCase().replace(/[\s\-/]+/g, "_");
  const entry = DETECTED_SUBJECT_LABELS[normalized];
  if (entry) return msg(entry.key, entry.fallback);
  const resolved = resolveHomeworkStudioDomain({ detectedSubject });
  // i18n-dynamic: domain keys are the closed HOMEWORK_DOMAIN_CATALOG set
  return resolved ? msg(`subject_${resolved.domainKey}`, resolved.label) : msg("subjectLabelOther", "Homework");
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
        <p className="mt-2 font-semibold text-muted">
          {msg("processingBody", "I'm looking for the problems. This can take a few seconds.")}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Offline capture (W3 15b — retained-file retry, honestly)            */
/* ------------------------------------------------------------------ */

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
      <img src="/assets/cloud-coach/listening.svg" alt="" aria-hidden className="h-[70px] w-auto" />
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
  const normalizedSubject = detectedSubject ? detectedSubject.trim().toUpperCase().replace(/[\s\-/]+/g, "_") : "";
  const tutorKey = normalizedSubject ? DETECTED_SUBJECT_TO_TUTOR[normalizedSubject] : undefined;
  const subjectLabel = detectedSubjectLabel(msg, detectedSubject);

  async function askGrownup() {
    if (!tutorKey || askState === "sending") return;
    setAskState("sending");
    const res = await api.requestParentUpgrade(learnerId, { tutorKey });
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
          <p className="max-w-[400px] font-semibold leading-relaxed text-muted">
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
/* Reading check & OCR preview / correction (W3 §5.7 + HWI-03/05)      */
/* ------------------------------------------------------------------ */

type ReviewCheckProps = {
  assignment: HomeworkAssignment;
  showTypedPath: boolean;
  detecting: boolean;
  errorText?: string | null;
  correctionUnavailable?: boolean;
  confirming?: boolean;
  supportedSubjects?: string[] | null;
  recognizedQuestions?: HomeworkRecognizedQuestion[];
  selectedItemNumbers?: string[];
  focusQuestionIndex?: number | null;
  artifactPreview?: {
    status: "loading" | "ready" | "unavailable";
    mimeType?: string;
    imageSrc?: string;
    openHref?: string;
    fileName?: string;
  };
  onConfirm: () => void;
  onRetryConfirmation?: () => void;
  onBackToHomework?: () => void;
  onRetake: () => void;
  onTypeInstead: (questionIndex?: number) => void;
  onPickSubject: (subject: string) => void;
  onToggleConfirmationItem?: (itemNumber: string, checked: boolean) => void;
  onSaveQuestionCorrection?: (
    questionIndex: number,
    patch: { promptText: string; choices?: string[]; visualSupports?: string[] },
  ) => void | boolean | Promise<void | boolean>;
  vars: HomeworkCapturePresentation["vars"];
};

export function ReviewCheck(props: ReviewCheckProps) {
  if (props.assignment.confirmation?.contract === "homework-confirmation/1") {
    return <ConfirmationReviewCheck {...props} />;
  }
  return <LegacyReviewCheck {...props} />;
}

function LegacyReviewCheck({
  assignment,
  showTypedPath,
  detecting,
  errorText,
  correctionUnavailable = false,
  confirming = false,
  supportedSubjects = null,
  recognizedQuestions = [],
  onConfirm,
  onRetake,
  onTypeInstead,
  onPickSubject,
  onSaveQuestionCorrection,
  vars,
}: ReviewCheckProps) {
  const { msg } = useHomeworkCopy();
  const [notRightOpen, setNotRightOpen] = React.useState(false);
  const [wrongSubjectOpen, setWrongSubjectOpen] = React.useState(false);
  const [editingIndex, setEditingIndex] = React.useState<number | null>(null);
  const [draftPrompt, setDraftPrompt] = React.useState("");
  const [draftChoices, setDraftChoices] = React.useState<string[]>([]);

  const rawDetected = assignment.detectedSubject ?? assignment.subject;
  const subjectLabel = detectedSubjectLabel(msg, rawDetected);
  const subjectOptions = supportedSubjects === null
    ? SUBJECT_CHIPS.map((chip) => ({
        key: chip.key,
        label: msg(chip.labelKey, chip.fallback),
        icon: chip.icon,
      }))
    : supportedSubjects.map((subject) => {
        const matched = SUBJECT_CHIPS.find(
          (chip) =>
            chip.key.toUpperCase() === subject.trim().toUpperCase().replace(/[\s\-/]+/g, "_"),
        );
        return {
          key: subject,
          label: detectedSubjectLabel(msg, subject),
          icon: matched?.icon ?? ("book" as LearnerUiIconName),
        };
      });
  const normalizedDetected = rawDetected ? rawDetected.trim().toUpperCase().replace(/[\s\-/]+/g, "_") : "";
  const tutorKey = normalizedDetected ? DETECTED_SUBJECT_TO_TUTOR[normalizedDetected] : undefined;
  const tutorName = tutorKey ? (getTutorShell(tutorKey)?.name ?? tutorKey) : null;
  const startBlocked = confirming || detecting;

  const beginEditQuestion = (q: HomeworkRecognizedQuestion) => {
    setEditingIndex(q.index);
    setDraftPrompt(q.promptText);
    setDraftChoices(Array.isArray(q.choices) ? [...q.choices] : []);
  };

  const commitQuestionEdit = (q: HomeworkRecognizedQuestion) => {
    const trimmedPrompt = draftPrompt.trim();
    if (!trimmedPrompt || !onSaveQuestionCorrection) return;
    const cleanedChoices = draftChoices.map((c) => c.trim()).filter(Boolean);
    onSaveQuestionCorrection(q.index, {
      promptText: trimmedPrompt,
      ...(q.choices && q.choices.length > 0 ? { choices: cleanedChoices } : {}),
    });
    setEditingIndex(null);
  };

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
        {tutorKey && tutorName && (
          <span className="inline-flex items-center gap-1.5 rounded-pill py-1 pl-1.5 pr-3 text-sm font-extrabold" style={{ background: "#EDE9FE", color: "#5B21B6" }}>
            <img src={`/images/tutors/${tutorKey}.png`} alt="" aria-hidden className="size-[26px] rounded-sm object-cover" />
            {msg("reviewTutorChip", "{subject} → {tutor}", { subject: subjectLabel, tutor: tutorName })}
          </span>
        )}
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

      {/* Unmetered OCR preview + inline form-field correction before spending a session (HWI-03). */}
      {recognizedQuestions.length > 0 && (
        <div
          className="mt-4 rounded-lg border border-subtle bg-[#FBF9F6] p-3.5"
          data-testid="homework-recognition-preview"
        >
          <p className="text-xs font-extrabold uppercase tracking-[0.05em]" style={{ color: "var(--learner-warm-ink-soft)" }}>
            {msg("reviewPreviewHeading", "Questions read from your page (check or fix wording before starting)")}
          </p>
          <ul className="mt-2 flex flex-col gap-2.5">
            {recognizedQuestions.map((q) => {
              const isEditing = editingIndex === q.index;
              return (
                <li
                  key={q.questionId || q.index}
                  className="rounded-md border border-subtle bg-white p-3"
                  data-testid={`homework-recognized-question-${q.index}`}
                >
                  {!isEditing ? (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-teal-800">
                          {msg("reviewQuestionNum", "Question {n}", { n: q.number })}
                          {q.editedByLearner ? ` · ${msg("reviewEdited", "Edited")}` : ""}
                        </p>
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-sm font-semibold text-ink">
                          {q.promptText}
                        </p>
                        {q.choices && q.choices.length > 0 && (
                          <ul className="mt-1.5 flex flex-wrap gap-1.5">
                            {q.choices.map((c, ci) => (
                              <li key={ci} className="rounded-pill border border-subtle bg-surface px-2.5 py-0.5 text-xs font-bold text-ink">
                                {c}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      {onSaveQuestionCorrection && showTypedPath && (
                        <button
                          type="button"
                          disabled={detecting}
                          onClick={() => beginEditQuestion(q)}
                          data-testid={`homework-edit-question-${q.index}`}
                          className={`shrink-0 rounded-pill border border-teal-300 bg-teal-50/60 px-3 py-1.5 text-xs font-extrabold text-teal-900 disabled:opacity-50 ${FOCUS_RING}`}
                        >
                          {msg("reviewEditWording", "Edit wording")}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <label htmlFor={`hw-ocr-edit-${q.index}`} className="text-xs font-extrabold text-teal-900">
                        {msg("reviewEditLabel", "Fix Question {n} wording", { n: q.number })}
                      </label>
                      <textarea
                        id={`hw-ocr-edit-${q.index}`}
                        rows={2}
                        value={draftPrompt}
                        onChange={(e) => setDraftPrompt(e.target.value)}
                        className="w-full rounded-md border border-subtle bg-white px-3 py-2 text-sm font-semibold text-ink outline-none focus-visible:border-teal-600"
                      />
                      {draftChoices.length > 0 && (
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {draftChoices.map((choiceVal, ci) => (
                            <input
                              key={ci}
                              type="text"
                              aria-label={msg("reviewChoiceNum", "Choice {n}", { n: ci + 1 })}
                              value={choiceVal}
                              onChange={(e) =>
                                setDraftChoices((prev) =>
                                  prev.map((existing, idx) => (idx === ci ? e.target.value : existing)),
                                )
                              }
                              className="rounded-md border border-subtle bg-white px-2.5 py-1.5 text-xs font-semibold text-ink outline-none focus-visible:border-teal-600"
                            />
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={detecting || !draftPrompt.trim()}
                          onClick={() => commitQuestionEdit(q)}
                          data-testid={`homework-save-question-${q.index}`}
                          className={`rounded-pill bg-teal-700 px-3.5 py-1.5 text-xs font-extrabold text-white disabled:opacity-50 ${FOCUS_RING}`}
                        >
                          {msg("reviewSaveWording", "Save wording")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingIndex(null)}
                          className={`rounded-pill border border-subtle bg-white px-3.5 py-1.5 text-xs font-extrabold text-ink ${FOCUS_RING}`}
                        >
                          {msg("reviewCancelEdit", "Cancel")}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onConfirm}
          disabled={startBlocked}
          aria-busy={startBlocked || undefined}
          className={`inline-flex items-center rounded-pill px-6 font-heading font-semibold text-white disabled:opacity-60 ${FOCUS_RING} focus-visible:ring-[var(--brand-600)]`}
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
              onClick={() => onTypeInstead()}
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
          <p>{msg("reviewCorrectionUnavailable", "You can't change the subject of an uploaded page. Your page is still here. Keep this subject and continue, retake or upload the page again, or type it as a new task.")}</p>
          <div className="mt-3 flex flex-wrap gap-2.5">
            <button type="button" onClick={onRetake} className={`inline-flex min-h-11 items-center rounded-pill border-2 border-amber-200 bg-white px-4 text-sm font-extrabold text-amber-950 ${FOCUS_RING}`}>
              {msg("reviewRetake", "Retake or upload again")}
            </button>
            {showTypedPath && (
            <button type="button" onClick={() => onTypeInstead()} className={`inline-flex min-h-11 items-center rounded-pill border-2 border-amber-200 bg-white px-4 text-sm font-extrabold text-amber-950 ${FOCUS_RING}`}>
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

function ConfirmationReviewCheck({
  assignment,
  detecting,
  errorText,
  confirming = false,
  correctionUnavailable = false,
  supportedSubjects = null,
  recognizedQuestions = [],
  selectedItemNumbers = [],
  focusQuestionIndex = null,
  artifactPreview,
  onConfirm,
  onRetryConfirmation,
  onBackToHomework,
  onRetake,
  onPickSubject,
  onToggleConfirmationItem,
  onSaveQuestionCorrection,
  vars,
}: ReviewCheckProps) {
  const { msg } = useHomeworkCopy();
  const [notRightOpen, setNotRightOpen] = React.useState(false);
  const [wrongSubjectOpen, setWrongSubjectOpen] = React.useState(false);
  const [editingIndex, setEditingIndex] = React.useState<number | null>(null);
  const [draftPrompt, setDraftPrompt] = React.useState("");
  const [draftChoices, setDraftChoices] = React.useState<string[]>([]);
  const [draftVisualSupports, setDraftVisualSupports] = React.useState<string[]>([]);
  const questionRefs = React.useRef<Record<number, HTMLTextAreaElement | null>>({});
  const confirmation = assignment.confirmation;
  const items = confirmation?.items ?? [];
  const pendingItems = items.filter((item) => item.status === "unconfirmed");
  const selectedPendingItems = pendingItems.filter((item) => selectedItemNumbers.includes(item.itemNumber));
  const unresolvedRequired = pendingItems.some(
    (item) =>
      (item.needsConfirmation || item.reason === "recognition_uncertain") &&
      !selectedItemNumbers.includes(item.itemNumber),
  );
  const allChecked = items.every(
    (item) => item.status !== "unconfirmed" || selectedItemNumbers.includes(item.itemNumber),
  );
  const startBlocked =
    detecting ||
    confirming ||
    unresolvedRequired ||
    (pendingItems.length > 0 && selectedPendingItems.length === 0);

  React.useEffect(() => {
    if (focusQuestionIndex === null) return;
    const question = recognizedQuestions.find((item) => item.index === focusQuestionIndex);
    if (!question) return;
    setEditingIndex(question.index);
    setDraftPrompt(question.promptText);
    setDraftChoices([...question.choices]);
    setDraftVisualSupports([...question.visualSupports]);
    requestAnimationFrame(() => questionRefs.current[question.index]?.focus());
  }, [focusQuestionIndex, recognizedQuestions]);

  const beginEditQuestion = (question: HomeworkRecognizedQuestion) => {
    setEditingIndex(question.index);
    setDraftPrompt(question.promptText);
    setDraftChoices([...question.choices]);
    setDraftVisualSupports([...question.visualSupports]);
  };

  const commitQuestionEdit = async (question: HomeworkRecognizedQuestion) => {
    if (!onSaveQuestionCorrection) return;
    const saved = await onSaveQuestionCorrection(question.index, {
      promptText: draftPrompt,
      choices: draftChoices,
      visualSupports: draftVisualSupports,
    });
    if (saved !== false) setEditingIndex(null);
  };

  const subjectOptions = supportedSubjects === null
    ? SUBJECT_CHIPS.map((chip) => ({ key: chip.key, label: msg(chip.labelKey, chip.fallback), icon: chip.icon }))
    : supportedSubjects.map((subject) => {
        const matched = SUBJECT_CHIPS.find(
          (chip) => chip.key.toUpperCase() === subject.trim().toUpperCase().replace(/[\s\-/]+/g, "_"),
        );
        return { key: subject, label: detectedSubjectLabel(msg, subject), icon: matched?.icon ?? ("book" as LearnerUiIconName) };
      });
  const normalizedSubject = (assignment.detectedSubject ?? assignment.subject ?? "").trim().toUpperCase().replace(/[\s\-/]+/g, "_");
  const tutorKey = DETECTED_SUBJECT_TO_TUTOR[normalizedSubject];
  const tutorName = tutorKey ? getTutorShell(tutorKey)?.name : null;
  const subjectLabel = detectedSubjectLabel(msg, assignment.detectedSubject ?? assignment.subject);
  const makeStatus = (question: HomeworkRecognizedQuestion) => {
    if (question.status === "confirmed") return msg("confirmationConfirmed", "Confirmed");
    if (question.reason === "recognition_uncertain") {
      return msg("confirmationUncertain", "We weren't sure we read this right — check the whole question");
    }
    if (question.reason === "corrected_since_confirmation") {
      return msg("confirmationChanged", "Changed — check it again");
    }
    if (question.status === "unconfirmed") return msg("confirmationNeverConfirmed", "Not confirmed yet — check this question");
    return null;
  };

  const recognizedPanel = (
    <section className="rounded-lg border border-subtle bg-[#FBF9F6] p-3.5" data-testid="homework-recognition-preview">
      <h3 className="text-xs font-extrabold uppercase tracking-[0.05em]" style={{ color: "var(--learner-warm-ink-soft)" }}>
        {msg("reviewPreviewHeadingShort", "Questions read from your page")}
      </h3>
      <ul className="mt-2 flex flex-col gap-2.5">
        {recognizedQuestions.map((question) => {
          const item = items.find((candidate) => candidate.itemNumber === question.itemNumber);
          const isEditing = editingIndex === question.index;
          const checked = item?.status === "confirmed" || selectedItemNumbers.includes(question.itemNumber ?? "");
          const optionName = (index: number) => String.fromCharCode(65 + index);
          return (
            <li
              key={question.itemNumber ?? question.questionId ?? question.index}
              className="rounded-md border border-subtle bg-white p-3"
              data-testid={`homework-recognized-question-${question.index}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-teal-800">
                    {msg("reviewQuestionNum", "Question {n}", { n: question.number })}
                  </p>
                  {makeStatus(question) && (
                    <p className="mt-1 text-xs font-bold text-amber-800" role="status">
                      {makeStatus(question)}
                    </p>
                  )}
                </div>
                {!isEditing && (
                  <button
                    type="button"
                    disabled={detecting}
                    onClick={() => beginEditQuestion(question)}
                    data-testid={`homework-edit-question-${question.index}`}
                    className={`shrink-0 rounded-pill border border-teal-300 bg-teal-50/60 px-3 py-1.5 text-xs font-extrabold text-teal-900 disabled:opacity-50 ${FOCUS_RING}`}
                  >
                    {msg("confirmationEdit", "Edit this question")}
                  </button>
                )}
              </div>
              {isEditing ? (
                <div className="mt-2 flex flex-col gap-2">
                  <label htmlFor={`hw-question-text-${question.index}`} className="text-xs font-extrabold text-teal-900">
                    {msg("confirmationQuestionText", "Question {number} text", { number: question.number })}
                  </label>
                  <textarea
                    id={`hw-question-text-${question.index}`}
                    ref={(node) => { questionRefs.current[question.index] = node; }}
                    rows={3}
                    value={draftPrompt}
                    onChange={(event) => setDraftPrompt(event.target.value)}
                    aria-label={msg("confirmationQuestionText", "Question {number} text", { number: question.number })}
                    className="w-full rounded-md border border-subtle bg-white px-3 py-2 text-sm font-semibold text-ink outline-none focus-visible:border-teal-600"
                  />
                  {draftChoices.map((choice, choiceIndex) => (
                    <label key={choiceIndex} className="flex flex-col gap-1 text-xs font-extrabold text-teal-900">
                      {msg("confirmationChoice", "Question {number} choice {choice}", { number: question.number, choice: optionName(choiceIndex) })}
                      <input
                        type="text"
                        value={choice}
                        onChange={(event) =>
                          setDraftChoices((current) => current.map((value, index) => index === choiceIndex ? event.target.value : value))
                        }
                        aria-label={msg("confirmationChoice", "Question {number} choice {choice}", { number: question.number, choice: optionName(choiceIndex) })}
                        className="rounded-md border border-subtle bg-white px-3 py-2 text-sm font-semibold text-ink outline-none focus-visible:border-teal-600"
                      />
                    </label>
                  ))}
                  <button
                    type="button"
                    onClick={() => setDraftChoices((current) => [...current, ""])}
                    className={`self-start rounded-pill border border-subtle bg-white px-3 py-1.5 text-xs font-extrabold text-ink ${FOCUS_RING}`}
                  >
                    {msg("addChoice", "Add a choice")}
                  </button>
                  <label htmlFor={`hw-question-picture-${question.index}`} className="text-xs font-extrabold text-teal-900">
                    {msg("confirmationPictureDescription", "Question {number} picture description", { number: question.number })}
                  </label>
                  <textarea
                    id={`hw-question-picture-${question.index}`}
                    rows={2}
                    value={draftVisualSupports.join("\n")}
                    onChange={(event) => setDraftVisualSupports(event.target.value.split("\n"))}
                    aria-label={msg("confirmationPictureDescription", "Question {number} picture description", { number: question.number })}
                    className="w-full rounded-md border border-subtle bg-white px-3 py-2 text-sm font-semibold text-ink outline-none focus-visible:border-teal-600"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={detecting}
                      onClick={() => void commitQuestionEdit(question)}
                      data-testid={`homework-save-question-${question.index}`}
                      className={`rounded-pill bg-teal-700 px-3.5 py-2 text-xs font-extrabold text-white disabled:opacity-50 ${FOCUS_RING}`}
                    >
                      {msg("confirmationSave", "Save changes")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingIndex(null)}
                      className={`rounded-pill border border-subtle bg-white px-3.5 py-2 text-xs font-extrabold text-ink ${FOCUS_RING}`}
                    >
                      {msg("reviewCancelEdit", "Cancel")}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2">
                  <p className="whitespace-pre-wrap break-words text-sm font-semibold text-ink">{question.promptText}</p>
                  {question.choices.length > 0 && (
                    <ul className="mt-1.5 flex flex-wrap gap-1.5">
                      {question.choices.map((choice, choiceIndex) => (
                        <li key={choiceIndex} className="rounded-pill border border-subtle bg-surface px-2.5 py-0.5 text-xs font-bold text-ink">
                          {choice}
                        </li>
                      ))}
                    </ul>
                  )}
                  {question.visualSupports.map((support, supportIndex) => (
                    <p key={supportIndex} className="mt-1 text-xs font-semibold text-muted">
                      {support}
                    </p>
                  ))}
                </div>
              )}
              {item?.status === "unconfirmed" && (
                <label className="mt-3 flex min-h-12 items-center gap-2 rounded-md border border-teal-200 bg-teal-50/40 px-3 text-sm font-bold text-ink">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={detecting || confirming}
                    onChange={(event) => onToggleConfirmationItem?.(item.itemNumber, event.target.checked)}
                    aria-label={msg("confirmationMatchesPage", "Question {number}: This matches my page", { number: question.number })}
                    data-testid={`homework-confirm-item-${item.itemNumber}`}
                    className="size-5 accent-teal-700"
                  />
                  {msg("confirmationCheckbox", "This matches my page")}
                </label>
              )}
              {item?.status === "unconfirmed" && (
                <button
                  type="button"
                  onClick={() => beginEditQuestion(question)}
                  className={`mt-2 min-h-11 rounded-pill px-3 text-xs font-extrabold text-teal-900 underline ${FOCUS_RING}`}
                  data-testid={`homework-type-instead-${question.index}`}
                >
                  {msg("confirmationTypeInstead", "Type it instead")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );

  const originalPanel = (
    <section className="rounded-lg border border-subtle bg-white p-3.5" data-testid="homework-original-page">
      <h3 className="text-xs font-extrabold uppercase tracking-[0.05em]" style={{ color: "var(--learner-warm-ink-soft)" }}>
        {msg("confirmationOriginalPage", "Your original page")}
      </h3>
      {artifactPreview?.status === "loading" && (
        <p role="status" className="mt-3 text-sm font-semibold text-muted">{msg("confirmationOriginalLoading", "Opening your page…")}</p>
      )}
      {artifactPreview?.status === "ready" && artifactPreview.mimeType?.startsWith("image/") && artifactPreview.imageSrc && (
        <img src={artifactPreview.imageSrc} alt={msg("originalPageAlt", "Original homework page")} className="mt-3 max-h-[32rem] w-full rounded-md border border-subtle object-contain" />
      )}
      {artifactPreview?.status === "ready" && artifactPreview.mimeType === "application/pdf" && (
        <div className="mt-3 flex flex-col gap-2">
          <p className="break-words text-sm font-semibold text-ink">
            {artifactPreview.fileName || msg("confirmationOriginalPageName", "Uploaded page")}
          </p>
          {artifactPreview.openHref && (
            <a
              href={artifactPreview.openHref}
              target="_blank"
              rel="noreferrer"
              className={`inline-flex min-h-11 items-center rounded-pill border border-teal-300 bg-teal-50 px-4 text-sm font-extrabold text-teal-900 ${FOCUS_RING}`}
            >
              {msg("openOriginalPdf", "Open original PDF")}
            </a>
          )}
        </div>
      )}
      {(!artifactPreview || artifactPreview.status === "unavailable") && (
        <p role={artifactPreview ? "status" : undefined} className="mt-3 text-sm font-semibold text-muted">
          {msg("originalPageUnavailable", "Your original page preview isn't available right now.")}
        </p>
      )}
    </section>
  );

  return (
    <div className="mt-5 border bg-white p-5" style={{ borderRadius: vars.radius, borderColor: "var(--learner-warm-card-border)" }}>
      <p className="text-xs font-extrabold uppercase tracking-[0.05em]" style={{ color: "var(--learner-warm-ink-soft)" }}>
        {msg("reviewEyebrow", "Check what I read")}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h2 className="font-heading font-semibold text-ink" style={{ fontSize: vars.h2 }}>
          {msg("reviewTitle", "{subject} homework", { subject: subjectLabel })}
        </h2>
      </div>
      <p className="mt-2 text-sm font-bold text-muted">
        {msg("reviewProblems", "Problems I found on your page: {count}", { count: assignment.problemCount })}
      </p>
      <div className="mt-4 grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        {originalPanel}
        {recognizedPanel}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onConfirm}
          disabled={startBlocked}
          aria-busy={confirming || undefined}
          data-testid="homework-review-start"
          className={`inline-flex items-center rounded-pill px-6 font-heading font-semibold text-white disabled:opacity-60 ${FOCUS_RING}`}
          style={{ ...PRIMARY_CTA_STYLE, minHeight: vars.ctaHeight, fontSize: vars.ctaFont }}
        >
          {confirming
            ? msg("confirmationSaving", "Saving your check…")
            : pendingItems.length === 0
              ? msg("confirmationContinue", "Continue")
              : allChecked
                ? msg("confirmationConfirmAll", "Confirm these questions")
                : msg("confirmationConfirmSelected", "Confirm checked questions")}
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
          className={`inline-flex min-h-11 items-center px-2 text-xs font-extrabold underline ${FOCUS_RING}`}
          style={{ color: "var(--brand-700)" }}
        >
          {msg("reviewWrongSubject", "This isn't the right subject")}
        </button>
      </div>
      {errorText && (
        <div role="status" aria-live="polite" className="mt-3 rounded-lg bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-800">
          <p>{errorText}</p>
          {onRetryConfirmation && (
            <button type="button" onClick={onRetryConfirmation} className={`mt-2 min-h-11 rounded-pill border border-amber-300 bg-white px-4 ${FOCUS_RING}`}>
              {msg("confirmationRetry", "Try again")}
            </button>
          )}
          {onBackToHomework && errorText === msg("confirmationCancelled", "This homework was cancelled.") && (
            <button type="button" onClick={onBackToHomework} className={`mt-2 min-h-11 rounded-pill border border-amber-300 bg-white px-4 ${FOCUS_RING}`}>
              {msg("confirmationBack", "Back to Homework")}
            </button>
          )}
        </div>
      )}
      {notRightOpen && (
        <div className="mt-3 flex flex-wrap gap-2.5">
          <button type="button" onClick={onRetake} className={`inline-flex min-h-12 items-center gap-1.5 rounded-pill border-2 border-teal-300 bg-teal-50/50 px-4 text-sm font-extrabold text-teal-900 ${FOCUS_RING}`}>
            <LearnerUiIcon name="camera" className="size-4" /> {msg("reviewRetake", "Retake the photo")}
          </button>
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
      {correctionUnavailable && (
        <p role="status" className="mt-3 rounded-lg bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-900">
          {msg("reviewCorrectionUnavailable", "Your page is still here. Try again or type it instead.")}
        </p>
      )}
    </div>
  );
}
