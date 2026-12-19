"use client";

/**
 * Homework capture + review journey (Aivo redesign W3 phases 1–3 + Homework
 * Teaching Studio remediation HWI-02..HWI-06), built over the REAL pipelines:
 *
 * · Photo / gallery / PDF → tutor-svc OCR/adapt (api.uploadHomework with
 *   per-file Idempotency-Key) → unmetered recognition preview & inline OCR
 *   question/choice correction (api.getHomeworkRecognition + correctHomeworkAssignment)
 *   → the assignment workspace at /learner/homework/[assignmentId] (or confirmed
 *   tutor stage when subject is re-routed).
 * · Typed / voice → tutor-svc Homework Helper (api.uploadHomework with
 *   `textInput`, HW-06) → the same assignment workspace an uploaded page
 *   opens, /learner/homework/[assignmentId]. A failure keeps the words in the
 *   box and offers a retry with the same Idempotency-Key.
 * · 16-domain subject chip (subject only, never the typed words) → persisted
 *   intake (lessonShellHomeworkIntake) → explicit confirmation
 *   (confirmHomeworkIntake) → subject tutor's shell in homework mode.
 * · LJ-D4 / E2E-02: camera and gallery are offered only when tutor-svc
 *   capabilities say photos can be read now (api.getHomeworkCapabilities).
 *   While that read loads, or when it fails or says no, typed entry leads,
 *   PDFs with a text layer stay available, and one short line says why.
 */
import * as React from "react";
import { matchesHomeworkConfirmation } from "@/lib/api/homework-confirmation-match";
import { useRouter } from "next/navigation";
import { ArrowRight, RotateCcw } from "lucide-react";
import { StateBanner, UnavailableCard } from "@aivo/learner-ui";
import { getTutorShell } from "@aivo/lesson-shell/client";
import {
  confirmHomeworkIntake,
  lessonShellHomeworkIntake,
  rejectHomeworkIntake,
  type HomeworkIntakeResult,
} from "@/lib/api/lesson-shell";
import { correctHomeworkAssignment, type HomeworkCorrection } from "@/lib/api/homework-correction";
import { AssignedToYou } from "@/components/learner/assignments/AssignedToYou";
import type {
  HomeworkAssignment,
  HomeworkConfirmationRequest,
  HomeworkRecognizedQuestion,
} from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { discoveryFailure } from "@/lib/discovery-hold";
import { DiscoveryHoldScreen } from "./DiscoveryHoldScreen";
import { useResult } from "@/lib/api/useResult";
import { useSpeechRecognition } from "@/lib/useSpeech";
import { Loading } from "@/components/states/Loading";
import { homeworkCapturePresentation } from "@/components/home/contract";
import { useLearnerPresentation } from "@/hooks/useLearnerPresentation";
import { LearnerUiIcon, type LearnerUiIconName } from "@/components/learner/LearnerUiIcon";
import { normalizeRecognitionQuestions } from "./homework/homeworkStudioModel";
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

function makeClientKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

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

type ReviewAssignment = HomeworkAssignment & {
  version?: number;
  tutorSlug?: string;
  intakeId?: string;
  correction?: HomeworkCorrection;
  subjectCorrected?: boolean;
  sourceFileName?: string;
};

type Screen =
  | { kind: "capture" }
  | { kind: "processing"; fileName: string }
  | { kind: "review"; assignment: ReviewAssignment }
  | { kind: "ocrError" }
  | { kind: "unavailable"; cause: string }
  | { kind: "subLock"; detectedSubject: string | null }
  | { kind: "offlineHeld" }
  | { kind: "cancelled" };

/** Wire error codes that mean "tutor-svc is absent", rendered truthfully. */
const SERVICE_ABSENT = new Set(["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "TUTOR_SERVICE_UNCONFIGURED"]);
const SERVICE_UNCONFIGURED_ONLY = new Set(["SERVICE_UNCONFIGURED", "TUTOR_SERVICE_UNCONFIGURED"]);

interface IntakeProps {
  learnerId: string;
  speechCaptureEnabled: boolean;
  initialAssignmentId?: string;
  highlightItemIndex?: number;
}

export function HomeworkIntakeClient(props: IntakeProps) {
  return <HomeworkCapture key={JSON.stringify([props.learnerId, props.initialAssignmentId])} {...props} />;
}

function HomeworkCapture({ learnerId, speechCaptureEnabled, initialAssignmentId, highlightItemIndex }: IntakeProps) {
  // The keyed view clears drafts and held photos on a learner switch.
  // Outstanding uploads may still finish, but must not navigate the new view.
  const active = React.useRef(true);
  React.useLayoutEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const { t, msg } = useHomeworkCopy();
  const router = useRouter();
  const online = useOnline();

  const { resolution } = useLearnerPresentation(learnerId);
  const pres = homeworkCapturePresentation(supportProfileForMode(resolution.mode));
  // LJ-D4: photos only on a clear "available". Loading, a failed read, or "unavailable" offer no camera.
  const capabilities = useResult(() => api.getHomeworkCapabilities(learnerId), [learnerId]);
  const photoOffered = capabilities.status === "success" && capabilities.data?.ocr === "available";
  const photoUnavailableKnown = capabilities.status === "error" || (capabilities.status === "success" && !photoOffered);

  const [screen, setScreen] = React.useState<Screen>({ kind: "capture" });
  const [inlineError, setInlineError] = React.useState<string | null>(null);
  const [text, setText] = React.useState("");
  const [detecting, setDetecting] = React.useState(false);
  // HW-06: typed homework goes to the Homework Helper (tutor-svc upload with textInput).
  const [sendingTyped, setSendingTyped] = React.useState(false);
  const [typedError, setTypedError] = React.useState<"send" | "no_question" | null>(null);
  const typedKeyRef = React.useRef<{ text: string; key: string } | null>(null);
  const [detected, setDetected] = React.useState<HomeworkIntakeResult | null>(null);
  const [correcting, setCorrecting] = React.useState(false);
  const [confirmingUpload, setConfirmingUpload] = React.useState(false);
  const [correctionUnavailable, setCorrectionUnavailable] = React.useState(false);
  const [supportedSubjects, setSupportedSubjects] = React.useState<string[] | null>(null);
  const [recognizedQuestions, setRecognizedQuestions] = React.useState<HomeworkRecognizedQuestion[]>([]);
  const [selectedItemNumbers, setSelectedItemNumbers] = React.useState<string[]>([]);
  const [focusQuestionIndex, setFocusQuestionIndex] = React.useState<number | null>(highlightItemIndex ?? null);
  const [artifactPreview, setArtifactPreview] = React.useState<{
    status: "loading" | "ready" | "unavailable";
    mimeType?: string;
    imageSrc?: string;
    openHref?: string;
    fileName?: string;
  } | null>(null);
  const [recognitionReloadToken, setRecognitionReloadToken] = React.useState(0);
  const [artifactReloadToken, setArtifactReloadToken] = React.useState(0);
  const [retryConfirmation, setRetryConfirmation] = React.useState(false);
  const [discoveryGate, setDiscoveryGate] = React.useState<"hold" | "unavailable" | null>(null);
  const discoveryRetryRef = React.useRef<() => void>(() => {});

  const cameraRef = React.useRef<HTMLInputElement>(null);
  const galleryRef = React.useRef<HTMLInputElement>(null);
  const pdfRef = React.useRef<HTMLInputElement>(null);
  const textRef = React.useRef<HTMLTextAreaElement>(null);

  React.useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  const heldFileRef = React.useRef<File | null>(null);
  const uploadIdempotencyRef = React.useRef<{ file: File; key: string } | null>(null);
  const busyRef = React.useRef(false);
  const confirmingDetectedRef = React.useRef(false);
  const [confirmingDetected, setConfirmingDetected] = React.useState(false);
  const correctionBusyRef = React.useRef(false);
  const confirmUploadBusyRef = React.useRef(false);
  const correctionKeyRef = React.useRef<{ assignmentId: string; signature: string; version: number; key: string } | null>(null);
  const initialAssignmentReadRef = React.useRef<string | null>(null);

  /* ---------------- unmetered recognition preview (HWI-03) ---------------- */

  React.useEffect(() => {
    if (screen.kind !== "review") {
      setRecognizedQuestions([]);
      setSelectedItemNumbers([]);
      setArtifactPreview(null);
      return;
    }
    const inlineQuestions = normalizeRecognitionQuestions(screen.assignment);
    if (inlineQuestions.length > 0) {
      setRecognizedQuestions(inlineQuestions);
    }
    if (!("getHomeworkRecognition" in api) || typeof api.getHomeworkRecognition !== "function") return;
    let cancelled = false;
    const read = async () => {
      try {
        const res = await api.getHomeworkRecognition(screen.assignment.id);
        if (cancelled) return;
        const discovery = res.status === "error" ? discoveryFailure(res.error) : null;
        if (discovery) {
          discoveryRetryRef.current = () => void read();
          setDiscoveryGate(discovery);
          return;
        }
        if (res.status !== "success" || !res.data) return;
        const qs = normalizeRecognitionQuestions(res.data);
        if (qs.length > 0) {
          setRecognizedQuestions(qs);
        }
        setScreen((cur) =>
          cur.kind === "review" && cur.assignment.id === screen.assignment.id
            ? {
                kind: "review",
                assignment: {
                  ...cur.assignment,
                  version: res.data!.currentVersion ?? res.data!.version ?? cur.assignment.version,
                  confirmation: res.data!.confirmation,
                  artifactId: res.data!.artifactId ?? cur.assignment.artifactId,
                },
              }
            : cur,
        );
      } catch {
        // Optional unmetered preview read; workspace still shows every problem.
      }
    };
    void read();
    return () => {
      cancelled = true;
    };
  }, [screen.kind, screen.kind === "review" ? screen.assignment.id : null, recognitionReloadToken]);

  React.useEffect(() => {
    if (!initialAssignmentId || initialAssignmentReadRef.current === initialAssignmentId) return;
    initialAssignmentReadRef.current = initialAssignmentId;
    let cancelled = false;
    const loadAssignment = async () => {
      const result = await api.listHomework(learnerId);
      if (cancelled) return;
      const discovery = result.status === "error" ? discoveryFailure(result.error) : null;
      if (discovery) {
        discoveryRetryRef.current = () => void loadAssignment();
        setDiscoveryGate(discovery);
        return;
      }
      const assignment = result.status === "success"
        ? result.data?.find((item) => item.id === initialAssignmentId)
        : undefined;
      if (!assignment) {
        setInlineError(msg("reviewAssignmentMissing", "This homework is no longer available. Go back to Homework."));
        return;
      }
      setScreen({ kind: "review", assignment });
      if (typeof highlightItemIndex === "number") setFocusQuestionIndex(highlightItemIndex);
    };
    void loadAssignment();
    return () => {
      cancelled = true;
    };
  }, [initialAssignmentId, highlightItemIndex, learnerId, msg]);

  React.useEffect(() => {
    if (
      screen.kind !== "review" ||
      screen.assignment.confirmation?.contract !== "homework-confirmation/1" ||
      !screen.assignment.confirmation.source.artifactId
    ) {
      setArtifactPreview(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    setArtifactPreview({ status: "loading" });
    const readArtifact = async () => {
      try {
        const result = await api.getHomeworkArtifact(screen.assignment.id);
        if (cancelled) return;
        const discovery = result.status === "error" ? discoveryFailure(result.error) : null;
        if (discovery) {
          discoveryRetryRef.current = () => void readArtifact();
          setDiscoveryGate(discovery);
          return;
        }
        const artifact = result.status === "success" ? result.data : undefined;
        if (!artifact?.contentBase64) {
          setArtifactPreview({ status: "unavailable" });
          return;
        }
        const mimeType = artifact.mimeType || "image/jpeg";
        if (mimeType.startsWith("image/")) {
          setArtifactPreview({
            status: "ready",
            mimeType,
            imageSrc: `data:${mimeType};base64,${artifact.contentBase64}`,
          });
          return;
        }
        if (mimeType === "application/pdf") {
          const binary = atob(artifact.contentBase64);
          const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
          objectUrl = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
          setArtifactPreview({
            status: "ready",
            mimeType,
            openHref: objectUrl,
            fileName: screen.assignment.sourceFileName,
          });
          return;
        }
        setArtifactPreview({ status: "unavailable" });
      } catch {
        if (!cancelled) setArtifactPreview({ status: "unavailable" });
      }
    };
    void readArtifact();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    screen.kind,
    screen.kind === "review" ? screen.assignment.id : null,
    screen.kind === "review" ? screen.assignment.confirmation?.source.artifactId : null,
    screen.kind === "review" ? screen.assignment.confirmation?.contract : null,
    screen.kind === "review" ? screen.assignment.sourceFileName : null,
    artifactReloadToken,
  ]);

  /* ---------------- photo / gallery / PDF → tutor-svc OCR ---------------- */

  const upload = React.useCallback(
    async (file: File): Promise<Screen> => {
      try {
        if (!uploadIdempotencyRef.current || uploadIdempotencyRef.current.file !== file) {
          uploadIdempotencyRef.current = { file, key: makeClientKey("hw-upload") };
        }
        const idempotencyKey = uploadIdempotencyRef.current.key;
        const { base64, mimeType } = await readAsBase64(file);
        if (!active.current) return { kind: "capture" };
        const res = await api.uploadHomework(
          learnerId,
          { imageBase64: base64, mimeType, confirmationContract: "homework-confirmation/1" },
          { idempotencyKey },
        );
        const discovery = res.status === "error" ? discoveryFailure(res.error) : null;
        if (discovery) {
          discoveryRetryRef.current = () => void sendFile(file);
          setDiscoveryGate(discovery);
          return { kind: "capture" };
        }
        if (res.status === "success") {
          const assignment = res.data;
          if (!assignment?.id || assignment.status === "FAILED" || (assignment.problemCount ?? 0) === 0) {
            return { kind: "ocrError" };
          }
          heldFileRef.current = null;
          uploadIdempotencyRef.current = null;
          return { kind: "review", assignment: { ...assignment, sourceFileName: file.name } };
        }
        const code = res.error?.code ?? "";
        const details = (res.error?.details ?? {}) as { locked?: boolean; detectedSubject?: string };
        if (code === "SUBSCRIPTION_REQUIRED" || details.locked === true) {
          return { kind: "subLock", detectedSubject: details.detectedSubject ?? null };
        }
        if (SERVICE_ABSENT.has(code)) {
          return { kind: "unavailable", cause: `${code}: ${res.error?.message ?? ""}` };
        }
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
      if (busyRef.current || confirmingDetectedRef.current || !active.current) return;
      if (file.size > MAX_UPLOAD_BYTES) {
        setInlineError(msg("uploadTooBig", "That file is too big — try a photo of one page at a time."));
        return;
      }
      heldFileRef.current = file;
      setInlineError(null);
      if (typeof navigator !== "undefined" && !navigator.onLine) {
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

  /* ---------------- typed / voice → Homework Helper; chip → local intake ---------------- */

  const speech = useSpeechRecognition(
    (heard) => setText((prev) => (prev ? `${prev} ${heard}` : heard)),
    {
      captureEnabled: speechCaptureEnabled,
      captureContext: { kind: "homework_intake" },
    },
  );

  /**
   * HW-06: the typed (or dictated) homework becomes a Homework Helper
   * assignment, exactly like an uploaded page, and opens in the same
   * workspace. A typed source is confirmed by authorship, so its question
   * identities ride along the way a confirmed photo's do. The words stay in
   * the box until the assignment opens.
   */
  const sendTyped = async () => {
    const value = text.trim();
    if (!value || sendingTyped || detecting || busyRef.current || confirmingDetectedRef.current) return;
    busyRef.current = true;
    if (!typedKeyRef.current || typedKeyRef.current.text !== value) {
      typedKeyRef.current = { text: value, key: makeClientKey("hw-typed") };
    }
    setSendingTyped(true);
    setTypedError(null);
    setInlineError(null);
    setDetected(null);
    let res: Awaited<ReturnType<typeof api.uploadHomework>> | null = null;
    try {
      res = await api.uploadHomework(
        learnerId,
        { textInput: value, confirmationContract: "homework-confirmation/1" },
        { idempotencyKey: typedKeyRef.current.key },
      );
    } catch {
      res = null;
    }
    busyRef.current = false;
    if (!active.current) return;
    setSendingTyped(false);
    if (!res) {
      setTypedError("send");
      return;
    }
    const discovery = res.status === "error" ? discoveryFailure(res.error) : null;
    if (discovery) {
      discoveryRetryRef.current = () => void sendTyped();
      setDiscoveryGate(discovery);
      return;
    }
    if (res.status === "success") {
      const assignment = res.data;
      if (!assignment?.id || assignment.status === "FAILED" || (assignment.problemCount ?? 0) === 0) {
        // Nothing to coach on: a new send of the same words is a new request.
        typedKeyRef.current = null;
        setTypedError("no_question");
        return;
      }
      const confirmation = assignment.confirmation;
      if (confirmation?.contract === "homework-confirmation/1" && confirmation.items.some((item) => item.status === "unconfirmed")) {
        // Never expected for typed text; if the server asks, the learner checks it like a photo.
        setScreen({ kind: "review", assignment });
        return;
      }
      // An unadapted assignment opens too: tutor-svc serves the recognized rows (HW-02).
      const confirmedItems = (confirmation?.items ?? [])
        .filter((item) => item.status === "confirmed")
        .map((item) => ({
          itemNumber: item.itemNumber,
          questionIndex: item.questionIndex,
          questionId: item.questionId,
          questionRevision: item.questionRevision,
        }));
      typedKeyRef.current = null;
      const query = new URLSearchParams();
      if (confirmedItems.length > 0) query.set("confirmedItems", JSON.stringify(confirmedItems));
      router.push(`/learner/homework/${encodeURIComponent(assignment.id)}${query.size ? `?${query.toString()}` : ""}`);
      return;
    }
    const details = (res.error?.details ?? {}) as { locked?: boolean; detectedSubject?: string };
    if (res.error?.code === "SUBSCRIPTION_REQUIRED" || details.locked === true) {
      setScreen({ kind: "subLock", detectedSubject: details.detectedSubject ?? null });
      return;
    }
    setTypedError("send");
  };

  /** Subject chips start the tutor's homework shell from the subject alone. */
  const detect = async (subject: string) => {
    if (detecting || sendingTyped || busyRef.current || confirmingDetectedRef.current) return;
    busyRef.current = true;
    setDetecting(true);
    setInlineError(null);
    setTypedError(null);
    let result: Awaited<ReturnType<typeof lessonShellHomeworkIntake>>;
    try {
      result = await lessonShellHomeworkIntake({ learnerId, subject });
    } catch {
      setInlineError(t("uploadError"));
      return;
    } finally {
      busyRef.current = false;
      setDetecting(false);
    }
    const discovery = result.status === "error" ? discoveryFailure(result.error) : null;
    if (discovery) {
      discoveryRetryRef.current = () => void detect(subject);
      setDiscoveryGate(discovery);
      return;
    }
    if (result.status === "success" && result.data) {
      setDetected(result.data);
      setScreen({ kind: "capture" });
    } else {
      setInlineError(
        result.error?.message ?? msg("uploadError", "That upload didn't go through. Try again, or tell me about it below."),
      );
    }
  };

  const applyUploadCorrection = async (
    payload: {
      subject?: string;
      questionEdits?: Array<{ questionIndex: number; text: string; choices?: string[]; visualSupports?: string[] }>;
    },
    signature: string,
    isSubjectChange: boolean,
  ): Promise<boolean> => {
    if (screen.kind !== "review" || correctionBusyRef.current) return false;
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
      request.signature !== signature ||
      request.version !== version
    ) {
      request = {
        assignmentId: assignment.id,
        signature,
        version,
        key: makeClientKey("homework-correction"),
      };
      correctionKeyRef.current = request;
    }

    try {
      const result = await correctHomeworkAssignment(
        assignment.id,
        {
          learnerId,
          expectedVersion: version,
          ...(assignment.confirmation?.contract === "homework-confirmation/1"
            ? { confirmationContract: "homework-confirmation/1" as const }
            : {}),
          ...(payload.subject !== undefined ? { subject: payload.subject } : {}),
          ...(payload.questionEdits !== undefined ? { questionEdits: payload.questionEdits } : {}),
        },
        request.key,
      );
      const discovery = result.status === "error" ? discoveryFailure(result.error) : null;
      if (discovery) {
        discoveryRetryRef.current = () => void applyUploadCorrection(payload, signature, isSubjectChange);
        setDiscoveryGate(discovery);
        return false;
      }
      if (result.status === "success") {
        const corrected = result.data;
        if (!corrected || corrected.assignmentId !== assignment.id) {
          setInlineError(
            msg("reviewCorrectionFailure", "Couldn't change the subject of this page. Your uploaded work is still here."),
          );
          return false;
        }
        correctionKeyRef.current = null;
        const updatedQuestions = normalizeRecognitionQuestions(corrected);
        if (updatedQuestions.length > 0) {
          setRecognizedQuestions(updatedQuestions);
        }
        setSelectedItemNumbers((current) =>
          current.filter((itemNumber) => !corrected.questionsChanged?.includes(itemNumber)),
        );
        setScreen((current) =>
          current.kind === "review" && current.assignment.id === assignment.id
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
                  confirmation: corrected.confirmation ?? null,
                  subjectCorrected: current.assignment.subjectCorrected || isSubjectChange,
                },
              }
            : current,
        );
        return true;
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
        const latest =
          refreshed?.status === "success" && refreshed.data
            ? refreshed.data.find((item) => item.id === assignment.id)
            : undefined;
        if (!latest) {
          setInlineError(
            msg("reviewCorrectionFailure", "Couldn't change the subject of this page. Your uploaded work is still here."),
          );
          return false;
        }
        setScreen((current) =>
          current.kind === "review" && current.assignment.id === assignment.id
            ? {
                kind: "review",
                assignment: {
                  ...current.assignment,
                  ...latest,
                  version:
                    details.currentVersion ??
                    (latest as HomeworkAssignment & { version?: number }).version ??
                    version,
                },
              }
            : current,
        );
        setInlineError(
          msg("reviewCorrectionStale", "This page changed while you were choosing. We refreshed it; choose a subject again."),
        );
        setRecognitionReloadToken((value) => value + 1);
      } else if (result.error?.code === "subject_not_supported_for_upload") {
        setSupportedSubjects(
          Array.isArray(details.supportedSubjects)
            ? details.supportedSubjects.filter((value): value is string => typeof value === "string")
            : [],
        );
        setInlineError(
          msg(
            "reviewSubjectUnsupported",
            "That subject can't be used for this uploaded page. Choose one of the supported subjects below.",
          ),
        );
      } else {
        setInlineError(
          msg("reviewCorrectionFailure", "Couldn't change the subject of this page. Your uploaded work is still here."),
        );
      }
      return false;
    } catch {
      setCorrectionUnavailable(true);
      return false;
    } finally {
      correctionBusyRef.current = false;
      setCorrecting(false);
    }
  };

  const correctSubject = (subject: string) =>
    applyUploadCorrection({ subject }, `subject:${subject}`, true);

  const saveQuestionCorrection = (
    questionIndex: number,
    patch: { promptText: string; choices?: string[]; visualSupports?: string[] },
  ): Promise<boolean> =>
    applyUploadCorrection(
      {
        questionEdits: [
          {
            questionIndex,
            text: patch.promptText,
            choices: patch.choices ?? [],
            visualSupports: patch.visualSupports ?? [],
          },
        ],
      },
      `q:${questionIndex}:${JSON.stringify(patch)}`,
      false,
    );

  const confirmUploadReview = async () => {
    if (screen.kind !== "review" || confirmUploadBusyRef.current || correcting || detecting) return;
    confirmUploadBusyRef.current = true;
    setConfirmingUpload(true);
    let navigated = false;
    try {
      const assignment = screen.assignment;
      const continueToTutor = async (
        confirmedItems: Array<{ itemNumber: string; questionIndex: number; questionId: string; questionRevision: number }>,
      ): Promise<boolean> => {
        if (!active.current) return false;
        const correction = assignment.correction;
        if (!correction || !assignment.subjectCorrected || !correction.intakeId) {
          const query = new URLSearchParams();
          if (confirmedItems.length > 0) query.set("confirmedItems", JSON.stringify(confirmedItems));
          router.push(
            `/learner/homework/${encodeURIComponent(assignment.id)}${query.size ? `?${query.toString()}` : ""}`,
          );
          return true;
        }
        const intake = await confirmHomeworkIntake(correction.intakeId);
        if (!active.current) return false;
        const discovery = intake.status === "error" ? discoveryFailure(intake.error) : null;
        if (discovery) {
          discoveryRetryRef.current = () => void confirmUploadReview();
          setDiscoveryGate(discovery);
          return false;
        }
        if (intake.status !== "success" || !matchesHomeworkConfirmation(intake.data, correction)) {
          setInlineError(intake.error?.message ?? msg("confirmError", "Couldn't confirm that subject. Try again."));
          return false;
        }
        const query = new URLSearchParams({
          mode: "homework",
          assignmentId: correction.assignmentId,
          assignmentVersion: String(correction.version),
          intakeId: correction.intakeId,
        });
        if (confirmedItems.length > 0) query.set("confirmedItems", JSON.stringify(confirmedItems));
        router.push(`/learner/stage/${encodeURIComponent(correction.tutorSlug)}?${query.toString()}`);
        return true;
      };

      const confirmation = assignment.confirmation;
      if (confirmation?.contract === "homework-confirmation/1") {
        const pending = confirmation.items.filter((item) => item.status === "unconfirmed");
        const selected = pending.filter((item) => selectedItemNumbers.includes(item.itemNumber));
        const requiredUnselected = pending.some(
          (item) =>
            (item.needsConfirmation || item.reason === "recognition_uncertain") &&
            !selectedItemNumbers.includes(item.itemNumber),
        );
        if (requiredUnselected || (pending.length > 0 && selected.length === 0)) {
          setInlineError(msg("confirmationCheckRequired", "Check every question we weren't sure about before continuing."));
          return;
        }
        const previouslyConfirmed = confirmation.items
          .filter((item) => item.status === "confirmed")
          .map((item) => ({
            itemNumber: item.itemNumber,
            questionIndex: item.questionIndex,
            questionId: item.questionId,
            questionRevision: item.questionRevision,
          }));
        if (selected.length === 0) {
          navigated = await continueToTutor(previouslyConfirmed);
          return;
        }

        const requestBody: HomeworkConfirmationRequest = {
          learnerId,
          expectedVersion: confirmation.assignmentVersion,
          ...(confirmation.source.artifactId ? { artifactId: confirmation.source.artifactId } : {}),
          ...(selected.length === pending.length
            ? { all: true }
            : { items: selected.map((item) => ({ itemIndex: item.questionIndex })) }),
        };
        const sendConfirmation = async (): Promise<boolean> => {
          const result = await api.confirmHomeworkQuestions(assignment.id, requestBody);
          const discovery = result.status === "error" ? discoveryFailure(result.error) : null;
          if (discovery) {
            discoveryRetryRef.current = () => void confirmUploadReview();
            setDiscoveryGate(discovery);
            return false;
          }
          if (result.status === "success" && result.data) {
            setRetryConfirmation(false);
            const currentState = result.data.confirmation ?? confirmation;
            setScreen((current) =>
              current.kind === "review" && current.assignment.id === assignment.id
                ? {
                    kind: "review",
                    assignment: {
                      ...current.assignment,
                      version: result.data!.assignmentVersion,
                      confirmation: currentState,
                    },
                  }
                : current,
            );
            setRecognizedQuestions(normalizeRecognitionQuestions({ confirmation: currentState }));
            const combined = new Map(
              [
                ...previouslyConfirmed,
                ...result.data.confirmed.map((item) => ({
                  itemNumber: item.itemNumber,
                  questionIndex: item.questionIndex,
                  questionId: item.questionId,
                  questionRevision: item.questionRevision,
                })),
              ].map((item) => [item.itemNumber, item]),
            );
            return continueToTutor(
              [...combined.values()].sort((left, right) => left.questionIndex - right.questionIndex),
            );
          }

          const details = (result.error?.details ?? {}) as Record<string, unknown>;
          const nested = details.error && typeof details.error === "object"
            ? details.error as Record<string, unknown>
            : null;
          const code = typeof details.code === "string"
            ? details.code
            : typeof nested?.code === "string"
              ? nested.code
              : result.error?.code ?? "";
          setRetryConfirmation(false);
          if (code === "assignment_cancelled") {
            setInlineError(null);
            setScreen({ kind: "cancelled" });
            return false;
          }
          if (code === "nothing_to_confirm") {
            return continueToTutor(
              confirmation.items.map((item) => ({
                itemNumber: item.itemNumber,
                questionIndex: item.questionIndex,
                questionId: item.questionId,
                questionRevision: item.questionRevision,
              })),
            );
          }
          if (code === "stale_version") {
            setRecognitionReloadToken((value) => value + 1);
            setInlineError(msg("confirmationStale", "This page changed. We refreshed the questions; check them again."));
            return false;
          }
          if (code === "artifact_mismatch") {
            setRecognitionReloadToken((value) => value + 1);
            setArtifactReloadToken((value) => value + 1);
            setInlineError(msg("confirmationArtifactChanged", "The page changed. We reloaded it; check the questions again."));
            return false;
          }
          if (code === "invalid_question_index") {
            setRecognitionReloadToken((value) => value + 1);
            setInlineError(msg("confirmationQuestionsReloaded", "We reloaded the questions. Check them again before continuing."));
            return false;
          }
          if (code === "question_empty") {
            const itemNumber = typeof details.itemNumber === "string" ? details.itemNumber : "";
            const emptyItem = confirmation.items.find((item) => item.itemNumber === itemNumber);
            setFocusQuestionIndex(emptyItem?.questionIndex ?? null);
            setInlineError(msg("confirmationAddQuestionText", "Add the question text"));
            return false;
          }
          if (code === "SVC_403" || code === "learner_access_denied" || code === "forbidden") {
            setInlineError(msg("confirmationAccessDenied", "You do not have access to this information."));
            return false;
          }
          if (["NETWORK", "SERVICE_UNREACHABLE", "SVC_502", "SVC_503", "SVC_504"].includes(code)) {
            setRetryConfirmation(true);
            setInlineError(msg("confirmationNetwork", "Your edits are still here. Try again when you have a connection."));
            return false;
          }
          setInlineError(result.error?.message ?? msg("confirmationFailure", "We couldn't save your check. Try again."));
          return false;
        };
        navigated = await sendConfirmation();
        return;
      }

      const correction = assignment.correction;
      if (!correction || !assignment.subjectCorrected || !correction.intakeId) {
        router.push(`/learner/homework/${encodeURIComponent(assignment.id)}`);
        navigated = true;
        return;
      }
      const intake = await confirmHomeworkIntake(correction.intakeId);
      if (!active.current) return;
      const discovery = intake.status === "error" ? discoveryFailure(intake.error) : null;
      if (discovery) {
        discoveryRetryRef.current = () => void confirmUploadReview();
        setDiscoveryGate(discovery);
        return;
      }
      if (intake.status !== "success" || !matchesHomeworkConfirmation(intake.data, correction)) {
        setInlineError(intake.error?.message ?? msg("confirmError", "Couldn't confirm that subject. Try again."));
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

  const notThis = async () => {
    if (confirmingDetectedRef.current) return;
    setDetected(null);
    if (detected?.intakeId) await rejectHomeworkIntake(detected.intakeId).catch(() => {});
  };

  const fixQuestion = async () => {
    if (confirmingDetectedRef.current) return;
    const pending = detected;
    if (pending?.taskText && !text.trim()) setText(pending.taskText);
    setDetected(null);
    textRef.current?.focus();
    if (pending?.intakeId) await rejectHomeworkIntake(pending.intakeId).catch(() => {});
  };

  const startShell = async () => {
    if (!detected || confirmingDetectedRef.current || busyRef.current) return;
    // HWI-02: NEVER navigate to bare `?mode=homework` without a confirmed
    // server/local intakeId — that silently dropped the learner's homework task.
    if (!detected.intakeId) {
      setInlineError(
        msg("confirmSaveTaskError", "Couldn't save your homework task for the tutor. Please try again."),
      );
      return;
    }
    confirmingDetectedRef.current = true;
    setConfirmingDetected(true);
    setInlineError(null);
    let navigated = false;
    try {
      const confirmed = await confirmHomeworkIntake(detected.intakeId);
      if (!active.current) return;
      const discovery = confirmed.status === "error" ? discoveryFailure(confirmed.error) : null;
      if (discovery) {
        discoveryRetryRef.current = () => void startShell();
        setDiscoveryGate(discovery);
        return;
      }
      if (confirmed.status !== "success" || !matchesHomeworkConfirmation(confirmed.data, detected)) {
        setInlineError(confirmed.error?.message ?? msg("confirmError", "Couldn't confirm that subject. Try again."));
        return;
      }
      router.push(
        `/learner/stage/${encodeURIComponent(detected.tutorSlug)}?mode=homework&intakeId=${encodeURIComponent(detected.intakeId)}`,
      );
      navigated = true;
    } catch {
      setInlineError(msg("confirmError", "Couldn't confirm that subject. Try again."));
    } finally {
      if (!navigated) {
        confirmingDetectedRef.current = false;
        setConfirmingDetected(false);
      }
    }
  };

  const goCapture = React.useCallback(() => {
    setDetected(null);
    setInlineError(null);
    setScreen({ kind: "capture" });
  }, []);

  const goTyped = React.useCallback(() => {
    setText("");
    goCapture();
    requestAnimationFrame(() => textRef.current?.focus());
  }, [goCapture]);

  const openCamera = React.useCallback(() => {
    setInlineError(null);
    // With no photo reading there is no camera to open: go back to the typed-first capture screen.
    if (!photoOffered) {
      goCapture();
      return;
    }
    cameraRef.current?.click();
  }, [photoOffered, goCapture]);

  /* ---------------- capture options (order is the contract's) ---------------- */

  type CaptureOption = {
    id: string;
    icon: LearnerUiIconName;
    label: string;
    sub: string;
    onPress: () => void;
    pressed?: boolean;
  };
  const photoOptions: CaptureOption[] = [
    { id: "photo", icon: "camera" as const, label: msg("optPhoto", "Take a photo"), sub: msg("optPhotoSub", "worksheet or textbook"), onPress: () => cameraRef.current?.click() },
    { id: "gallery", icon: "image" as const, label: msg("optGallery", "From my gallery"), sub: msg("optGallerySub", "photos already taken"), onPress: () => galleryRef.current?.click() },
  ];
  const pdfOption: CaptureOption = { id: "pdf", icon: "file" as const, label: msg("optPdf", "Upload a PDF"), sub: msg("optPdfSub", "from files or drive"), onPress: () => pdfRef.current?.click() };
  const typedOptions: CaptureOption[] = [
    ...(pres.showTypedPath
      ? [{ id: "type", icon: "keyboard" as const, label: msg("optType", "Type it in"), sub: msg("optTypeSub", "one question at a time"), onPress: () => textRef.current?.focus() }]
      : []),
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
  // LJ-D4: with photo reading, the contract's order; without it, typed entry leads and PDFs stay.
  const allOptions: CaptureOption[] = photoOffered
    ? [...photoOptions, pdfOption, ...typedOptions]
    : [...typedOptions, pdfOption];
  const options = allOptions.slice(0, pres.maxOptions);

  const phase = screen.kind === "review" || screen.kind === "ocrError" ? "review" : "capture";

  if (discoveryGate) {
    return (
      <DiscoveryHoldScreen
        learnerId={learnerId}
        temporary={discoveryGate === "unavailable"}
        onRetry={discoveryGate === "unavailable" ? () => { setDiscoveryGate(null); discoveryRetryRef.current(); } : undefined}
      />
    );
  }

  return (
    <div className="mx-auto max-w-[960px] px-4 pb-16 pt-6 sm:px-6">
      {photoOffered && (
        <>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPickFile} data-testid="hw-camera-input" />
          <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={onPickFile} data-testid="hw-gallery-input" />
        </>
      )}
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
              uploadIdempotencyRef.current = null;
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
            recognizedQuestions={recognizedQuestions}
            selectedItemNumbers={selectedItemNumbers}
            focusQuestionIndex={focusQuestionIndex}
            artifactPreview={artifactPreview ?? undefined}
            vars={pres.vars}
            onConfirm={() => void confirmUploadReview()}
            onRetryConfirmation={retryConfirmation ? () => void confirmUploadReview() : undefined}
            onBackToHomework={goCapture}
            onRetake={openCamera}
            onTypeInstead={goTyped}
            onPickSubject={(subject) => void correctSubject(subject)}
            onToggleConfirmationItem={(itemNumber, checked) =>
              setSelectedItemNumbers((current) =>
                checked
                  ? current.includes(itemNumber) ? current : [...current, itemNumber]
                  : current.filter((existing) => existing !== itemNumber),
              )
            }
            onSaveQuestionCorrection={(questionIndex, patch) => saveQuestionCorrection(questionIndex, patch)}
          />
        )}

        {screen.kind === "cancelled" && (
          <div role="status" className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-5" data-testid="homework-assignment-cancelled">
            <h2 className="font-heading text-xl font-semibold text-amber-950">
              {msg("confirmationCancelledTitle", "This homework was cancelled")}
            </h2>
            <p className="mt-2 text-sm font-semibold text-amber-900">
              {msg("confirmationCancelledBody", "You can't start this homework now.")}
            </p>
            <button
              type="button"
              onClick={goCapture}
              className={`mt-4 inline-flex min-h-12 items-center rounded-pill border-2 border-amber-300 bg-white px-5 text-sm font-extrabold text-amber-950 ${FOCUS_RING}`}
            >
              {msg("confirmationBack", "Back to Homework")}
            </button>
          </div>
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
            <ContinueAssignments learnerId={learnerId} vars={pres.vars} />

            <AssignedToYou learnerId={learnerId} />

            <h2 className="mt-5 font-heading font-semibold text-ink" style={{ fontSize: pres.vars.h2 }}>
              {pres.shortTitle
                ? msg("captureTitleShort", "Add your homework")
                : msg("captureTitle", "How do you want to show me your homework?")}
            </h2>
            {photoUnavailableKnown && (
              <p
                className="mt-2 rounded-lg bg-[#F0FDFA] px-4 py-2.5 text-sm font-bold text-[#0F766E]"
                data-testid="hw-photo-unavailable"
              >
                {pres.showTypedPath
                  ? msg("photoUnavailableLine", "Photo reading is off right now. Type your homework, or upload a PDF that has text.")
                  : msg("photoUnavailableLineNoTyping", "Photo reading is off right now. Upload a PDF that has text, or pick the subject.")}
              </p>
            )}
            <div
              className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3"
              role="group"
              aria-label={msg("optionsAria", "Ways to add your homework")}
            >
              {options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  disabled={detecting || sendingTyped || confirmingDetected}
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
              <p role="status" className="mt-3 rounded-lg bg-teal-50 px-4 py-2.5 font-bold text-teal-900">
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
                  disabled={detecting || sendingTyped || confirmingDetected || !online}
                  onClick={() => void detect(chip.key)}
                  className={`flex min-h-[64px] flex-col items-center justify-center gap-1 border border-subtle bg-white px-3 py-3 text-center text-sm font-extrabold text-ink transition hover:border-teal-300 hover:bg-teal-50/40 disabled:opacity-60 ${FOCUS_RING} focus-visible:ring-teal-500`}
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
                    readOnly={sendingTyped || detecting || confirmingDetected}
                    onChange={(e) => {
                      setText(e.target.value);
                      if (typedError === "no_question") setTypedError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) e.preventDefault();
                      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && text.trim() && online) {
                        e.preventDefault();
                        void sendTyped();
                      }
                    }}
                    placeholder={t("describePlaceholder")}
                    className="max-h-40 min-h-[40px] flex-1 resize-none overflow-y-auto border-none bg-transparent py-2 text-base leading-6 text-ink outline-none placeholder:text-muted"
                  />
                  <button
                    type="button"
                    onClick={() => void sendTyped()}
                    disabled={detecting || sendingTyped || confirmingDetected || !text.trim() || !online}
                    aria-label={msg("typedSend", "Send my homework")}
                    data-testid="hw-typed-send"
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

            {sendingTyped && (
              <div className="mt-5">
                <Loading label={msg("typedSending", "Getting your homework ready…")} />
              </div>
            )}

            {typedError && !sendingTyped && (
              <div
                role="status"
                data-testid="hw-typed-error"
                data-reason={typedError}
                className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-amber-50 px-4 py-3"
              >
                <p className="text-sm font-bold text-amber-800">
                  {typedError === "no_question"
                    ? msg("typedNoQuestion", "I couldn't find a question in that. Check the words, then send it again.")
                    : msg("typedSendError", "That didn't send. Your words are still here, so you can try again.")}
                </p>
                {typedError === "send" && (
                  <button
                    type="button"
                    data-testid="hw-typed-retry"
                    disabled={!online}
                    onClick={() => void sendTyped()}
                    className={`inline-flex min-h-12 items-center rounded-input border-2 bg-white px-4 text-sm font-extrabold text-amber-800 disabled:opacity-60 ${FOCUS_RING} focus-visible:ring-amber-500`}
                    style={{ borderColor: "#F4D9A6" }}
                  >
                    {msg("typedRetry", "Try again")}
                  </button>
                )}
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

            {detected && !detecting && (
              <div
                role="status"
                className="mt-5 border bg-white p-5"
                style={{ borderRadius: pres.vars.radius, borderColor: "#99F6E4" }}
              >
                <p className="text-xs font-extrabold uppercase tracking-[0.05em]" style={{ color: "var(--learner-warm-ink-soft)" }}>
                  {msg("detectedEyebrow", "Sounds like")}
                </p>
                <p className="mt-1 text-sm font-bold" style={{ color: "var(--learner-warm-ink-soft)" }}>
                  {t("objective", { subject: String((detected.objectiveGuess as { subject?: unknown } | null)?.subject ?? detected.detectedSubject) })}
                  {" · "}
                  {t("confidence", { level: t(`confLabel.${detected.confidence}`) })}
                </p>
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
                    disabled={confirmingDetected || sendingTyped || detecting}
                    onClick={() => void startShell()}
                    className={`inline-flex items-center rounded-input px-6 font-heading font-semibold text-white ${FOCUS_RING} focus-visible:ring-violet-600`}
                    style={{ ...PRIMARY_CTA_STYLE, minHeight: pres.vars.ctaHeight, fontSize: pres.vars.ctaFont }}
                  >
                    {t("looksRight")}
                  </button>
                  <button
                    type="button"
                    disabled={confirmingDetected || sendingTyped || detecting}
                    onClick={() => void notThis()}
                    className={`inline-flex min-h-12 items-center gap-1.5 rounded-input border-2 border-teal-300 bg-white px-4 text-sm font-extrabold text-teal-800 ${FOCUS_RING} focus-visible:ring-teal-500`}
                  >
                    <RotateCcw className="size-3.5" aria-hidden /> {t("changeSubject")}
                  </button>
                  {detected.taskText && pres.showTypedPath ? (
                    <button
                      type="button"
                      data-testid="homework-intake-fix-question"
                      disabled={confirmingDetected || sendingTyped || detecting}
                      onClick={() => void fixQuestion()}
                      className={`inline-flex min-h-12 items-center rounded-input border-2 border-teal-300 bg-white px-4 text-sm font-extrabold text-teal-800 ${FOCUS_RING} focus-visible:ring-teal-500`}
                    >
                      {t("fixQuestion")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    data-testid="objective-not-this"
                    disabled={confirmingDetected || sendingTyped || detecting}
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
 * §5.16 + HWI-06 resume list: REAL in-flight assignments from listHomework.
 * If listHomework fails with a real error (not an unconfigured service in local
 * PGlite mode), surface an honest error banner + Retry button instead of silent empty state.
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

  if (list.status === "error" && !SERVICE_UNCONFIGURED_ONLY.has(list.error?.code ?? "")) {
    return (
      <section
        role="status"
        data-testid="homework-continue-error"
        aria-label={msg("continueSection", "Continue where you left off")}
        className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-amber-200 bg-amber-50/70 p-4"
      >
        <p className="text-sm font-bold text-amber-900">
          {msg("continueLoadError", "Couldn't load your saved homework right now.")}
        </p>
        <button
          type="button"
          onClick={list.reload}
          className={`inline-flex min-h-11 items-center rounded-pill border-2 border-amber-300 bg-white px-4 text-xs font-extrabold text-amber-950 ${FOCUS_RING}`}
        >
          {msg("continueRetry", "Try again")}
        </button>
      </section>
    );
  }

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
