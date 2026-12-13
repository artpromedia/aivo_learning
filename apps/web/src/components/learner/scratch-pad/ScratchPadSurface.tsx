"use client";

/**
 * ScratchPadSurface — mounts the scratch pad inside the tutor stage.
 *
 * Lifecycle per lesson beat: open a durable scratch pad session (linked to
 * the lesson/beat/surface), autosave while the learner works, submit, then
 * hand the evidence to the beat runner so the tutor's next move can adapt.
 * Leaving and resuming reloads the same session (draft strokes intact).
 * If the session API is unavailable, the canvas still works locally and the
 * response degrades to a summary capture — the learner never loses the beat.
 *
 * Design: AIVO Design Program Spec 3 §2 — the truthful unavailable state.
 * Local mode is no longer silent: an honest compact inset says saving isn't
 * ready and the work stays on this device, announced once politely. The pad
 * itself keeps working, so the alternate ("keep drawing here") IS the current
 * behavior. No retry is offered: local-mode autosaves advance the canvas
 * cursor as saved, so a mid-work session swap would silently drop the
 * already-drawn strokes from the durable session — a "retry worked" that
 * quietly lost work would be a lie.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { UnavailableCard } from "@aivo/learner-ui";
import * as api from "@/lib/api";
import type { RenderableStageBeat, StageSurfaceResponse } from "@/lib/tutor-stage/beatAdapter";
import type {
  RecognitionConfidenceBand,
  ScratchPadAdaptation,
  ScratchPadCanvasSnapshot,
  ScratchPadLearnerProfile,
  ScratchPadTemplate,
  ScratchPadMode,
} from "@aivo/scratch-pad";
import { describeSnapshot, getModeDefinition, getTemplateDefinition, resolveAdaptation } from "@aivo/scratch-pad";
import { useLearnerAccessibilityProfile } from "@/hooks/useLearnerReadingPrefs";
import { ScratchPadCanvas } from "./ScratchPadCanvas";

export interface ScratchPadSurfaceProps {
  beat: RenderableStageBeat;
  learnerId: string;
  lessonSessionId?: string;
  tutorKey?: string;
  subjectId?: string;
  disabled?: boolean;
  dominantHand?: "left" | "right" | "unspecified";
  onCapture: (response: StageSurfaceResponse) => void;
}

interface OpenSession {
  sessionId: string;
  pageId: string;
  adaptation: Record<string, unknown>;
  mode: ScratchPadMode;
  template: ScratchPadTemplate;
}

interface ScratchPadSubmitAttempt {
  snapshot: ScratchPadCanvasSnapshot;
  stats: { strokeCount: number; objectCount: number; durationMs: number };
}

type RecognitionConfirmationKind = "needs_confirmation" | "unreadable";
type SubmissionPrompt =
  | (ScratchPadSubmitAttempt & {
      kind: "submit_failed";
    })
  | (ScratchPadSubmitAttempt & {
      kind: "not_checked" | "not_saved";
      capture: StageSurfaceResponse;
    })
  | {
      kind: RecognitionConfirmationKind;
      capture: StageSurfaceResponse;
      snapshot: ScratchPadCanvasSnapshot;
      description: string;
    };

const CONFIRMATION_KIND_BY_BAND: Record<
  Exclude<RecognitionConfidenceBand, "recognized">,
  RecognitionConfirmationKind
> = {
  uncertain: "needs_confirmation",
  not_recognized: "unreadable",
  human_review_recommended: "unreadable",
};

function confirmationKindForBand(band: string | undefined): RecognitionConfirmationKind | null {
  if (!band || band === "recognized") return null;
  return CONFIRMATION_KIND_BY_BAND[band as Exclude<RecognitionConfidenceBand, "recognized">] ?? "unreadable";
}

function modeFromBeat(beat: RenderableStageBeat): { mode: ScratchPadMode; template: ScratchPadTemplate } {
  const payload = (beat.surface.capture ?? {}) as Record<string, unknown>;
  const mode = typeof payload.scratchPadMode === "string" ? payload.scratchPadMode : "math_scratch";
  const template = typeof payload.scratchPadTemplate === "string" ? payload.scratchPadTemplate : undefined;
  const background = typeof payload.background === "string" ? payload.background : undefined;
  const fallbackTemplate =
    background === "grid" ? "math_grid" : background === "lined" ? "wide_lines" : background === "dot" ? "geometry_grid" : "blank";
  return {
    mode: mode as ScratchPadMode,
    template: (template ?? fallbackTemplate) as ScratchPadTemplate,
  };
}

export function ScratchPadSurface(props: ScratchPadSurfaceProps) {
  const t = useTranslations("learner.scratchPad");
  const tUnavailable = useTranslations("learner.lesson.unavailable");
  const td02 = useTranslations("redteamD02.scratchPad");
  const a11yProfile = useLearnerAccessibilityProfile(props.learnerId);
  const [session, setSession] = React.useState<OpenSession | null>(null);
  const [status, setStatus] = React.useState<"opening" | "ready" | "local" | "submitting" | "submitted">("opening");
  const [retrySnapshot, setRetrySnapshot] = React.useState<ScratchPadCanvasSnapshot | null>(null);
  const [submissionPrompt, setSubmissionPrompt] = React.useState<SubmissionPrompt | null>(null);
  const confirmationRef = React.useRef<HTMLDivElement>(null);
  const [localNoticeDismissed, setLocalNoticeDismissed] = React.useState(false);
  const openedFor = React.useRef<string | null>(null);
  /** Real cause of local mode — ops evidence only, never learner-visible. */
  const localCause = React.useRef<string>("scratch_pad_session_open_failed");

  const { mode, template } = modeFromBeat(props.beat);

  const learnerProfile = React.useMemo<ScratchPadLearnerProfile | undefined>(() => {
    if (!a11yProfile && !props.dominantHand) return undefined;
    return {
      ageTier: "G3_5",
      ...(props.dominantHand ? { dominantHand: props.dominantHand } : {}),
      ...(a11yProfile
        ? {
            reducedMotion: a11yProfile.reducedMotion,
            highContrast: a11yProfile.highContrast,
            largerTargets: a11yProfile.largeText,
            fewerTools: a11yProfile.shorterSteps,
            simplifiedPrompts: a11yProfile.shorterSteps,
            audioInstructions: a11yProfile.audioFirst || a11yProfile.readAloud,
            aacEnabled: a11yProfile.aacEnabled,
            switchAccess:
              a11yProfile.aacInputMethod === "switch_1" ||
              a11yProfile.aacInputMethod === "switch_2",
            extendedTime: a11yProfile.extraWaitTime,
            ...(a11yProfile.breakReminders ? { breakRemindersMinutes: 10 } : {}),
          }
        : {}),
    };
  }, [a11yProfile, props.dominantHand]);

  const resolvedAdaptation = React.useMemo<Partial<ScratchPadAdaptation>>(() => {
    const serverAdaptation = (session?.adaptation ?? {}) as Partial<ScratchPadAdaptation>;
    if (!learnerProfile) return serverAdaptation;
    const modeDef = getModeDefinition(mode);
    const templateDef = getTemplateDefinition(session?.template ?? template);
    const localAdaptation = resolveAdaptation(learnerProfile, modeDef, templateDef);
    return {
      ...localAdaptation,
      ...serverAdaptation,
      highContrast: serverAdaptation.highContrast ?? localAdaptation.highContrast,
      reducedMotion: serverAdaptation.reducedMotion ?? localAdaptation.reducedMotion,
      leftHandedLayout: serverAdaptation.leftHandedLayout ?? localAdaptation.leftHandedLayout,
      touchTargetPx: serverAdaptation.touchTargetPx ?? localAdaptation.touchTargetPx,
      palmRejection: true,
    };
  }, [learnerProfile, mode, session?.adaptation, session?.template, template]);

  const createSession = React.useCallback(async () => {
    const result = await api.createScratchPadSession(props.learnerId, {
      mode,
      template,
      prompt: props.beat.surface.prompt,
      lessonId: props.lessonSessionId ?? "",
      lessonSessionId: props.lessonSessionId ?? "",
      beatId: props.beat.id,
      surfaceId: props.beat.surface.id,
      tutorKey: props.tutorKey,
      subjectId: props.subjectId,
      ...(learnerProfile ? { profile: learnerProfile } : {}),
    });
    if (result.status === "success" && result.data) {
      return {
        session: {
          sessionId: result.data.session.id,
          pageId: result.data.pageId,
          adaptation: result.data.adaptation ?? {},
          mode,
          template: (result.data.session.template as ScratchPadTemplate) ?? template,
        } satisfies OpenSession,
      };
    }
    return {
      errorCode: result.error?.code ?? "scratch_pad_session_open_failed",
    };
  }, [
    learnerProfile,
    mode,
    props.beat.id,
    props.beat.surface.id,
    props.beat.surface.prompt,
    props.learnerId,
    props.lessonSessionId,
    props.subjectId,
    props.tutorKey,
    template,
  ]);

  React.useEffect(() => {
    if (submissionPrompt) confirmationRef.current?.focus();
  }, [submissionPrompt]);

  React.useEffect(() => {
    if (openedFor.current === props.beat.id) return;
    openedFor.current = props.beat.id;
    let cancelled = false;
    (async () => {
      const result = await createSession();
      if (cancelled) return;
      if ("session" in result && result.session) {
        setSession(result.session);
        setStatus("ready");
      } else {
        // Local-only degradation: canvas still works; capture summarizes.
        localCause.current = result.errorCode;
        setStatus("local");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [props.beat.id, createSession]);

  const returnToCanvas = React.useCallback(
    async (snapshot: ScratchPadCanvasSnapshot) => {
      setSubmissionPrompt(null);
      setRetrySnapshot(snapshot);
      setSession(null);
      setStatus("opening");
      try {
        const result = await createSession();
        if ("session" in result && result.session) {
          setSession(result.session);
          setStatus("ready");
        } else {
          localCause.current = "scratch_pad_retry_session_open_failed";
          setStatus("local");
        }
      } catch {
        localCause.current = "scratch_pad_retry_session_open_failed";
        setStatus("local");
      }
    },
    [createSession],
  );

  const handleAutosave = React.useCallback(
    async (payload: unknown): Promise<boolean> => {
      if (!session) return true; // local mode: nothing to persist remotely
      const result = await api.autosaveScratchPad(session.sessionId, payload as Record<string, unknown>);
      return result.status === "success";
    },
    [session],
  );

  const handleSubmit = React.useCallback(
    async (
      snapshot: ScratchPadCanvasSnapshot,
      stats: { strokeCount: number; objectCount: number; durationMs: number },
    ) => {
      const attempt = { snapshot, stats };
      const makeCapture = (description: string, recognitionBand?: string): StageSurfaceResponse => ({
        kind: "scratch_pad",
        ...(session ? { sessionId: session.sessionId } : {}),
        strokeCount: stats.strokeCount,
        objectCount: stats.objectCount,
        durationMs: stats.durationMs,
        description,
        ...(recognitionBand ? { recognitionBand } : {}),
        inkStrokes: snapshot.strokes,
      });

      setSubmissionPrompt(null);
      if (!session) {
        setSubmissionPrompt({
          kind: "not_saved",
          ...attempt,
          capture: makeCapture(describeSnapshot(snapshot)),
        });
        return;
      }

      setStatus("submitting");
      try {
        const result = await api.submitScratchPad(session.sessionId);
        if (result.status !== "success" || !result.data || !result.data.submitted) {
          setStatus("ready");
          setSubmissionPrompt({ kind: "submit_failed", ...attempt });
          return;
        }

        const recognitionBand = result.data.recognition?.confidenceBand;
        const description = result.data.description ?? describeSnapshot(snapshot);
        const capture = makeCapture(description, recognitionBand);
        setStatus("submitted");

        if (!recognitionBand) {
          setSubmissionPrompt({ kind: "not_checked", ...attempt, capture });
          return;
        }

        const confirmationKind = confirmationKindForBand(recognitionBand);
        if (confirmationKind) {
          setSubmissionPrompt({
            kind: confirmationKind,
            capture,
            snapshot,
            description,
          });
          return;
        }
        props.onCapture(capture);
      } catch {
        setStatus("ready");
        setSubmissionPrompt({ kind: "submit_failed", ...attempt });
      }
    },
    [session, props],
  );

  return (
    <div
      className="rounded-lg border border-subtle bg-white px-5 py-5 shadow-[0_10px_28px_rgba(60,40,110,0.07)]"
      aria-label={props.beat.surface.accessibility.altText}
    >
      <div className="mb-4">
        <div className="font-heading text-lg font-semibold leading-snug text-ink">
          {props.beat.surface.prompt}
        </div>
        {props.beat.surface.instructions && (
          <div className="mt-1.5 text-sm font-semibold leading-relaxed text-muted">
            {props.beat.surface.instructions}
          </div>
        )}
      </div>
      {status === "local" && !localNoticeDismissed && (
        /* Truthful unavailable inset (Spec 3 §2): names the thing (saving),
           externalizes the wait, and the primary CTA is the alternate the
           learner already has — keep drawing here. The pad works, so this is
           an inset above it, not a takeover. */
        <UnavailableCard
          compact
          className="mb-4"
          icon={<LearnerUiIcon name="save" />}
          toolName={tUnavailable("padTitle")}
          body={tUnavailable("padBody")}
          alternateLabel={tUnavailable("padAlternate")}
          onAlternate={() => setLocalNoticeDismissed(true)}
          announce={`${tUnavailable("padTitle")} ${tUnavailable("padBody")}`}
          cause={localCause.current}
          onEvidence={(evidence) => {
            // Ops sees the truth; the learner never sees the code.
            if (evidence.phase === "shown") {
              console.warn(`[scratch-pad] local-only mode: ${evidence.cause}`);
            }
          }}
        />
      )}
      {submissionPrompt?.kind === "submit_failed" ? (
        <div
          ref={confirmationRef}
          tabIndex={-1}
          role="alert"
          data-testid="d02-scratch-submit-failed"
          className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <p className="text-sm font-semibold leading-relaxed text-amber-950">{td02("submitFailed")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-full bg-amber-800 px-4 py-2 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              onClick={() => void handleSubmit(submissionPrompt.snapshot, submissionPrompt.stats)}
            >
              {td02("tryAgain")}
            </button>
            <button
              type="button"
              className="rounded-full border border-amber-700 px-4 py-2 text-sm font-bold text-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              onClick={() => setSubmissionPrompt(null)}
            >
              {td02("keepWorking")}
            </button>
          </div>
        </div>
      ) : null}
      {submissionPrompt?.kind === "not_checked" ? (
        <div
          ref={confirmationRef}
          tabIndex={-1}
          role="group"
          data-testid="d02-scratch-not-checked"
          className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <p className="text-sm font-semibold leading-relaxed text-amber-950">{td02("notChecked")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-full bg-amber-800 px-4 py-2 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              onClick={() => {
                const { capture } = submissionPrompt;
                setSubmissionPrompt(null);
                props.onCapture(capture);
              }}
            >
              {td02("sendToTutor")}
            </button>
            <button
              type="button"
              className="rounded-full border border-amber-700 px-4 py-2 text-sm font-bold text-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              onClick={() => void returnToCanvas(submissionPrompt.snapshot)}
            >
              {td02("keepWorking")}
            </button>
          </div>
        </div>
      ) : null}
      {submissionPrompt?.kind === "not_saved" ? (
        <div
          ref={confirmationRef}
          tabIndex={-1}
          role="group"
          data-testid="d02-scratch-not-saved"
          className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <p className="text-sm font-semibold leading-relaxed text-amber-950">{td02("notSaved")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-full bg-amber-800 px-4 py-2 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              onClick={() => {
                const { capture } = submissionPrompt;
                setSubmissionPrompt(null);
                setStatus("submitted");
                props.onCapture(capture);
              }}
            >
              {td02("sendToTutor")}
            </button>
            <button
              type="button"
              className="rounded-full border border-amber-700 px-4 py-2 text-sm font-bold text-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              onClick={() => setSubmissionPrompt(null)}
            >
              {td02("keepWorking")}
            </button>
          </div>
        </div>
      ) : null}
      {submissionPrompt && (submissionPrompt.kind === "needs_confirmation" || submissionPrompt.kind === "unreadable") ? (
        <div
          ref={confirmationRef}
          tabIndex={-1}
          role="group"
          data-testid="d02-recognition-confirm"
          className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <p className="text-sm font-semibold leading-relaxed text-amber-950">
            {submissionPrompt.kind === "needs_confirmation"
              ? td02("notSure", { description: submissionPrompt.description })
              : td02("unreadable")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {submissionPrompt.kind === "needs_confirmation" ? (
              <>
                <button
                  type="button"
                  className="rounded-full bg-amber-800 px-4 py-2 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                  onClick={() => {
                    const { capture } = submissionPrompt;
                    setSubmissionPrompt(null);
                    props.onCapture(capture);
                  }}
                >
                  {td02("yes")}
                </button>
                <button
                  type="button"
                  className="rounded-full border border-amber-700 px-4 py-2 text-sm font-bold text-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                  onClick={() => void returnToCanvas(submissionPrompt.snapshot)}
                >
                  {td02("fix")}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="rounded-full bg-amber-800 px-4 py-2 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                  onClick={() => void returnToCanvas(submissionPrompt.snapshot)}
                >
                  {td02("tryAgain")}
                </button>
                <button
                  type="button"
                  className="rounded-full border border-amber-700 px-4 py-2 text-sm font-bold text-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                  onClick={() => {
                    const { capture } = submissionPrompt;
                    setSubmissionPrompt(null);
                    props.onCapture(capture);
                  }}
                >
                  {td02("sendAsIs")}
                </button>
              </>
            )}
          </div>
        </div>
      ) : null}
      {status === "opening" ? (
        <p className="py-8 text-center text-sm font-semibold text-muted" aria-live="polite">
          {t("opening")}
        </p>
      ) : (
        <ScratchPadCanvas
          key={session?.sessionId ?? `local-${props.beat.id}`}
          sessionId={session?.sessionId ?? `local-${props.beat.id}`}
          pageId={session?.pageId ?? "local-page"}
          template={session?.template ?? template}
          adaptation={resolvedAdaptation}
          disabled={props.disabled || status === "submitting" || status === "submitted"}
          initialSnapshot={retrySnapshot ?? undefined}
          onAutosave={handleAutosave}
          onSubmit={(snapshot, stats) => void handleSubmit(snapshot, stats)}
        />
      )}
    </div>
  );
}
