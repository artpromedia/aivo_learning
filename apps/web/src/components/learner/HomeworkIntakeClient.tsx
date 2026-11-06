"use client";

/**
 * Homework capture + review journey (Aivo redesign W3 phases 1–3), rebuilt
 * over the REAL pipelines:
 *
 * · Photo / gallery / PDF → tutor-svc OCR/adapt (api.uploadHomework) → the
 *   reading check (§5.7, over what the wire really returns) → the assignment
 *   workspace at /learner/homework/[assignmentId].
 * · Typed / voice / subject chip → the REAL local intake
 *   (lessonShellHomeworkIntake) → the subject tutor's shell in homework mode.
 *   Voice also requires the server's intake capture policy after the
 *   organization flag and speech-capture consent; a refused microphone is
 *   surfaced from the browser's own error, never invented.
 * · Support-profile deltas (§10: short title, hidden subtitles, Non-Verbal's
 *   3-option trim) come from the SHARED contract resolver
 *   (homeworkCapturePresentation), never per-screen hand-coding.
 *
 * Intentional differences from the W3 prototype, recorded for the report:
 * · "Take a photo" opens the OS camera via <input capture="environment">:
 *   middleware.ts sends `Permissions-Policy: camera=()`, so an in-app
 *   getUserMedia viewfinder (§5.2 camera / glare, 16a permission-denied)
 *   cannot exist on web. Canceling the OS picker is not an error, so no
 *   denied screen ships; §5.8's "clearer photo" advice is the real glare
 *   equivalent.
 * · Multi-page review (§5.6) does not ship: tutor-svc's upload is one file
 *   per assignment and no append/pages endpoint exists.
 * · The reading check shows the real detected subject + problem count from
 *   the upload response, not per-problem rows: the response carries counts
 *   only, and the single client read that returns problem texts
 *   (startHomeworkSession) is a metered write that creates a session. No
 *   OCR-edit affordance ships because no edit endpoint exists.
 * · Offline capture (15b) holds the picked File in memory and genuinely
 *   auto-resends on the `online` event, the copy promises exactly that and
 *   no more (no fake queued-upload persistence).
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, RotateCcw } from "lucide-react";
import { StateBanner, UnavailableCard } from "@aivo/learner-ui";
import { getTutorShell } from "@aivo/lesson-shell/client";
import { confirmHomeworkIntake, lessonShellHomeworkIntake, rejectHomeworkIntake, type HomeworkIntakeResult } from "@/lib/api/lesson-shell";
import { correctHomeworkAssignment, type HomeworkCorrection } from "@/lib/api/homework-correction";
import { AssignedToYou } from "@/components/learner/assignments/AssignedToYou";
import type { HomeworkAssignment } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { useSpeechRecognition } from "@/lib/useSpeech";
import { Loading } from "@/components/states/Loading";
import { homeworkCapturePresentation } from "@/components/home/contract";
import { useLearnerPresentation } from "@/hooks/useLearnerPresentation";
import { LearnerUiIcon, type LearnerUiIconName } from "@/components/learner/LearnerUiIcon";
import { supportProfileForMode } from "./homework/supportProfile";
import { FOCUS_RING, PRIMARY_CTA_STYLE } from "./lesson-shell/identity";
import {
  HomeworkPhaseBar,
  OfflineHeldCard,
  ProcessingCard,
  RecognitionErrorCard,
  ReviewCheck,
  SUBJECT_CHIPS,
  SubLockCard,
  useHomeworkCopy,
} from "./homework-capture/screens";

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

function readAsBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error("read error"));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      resolve({ base64: comma === -1 ? result : result.slice(comma + 1), mimeType: file.type || "image/jpeg" });
    };
    reader.readAsDataURL(file);
  });
}

/** Real connectivity signal, same events LearnerHomeV2's offline banner uses. */
function useOnline(): boolean {
  const [online, setOnline] = React.useState(true);
  React.useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

type Screen =
  | { kind: "capture" }
  | { kind: "processing"; fileName: string }
  | { kind: "review"; assignment: HomeworkAssignment & { version?: number; tutorSlug?: string; intakeId?: string; correction?: HomeworkCorrection } }
  | { kind: "ocrError" }
  | { kind: "unavailable"; cause: string }
  | { kind: "subLock"; detectedSubject: string | null }
  | { kind: "offlineHeld" };

/** Wire error codes that mean "tutor-svc is absent", rendered truthfully. */
const SERVICE_ABSENT = new Set(["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "TUTOR_SERVICE_UNCONFIGURED"]);

export function HomeworkIntakeClient({
  learnerId,
  speechCaptureEnabled,
}: {
  learnerId: string;
  speechCaptureEnabled: boolean;
}) {
  const { t, msg } = useHomeworkCopy();
  const router = useRouter();
  const online = useOnline();

  // Support-profile composition from the SHARED contract (W3 §10), keyed to
  // the D0 presentation resolution: a profile read that has not landed, or
  // that failed, resolves to cached_safe or safe_unknown and composes MORE
  // support, never the least-supported capture screen.
  const { resolution } = useLearnerPresentation(learnerId);
  const pres = homeworkCapturePresentation(supportProfileForMode(resolution.mode));

  const [screen, setScreen] = React.useState<Screen>({ kind: "capture" });
  const [inlineError, setInlineError] = React.useState<string | null>(null);
  const [text, setText] = React.useState("");
  const [detecting, setDetecting] = React.useState(false);
  const [detected, setDetected] = React.useState<HomeworkIntakeResult | null>(null);
  const [correcting, setCorrecting] = React.useState(false);
  const [confirmingUpload, setConfirmingUpload] = React.useState(false);
  const [correctionUnavailable, setCorrectionUnavailable] = React.useState(false);
  const [supportedSubjects, setSupportedSubjects] = React.useState<string[] | null>(null);

  const cameraRef = React.useRef<HTMLInputElement>(null);
  const galleryRef = React.useRef<HTMLInputElement>(null);
  const pdfRef = React.useRef<HTMLInputElement>(null);
  const textRef = React.useRef<HTMLTextAreaElement>(null);
  // HW-01: a multi-line task keeps its line breaks, so the field grows with it.
  React.useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);
  /** The last picked File, retained in memory for retry / offline auto-send. */
  const heldFileRef = React.useRef<File | null>(null);
  const busyRef = React.useRef(false);
  const correctionBusyRef = React.useRef(false);
  const confirmUploadBusyRef = React.useRef(false);
  const correctionKeyRef = React.useRef<{ assignmentId: string; subject: string; version: number; key: string } | null>(null);

  /* ---------------- photo / gallery / PDF → tutor-svc OCR ---------------- */

  /** One real upload attempt → the screen it truthfully lands on. */
  const upload = React.useCallback(
    async (file: File): Promise<Screen> => {
      try {
        const { base64, mimeType } = await readAsBase64(file);
        const res = await api.uploadHomework(learnerId, { imageBase64: base64, mimeType });
        if (res.status === "success") {
          const assignment = res.data;
          if (!assignment?.id || assignment.status === "FAILED" || (assignment.problemCount ?? 0) === 0) {
            return { kind: "ocrError" };
          }
          heldFileRef.current = null;
          return { kind: "review", assignment };
        }
        const code = res.error?.code ?? "";
        const details = (res.error?.details ?? {}) as { locked?: boolean; detectedSubject?: string };
        if (code === "SUBSCRIPTION_REQUIRED" || details.locked === true) {
          return { kind: "subLock", detectedSubject: details.detectedSubject ?? null };
        }
        if (SERVICE_ABSENT.has(code)) {
          return { kind: "unavailable", cause: `${code}: ${res.error?.message ?? ""}` };
        }
        // tutor-svc's own 502 is "OCR processing failed", a reading failure.
        if (code === "SVC_502") return { kind: "ocrError" };
        return { kind: "capture" };
      } catch {
        if (typeof navigator !== "undefined" && !navigator.onLine) return { kind: "offlineHeld" };
        return { kind: "capture" };
      }
    },
    [learnerId],
  );

  const sendFile = React.useCallback(
    async (file: File) => {
      if (busyRef.current) return;
      if (file.size > MAX_UPLOAD_BYTES) {
        setInlineError(msg("uploadTooBig", "That file is too big — try a photo of one page at a time."));
        return;
      }
      heldFileRef.current = file;
      setInlineError(null);
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        // 15b: the File is genuinely retained and auto-resent on `online`.
        setScreen({ kind: "offlineHeld" });
        return;
      }
      busyRef.current = true;
      setScreen({ kind: "processing", fileName: file.name });
      const next = await upload(file);
      busyRef.current = false;
      if (next.kind === "capture") {
        setInlineError(msg("uploadError", "That upload didn't go through. Try again, or tell me about it below."));
      }
      setScreen(next);
    },
    [msg, upload],
  );

  // Offline auto-send: while the held screen is up, the browser's own
  // `online` event resends the retained File, this is the promise the copy
  // makes, implemented for real.
  const sendFileRef = React.useRef(sendFile);
  sendFileRef.current = sendFile;
  React.useEffect(() => {
    if (screen.kind !== "offlineHeld") return;
    const onOnline = () => {
      const file = heldFileRef.current;
      if (file) void sendFileRef.current(file);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [screen.kind]);

  const onPickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void sendFile(file);
  };

  /* ---------------- typed / voice / chip → local intake ---------------- */

  const speech = useSpeechRecognition((heard) =>
    setText((prev) => (prev ? `${prev} ${heard}` : heard)),
    {
      captureEnabled: speechCaptureEnabled,
      captureContext: { kind: "homework_intake" },
    },
  );

  const detect = async (subject?: string) => {
    if (detecting) return;
    setDetecting(true);
    setInlineError(null);
    const result = await lessonShellHomeworkIntake({
      learnerId,
      ...(subject ? { subject } : {}),
      ...(text.trim() ? { text: text.trim() } : {}),
    });
    setDetecting(false);
    if (result.status === "success" && result.data) {
      setDetected(result.data);
      setScreen({ kind: "capture" });
    } else {
      setInlineError(result.error?.message ?? msg("uploadError", "That upload didn't go through. Try again, or tell me about it below."));
    }
  };

  const correctSubject = async (subject: string) => {
    if (screen.kind !== "review" || correctionBusyRef.current) return;
    const assignment = screen.assignment;
    const version = typeof assignment.version === "number" ? assignment.version : 0;
    correctionBusyRef.current = true;
    setCorrecting(true);
    setInlineError(null);
    setCorrectionUnavailable(false);
    setSupportedSubjects(null);
    let request = correctionKeyRef.current;
    if (
      !request ||
      request.assignmentId !== assignment.id ||
      request.subject !== subject ||
      request.version !== version
    ) {
      request = {
        assignmentId: assignment.id,
        subject,
        version,
        key: typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `homework-correction-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      };
      correctionKeyRef.current = request;
    }
    try {
      const result = await correctHomeworkAssignment(
        assignment.id,
        { learnerId, expectedVersion: version, subject },
        request.key,
      );
      if (result.status === "success") {
        const corrected = result.data;
        if (!corrected || corrected.assignmentId !== assignment.id) {
          setInlineError(msg("reviewCorrectionFailure", "Couldn't change the subject of this page. Your uploaded work is still here."));
          return;
        }
        correctionKeyRef.current = null;
        setScreen((current) => current.kind === "review" && current.assignment.id === assignment.id
          ? {
              kind: "review",
              assignment: {
                ...current.assignment,
                subject: corrected.subject,
                detectedSubject: corrected.subject,
                version: corrected.version,
                tutorSlug: corrected.tutorSlug,
                intakeId: corrected.intakeId,
                correction: corrected,
              },
            }
          : current);
        return;
      }
      const details = (result.error?.details ?? {}) as {
        currentVersion?: number;
        supportedSubjects?: string[];
      };
      if (result.error?.code === "unavailable") {
        setCorrectionUnavailable(true);
      } else if (result.error?.code === "stale_version") {
        correctionKeyRef.current = null;
        let refreshed: Awaited<ReturnType<typeof api.listHomework>> | null = null;
        try {
          refreshed = await api.listHomework(learnerId);
        } catch {
          refreshed = null;
        }
        const latest = refreshed?.status === "success" && refreshed.data
          ? refreshed.data.find((item) => item.id === assignment.id)
          : undefined;
        if (!latest) {
          setInlineError(msg("reviewCorrectionFailure", "Couldn't change the subject of this page. Your uploaded work is still here."));
          return;
        }
        setScreen((current) => current.kind === "review" && current.assignment.id === assignment.id
          ? {
              kind: "review",
              assignment: {
                ...current.assignment,
                ...latest,
                version: details.currentVersion ?? (latest as HomeworkAssignment & { version?: number }).version ?? version,
              },
            }
          : current);
        setInlineError(msg("reviewCorrectionStale", "This page changed while you were choosing. We refreshed it; choose a subject again."));
      } else if (result.error?.code === "subject_not_supported_for_upload") {
        setSupportedSubjects(Array.isArray(details.supportedSubjects)
          ? details.supportedSubjects.filter((value): value is string => typeof value === "string")
          : []);
        setInlineError(msg("reviewSubjectUnsupported", "That subject can't be used for this uploaded page. Choose one of the supported subjects below."));
      } else {
        setInlineError(msg("reviewCorrectionFailure", "Couldn't change the subject of this page. Your uploaded work is still here."));
      }
    } catch {
      setCorrectionUnavailable(true);
    } finally {
      correctionBusyRef.current = false;
      setCorrecting(false);
    }
  };

  const confirmUploadReview = async () => {
    if (screen.kind !== "review" || confirmUploadBusyRef.current) return;
    confirmUploadBusyRef.current = true;
    setConfirmingUpload(true);
    let navigated = false;
    try {
      const correction = screen.assignment.correction;
      if (!correction) {
        router.push(`/learner/homework/${encodeURIComponent(screen.assignment.id)}`);
        navigated = true;
        return;
      }
      const confirmed = await confirmHomeworkIntake(correction.intakeId);
      if (confirmed.status !== "success" || confirmed.data?.status !== "confirmed") {
        setInlineError(confirmed.error?.message ?? msg("confirmError", "Couldn't confirm that subject. Try again."));
        return;
      }
      const query = new URLSearchParams({
        mode: "homework",
        assignmentId: correction.assignmentId,
        assignmentVersion: String(correction.version),
        intakeId: correction.intakeId,
      });
      router.push(`/learner/stage/${encodeURIComponent(correction.tutorSlug)}?${query.toString()}`);
      navigated = true;
    } catch {
      setInlineError(msg("confirmError", "Couldn't confirm that subject. Try again."));
    } finally {
      if (!navigated) {
        confirmUploadBusyRef.current = false;
        setConfirmingUpload(false);
      }
    }
  };

  // ObjectiveConfirmCard action: the guess is wrong — reject the intake so
  // nothing binds, then let the learner pick again.
  const notThis = async () => {
    if (detected?.intakeId) await rejectHomeworkIntake(detected.intakeId).catch(() => {});
    setDetected(null);
  };

  // HW-01 correction: the persisted question is wrong — reject the pending
  // intake (nothing binds) and put the learner back in their own words.
  const fixQuestion = async () => {
    const pending = detected;
    if (pending?.intakeId) await rejectHomeworkIntake(pending.intakeId).catch(() => {});
    if (pending?.taskText && !text.trim()) setText(pending.taskText);
    setDetected(null);
    textRef.current?.focus();
  };

  const startShell = async () => {
    if (!detected) return;
    // D05: the detected objective binds ONLY after the learner confirms —
    // "Looks right" confirms the persisted intake; the stage opens with
    // entrySource=homework_upload + intakeId so the server binds it.
    if (detected.intakeId) {
      const confirmed = await confirmHomeworkIntake(detected.intakeId);
      if (confirmed.status !== "success" || confirmed.data?.status !== "confirmed") {
        setInlineError(confirmed.error?.message ?? msg("confirmError", "Couldn't confirm that subject. Try again."));
        return;
      }
      router.push(`/learner/stage/${encodeURIComponent(detected.tutorSlug)}?mode=homework&intakeId=${encodeURIComponent(detected.intakeId)}`);
      return;
    }
    router.push(`/learner/stage/${encodeURIComponent(detected.tutorSlug)}?mode=homework`);
  };

  const goCapture = React.useCallback(() => {
    setDetected(null);
    setInlineError(null);
    setScreen({ kind: "capture" });
  }, []);

  const goTyped = React.useCallback(() => {
    setText("");
    goCapture();
    // After the capture screen mounts, put the caret in the typed intake.
    requestAnimationFrame(() => textRef.current?.focus());
  }, [goCapture]);

  const openCamera = React.useCallback(() => {
    setInlineError(null);
    cameraRef.current?.click();
  }, []);

  /* ---------------- capture options (order is the contract's) ---------------- */

  type CaptureOption = {
    id: string;
    icon: LearnerUiIconName;
    label: string;
    sub: string;
    onPress: () => void;
    pressed?: boolean;
  };
  const allOptions: CaptureOption[] = [
    { id: "photo", icon: "camera" as const, label: msg("optPhoto", "Take a photo"), sub: msg("optPhotoSub", "worksheet or textbook"), onPress: () => cameraRef.current?.click() },
    { id: "gallery", icon: "image" as const, label: msg("optGallery", "From my gallery"), sub: msg("optGallerySub", "photos already taken"), onPress: () => galleryRef.current?.click() },
    { id: "pdf", icon: "file" as const, label: msg("optPdf", "Upload a PDF"), sub: msg("optPdfSub", "from files or drive"), onPress: () => pdfRef.current?.click() },
    ...(pres.showTypedPath
      ? [{ id: "type", icon: "keyboard" as const, label: msg("optType", "Type it in"), sub: msg("optTypeSub", "one question at a time"), onPress: () => textRef.current?.focus() }]
      : []),
    // Voice renders only when recognition exists and the intake capture policy
    // allows it under the organization flag and speech-capture consent.
    ...(pres.showTypedPath && speech.supported && speech.eligible
      ? [{
          id: "voice",
          icon: "microphone" as const,
          label: speech.listening ? msg("voiceStop", "Stop listening") : msg("optVoice", "Tell me about it"),
          sub: msg("optVoiceSub", "you talk, I write"),
          onPress: () => (speech.listening ? speech.stop() : void speech.start()),
          pressed: speech.listening,
        }]
      : []),
  ];
  const options = allOptions.slice(0, pres.maxOptions);

  const phase = screen.kind === "review" || screen.kind === "ocrError" ? "review" : "capture";

  return (
    <div className="mx-auto max-w-[960px] px-4 pb-16 pt-6 sm:px-6">
      {/* Hidden inputs stay mounted so retake works from every screen. The
          camera input opens the OS camera — the app's own viewfinder is
          blocked by the Permissions-Policy header (see file comment). */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPickFile} data-testid="hw-camera-input" />
      <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={onPickFile} data-testid="hw-gallery-input" />
      <input ref={pdfRef} type="file" accept="application/pdf" className="hidden" onChange={onPickFile} data-testid="hw-pdf-input" />

      <div className="rounded-lg border border-subtle bg-white p-5 sm:p-7">
        <header className="flex items-center gap-4 border-b border-subtle pb-5">
          <span aria-hidden className="grid size-[52px] place-items-center rounded-lg bg-[#F0FDFA]">
            <LearnerUiIcon name="backpack" className="size-7" />
          </span>
          <div>
            <h1 className="font-heading text-2xl font-semibold text-ink">{t("title")}</h1>
            <p className="text-sm font-semibold text-[#0F766E]">{t("promise")}</p>
          </div>
        </header>

        {/* §4.2 journey strip, hidden on the sub-lock screen, per spec. */}
        {screen.kind !== "subLock" && <HomeworkPhaseBar phase={phase} />}

        {!online && screen.kind === "capture" && (
          <StateBanner variant="offline" icon={<LearnerUiIcon name="wifiOff" />} className="mt-4">
            {msg("offlineBanner", "You're offline. You can still add a page — I'll hold it and send it the moment you're back online. Starting needs the internet.")}
          </StateBanner>
        )}

        {screen.kind === "processing" && <ProcessingCard fileName={screen.fileName} vars={pres.vars} />}

        {screen.kind === "offlineHeld" && (
          <OfflineHeldCard
            vars={pres.vars}
            onCancel={() => {
              heldFileRef.current = null;
              goCapture();
            }}
          />
        )}

        {screen.kind === "review" && (
          <ReviewCheck
            assignment={screen.assignment}
            showTypedPath={pres.showTypedPath}
            detecting={detecting || correcting}
            errorText={inlineError}
            correctionUnavailable={correctionUnavailable}
            confirming={confirmingUpload}
            supportedSubjects={supportedSubjects}
            vars={pres.vars}
            onConfirm={() => void confirmUploadReview()}
            onRetake={openCamera}
            onTypeInstead={goTyped}
            onPickSubject={(subject) => void correctSubject(subject)}
          />
        )}

        {screen.kind === "ocrError" && (
          <RecognitionErrorCard
            showTypedPath={pres.showTypedPath}
            vars={pres.vars}
            onRetake={openCamera}
            onAlternate={goTyped}
          />
        )}

        {screen.kind === "unavailable" && (
          <UnavailableCard
            className="mt-5"
          icon={<LearnerUiIcon name="camera" />}
            toolName={msg("unavailableTitle", "I can't read homework photos right now")}
            body={msg("unavailableBody", "While it gets sorted out, you can tell me about your homework instead.")}
            alternateLabel={pres.showTypedPath ? msg("unavailableAlt", "Type it in instead") : msg("unavailableAltPick", "Pick the subject instead")}
            onAlternate={goTyped}
            {...(heldFileRef.current
              ? {
                  retryLabel: msg("unavailableRetry", "Try my photo again"),
                  onRetry: async () => {
                    // Honest re-probe: the retry IS the real upload again.
                    const file = heldFileRef.current;
                    if (!file) return { available: false };
                    const next = await upload(file);
                    if (next.kind === "unavailable") return { available: false };
                    if (next.kind === "capture") {
                      setInlineError(msg("uploadError", "That upload didn't go through. Try again, or tell me about it below."));
                    }
                    setScreen(next);
                    return { available: true };
                  },
                }
              : {})}
            announce={`${msg("unavailableTitle", "I can't read homework photos right now")} ${msg("unavailableBody", "While it gets sorted out, you can tell me about your homework instead.")}`}
            cause={screen.cause}
          />
        )}

        {screen.kind === "subLock" && (
          <SubLockCard
            learnerId={learnerId}
            detectedSubject={screen.detectedSubject}
            vars={pres.vars}
            onPickAnother={goCapture}
          />
        )}

        {screen.kind === "capture" && (
          <>
            {/* §5.16 resume, REAL in-flight assignments continue first. The
                list read degrades to [] when tutor-svc is absent, so this
                section simply isn't there rather than promising work that
                can't be reopened. */}
            <ContinueAssignments learnerId={learnerId} vars={pres.vars} />

            {/* D05: teacher assignments live alongside the resume list. */}
            <AssignedToYou learnerId={learnerId} />

            {/* §5.1 capture choice, composition from the shared contract. */}
            <h2 className="mt-5 font-heading font-semibold text-ink" style={{ fontSize: pres.vars.h2 }}>
              {pres.shortTitle
                ? msg("captureTitleShort", "Add your homework")
                : msg("captureTitle", "How do you want to show me your homework?")}
            </h2>
            <div
              className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3"
              role="group"
              aria-label={msg("optionsAria", "Ways to add your homework")}
            >
              {options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  disabled={detecting}
                  onClick={option.onPress}
                  {...(option.pressed !== undefined ? { "aria-pressed": option.pressed } : {})}
                  className={`flex min-h-[104px] flex-col items-center justify-center gap-1.5 border-2 bg-white px-3 py-3 text-center text-sm font-extrabold text-ink transition hover:border-teal-300 hover:bg-teal-50/40 disabled:opacity-60 ${FOCUS_RING} focus-visible:ring-teal-500 ${option.pressed ? "border-teal-500 bg-teal-50/60" : "border-subtle"}`}
                  style={{ borderRadius: pres.vars.radius }}
                >
                  <LearnerUiIcon name={option.icon} className="size-6" />
                  {option.label}
                  {pres.showOptionSubtitles && (
                    <span className="text-xs font-semibold text-muted">{option.sub}</span>
                  )}
                </button>
              ))}
            </div>

            {speech.listening && (
              <p role="status" className="mt-3 rounded-lg bg-teal-50 px-4 py-2.5  font-bold text-teal-900">
                {msg("voiceListening", "I'm listening — talk to me, then check the words below.")}
              </p>
            )}
            {speech.permissionDenied && (
              <p role="status" className="mt-3 rounded-lg bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-800">
                {msg("voiceDenied", "The microphone is turned off for AIVO on this device. You can type it instead.")}
              </p>
            )}
            {speech.noSpeechHeard && !speech.listening && (
              <p role="status" className="mt-3 rounded-lg bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-800">
                {msg("voiceNothingHeard", "I didn't hear anything — try again, or type it in.")}
              </p>
            )}

            <p className="mt-5 text-sm font-semibold text-muted">{msg("orPickSubject", "Or pick the subject and we'll start from there:")}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4" role="group" aria-label={t("intakePrompt")}>
              {SUBJECT_CHIPS.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  disabled={detecting || !online}
                  onClick={() => void detect(chip.key)}
                  className={`flex min-h-[64px] flex-col items-center justify-center gap-1 border border-subtle bg-white px-3 py-3 text-sm font-extrabold text-ink transition hover:border-teal-300 hover:bg-teal-50/40 disabled:opacity-60 ${FOCUS_RING} focus-visible:ring-teal-500`}
                  style={{ borderRadius: pres.vars.radius }}
                >
                  <LearnerUiIcon name={chip.icon} className="size-5" />
                  {msg(chip.labelKey, chip.fallback)}
                </button>
              ))}
            </div>

            {pres.showTypedPath && (
              <div className="mt-4">
                <label htmlFor="hw-text" className="sr-only">
                  {t("describePlaceholder")}
                </label>
                <div className="flex items-end gap-2 rounded-lg border border-subtle bg-white py-1.5 pl-4 pr-1.5">
                  <textarea
                    id="hw-text"
                    ref={textRef}
                    rows={1}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) e.preventDefault();
                      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && text.trim() && online) {
                        e.preventDefault();
                        void detect();
                      }
                    }}
                    placeholder={t("describePlaceholder")}
                    className="max-h-40 min-h-[40px] flex-1 resize-none overflow-y-auto border-none bg-transparent py-2 text-base leading-6 text-ink outline-none placeholder:text-muted"
                  />
                  <button
                    type="button"
                    onClick={() => void detect()}
                    disabled={detecting || !text.trim() || !online}
                    aria-label={t("looksRight")}
                    className={`grid size-10 place-items-center rounded-full bg-teal-600 text-white disabled:opacity-50 ${FOCUS_RING} focus-visible:ring-teal-500`}
                  >
                    <ArrowRight className="size-[18px]" aria-hidden />
                  </button>
                </div>
                {!online && (
                  <p className="mt-2 text-xs font-bold text-amber-800">
                    {msg("offlineTypedNote", "You can type it now; we'll find your tutor the moment you're back online.")}
                  </p>
                )}
              </div>
            )}

            {detecting && (
              <div className="mt-5">
                <Loading label={t("detecting")} />
              </div>
            )}

            {inlineError && (
              <div role="status" className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-amber-50 px-4 py-3">
                <p className="text-sm font-bold text-amber-800">{inlineError}</p>
                {heldFileRef.current && (
                  <button
                    type="button"
                    onClick={() => {
                      const file = heldFileRef.current;
                      if (file) void sendFile(file);
                    }}
                    className={`inline-flex min-h-12 items-center rounded-input border-2 bg-white px-4 text-sm font-extrabold text-amber-800 ${FOCUS_RING} focus-visible:ring-amber-500`}
                    style={{ borderColor: "#F4D9A6" }}
                  >
                    {msg("tryUploadAgain", "Send my page again")}
                  </button>
                )}
              </div>
            )}

            {/* Typed-path subject check (§5.7 register): the detected banner
                IS the reading check for typed entry — nothing was OCR'd. */}
            {detected && !detecting && (
              <div
                role="status"
                className="mt-5 border bg-white p-5"
                style={{ borderRadius: pres.vars.radius, borderColor: "#99F6E4" }}
              >
                <p className="text-xs font-extrabold uppercase tracking-[0.05em]" style={{ color: "var(--learner-warm-ink-soft)" }}>
                  {msg("detectedEyebrow", "Sounds like")}
                </p>
                {/* D05 ObjectiveConfirmCard: the objective guess + confidence
                    render on EVERY intake path before binding (typed + upload). */}
                <p className="mt-1 text-sm font-bold" style={{ color: "var(--learner-warm-ink-soft)" }}>
                  {t("objective", { subject: String((detected.objectiveGuess as { subject?: unknown } | null)?.subject ?? detected.detectedSubject) })}
                  {" · "}
                  {t("confidence", { level: t(`confLabel.${detected.confidence}`) })}
                </p>
                {/* HW-01: the exact question the server persisted — a
                    subject-only confirmation never stands in for the task. */}
                {detected.taskText ? (
                  <blockquote
                    data-testid="homework-intake-task-text"
                    className="mt-2 border-l-4 border-teal-300 pl-3"
                  >
                    <p className="text-xs font-extrabold uppercase tracking-[0.05em]" style={{ color: "var(--learner-warm-ink-soft)" }}>
                      {t("taskEyebrow")}
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-base font-bold text-ink">{detected.taskText}</p>
                  </blockquote>
                ) : null}
                <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                  <p className="text-base font-extrabold text-ink">{t("detected", { banner: detected.banner })}</p>
                  {getTutorShell(detected.tutorSlug) && (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-input py-1 pl-1.5 pr-3 text-sm font-extrabold"
                      style={{ background: "var(--brand-100)", color: "var(--brand-800)" }}
                    >
                      <img
                        src={`/images/tutors/${detected.tutorSlug}.png`}
                        alt=""
                        aria-hidden
                        className="size-[26px] rounded-sm object-cover"
                        style={{ background: "var(--brand-100)" }}
                      />
                      {getTutorShell(detected.tutorSlug)?.name}
                    </span>
                  )}
                </div>
                <div className="mt-3.5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={startShell}
                    className={`inline-flex items-center rounded-input px-6 font-heading font-semibold text-white ${FOCUS_RING} focus-visible:ring-violet-600`}
                    style={{ ...PRIMARY_CTA_STYLE, minHeight: pres.vars.ctaHeight, fontSize: pres.vars.ctaFont }}
                  >
                    {t("looksRight")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetected(null)}
                    className={`inline-flex min-h-12 items-center gap-1.5 rounded-input border-2 border-teal-300 bg-white px-4 text-sm font-extrabold text-teal-800 ${FOCUS_RING} focus-visible:ring-teal-500`}
                  >
                    <RotateCcw className="size-3.5" aria-hidden /> {t("changeSubject")}
                  </button>
                  {detected.taskText && pres.showTypedPath ? (
                    <button
                      type="button"
                      data-testid="homework-intake-fix-question"
                      onClick={() => void fixQuestion()}
                      className={`inline-flex min-h-12 items-center rounded-input border-2 border-teal-300 bg-white px-4 text-sm font-extrabold text-teal-800 ${FOCUS_RING} focus-visible:ring-teal-500`}
                    >
                      {t("fixQuestion")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    data-testid="objective-not-this"
                    onClick={() => void notThis()}
                    className={`inline-flex min-h-12 items-center rounded-input px-4 text-sm font-extrabold text-muted underline ${FOCUS_RING}`}
                  >
                    {t("notThis")}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/**
 * §5.16 resume, list side, REAL in-flight assignments from listHomework.
 * The read truthfully returns [] when tutor-svc is absent, so the section
 * renders nothing rather than a continue chip that can't reopen anything.
 * Item-level progress rehydrates inside the workspace (the deep link is the
 * whole contract here).
 */
function ContinueAssignments({
  learnerId,
  vars,
}: {
  learnerId: string;
  vars: { ctaHeight: number; ctaFont: number };
}) {
  const { msg } = useHomeworkCopy();
  const router = useRouter();
  const list = useResult(() => api.listHomework(learnerId), [learnerId]);
  const open =
    list.status === "success"
      ? (list.data ?? []).filter((a) => a.status === "IN_PROGRESS" || a.status === "READY")
      : [];
  if (open.length === 0) return null;
  return (
    <section
      aria-label={msg("continueSection", "Continue where you left off")}
      className="mt-5 rounded-lg border-2 border-teal-200 bg-teal-50/50 p-4"
    >
      <h2 className="text-sm font-extrabold uppercase tracking-wide text-teal-800">
        {msg("continueSection", "Continue where you left off")}
      </h2>
      <ul className="mt-2.5 flex flex-col gap-2">
        {open.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              onClick={() => router.push(`/learner/homework/${encodeURIComponent(a.id)}`)}
              className={`flex w-full items-center justify-between gap-3 rounded-lg border border-teal-200 bg-white px-4 text-left hover:bg-teal-50 ${FOCUS_RING} focus-visible:ring-teal-500`}
              style={{ minHeight: vars.ctaHeight }}
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-extrabold text-ink">
                  {msg("continueItem", "{subject} · {count} problems", {
                    subject: a.subject,
                    count: a.problemCount,
                  })}
                </span>
                <span className="block text-xs font-bold text-teal-800">
                  {a.status === "IN_PROGRESS"
                    ? msg("continueInProgress", "You started this one — pick it back up")
                    : msg("continueReady", "Ready when you are")}
                </span>
              </span>
              <span aria-hidden className="shrink-0 text-teal-700" style={{ fontSize: vars.ctaFont }}>
                →
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
