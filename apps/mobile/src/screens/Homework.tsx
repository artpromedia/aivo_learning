import * as React from "react";
import { View, Pressable, ActivityIndicator, Image, Linking, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { C, FONT, GRADIENT } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { MobileField, MobileHeader, MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { api } from "@mobile/shared";
import type { HomeworkAssignment, LearnerEngagement, LessonRun } from "@mobile/shared";
import type { HomeworkRecognizedQuestion } from "@/lib/contracts/types";
import { getTutorShell } from "@aivo/lesson-shell/client";
import type { TutorKey } from "@aivo/billing-entitlements";
import { confirmHomeworkIntake, lessonShellHomeworkIntake, rejectHomeworkIntake, type HomeworkIntakeResult } from "@/lib/api/lesson-shell";
import { correctHomeworkAssignment, type HomeworkCorrection } from "@/lib/api/homework-correction";
import { homeworkCapturePresentation, isOpenHomework } from "@/components/home/contract";
import {
  DETECTED_SUBJECT_TO_TUTOR_ALL,
  HOMEWORK_DOMAIN_CATALOG,
  normalizeRecognitionQuestions,
  resolveHomeworkStudioDomain,
} from "@/components/learner/homework/homeworkStudioModel";
import { useLearnerPresentationResolution } from "@mobile/presentationResolution";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { useLocale } from "@mobile/i18n";
import { AssignedToYou } from "@mobile/components/assignedToYou";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { useErrorText, type ResultError } from "@mobile/lib/useErrorText";
import { TutorTile } from "@mobile/components/TutorTile";
import { HomeworkPhaseBar, useHomeworkMsg } from "@mobile/components/homeworkJourney";
import { DiscoveryHoldScreen } from "@mobile/components/DiscoveryHoldScreen";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { discoveryFailure } from "@/lib/discovery-hold";
import { useHomeworkCapabilities } from "@mobile/lib/homeworkHelper";

const CLOUD = require("@assets/cloud-coach.png");

function nextRequestKey(prefix: string): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? `${prefix}-${crypto.randomUUID()}`
    : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

type Screen =
  | { kind: "capture" }
  | { kind: "processing" }
  | { kind: "review"; assignment: HomeworkAssignment & { version?: number; tutorSlug?: string; intakeId?: string; correction?: HomeworkCorrection; sourceFileName?: string; sourceFileUri?: string } }
  | { kind: "ocrError" }
  | { kind: "unavailable" }
  | { kind: "subLock"; detectedSubject: string | null }
  | { kind: "minutesPaused"; resetAt: string | null; typedDraft?: true }
  | { kind: "cancelled" };

function uploadAccessBlock(error: ResultError | undefined): Extract<Screen, { kind: "minutesPaused" | "subLock" }> | null {
  const details = error?.details;
  if (
    error?.code === "HOMEWORK_MINUTES_EXHAUSTED" ||
    error?.code === "homework_helper_exhausted" ||
    details?.code === "homework_helper_exhausted" ||
    details?.reason === "allowance_exhausted" ||
    details?.reason === "homework_monthly_minutes_exhausted"
  ) {
    const resetAt = details?.resetsAt ?? details?.resetAt;
    return {
      kind: "minutesPaused",
      resetAt: typeof resetAt === "string" && Number.isFinite(Date.parse(resetAt)) ? resetAt : null,
    };
  }
  if (error?.code === "SUBSCRIPTION_REQUIRED" || details?.locked === true) {
    return { kind: "subLock", detectedSubject: typeof details?.detectedSubject === "string" ? details.detectedSubject : null };
  }
  return null;
}

function typedConfirmation(
  assignment: HomeworkAssignment,
  confirmation = assignment.confirmation,
): NonNullable<HomeworkAssignment["confirmation"]> | null {
  if (
    confirmation?.contract !== "homework-confirmation/1" ||
    confirmation.assignmentId !== assignment.id ||
    confirmation.source?.kind !== "typed" ||
    !Number.isInteger(confirmation.assignmentVersion) ||
    confirmation.assignmentVersion < 1 ||
    !Array.isArray(confirmation.items) ||
    confirmation.items.length === 0 ||
    confirmation.items.length !== assignment.problemCount
  ) return null;
  const hasQuestionBindings = confirmation.items.every((item) =>
    item && typeof item.itemNumber === "string" && item.itemNumber.trim() &&
    Number.isInteger(item.questionIndex) && item.questionIndex >= 0 && item.questionIndex < assignment.problemCount &&
    typeof item.questionId === "string" && item.questionId.trim() &&
    Number.isInteger(item.questionRevision) && item.questionRevision > 0 &&
    (item.status === "confirmed" || item.status === "unconfirmed"),
  );
  const distinctQuestions = new Set(confirmation.items.map((item) => item?.questionId));
  const distinctIndexes = new Set(confirmation.items.map((item) => item?.questionIndex));
  const distinctNumbers = new Set(confirmation.items.map((item) => item?.itemNumber));
  return hasQuestionBindings &&
    distinctQuestions.size === assignment.problemCount &&
    distinctIndexes.size === assignment.problemCount &&
    distinctNumbers.size === assignment.problemCount
    ? confirmation
    : null;
}

/** Wire error codes that mean "tutor-svc is absent", rendered truthfully. */
const SERVICE_ABSENT = new Set(["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "TUTOR_SERVICE_UNCONFIGURED"]);

/**
 * Canonical 16-domain / 14-tutor gate map shared with web (MHW-01).
 */
const DETECTED_SUBJECT_TO_TUTOR: Record<string, TutorKey> = DETECTED_SUBJECT_TO_TUTOR_ALL;

const DETECTED_SUBJECT_LABEL_KEY: Record<string, string> = {
  MATH: "subjectLabelMath",
  ELA: "subjectLabelEla",
  SCIENCE: "subjectLabelScience",
  HISTORY: "subjectLabelHistory",
  CODING: "subjectLabelCoding",
};

const LEGACY_CHIP_LABEL_KEY: Record<string, string> = {
  math: "subjectMath",
  reading: "subjectReading",
  science: "subjectScience",
};

/** Canonical 16 homework intake domain chips across all 14 AIVO tutors (MHW-01). */
const SUBJECT_CHIPS = HOMEWORK_DOMAIN_CATALOG.map((spec) => ({
  key: spec.domainKey,
  icon: spec.mobileIcon,
  fallbackLabel: spec.label,
  legacyLabelKey: LEGACY_CHIP_LABEL_KEY[spec.domainKey],
}));

const homeworkHeadingSize = (size: number): 18 | 22 => size >= 23 ? 22 : 18;
const homeworkActionSize = (size: number): 16 | 18 => size >= 17 ? 18 : 16;

export function Homework({ tablet }: { tablet?: boolean }) {
  const app = useApp();
  const { navigate, setScreen: setAppScreen } = app;
  const homeworkIntent = app.intent?.screen === "homework" ? app.intent : null;
  const initialAssignmentId = homeworkIntent?.query.assignmentId ?? homeworkIntent?.params.assignmentId;
  const highlightItemIndex = Number(homeworkIntent?.query.highlightItemIndex ?? homeworkIntent?.params.highlightItemIndex);
  const { t } = useHomeworkMsg("learner.lesson.homework");
  const tm = useTranslations("mobile.pages.homework");
  const offer = useTranslations("familyOfferCopy");
  const tFull = useTranslations();
  const { locale } = useLocale();
  const errorText = useErrorText();
  const learnerId = useSessionUserId();
  const ta = useTranslations("homeworkHelperAvailability.intake");
  // LJ-D4 (E2E-02): photos are offered only once tutor-svc said they can be
  // read now. While the read loads, or when it fails, there is no camera or
  // gallery control and the learner is led to typed entry.
  const capabilities = useHomeworkCapabilities(learnerId);
  const photoReadable = capabilities.kind === "ready" && capabilities.capabilities.photoReading;
  const photoOff = capabilities.kind !== "loading" && !photoReadable;

  // §10 composition from the SHARED contract, over the D0 safe resolution:
  // while the profile is loading/failed the capture uses the cached envelope's
  // profile, else the SUPPORTED composition · the safer-not-less-supported
  // default the server DTO also uses. Never the retired standard fallback.
  const learner = useData(() => api.getLearner(learnerId), [learnerId], undefined as never);
  const resolution = useLearnerPresentationResolution(learnerId, learner);
  const pres = homeworkCapturePresentation(resolution.profile ?? "supported");

  const past = useData<HomeworkAssignment[]>(() => api.listHomework(learnerId), [learnerId], []);
  const runs = useData<LessonRun[]>(() => api.listLessonRuns(learnerId), [learnerId], []);
  const eng = useData<LearnerEngagement | undefined>(() => api.getLearnerEngagement(learnerId), [learnerId], undefined as never);

  const [screen, setScreen] = React.useState<Screen>({ kind: "capture" });
  const [inlineError, setInlineError] = React.useState<string | null>(null);
  const [text, setText] = React.useState("");
  const [sendingTyped, setSendingTyped] = React.useState(false);
  const [typedError, setTypedError] = React.useState<"typedSendError" | "typedNoQuestion" | "continueLoadError" | null>(null);
  const [detecting, setDetecting] = React.useState(false);
  const [detected, setDetected] = React.useState<HomeworkIntakeResult | null>(null);
  const [confirmingDetected, setConfirmingDetected] = React.useState(false);
  const [correcting, setCorrecting] = React.useState(false);
  const [confirmingUpload, setConfirmingUpload] = React.useState(false);
  const [correctionUnavailable, setCorrectionUnavailable] = React.useState(false);
  const [supportedSubjects, setSupportedSubjects] = React.useState<string[] | null>(null);
  const [recognizedQuestions, setRecognizedQuestions] = React.useState<HomeworkRecognizedQuestion[]>([]);
  const [selectedItemNumbers, setSelectedItemNumbers] = React.useState<string[]>([]);
  const [focusQuestionIndex, setFocusQuestionIndex] = React.useState<number | null>(
    Number.isInteger(highlightItemIndex) ? highlightItemIndex : null,
  );
  const [recognitionReloadToken, setRecognitionReloadToken] = React.useState(0);
  const [artifactReloadToken, setArtifactReloadToken] = React.useState(0);
  const [capturePermissionDenied, setCapturePermissionDenied] = React.useState(false);
  const [forceTypedAlternative, setForceTypedAlternative] = React.useState(false);
  const [artifactPreview, setArtifactPreview] = React.useState<{
    status: "loading" | "ready" | "unavailable";
    mimeType?: string;
    imageSrc?: string;
    openUri?: string;
    fileName?: string;
  } | null>(null);
  const [discoveryGate, setDiscoveryGate] = React.useState<"hold" | "unavailable" | null>(null);
  const discoveryRetryRef = React.useRef<() => void>(() => {});
  /** The last picked page, retained in memory with its stable idempotencyKey for an honest retry. */
  const heldRef = React.useRef<{
    base64: string;
    mimeType: string;
    idempotencyKey: string;
    sourceFileName?: string;
    sourceFileUri?: string;
  } | null>(null);
  const busyRef = React.useRef(false);
  const typedRequest = React.useRef<{ learnerId: string; text: string; key: string; assignment?: HomeworkAssignment } | null>(null);
  const activeLearner = React.useRef<string | null>(learnerId);
  React.useEffect(() => {
    activeLearner.current = learnerId;
    return () => { activeLearner.current = null; };
  }, [learnerId]);
  const confirmingDetectedRef = React.useRef(false);
  const correctionBusyRef = React.useRef(false);
  const confirmUploadBusyRef = React.useRef(false);
  const correctionKeyRef = React.useRef<{ assignmentId: string; signature: string; version: number; key: string } | null>(null);

  React.useEffect(() => {
    if (!initialAssignmentId || !past.data) return;
    const assignment = past.data.find((item) => item.id === initialAssignmentId);
    if (assignment) setScreen({ kind: "review", assignment });
  }, [initialAssignmentId, past.data]);
  const textRef = React.useRef<TextInput>(null);

  const chipLabel = React.useCallback(
    (domainKey: string, fallback: string, legacyKey?: string): string => {
      if (legacyKey) return t(legacyKey);
      const k = `domain.${domainKey}`;
      const translated = t(k);
      return translated === k ? fallback : translated;
    },
    [t],
  );

  /* ---------------- unmetered OCR recognition preview (HWI-03 / MHW-07) ---------------- */
  const reviewAssignmentId = screen.kind === "review" ? screen.assignment.id : null;
  React.useEffect(() => {
    if (!reviewAssignmentId) {
      setRecognizedQuestions([]);
      return;
    }
    if (!("getHomeworkRecognition" in api) || typeof api.getHomeworkRecognition !== "function") {
      return;
    }
    let alive = true;
    const read = async () => {
      try {
        const res = await api.getHomeworkRecognition(reviewAssignmentId);
        if (!alive) return;
        const discovery = res.status === "error" ? discoveryFailure(res.error) : null;
        if (discovery) {
          discoveryRetryRef.current = () => void read();
          setDiscoveryGate(discovery);
          return;
        }
        if (res.status !== "success" || !res.data) return;
        const normalized = normalizeRecognitionQuestions(res.data);
        setRecognizedQuestions(normalized);
        setScreen((current) =>
          current.kind === "review" && current.assignment.id === reviewAssignmentId
            ? {
                kind: "review",
                assignment: {
                  ...current.assignment,
                  version: res.data!.currentVersion ?? res.data!.version ?? current.assignment.version,
                  confirmation: res.data!.confirmation,
                  artifactId: res.data!.artifactId ?? current.assignment.artifactId,
                },
              }
            : current,
        );
      } catch {
        // Optional unmetered preview read; workspace still shows every problem.
      }
    };
    void read();
    return () => {
      alive = false;
    };
  }, [reviewAssignmentId, recognitionReloadToken]);

  const reviewArtifactId = screen.kind === "review"
    ? screen.assignment.confirmation?.contract === "homework-confirmation/1"
      ? screen.assignment.confirmation.source.artifactId ?? screen.assignment.artifactId
      : null
    : null;
  const reviewFileName = screen.kind === "review" ? screen.assignment.sourceFileName : undefined;
  React.useEffect(() => {
    if (!reviewAssignmentId || !reviewArtifactId) {
      setArtifactPreview(null);
      return;
    }
    let alive = true;
    setArtifactPreview({ status: "loading" });
    const read = async () => {
      try {
        const result = await api.getHomeworkArtifact(reviewAssignmentId);
        if (!alive) return;
        const discovery = result.status === "error" ? discoveryFailure(result.error) : null;
        if (discovery) {
          discoveryRetryRef.current = () => void read();
          setDiscoveryGate(discovery);
          return;
        }
        if (result.status !== "success" || !result.data?.contentBase64) {
          setArtifactPreview({ status: "unavailable" });
          if (result.status === "error") {
            setInlineError(errorText(result.error, tFull("learner.lesson.homework.confirmationOriginalPageUnavailable")));
          }
          return;
        }
        const { mimeType, contentBase64 } = result.data;
        if (mimeType.startsWith("image/")) {
          setArtifactPreview({
            status: "ready",
            mimeType,
            imageSrc: `data:${mimeType};base64,${contentBase64}`,
          });
          return;
        }
        if (mimeType === "application/pdf" && FileSystem.cacheDirectory) {
          const safeId = reviewAssignmentId.replace(/[^a-zA-Z0-9_-]/g, "_");
          const openUri = `${FileSystem.cacheDirectory}homework-${safeId}.pdf`;
          await FileSystem.writeAsStringAsync(openUri, contentBase64, {
            encoding: FileSystem.EncodingType.Base64,
          });
          if (alive) {
            setArtifactPreview({
              status: "ready",
              mimeType,
              openUri,
              fileName: reviewFileName,
            });
          }
          return;
        }
        setArtifactPreview({ status: "unavailable" });
      } catch {
        if (alive) setArtifactPreview({ status: "unavailable" });
      }
    };
    void read();
    return () => {
      alive = false;
    };
  }, [reviewAssignmentId, reviewArtifactId, reviewFileName, artifactReloadToken]);

  /* ---------------- photo / gallery → tutor-svc OCR ---------------- */

  /** One real upload attempt → the screen it truthfully lands on. */
  const upload = React.useCallback(
    async (held: {
      base64: string;
      mimeType: string;
      idempotencyKey: string;
      sourceFileName?: string;
      sourceFileUri?: string;
    }): Promise<Screen> => {
      const res = await api.uploadHomework(
        learnerId,
        { imageBase64: held.base64, mimeType: held.mimeType, confirmationContract: "homework-confirmation/1" },
        { idempotencyKey: held.idempotencyKey },
      );
      const discovery = res.status === "error" ? discoveryFailure(res.error) : null;
      if (discovery) {
        discoveryRetryRef.current = () => void sendImage(
          held.base64,
          held.mimeType,
          held.idempotencyKey,
          held.sourceFileName && held.sourceFileUri
            ? { name: held.sourceFileName, uri: held.sourceFileUri }
            : undefined,
        );
        setDiscoveryGate(discovery);
        return { kind: "capture" };
      }
      if (res.status === "success") {
        const assignment = res.data;
        if (!assignment?.id || assignment.status === "FAILED" || (assignment.problemCount ?? 0) === 0) {
          return { kind: "ocrError" };
        }
        heldRef.current = null;
        return {
          kind: "review",
          assignment: {
            ...assignment,
            ...(held.sourceFileName ? { sourceFileName: held.sourceFileName } : {}),
            ...(held.sourceFileUri ? { sourceFileUri: held.sourceFileUri } : {}),
          },
        };
      }
      const accessBlock = uploadAccessBlock(res.error);
      if (accessBlock) return accessBlock;
      const code = res.error?.code ?? "";
      if (SERVICE_ABSENT.has(code)) return { kind: "unavailable" };
      if (code === "SVC_502") return { kind: "ocrError" };
      return { kind: "capture" };
    },
    [learnerId],
  );

  const sendImage = React.useCallback(
    async (
      base64?: string,
      mimeType?: string,
      existingKey?: string,
      sourceFile?: { name: string; uri: string },
    ) => {
      if (!base64 || busyRef.current || confirmingDetectedRef.current) return;
      const held = {
        base64,
        mimeType: mimeType ?? "image/jpeg",
        idempotencyKey: existingKey ?? nextRequestKey("hw-upload"),
        ...(sourceFile ? { sourceFileName: sourceFile.name, sourceFileUri: sourceFile.uri } : {}),
      };
      heldRef.current = held;
      setInlineError(null);
      setTypedError(null);
      busyRef.current = true;
      setScreen({ kind: "processing" });
      let next: Screen;
      try {
        next = await upload(held);
      } catch {
        next = { kind: "capture" };
      } finally {
        busyRef.current = false;
      }
      if (activeLearner.current !== learnerId) return;
      if (next.kind === "capture") setInlineError(t("uploadError"));
      setScreen(next);
    },
    [learnerId, t, upload],
  );

  const takePhoto = async () => {
    if (!photoReadable) return;
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setCapturePermissionDenied(true);
      setForceTypedAlternative(true);
      setInlineError(tm("cameraAccess"));
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.6 });
    if (!res.canceled) {
      setCapturePermissionDenied(false);
      await sendImage(res.assets[0]?.base64 ?? undefined, res.assets[0]?.mimeType ?? undefined);
    }
  };
  const pickPhoto = async () => {
    if (!photoReadable) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setCapturePermissionDenied(true);
      setForceTypedAlternative(true);
      setInlineError(tm("photoAccess"));
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.6 });
    if (!res.canceled) {
      setCapturePermissionDenied(false);
      await sendImage(res.assets[0]?.base64 ?? undefined, res.assets[0]?.mimeType ?? undefined);
    }
  };
  const pickFile = async () => {
    const selected = await DocumentPicker.getDocumentAsync({
      // Without photo reading only a PDF with a text layer can be read.
      type: photoReadable ? ["image/*", "application/pdf"] : ["application/pdf"],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (selected.canceled || !selected.assets[0]) return;
    try {
      const asset = selected.assets[0];
      const base64 = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      setCapturePermissionDenied(false);
      await sendImage(
        base64,
        asset.mimeType ?? (asset.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg"),
        undefined,
        { name: asset.name, uri: asset.uri },
      );
    } catch {
      setInlineError(t("uploadError"));
    }
  };

  /** "Retake" means the camera only while photos can be read; otherwise a PDF. */
  const retakeOrUpload = () => void (photoReadable ? takePhoto() : pickFile());

  /* ---------------- typed text → saved assignment; subject chip → local intake ---------------- */

  const sendTyped = async () => {
    const value = text.trim();
    if (!value || busyRef.current || confirmingDetectedRef.current || activeLearner.current !== learnerId) return;
    if (typedRequest.current?.learnerId !== learnerId || typedRequest.current.text !== value) {
      typedRequest.current = { learnerId, text: value, key: nextRequestKey("hw-typed") };
    }
    const request = typedRequest.current;
    busyRef.current = true;
    setSendingTyped(true);
    setTypedError(null);
    setInlineError(null);
    setDetected(null);
    try {
      const result = request.assignment
        ? { status: "success" as const, data: request.assignment }
        : await api.uploadHomework(
            learnerId,
            { textInput: value, confirmationContract: "homework-confirmation/1" },
            { idempotencyKey: request.key },
          );
      if (activeLearner.current !== learnerId) return;
      if (result.status !== "success") {
        const discovery = discoveryFailure(result.error);
        const accessBlock = uploadAccessBlock(result.error);
        if (discovery) {
          discoveryRetryRef.current = () => void sendTyped();
          setDiscoveryGate(discovery);
        } else if (accessBlock) {
          setScreen(accessBlock.kind === "minutesPaused" ? { ...accessBlock, typedDraft: true } : accessBlock);
        } else {
          setTypedError("typedSendError");
        }
        return;
      }
      const assignment = result.data;
      if (typeof assignment?.id !== "string" || !assignment.id) {
        setTypedError("typedSendError");
        return;
      }
      if (assignment.status === "FAILED" || assignment.problemCount === 0) {
        typedRequest.current = null;
        setTypedError("typedNoQuestion");
        return;
      }
      let confirmation = typedConfirmation(assignment);
      if (!confirmation) {
        // The assignment is already saved. Retry its unmetered read if its
        // question bindings are temporarily unavailable.
        request.assignment = assignment;
        const preview = await api.getHomeworkRecognition(assignment.id);
        if (activeLearner.current !== learnerId) return;
        if (preview.status === "success" && preview.data?.assignmentId === assignment.id) {
          if (preview.data.status === "CANCELLED") {
            typedRequest.current = null;
            setScreen({ kind: "cancelled" });
            return;
          }
          confirmation = typedConfirmation(assignment, preview.data.confirmation ?? null);
        }
      }
      if (!confirmation) {
        setTypedError("continueLoadError");
        return;
      }
      typedRequest.current = null;
      if (confirmation.items.some((item) => item.status === "unconfirmed")) {
        setRecognizedQuestions(normalizeRecognitionQuestions({ confirmation }));
        setScreen({ kind: "review", assignment: { ...assignment, confirmation, version: confirmation.assignmentVersion } });
        return;
      }
      const confirmedItems = confirmation.items.map(({ itemNumber, questionIndex, questionId, questionRevision }) => ({
        itemNumber, questionIndex, questionId, questionRevision,
      }));
      openWorkspace(assignment.id, confirmedItems);
    } catch {
      if (activeLearner.current === learnerId) {
        setTypedError(request.assignment ? "continueLoadError" : "typedSendError");
      }
    } finally {
      busyRef.current = false;
      if (activeLearner.current !== null) setSendingTyped(false);
    }
  };

  const detect = async (subject: string) => {
    if (busyRef.current || confirmingDetectedRef.current) return;
    busyRef.current = true;
    setDetecting(true);
    setInlineError(null);
    setTypedError(null);
    try {
      const result = await lessonShellHomeworkIntake({ learnerId, subject });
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
        setInlineError(errorText(result.error, t("uploadError")));
      }
    } catch {
      setInlineError(t("uploadError"));
    } finally {
      busyRef.current = false;
      setDetecting(false);
    }
  };

  const applyUploadCorrection = async (patch: {
    subject?: string;
    questionEdits?: Array<{ questionIndex: number; text: string; choices?: string[]; visualSupports?: string[] }>;
  }): Promise<boolean> => {
    if (screen.kind !== "review" || correctionBusyRef.current) return false;
    const assignment = screen.assignment;
    const version = typeof assignment.version === "number" ? assignment.version : 0;
    const signature = JSON.stringify(patch);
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
        key: nextRequestKey("homework-correction"),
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
          ...(patch.subject ? { subject: patch.subject } : {}),
          ...(patch.questionEdits ? { questionEdits: patch.questionEdits } : {}),
        },
        request.key,
      );
      const discovery = result.status === "error" ? discoveryFailure(result.error) : null;
      if (discovery) {
        discoveryRetryRef.current = () => void applyUploadCorrection(patch);
        setDiscoveryGate(discovery);
        return false;
      }
      if (result.status === "success") {
        const corrected = result.data;
        if (!corrected || corrected.assignmentId !== assignment.id) {
          setInlineError(t("reviewCorrectionFailure"));
          return false;
        }
        correctionKeyRef.current = null;
        const normalizedUpdated = normalizeRecognitionQuestions(corrected);
        if (normalizedUpdated.length > 0) {
          setRecognizedQuestions(normalizedUpdated);
        } else if (patch.questionEdits?.length) {
          setRecognizedQuestions((prev) =>
            prev.map((q) => {
              const edit = patch.questionEdits?.find((c) => c.questionIndex === q.index);
              return edit ? { ...q, text: edit.text, promptText: edit.text, choices: edit.choices ?? [], visualSupports: edit.visualSupports ?? [], corrected: true, editedByLearner: true } : q;
            }),
          );
        }
        setSelectedItemNumbers((current) =>
          current.filter((itemNumber) => !corrected.questionsChanged?.includes(itemNumber)),
        );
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
                confirmation: corrected.confirmation ?? null,
              },
            }
          : current);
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
        const latest = refreshed?.status === "success" && refreshed.data
          ? refreshed.data.find((item) => item.id === assignment.id)
          : undefined;
        if (!latest) {
          setInlineError(t("reviewCorrectionFailure"));
          return false;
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
        setInlineError(t("reviewCorrectionStale"));
        setRecognitionReloadToken((value) => value + 1);
      } else if (result.error?.code === "subject_not_supported_for_upload") {
        setSupportedSubjects(Array.isArray(details.supportedSubjects)
          ? details.supportedSubjects.filter((value): value is string => typeof value === "string")
          : []);
        setInlineError(t("reviewSubjectUnsupported"));
      } else {
        setInlineError(t("reviewCorrectionFailure"));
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

  const correctSubject = async (subject: string) => {
    await applyUploadCorrection({ subject });
  };

  const correctQuestionWording = async (
    index: number,
    edit: { text: string; choices: string[]; visualSupports: string[] },
  ) => {
    const trimmed = edit.text.trim();
    if (!trimmed) return false;
    return applyUploadCorrection({
      questionEdits: [{
        questionIndex: index,
        text: trimmed,
        choices: edit.choices,
        visualSupports: edit.visualSupports,
      }],
    });
  };

  const confirmUploadReview = async (assignment: HomeworkAssignment & { correction?: HomeworkCorrection }) => {
    if (confirmUploadBusyRef.current || correctionBusyRef.current) return;
    confirmUploadBusyRef.current = true;
    setConfirmingUpload(true);
    let navigated = false;
    let confirmedItemsForNavigation: Array<{ itemNumber: string; questionIndex: number; questionId: string; questionRevision: number }> = [];
    try {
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
          setInlineError(t("confirmationCheckRequired"));
          return;
        }
        if (pending.length === 0) {
          confirmedItemsForNavigation = confirmation.items
            .filter((item) => item.status === "confirmed")
            .map((item) => ({
              itemNumber: item.itemNumber,
              questionIndex: item.questionIndex,
              questionId: item.questionId,
              questionRevision: item.questionRevision,
            }));
        } else {
          const result = await api.confirmHomeworkQuestions(assignment.id, {
            learnerId,
            expectedVersion: confirmation.assignmentVersion,
            ...(confirmation.source.artifactId ? { artifactId: confirmation.source.artifactId } : {}),
            ...(selected.length === pending.length
              ? { all: true }
              : { items: selected.map((item) => ({ itemIndex: item.questionIndex })) }),
          });
          if (result.status === "success" && result.data) {
            const confirmedByItemNumber = new Map(
              [
                ...confirmation.items
                  .filter((item) => item.status === "confirmed")
                  .map((item) => ({
                    itemNumber: item.itemNumber,
                    questionIndex: item.questionIndex,
                    questionId: item.questionId,
                    questionRevision: item.questionRevision,
                  })),
                ...result.data.confirmed.map((item) => ({
                  itemNumber: item.itemNumber,
                  questionIndex: item.questionIndex,
                  questionId: item.questionId,
                  questionRevision: item.questionRevision,
                })),
              ].map((item) => [item.itemNumber, item] as const),
            );
            confirmedItemsForNavigation = [...confirmedByItemNumber.values()].sort(
              (left, right) => left.questionIndex - right.questionIndex,
            );
            setScreen((current) => current.kind === "review" && current.assignment.id === assignment.id
              ? {
                  kind: "review",
                  assignment: {
                    ...current.assignment,
                    version: result.data!.assignmentVersion,
                    confirmation: result.data!.confirmation,
                  },
                }
              : current);
          } else {
            const details = (result.error?.details ?? {}) as Record<string, unknown>;
            const code = typeof details.code === "string" ? details.code : result.error?.code ?? "";
            if (code === "assignment_cancelled") {
              setScreen({ kind: "cancelled" });
              return;
            }
            if (code === "nothing_to_confirm") {
              confirmedItemsForNavigation = confirmation.items.map((item) => ({
                itemNumber: item.itemNumber,
                questionIndex: item.questionIndex,
                questionId: item.questionId,
                questionRevision: item.questionRevision,
              }));
            } else if (code === "stale_version" || code === "artifact_mismatch" || code === "invalid_question_index") {
              setRecognitionReloadToken((value) => value + 1);
              if (code === "artifact_mismatch") {
                setArtifactReloadToken((value) => value + 1);
                setInlineError(t("confirmationArtifactChanged"));
              } else if (code === "invalid_question_index") {
                setInlineError(t("confirmationQuestionsReloaded"));
              } else {
                setInlineError(t("confirmationStale"));
              }
              return;
            } else if (code === "question_empty") {
              const itemNumber = typeof details.itemNumber === "string" ? details.itemNumber : "";
              setFocusQuestionIndex(confirmation.items.find((item) => item.itemNumber === itemNumber)?.questionIndex ?? null);
              setInlineError(t("confirmationAddQuestionText"));
              return;
            } else if (
              code === "NETWORK" ||
              code === "SERVICE_UNREACHABLE" ||
              code === "SVC_502" ||
              code === "SVC_503" ||
              code === "SVC_504"
            ) {
              setInlineError(t("confirmationNetwork"));
              return;
            } else if (code === "SVC_403" || code === "FORBIDDEN" || code === "403") {
              setInlineError(t("confirmationAccessDenied"));
              return;
            } else {
              setInlineError(errorText(result.error, t("uploadError")));
              return;
            }
          }
        }
        if (!assignment.correction) {
          openWorkspace(assignment.id, confirmedItemsForNavigation);
          navigated = true;
          return;
        }
      }
      if (!assignment.correction) {
        openWorkspace(assignment.id, confirmedItemsForNavigation);
        navigated = true;
        return;
      }
      const correction = assignment.correction;
      // Only route directly to TutorStage when subject changed away from uploaded worksheet workspace;
      // if question wording was corrected without a missing intakeId, confirm intakeId before staging.
      const confirmed = await confirmHomeworkIntake(correction.intakeId);
      const discovery = confirmed.status === "error" ? discoveryFailure(confirmed.error) : null;
      if (discovery) {
        discoveryRetryRef.current = () => void confirmUploadReview(assignment);
        setDiscoveryGate(discovery);
        return;
      }
      if (confirmed.status !== "success" || confirmed.data?.status !== "confirmed") {
        setInlineError(errorText(confirmed.error, t("uploadError")));
        return;
      }
      const params = new URLSearchParams({
        mode: "homework",
        assignmentId: correction.assignmentId,
        assignmentVersion: String(correction.version),
        intakeId: correction.intakeId,
      });
      if (confirmedItemsForNavigation.length > 0) {
        params.set("confirmedItems", JSON.stringify(confirmedItemsForNavigation));
      }
      navigate("stage", {
        intent: navIntent({
          canonicalPath: `/learner/stage/${encodeURIComponent(correction.tutorSlug)}?${params.toString()}`,
          role: "learner",
          screen: "stage",
          params: {
            tutorId: correction.tutorSlug,
            assignmentId: correction.assignmentId,
            assignmentVersion: String(correction.version),
            intakeId: correction.intakeId,
          },
          query: {
            mode: "homework",
            assignmentId: correction.assignmentId,
            assignmentVersion: String(correction.version),
            intakeId: correction.intakeId,
          },
          mode: "homework",
          parentDestination: "homework",
        }),
        stageTutor: correction.tutorSlug,
      });
      navigated = true;
    } catch {
      setInlineError(errorText(null, t("uploadError")));
    } finally {
      if (!navigated) {
        confirmUploadBusyRef.current = false;
        setConfirmingUpload(false);
      }
    }
  };

  const startShell = async () => {
    if (!detected || busyRef.current || confirmingDetectedRef.current) return;
    // MHW-02 / D05: NEVER navigate to a bare /learner/stage/<tutor>?mode=homework
    // URL without a confirmed intakeId —TutorStage rejects missing intakeId with 400.
    if (!detected.intakeId) {
      setInlineError(errorText(null, t("uploadError")));
      return;
    }
    confirmingDetectedRef.current = true;
    setConfirmingDetected(true);
    let navigated = false;
    try {
      const confirmed = await confirmHomeworkIntake(detected.intakeId);
      const discovery = confirmed.status === "error" ? discoveryFailure(confirmed.error) : null;
      if (discovery) {
        discoveryRetryRef.current = () => void startShell();
        setDiscoveryGate(discovery);
        return;
      }
      if (confirmed.status !== "success" || confirmed.data?.status !== "confirmed") {
        setInlineError(errorText(confirmed.error, t("uploadError")));
        return;
      }
      const intakeId = detected.intakeId;
      navigate("stage", {
        intent: navIntent({
          canonicalPath: `/learner/stage/${detected.tutorSlug}?mode=homework&intakeId=${encodeURIComponent(intakeId)}`,
          role: "learner",
          screen: "stage",
          params: { tutorId: detected.tutorSlug, intakeId },
          query: { mode: "homework", intakeId },
          mode: "homework",
          parentDestination: "homework",
        }),
        stageTutor: detected.tutorSlug,
      });
      navigated = true;
    } catch {
      setInlineError(errorText(null, t("uploadError")));
    } finally {
      if (!navigated) {
        confirmingDetectedRef.current = false;
        setConfirmingDetected(false);
      }
    }
  };

  const goCapture = () => {
    setDetected(null);
    setInlineError(null);
    setTypedError(null);
    setScreen({ kind: "capture" });
  };
  const startTypedNewTask = () => {
    setText("");
    goCapture();
    requestAnimationFrame(() => textRef.current?.focus());
  };

  const openWorkspace = (
    assignmentId: string,
    confirmedItems: Array<{ itemNumber: string; questionIndex: number; questionId: string; questionRevision: number }> = [],
  ) => {
    const serialized = JSON.stringify(confirmedItems);
    navigate("homework-session", {
      intent: navIntent({
        canonicalPath: `/learner/homework/${encodeURIComponent(assignmentId)}${confirmedItems.length ? `?confirmedItems=${encodeURIComponent(serialized)}` : ""}`,
        role: "learner",
        screen: "homework-session",
        params: { assignmentId, ...(confirmedItems.length ? { confirmedItems: serialized } : {}) },
        query: confirmedItems.length ? { confirmedItems: serialized } : {},
        parentDestination: "homework",
      }),
    });
  };

  /* ---------------- capture options (order is the contract's) ---------------- */

  const allOptions = [
    ...(photoReadable
      ? [
          { id: "photo", icon: "notes", label: t("optPhoto"), sub: t("optPhotoSub"), onPress: () => void takePhoto() },
          { id: "gallery", icon: "resources", label: t("optGallery"), sub: t("optGallerySub"), onPress: () => void pickPhoto() },
        ]
      : []),
    ...(pres.showTypedPath
      ? [{
          id: "type",
          icon: "stages",
          label: t("optType"),
          sub: t("optTypeSub"),
          onPress: () => {
            setInlineError(null);
            textRef.current?.focus();
          },
        }]
      : []),
  ];
  const options = allOptions.slice(0, pres.maxOptions);
  const captureBusy = sendingTyped || detecting || confirmingDetected;
  const typedDisabled = captureBusy || !text.trim();
  const typedEntry = pres.showTypedPath || forceTypedAlternative ? (
    <View style={s.typedRow}>
      <View style={s.typedField}>
        <MobileField
          label={t("describePlaceholder")}
          ref={textRef}
          value={text}
          onChangeText={(value) => {
            setText(value);
            setTypedError(null);
          }}
          editable={!captureBusy}
          placeholder=""
          placeholderTextColor={C.warmInkFaint}
          accessibilityLabel={t("describePlaceholder")}
          multiline
          style={[s.typedInput, { maxHeight: 120 }]}
          testID="homework-typed-intake"
        />
      </View>
      <Pressable
        onPress={() => void sendTyped()}
        disabled={typedDisabled}
        accessibilityRole="button"
        accessibilityLabel={t("typedSend")}
        accessibilityState={{ disabled: typedDisabled, busy: sendingTyped }}
        testID="homework-typed-send"
        style={[s.typedSend, typedDisabled && s.dim]}
      >
        <Text style={s.typedSendText}>→</Text>
      </Pressable>
    </View>
  ) : null;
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

  const subjectLabel = (detectedSubject: string | null | undefined): string => {
    if (!detectedSubject) return t("subjectLabelOther");
    const upper = detectedSubject.trim().toUpperCase();
    const key = DETECTED_SUBJECT_LABEL_KEY[upper];
    if (key) return t(key);
    const resolved = resolveHomeworkStudioDomain({ detectedSubject, subject: detectedSubject });
    return chipLabel(resolved.domainKey, resolved.label, LEGACY_CHIP_LABEL_KEY[resolved.domainKey]);
  };

  return (
    <MobileThemeProvider tone="learner">
    <View style={s.root} testID="homework-root">
      <MobileHeader
        title={t("title")}
        onBack={() => setAppScreen("home")}
        trailing={eng.data ? (
          <View style={s.starPill} accessibilityLabel={tm("starsLabel", { stars: eng.data.stars })}>
            <Icon name="rewards" size={16} color={C.teal} />
            <Text style={s.starPillText}>{eng.data.stars}</Text>
          </View>
        ) : undefined}
      />
      <View style={[s.page, tablet && { maxWidth: 640 }]}>
        <Text style={s.promise}>{t("promise")}</Text>

        {/* §4.2 journey strip · hidden on the sub-lock screen, per spec. */}
        {screen.kind !== "subLock" ? <HomeworkPhaseBar phase={phase} /> : null}

        {screen.kind === "processing" ? (
          <View style={[s.card, s.processing]} accessibilityLiveRegion="polite" testID="homework-processing">
            <View style={s.processingThumb}>
              <Icon name="notes" size={20} color={C.warmInk} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.cardTitle}>{t("processingTitle")}</Text>
              <Text style={s.cardBody}>{t("processingBody")}</Text>
            </View>
            <ActivityIndicator color={C.primary} />
          </View>
        ) : null}

        {screen.kind === "review" ? (
          <ReviewCheck
            assignment={screen.assignment}
            recognizedQuestions={recognizedQuestions}
            showTypedPath={pres.showTypedPath}
            detecting={detecting || correcting}
            errorText={inlineError}
            correctionUnavailable={correctionUnavailable}
            confirming={confirmingUpload}
            supportedSubjects={supportedSubjects}
            selectedItemNumbers={selectedItemNumbers}
            focusQuestionIndex={focusQuestionIndex}
            artifactPreview={artifactPreview}
            vars={pres.vars}
            subjectLabel={subjectLabel}
            chipLabel={chipLabel}
            onConfirm={() => void confirmUploadReview(screen.assignment)}
            onOpenOriginal={() => {
              if (artifactPreview?.openUri) void Linking.openURL(artifactPreview.openUri);
            }}
            onRetake={retakeOrUpload}
            onTypeInstead={startTypedNewTask}
            onPickSubject={(subject) => void correctSubject(subject)}
            onToggleConfirmationItem={(itemNumber, checked) =>
              setSelectedItemNumbers((current) =>
                checked
                  ? current.includes(itemNumber) ? current : [...current, itemNumber]
                  : current.filter((existing) => existing !== itemNumber),
              )
            }
            onSaveQuestion={correctQuestionWording}
          />
        ) : null}

        {screen.kind === "cancelled" ? (
          <View style={s.card} accessibilityLiveRegion="polite" testID="homework-assignment-cancelled">
            <Text style={s.cardTitle} accessibilityRole="header">{t("confirmationCancelledTitle")}</Text>
            <Text style={s.cardBody}>{t("confirmationCancelledBody")}</Text>
            <Pressable onPress={goCapture} accessibilityRole="button" style={s.primary}>
              <Text style={s.primaryText}>{t("confirmationBack")}</Text>
            </Pressable>
          </View>
        ) : null}

        {screen.kind === "ocrError" ? (
          <View style={[s.card, s.centerCard]} testID="homework-ocr-error">
            <Image source={CLOUD} style={{ width: 90, height: 70, opacity: 0.9 }} resizeMode="contain" accessibilityElementsHidden />
            <Text style={[s.cardTitle, { fontSize: homeworkHeadingSize(pres.vars.h2), textAlign: "center" }]} accessibilityRole="header">{t("ocrErrTitle")}</Text>
            <Text style={[s.cardBody, { textAlign: "center" }]}>{t("ocrErrBody")}</Text>
            <Pressable onPress={retakeOrUpload} accessibilityRole="button" style={[s.primary, { alignSelf: "stretch" }]}>
              <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: pres.vars.ctaHeight }]}>
                <Text style={[s.primaryText, { fontSize: homeworkActionSize(pres.vars.ctaFont) }]}>{photoReadable ? t("ocrErrRetake") : ta("choosePdf")}</Text>
              </LinearGradient>
            </Pressable>
            <Pressable onPress={goCapture} accessibilityRole="button" style={[s.softBtn, { minHeight: 48, alignSelf: "stretch" }]}>
              <Text style={s.softBtnText}>{pres.showTypedPath ? t("ocrErrType") : t("ocrErrPick")}</Text>
            </Pressable>
          </View>
        ) : null}

        {screen.kind === "unavailable" ? (
          <View style={[s.card, s.centerCard]} testID="homework-unavailable">
            <Icon name="notes" size={32} color={C.teal} />
            <Text style={[s.cardTitle, { fontSize: homeworkHeadingSize(pres.vars.h2), textAlign: "center" }]} accessibilityRole="header">{t("unavailableTitle")}</Text>
            <Text style={[s.cardBody, { textAlign: "center" }]}>{t("unavailableBody")}</Text>
            {heldRef.current ? (
              <Pressable
                onPress={() => {
                  const held = heldRef.current;
                  if (held) void sendImage(held.base64, held.mimeType, held.idempotencyKey);
                }}
                accessibilityRole="button"
                style={[s.primary, { alignSelf: "stretch" }]}
              >
                <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: pres.vars.ctaHeight }]}>
                  <Text style={[s.primaryText, { fontSize: homeworkActionSize(pres.vars.ctaFont) }]}>{t("unavailableRetry")}</Text>
                </LinearGradient>
              </Pressable>
            ) : null}
            <Pressable onPress={goCapture} accessibilityRole="button" style={[s.softBtn, { minHeight: 48, alignSelf: "stretch" }]}>
              <Text style={s.softBtnText}>{pres.showTypedPath ? t("unavailableAlt") : t("unavailableAltPick")}</Text>
            </Pressable>
          </View>
        ) : null}

        {screen.kind === "subLock" ? (
          <SubLockCard
            learnerId={learnerId}
            detectedSubject={screen.detectedSubject}
            vars={pres.vars}
            subjectLabel={subjectLabel}
            onPickAnother={goCapture}
          />
        ) : null}

        {screen.kind === "minutesPaused" ? (
          <View
            testID="homework-minutes-paused-card"
            style={{
              backgroundColor: C.card,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: C.border,
              padding: 18,
              gap: 10,
            }}
          >
            <Text style={{ fontFamily: FONT.heading, fontSize: 18, fontWeight: "700", color: C.ink }}>
              {offer("homeworkPaused")}
            </Text>
            {!screen.typedDraft ? (
              <Text style={{ fontFamily: FONT.body, fontSize: 14, color: C.ink2, lineHeight: 20 }}>
                {screen.resetAt
                  ? offer("homeworkReset", { date: new Date(screen.resetAt).toLocaleDateString(locale) })
                  : offer("homeworkResetUnknown")}
              </Text>
            ) : null}
            <Pressable
              onPress={() => setAppScreen("home")}
              accessibilityRole="button"
              testID="homework-paused-regular-lessons"
              style={{
                minHeight: 48,
                borderRadius: 14,
                backgroundColor: C.primary,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 16,
              }}
            >
              <Text style={{ fontFamily: FONT.body, fontSize: 15, fontWeight: "700", color: C.white }}>
                {offer("regularLessons")}
              </Text>
            </Pressable>
            <Pressable
              onPress={goCapture}
              accessibilityRole="button"
              style={{
                minHeight: 44,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: C.border,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 16,
              }}
            >
              <Text style={{ fontFamily: FONT.body, fontSize: 14, fontWeight: "700", color: C.ink }}>
                {screen.typedDraft ? t("confirmationBack") : offer("savedNotes")}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {screen.kind === "capture" ? (
          <>
            {/* §5.16 resume · REAL in-flight assignments continue first; failed listHomework surfaces retry (HWI-06). */}
            <ContinueAssignments
              assignments={past.data ?? []}
              error={past.status === "error" || Boolean(past.error)}
              onRetry={past.reload}
              ctaHeight={pres.vars.ctaHeight}
              onOpen={openWorkspace}
            />

            {/* D05: teacher assignments reuse the same list as learner home. */}
            <AssignedToYou
              learnerId={learnerId}
              locale={locale}
              t={tFull}
              onStart={(a, slug) =>
                navigate("stage", {
                  intent: navIntent({
                    canonicalPath: `/learner/stage/${slug}?mode=homework&assignmentId=${a.id}&assignmentVersion=${a.version}`,
                    role: "learner",
                    screen: "stage",
                    params: { tutorId: slug, assignmentId: a.id, assignmentVersion: String(a.version) },
                    query: { mode: "homework" },
                    mode: "homework",
                    parentDestination: "homework",
                  }),
                  stageTutor: slug,
                })
              }
            />

            {/* §5.1 capture choice · composition from the shared contract. */}
            <Text style={[s.captureTitle, { fontSize: homeworkHeadingSize(pres.vars.h2) }]} accessibilityRole="header">
              {pres.shortTitle ? t("captureTitleShort") : t("captureTitle")}
            </Text>
            {photoOff ? (
              <Text style={s.photoOff} testID="homework-photo-unavailable" accessibilityLiveRegion="polite">
                {ta("photoOff")}
              </Text>
            ) : null}
            {/* Without photo reading the typed field itself leads, so its option card is not repeated. */}
            {options.length > 0 && !photoOff ? (
              <View style={s.optionsGrid} accessibilityLabel={t("optionsAria")}>
                {options.map((option) => (
                  <Pressable
                    key={option.id}
                    onPress={option.onPress}
                    disabled={captureBusy}
                    accessibilityRole="button"
                    testID={`homework-opt-${option.id}`}
                    style={[s.optionCard, captureBusy && s.dim]}
                  >
                    <Icon name={option.icon} size={24} color={C.teal} />
                    <Text style={s.optionLabel}>{option.label}</Text>
                    {pres.showOptionSubtitles ? <Text style={s.optionSub}>{option.sub}</Text> : null}
                  </Pressable>
                ))}
              </View>
            ) : null}
            {photoOff ? typedEntry : null}
            <Pressable
              onPress={() => void pickFile()}
              disabled={captureBusy}
              accessibilityRole="button"
              testID="homework-opt-file"
              style={[s.softBtn, { minHeight: 48, marginTop: 8 }]}
            >
              <Text style={s.softBtnText}>{photoReadable ? t("chooseFile") : ta("choosePdf")}</Text>
            </Pressable>

            <Text style={s.orPick}>{t("orPickSubject")}</Text>
            <View style={s.chipsGrid} accessibilityLabel={t("intakePrompt")} testID="homework-subject-chips">
              {SUBJECT_CHIPS.map((chip) => (
                <Pressable
                  key={chip.key}
                  onPress={() => void detect(chip.key)}
                  disabled={captureBusy}
                  accessibilityRole="button"
                  testID={`homework-chip-${chip.key}`}
                  style={[s.subjectChip, captureBusy && s.dim]}
                >
                  <Icon name={chip.icon} size={20} color={C.teal} />
                  <Text style={s.subjectChipText}>{chipLabel(chip.key, chip.fallbackLabel, chip.legacyLabelKey)}</Text>
                </Pressable>
              ))}
            </View>

            {/* LJ-D4: without photo reading, typed entry leads (it moves up, under the choices). */}
            {photoOff ? null : typedEntry}

            {detecting || sendingTyped ? (
              <View style={s.detecting} accessibilityLiveRegion="polite">
                <ActivityIndicator color={C.primary} />
                <Text style={s.cardBody}>{t(sendingTyped ? "typedSending" : "detecting")}</Text>
              </View>
            ) : null}

            {typedError ? (
              <View style={s.inlineError} accessibilityLiveRegion="polite" testID="homework-typed-error">
                <Text style={s.inlineErrorText}>{t(typedError)}</Text>
              </View>
            ) : null}

            {inlineError ? (
              <View style={s.inlineError} accessibilityLiveRegion="polite">
                <Text style={s.inlineErrorText}>{inlineError}</Text>
                {capturePermissionDenied ? (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    <Pressable
                      onPress={() => {
                        setForceTypedAlternative(true);
                        setInlineError(null);
                        requestAnimationFrame(() => textRef.current?.focus());
                      }}
                      accessibilityRole="button"
                      style={[s.softBtn, { minHeight: 44 }]}
                    >
                      <Text style={s.softBtnText}>{t("confirmationTypeInstead")}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void pickFile()}
                      accessibilityRole="button"
                      style={[s.softBtn, { minHeight: 44 }]}
                    >
                      <Text style={s.softBtnText}>{t("chooseFile")}</Text>
                    </Pressable>
                  </View>
                ) : null}
                {heldRef.current ? (
                  <Pressable
                    onPress={() => {
                      const held = heldRef.current;
                      if (held) void sendImage(
                        held.base64,
                        held.mimeType,
                        held.idempotencyKey,
                        held.sourceFileName && held.sourceFileUri
                          ? { name: held.sourceFileName, uri: held.sourceFileUri }
                          : undefined,
                      );
                    }}
                    accessibilityRole="button"
                    style={[s.retryBtn, { minHeight: 44 }]}
                  >
                    <Text style={s.retryBtnText}>{t("tryUploadAgain")}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {detected && !detecting ? (
              <View style={[s.card, s.detectedCard]} accessibilityLiveRegion="polite" testID="homework-detected">
                <Text style={s.eyebrow}>{t("detectedEyebrow")}</Text>
                <Text style={s.objectiveNote}>
                  {t("objective", { subject: String((detected.objectiveGuess as { subject?: unknown } | null)?.subject ?? detected.detectedSubject) })}
                  {" · "}
                  {t("confidence", { level: t(`confLabel.${detected.confidence}`) })}
                </Text>
                {detected.taskText ? (
                  <View style={s.taskQuote} testID="homework-intake-task-text">
                    <Text style={s.eyebrow}>{t("taskEyebrow")}</Text>
                    <Text style={s.detectedText}>{detected.taskText}</Text>
                  </View>
                ) : null}
                <View style={s.detectedRow}>
                  <Text style={s.detectedText}>{t("detected", { banner: detected.banner })}</Text>
                  {getTutorShell(detected.tutorSlug) ? (
                    <View style={s.tutorChip}>
                      <TutorTile tutorId={detected.tutorSlug} size={26} />
                      <Text style={s.tutorChipText}>{getTutorShell(detected.tutorSlug)?.name}</Text>
                    </View>
                  ) : null}
                </View>
                <Pressable
                  onPress={() => void startShell()}
                  disabled={confirmingDetected}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: confirmingDetected }}
                  testID="homework-detected-start"
                  style={[s.primary, confirmingDetected && s.dim]}
                >
                  <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: pres.vars.ctaHeight }]}>
                    <Text style={[s.primaryText, { fontSize: homeworkActionSize(pres.vars.ctaFont) }]}>{t("looksRight")}</Text>
                  </LinearGradient>
                </Pressable>
                <Pressable onPress={() => setDetected(null)} accessibilityRole="button" style={[s.softBtn, { minHeight: 48 }]}>
                  <Text style={s.softBtnText}>{t("changeSubject")}</Text>
                </Pressable>
                {detected.taskText && pres.showTypedPath ? (
                  <Pressable
                    testID="homework-intake-fix-question"
                    accessibilityRole="button"
                    onPress={() => {
                      if (detected.intakeId) void rejectHomeworkIntake(detected.intakeId).catch(() => {});
                      if (detected.taskText && !text.trim()) setText(detected.taskText);
                      setDetected(null);
                      textRef.current?.focus();
                    }}
                    style={[s.softBtn, { minHeight: 48 }]}
                  >
                    <Text style={s.softBtnText}>{t("fixQuestion")}</Text>
                  </Pressable>
                ) : null}
                <Pressable testID="objective-not-this" accessibilityRole="button" onPress={() => {
                  if (detected.intakeId) void rejectHomeworkIntake(detected.intakeId).catch(() => {});
                  setDetected(null);
                }} style={{ minHeight: 44, justifyContent: "center" }}>
                  <Text style={s.link}>{t("notThis")}</Text>
                </Pressable>
              </View>
            ) : null}

            <RecentLessons runs={runs.data ?? []} />
          </>
        ) : null}
      </View>
    </View>
    </MobileThemeProvider>
  );
}

/* ------------------------------------------------------------------ */
/* §5.7 reading check · unmetered OCR recognition + correction         */
/* ------------------------------------------------------------------ */

function ReviewCheck({
  assignment,
  recognizedQuestions,
  showTypedPath,
  detecting,
  errorText,
  correctionUnavailable = false,
  confirming = false,
  supportedSubjects = null,
  selectedItemNumbers = [],
  focusQuestionIndex = null,
  vars,
  subjectLabel,
  chipLabel,
  onConfirm,
  onRetake,
  onTypeInstead,
  onPickSubject,
  onToggleConfirmationItem,
  onSaveQuestion,
  artifactPreview,
  onOpenOriginal,
}: {
  assignment: HomeworkAssignment & { version?: number; tutorSlug?: string; intakeId?: string; correction?: HomeworkCorrection };
  recognizedQuestions: HomeworkRecognizedQuestion[];
  showTypedPath: boolean;
  detecting: boolean;
  errorText: string | null;
  correctionUnavailable?: boolean;
  confirming?: boolean;
  supportedSubjects?: string[] | null;
  selectedItemNumbers?: string[];
  focusQuestionIndex?: number | null;
  vars: { radius: number; h2: number; ctaHeight: number; ctaFont: number };
  subjectLabel: (detectedSubject: string | null | undefined) => string;
  chipLabel: (domainKey: string, fallback: string, legacyKey?: string) => string;
  onConfirm: () => void;
  onRetake: () => void;
  onTypeInstead: () => void;
  onPickSubject: (subject: string) => void;
  onToggleConfirmationItem?: (itemNumber: string, checked: boolean) => void;
  onSaveQuestion: (
    index: number,
    edit: { text: string; choices: string[]; visualSupports: string[] },
  ) => Promise<boolean>;
  artifactPreview: {
    status: "loading" | "ready" | "unavailable";
    mimeType?: string;
    imageSrc?: string;
    openUri?: string;
    fileName?: string;
  } | null;
  onOpenOriginal: () => void;
}) {
  const { t, msg } = useHomeworkMsg("learner.lesson.homework");
  const [notRightOpen, setNotRightOpen] = React.useState(false);
  const [wrongSubjectOpen, setWrongSubjectOpen] = React.useState(false);
  const [editingIndex, setEditingIndex] = React.useState<number | null>(null);
  const [draftPrompt, setDraftPrompt] = React.useState("");
  const [draftChoices, setDraftChoices] = React.useState<string[]>([]);
  const [draftVisualSupports, setDraftVisualSupports] = React.useState<string[]>([]);
  const questionRefs = React.useRef<Record<number, TextInput | null>>({});
  const handledFocusRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (focusQuestionIndex === null) {
      handledFocusRef.current = null;
      return;
    }
    if (handledFocusRef.current === focusQuestionIndex) return;
    const question = recognizedQuestions.find((item) => item.index === focusQuestionIndex);
    if (!question) return;
    handledFocusRef.current = focusQuestionIndex;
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
    requestAnimationFrame(() => questionRefs.current[question.index]?.focus());
  };
  const commitQuestionEdit = async (question: HomeworkRecognizedQuestion) => {
    const saved = await onSaveQuestion(question.index, {
      text: draftPrompt,
      choices: draftChoices,
      visualSupports: draftVisualSupports,
    });
    if (saved) setEditingIndex(null);
  };

  const label = subjectLabel(assignment.detectedSubject ?? assignment.subject);
  const subjectOptions = supportedSubjects === null
    ? SUBJECT_CHIPS.map((chip) => ({
        key: chip.key,
        label: chipLabel(chip.key, chip.fallbackLabel, chip.legacyLabelKey),
        icon: chip.icon,
      }))
    : supportedSubjects.map((subject) => {
        const resolved = resolveHomeworkStudioDomain({ detectedSubject: subject, subject });
        return {
          key: subject,
          label: subjectLabel(subject),
          icon: resolved.mobileIcon,
        };
      });
  const normalizedDetected = (assignment.detectedSubject ?? assignment.subject ?? "").trim().toUpperCase().replace(/[\s\-/]+/g, "_");
  const tutorKey = assignment.tutorSlug && getTutorShell(assignment.tutorSlug as TutorKey)
    ? (assignment.tutorSlug as TutorKey)
    : DETECTED_SUBJECT_TO_TUTOR[normalizedDetected] ??
      resolveHomeworkStudioDomain({ detectedSubject: assignment.detectedSubject, subject: assignment.subject }).tutorSlug;
  const tutorName = tutorKey ? (getTutorShell(tutorKey)?.name ?? tutorKey) : null;
  const unconfirmedItems = assignment.confirmation?.contract === "homework-confirmation/1"
    ? assignment.confirmation.items.filter((item) => item.status === "unconfirmed")
    : [];
  const startDisabled = confirming || detecting ||
    unconfirmedItems.some((item) => (item.needsConfirmation || item.reason === "recognition_uncertain") && !selectedItemNumbers.includes(item.itemNumber)) ||
    (unconfirmedItems.length > 0 && !unconfirmedItems.some((item) => selectedItemNumbers.includes(item.itemNumber)));

  return (
    <View style={[s.card, s.reviewCard]} testID="homework-review">
      <Text style={s.eyebrow}>{t("reviewEyebrow")}</Text>
      <View style={s.detectedRow}>
        <Text style={[s.cardTitle, { fontSize: homeworkHeadingSize(vars.h2) }]} accessibilityRole="header">
          {t("reviewTitle", { subject: label })}
        </Text>
        {tutorKey && tutorName ? (
          <View style={s.tutorChip}>
            <TutorTile tutorId={tutorKey} size={26} />
            <Text style={s.tutorChipText}>{t("reviewTutorChip", { subject: label, tutor: tutorName })}</Text>
          </View>
        ) : null}
      </View>
      <Text style={s.reviewCount}>{t("reviewProblems", { count: assignment.problemCount })}</Text>
      <Text style={s.cardBody}>{t("reviewNote")}</Text>

      {assignment.confirmation?.contract === "homework-confirmation/1" ? (
        <View style={s.originalPage} testID="homework-original-page">
          <Text style={s.eyebrow}>{t("confirmationOriginalPage")}</Text>
          <Text style={s.cardBody}>{t("confirmationReviewInstructions")}</Text>
          {artifactPreview?.status === "loading" ? (
            <Text style={s.cardBody} accessibilityRole="text">{t("confirmationOriginalLoading")}</Text>
          ) : null}
          {artifactPreview?.status === "ready" && artifactPreview.mimeType?.startsWith("image/") && artifactPreview.imageSrc ? (
            <Image
              source={{ uri: artifactPreview.imageSrc }}
              style={s.originalImage}
              resizeMode="contain"
              accessibilityLabel={t("confirmationOriginalPage")}
            />
          ) : null}
          {artifactPreview?.status === "ready" && artifactPreview.mimeType === "application/pdf" ? (
            <View style={s.pdfPreview}>
              <Text style={s.cardBody}>{artifactPreview.fileName || t("confirmationOriginalPage")}</Text>
              {artifactPreview.openUri ? (
                <Pressable onPress={onOpenOriginal} accessibilityRole="link" style={s.softBtn}>
                  <Text style={s.softBtnText}>{t("confirmationOpenPdf")}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {!artifactPreview || artifactPreview.status === "unavailable" ? (
            <Text style={s.cardBody} accessibilityLiveRegion="polite">{t("confirmationOriginalPageUnavailable")}</Text>
          ) : null}
        </View>
      ) : null}

      {recognizedQuestions.length > 0 ? (
        <View style={s.recognitionList} testID="homework-recognition-preview">
          <Text style={s.eyebrow}>{msg("reviewRecognizedHead", "Questions I read on your page")}</Text>
          {recognizedQuestions.map((q) => {
            const isEditing = editingIndex === q.index;
            const confirmationItem = assignment.confirmation?.contract === "homework-confirmation/1"
              ? assignment.confirmation.items.find((item) => item.questionIndex === q.index)
              : undefined;
            const selected = confirmationItem?.status === "confirmed" || selectedItemNumbers.includes(confirmationItem?.itemNumber ?? "");
            const questionNumber = q.questionNumber ?? q.index + 1;
            return (
              <View key={q.index} style={s.recognitionItem}>
                {confirmationItem?.status === "unconfirmed" ? (
                  <ScanTarget
                    asChild
                    label={t("confirmationMatchesPage", { number: questionNumber })}
                    onActivate={() => onToggleConfirmationItem?.(confirmationItem.itemNumber, !selected)}
                  >
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={t("confirmationMatchesPage", { number: questionNumber })}
                      onPress={() => onToggleConfirmationItem?.(confirmationItem.itemNumber, !selected)}
                      style={s.softBtn}
                      testID={`homework-confirm-item-${q.index}`}
                    >
                      <Text style={s.softBtnText}>{selected ? "☑" : "☐"} {t("confirmationMatchesPage", { number: questionNumber })}</Text>
                    </Pressable>
                  </ScanTarget>
                ) : null}
                {confirmationItem?.reason === "recognition_uncertain" ? (
                  <Text style={s.cardBody} accessibilityLiveRegion="polite">{t("confirmationUncertain")}</Text>
                ) : confirmationItem?.reason === "corrected_since_confirmation" ? (
                  <Text style={s.cardBody} accessibilityLiveRegion="polite">{t("confirmationChanged")}</Text>
                ) : confirmationItem?.status === "confirmed" ? (
                  <Text style={s.cardBody} accessibilityLiveRegion="polite">{t("confirmationConfirmed")}</Text>
                ) : confirmationItem?.status === "unconfirmed" ? (
                  <Text style={s.cardBody} accessibilityLiveRegion="polite">{t("confirmationNeverConfirmed")}</Text>
                ) : null}
                <View style={s.recognitionHead}>
                  <Text style={s.recognitionNum}>
                    {msg("reviewQuestionNum", "Q{n}", { n: questionNumber })}
                  </Text>
                  {!isEditing ? (
                    <Pressable
                      onPress={() => beginEditQuestion(q)}
                      disabled={detecting}
                      accessibilityRole="button"
                      testID={`homework-edit-question-${q.index}`}
                      style={s.linkBtn}
                    >
                      <Text style={s.linkBtnText}>
                        {confirmationItem?.status === "unconfirmed" ? t("confirmationTypeInstead") : t("confirmationEdit")}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                {isEditing ? (
                  <View style={{ gap: 8, marginTop: 6 }}>
                    <Text style={s.cardBody}>{t("confirmationQuestionText", { number: questionNumber })}</Text>
                    <TextInput
                      ref={(field) => { questionRefs.current[q.index] = field; }}
                      value={draftPrompt}
                      onChangeText={setDraftPrompt}
                      editable={!detecting}
                      multiline
                      accessibilityLabel={t("confirmationQuestionText", { number: questionNumber })}
                      testID={`homework-edit-input-${q.index}`}
                      style={s.recognitionInput}
                    />
                    {draftChoices.map((choice, choiceIndex) => {
                      const choiceLabel = String.fromCharCode(65 + choiceIndex);
                      return (
                        <View key={`choice-${choiceIndex}`} style={s.editField}>
                          <Text style={s.cardBody}>{t("confirmationChoice", { number: questionNumber, choice: choiceLabel })}</Text>
                          <TextInput
                            value={choice}
                            onChangeText={(value) => setDraftChoices((current) =>
                              current.map((item, index) => index === choiceIndex ? value : item),
                            )}
                            editable={!detecting}
                            accessibilityLabel={t("confirmationChoice", { number: questionNumber, choice: choiceLabel })}
                            testID={`homework-edit-choice-${q.index}-${choiceIndex}`}
                            style={s.recognitionInput}
                          />
                          <Pressable
                            onPress={() => setDraftChoices((current) => current.filter((_item, index) => index !== choiceIndex))}
                            accessibilityRole="button"
                            accessibilityLabel={t("removeChoice", { choice: choiceLabel })}
                            style={s.linkBtn}
                          >
                            <Text style={s.linkBtnText}>{t("removeChoice", { choice: choiceLabel })}</Text>
                          </Pressable>
                        </View>
                      );
                    })}
                    <Pressable
                      onPress={() => setDraftChoices((current) => [...current, ""])}
                      accessibilityRole="button"
                      style={[s.softBtn, { minHeight: 44 }]}
                    >
                      <Text style={s.softBtnText}>{t("addChoice")}</Text>
                    </Pressable>
                    {draftVisualSupports.map((support, supportIndex) => (
                      <View key={`visual-${supportIndex}`} style={s.editField}>
                        <Text style={s.cardBody}>{t("confirmationPictureDescription", { number: questionNumber })}</Text>
                        <TextInput
                          value={support}
                          onChangeText={(value) => setDraftVisualSupports((current) =>
                            current.map((item, index) => index === supportIndex ? value : item),
                          )}
                          editable={!detecting}
                          multiline
                          accessibilityLabel={t("confirmationPictureDescription", { number: questionNumber })}
                          testID={`homework-edit-picture-${q.index}-${supportIndex}`}
                          style={s.recognitionInput}
                        />
                        <Pressable
                          onPress={() => setDraftVisualSupports((current) => current.filter((_item, index) => index !== supportIndex))}
                          accessibilityRole="button"
                          accessibilityLabel={t("removePictureDescription")}
                          style={s.linkBtn}
                        >
                          <Text style={s.linkBtnText}>{t("removePictureDescription")}</Text>
                        </Pressable>
                      </View>
                    ))}
                    <Pressable
                      onPress={() => setDraftVisualSupports((current) => [...current, ""])}
                      accessibilityRole="button"
                      style={[s.softBtn, { minHeight: 44 }]}
                    >
                      <Text style={s.softBtnText}>{t("addPictureDescription")}</Text>
                    </Pressable>
                    <View style={s.reviewBtnRow}>
                      <Pressable
                        onPress={() => void commitQuestionEdit(q)}
                        disabled={detecting || !draftPrompt.trim()}
                        accessibilityRole="button"
                        testID={`homework-save-question-${q.index}`}
                        style={[s.softBtn, { minHeight: 44 }, (detecting || !draftPrompt.trim()) && s.dim]}
                      >
                        <Text style={s.softBtnText}>{t("confirmationSave")}</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setEditingIndex(null)}
                        accessibilityRole="button"
                        style={[s.linkBtn, { minHeight: 44 }]}
                      >
                        <Text style={s.linkBtnText}>{msg("cancelQuestionEdit", "Cancel")}</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <Text style={s.recognitionPrompt}>{q.promptText}</Text>
                )}
              </View>
            );
          })}
        </View>
      ) : null}

      <Pressable
        onPress={onConfirm}
        disabled={startDisabled}
        accessibilityRole="button"
        accessibilityState={{ disabled: startDisabled }}
        testID="homework-review-start"
        style={[s.primary, startDisabled && { opacity: 0.6 }]}
      >
        <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: vars.ctaHeight }]}>
          <Text style={[s.primaryText, { fontSize: homeworkActionSize(vars.ctaFont) }]}>{correctionUnavailable ? t("reviewKeepDetected") : t("reviewStart")}</Text>
        </LinearGradient>
      </Pressable>
      <View style={s.reviewBtnRow}>
        <Pressable
          onPress={() => setNotRightOpen((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: notRightOpen }}
          style={[s.softBtn, { minHeight: 48, flex: 1 }]}
        >
          <Text style={s.softBtnText}>{t("reviewNotRight")}</Text>
        </Pressable>
        <Pressable
          onPress={() => setWrongSubjectOpen((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: wrongSubjectOpen }}
          style={[s.linkBtn, { minHeight: 44 }]}
        >
          <Text style={s.linkBtnText}>{t("reviewWrongSubject")}</Text>
        </Pressable>
      </View>

      {notRightOpen ? (
        <View style={s.reviewBtnRow}>
          <Pressable onPress={onRetake} accessibilityRole="button" style={[s.softBtn, { minHeight: 48, flex: 1 }]}>
            <Text style={s.softBtnText}>{t("reviewRetake")}</Text>
          </Pressable>
          {showTypedPath ? (
            <Pressable onPress={onTypeInstead} accessibilityRole="button" style={[s.softBtn, { minHeight: 48, flex: 1 }]}>
              <Text style={s.softBtnText}>{t("reviewTypeInstead")}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {errorText ? (
        <View style={s.inlineError} accessibilityLiveRegion="polite">
          <Text style={s.inlineErrorText}>{errorText}</Text>
        </View>
      ) : null}

      {correctionUnavailable ? (
        <View style={[s.inlineError, { marginTop: 10 }]} accessibilityLiveRegion="polite" testID="homework-correction-unavailable">
          <Text style={s.inlineErrorText}>{t("reviewCorrectionUnavailable")}</Text>
          <View style={[s.reviewBtnRow, { marginTop: 10 }]}>
            <Pressable onPress={onRetake} accessibilityRole="button" style={[s.softBtn, { minHeight: 48, flex: 1 }]}>
              <Text style={s.softBtnText}>{t("reviewRetake")}</Text>
            </Pressable>
            {showTypedPath ? (
              <Pressable onPress={onTypeInstead} accessibilityRole="button" style={[s.softBtn, { minHeight: 48, flex: 1 }]}>
                <Text style={s.softBtnText}>{t("reviewTypeNewTask")}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {wrongSubjectOpen ? (
        <View style={{ marginTop: 10 }}>
          <Text style={s.cardBody}>{t("reviewPickSubject")}</Text>
          <View style={s.chipsGrid}>
            {subjectOptions.map((option) => (
              <Pressable
                key={option.key}
                onPress={() => onPickSubject(option.key)}
                disabled={detecting}
                accessibilityRole="button"
                style={[s.subjectChip, detecting && s.dim]}
              >
                <Icon name={option.icon} size={20} color={C.teal} />
                <Text style={s.subjectChipText}>{option.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* §5.4 sub-lock · the REAL billing-svc ask-a-grown-up machine         */
/* ------------------------------------------------------------------ */

function SubLockCard({
  learnerId, detectedSubject, vars, subjectLabel, onPickAnother,
}: {
  learnerId: string;
  detectedSubject: string | null;
  vars: { radius: number; h2: number; ctaHeight: number; ctaFont: number };
  subjectLabel: (detectedSubject: string | null | undefined) => string;
  onPickAnother: () => void;
}) {
  const { t } = useHomeworkMsg("learner.lesson.homework");
  const [askState, setAskState] = React.useState<"idle" | "sending" | "sent" | "failed">("idle");
  const normalizedDetected = detectedSubject ? detectedSubject.trim().toUpperCase().replace(/[\s\-/]+/g, "_") : "";
  const tutorKey = normalizedDetected
    ? DETECTED_SUBJECT_TO_TUTOR[normalizedDetected] ?? resolveHomeworkStudioDomain({ detectedSubject }).tutorSlug
    : undefined;
  const label = subjectLabel(detectedSubject);

  async function askGrownup() {
    if (!tutorKey || askState === "sending") return;
    setAskState("sending");
    const res = await api.requestParentUpgrade(learnerId, { tutorKey });
    // Server-confirmed only: "sent" never renders for a request that failed.
    setAskState(res.status === "success" ? "sent" : "failed");
  }

  return (
    <View style={[s.card, s.centerCard]} testID="homework-sublock">
      <View style={s.lockIcon}>
        <Icon name="notes" size={36} color={C.teal} />
        <View style={s.lockBadge}>
          <Icon name="lock" size={16} color={C.warmInk} />
        </View>
      </View>
      {askState !== "sent" ? (
        <>
          <Text style={[s.cardTitle, { fontSize: homeworkHeadingSize(vars.h2), textAlign: "center" }]} accessibilityRole="header">
            {t("lockTitle", { subject: label })}
          </Text>
          <Text style={[s.cardBody, { textAlign: "center" }]}>{t("lockBody")}</Text>
          {askState === "failed" ? (
            <View style={s.inlineError} accessibilityLiveRegion="polite">
              <Text style={s.inlineErrorText}>{t("lockFailedTitle")} {t("lockFailedBody")}</Text>
            </View>
          ) : null}
          {tutorKey ? (
            <Pressable
              onPress={() => void askGrownup()}
              disabled={askState === "sending"}
              accessibilityRole="button"
              accessibilityState={{ busy: askState === "sending" }}
              testID="homework-sublock-ask"
              style={[s.primary, { alignSelf: "stretch" }, askState === "sending" && s.dim]}
            >
              <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: vars.ctaHeight }]}>
                <Text style={[s.primaryText, { fontSize: homeworkActionSize(vars.ctaFont) }]}>
                  {askState === "sending" ? t("lockSending") : t("lockAsk")}
                </Text>
              </LinearGradient>
            </Pressable>
          ) : null}
          <Pressable onPress={onPickAnother} accessibilityRole="button" style={[s.softBtn, { minHeight: 48, alignSelf: "stretch" }]}>
            <Text style={s.softBtnText}>{t("lockOther")}</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={[s.cardTitle, { fontSize: homeworkHeadingSize(vars.h2), textAlign: "center", color: C.sessionSavedFg }]} accessibilityLiveRegion="polite" testID="homework-sublock-sent">
            {t("lockSentTitle")} ✓
          </Text>
          <Text style={[s.cardBody, { textAlign: "center" }]}>{t("lockSentBody")}</Text>
          <Pressable onPress={onPickAnother} accessibilityRole="button" style={[s.primary, { alignSelf: "stretch" }]}>
            <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: vars.ctaHeight }]}>
              <Text style={[s.primaryText, { fontSize: homeworkActionSize(vars.ctaFont) }]}>{t("lockOther")}</Text>
            </LinearGradient>
          </Pressable>
        </>
      )}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* §5.16 resume · REAL in-flight assignments (shared isOpenHomework)   */
/* ------------------------------------------------------------------ */

function ContinueAssignments({
  assignments, error = false, onRetry, ctaHeight, onOpen,
}: {
  assignments: HomeworkAssignment[];
  error?: boolean;
  onRetry?: () => void;
  ctaHeight: number;
  onOpen: (assignmentId: string) => void;
}) {
  const { msg } = useHomeworkMsg("learner.lesson.homework");
  const open = assignments.filter((a) => isOpenHomework(a.status));
  if (error) {
    return (
      <View style={s.inlineError} accessibilityLiveRegion="polite" testID="homework-continue-error">
        <Text style={s.inlineErrorText}>
          {msg("continueLoadError", "We couldn't load your saved homework right now.")}
        </Text>
        {onRetry ? (
          <Pressable
            onPress={onRetry}
            accessibilityRole="button"
            testID="homework-continue-retry"
            style={[s.retryBtn, { minHeight: 44 }]}
          >
            <Text style={s.retryBtnText}>{msg("continueRetry", "Try loading saved homework again")}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  if (open.length === 0) return null;
  return (
    <View style={s.continueSection} accessibilityLabel={msg("continueSection", "Continue where you left off")}>
      <Text style={s.continueHead}>{msg("continueSection", "Continue where you left off")}</Text>
      <View style={{ gap: 8, marginTop: 8 }}>
        {open.map((a) => (
          <Pressable
            key={a.id}
            onPress={() => onOpen(a.id)}
            accessibilityRole="button"
            testID={`homework-continue-${a.id}`}
            style={[s.continueRow, { minHeight: ctaHeight }]}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.continueTitle} numberOfLines={1}>
                {msg("continueItem", "{subject} · {count} problems", { subject: a.detectedSubject || a.subject, count: a.problemCount })}
              </Text>
              <Text style={s.continueSub}>
                {a.status === "IN_PROGRESS"
                  ? msg("continueInProgress", "You started this one, pick it back up")
                  : msg("continueReady", "Ready when you are")}
              </Text>
            </View>
            <Text style={s.continueArrow} accessibilityElementsHidden>→</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Recent lesson runs (guardian homework-page parity read, rendered honestly). */
function RecentLessons({ runs }: { runs: LessonRun[] }) {
  const tm = useTranslations("mobile.pages.homework");
  if (runs.length === 0) return null;
  return (
    <View style={{ marginTop: 22 }}>
      <Text style={s.recentHead}>{tm("recentLessons")}</Text>
      <View style={{ gap: 10 }}>
        {runs.slice(0, 5).map((run) => (
          <View key={run.id} style={s.recentRow}>
            <Icon name="resources" size={20} color={C.teal} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.recentTitle} numberOfLines={1}>{run.title}</Text>
              <Text style={s.recentMeta}>{run.subject.toUpperCase()}</Text>
            </View>
            <Text style={[s.recentStatus, { color: run.status === "completed" ? C.teal : C.warmInkSoft }]}>
              {run.status.replace("_", " ")}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, width: "100%" },
  page: { width: "100%", maxWidth: 460, alignSelf: "center" },
  promise: { fontSize: 16, fontWeight: "700", color: C.teal, marginBottom: 12, fontFamily: FONT.body },
  starPill: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: C.warmCardBorder, backgroundColor: C.card, borderRadius: 6, paddingHorizontal: 11, paddingVertical: 5 },
  starPillText: { fontWeight: "800", fontSize: 14, color: C.warmInk, fontFamily: FONT.body },

  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.warmCardBorder, borderRadius: 12 },
  cardTitle: { fontFamily: FONT.headingMd, fontWeight: "600", color: C.warmInk },
  cardBody: { fontSize: 16, fontWeight: "600", lineHeight: 24, color: C.warmInkSoft, marginTop: 4, fontFamily: FONT.body },
  centerCard: { alignItems: "center", gap: 10, padding: 22, marginTop: 16 },
  processing: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 8, padding: 14, marginTop: 16 },
  processingThumb: { width: 38, height: 50, borderRadius: 6, borderWidth: 1, borderColor: C.warmStageIdle, backgroundColor: C.warmSoftBg, alignItems: "center", justifyContent: "center" },

  captureTitle: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 22, color: C.warmInk, marginTop: 18 },
  optionsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 10 },
  optionCard: { flexGrow: 1, flexBasis: "45%", minHeight: 104, borderWidth: 1.5, borderColor: C.warmCardBorder, borderRadius: 12, backgroundColor: C.card, alignItems: "center", justifyContent: "center", gap: 4, padding: 12 },
  optionLabel: { fontSize: 16, fontWeight: "800", color: C.warmInk, textAlign: "center", fontFamily: FONT.body },
  optionSub: { fontSize: 16, fontWeight: "600", color: C.warmInkSoft, textAlign: "center", fontFamily: FONT.body },

  orPick: { fontSize: 16, fontWeight: "600", color: C.warmInkSoft, marginTop: 16, fontFamily: FONT.body },
  chipsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  subjectChip: { flexGrow: 1, flexBasis: "45%", minHeight: 64, borderWidth: 1.5, borderColor: C.warmCardBorder, borderRadius: 12, backgroundColor: C.card, alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 10, paddingVertical: 8 },
  subjectChipText: { fontSize: 16, fontWeight: "800", color: C.warmInk, fontFamily: FONT.body },

  typedRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 },
  photoOff: { marginTop: 8, fontSize: 15, lineHeight: 22, color: C.warmInk, fontFamily: FONT.body },
  typedField: { flex: 1 },
  typedInput: { flex: 1, borderWidth: 1, borderColor: C.warmControlBorder, borderRadius: 8, backgroundColor: C.card, paddingHorizontal: 16, minHeight: 48, fontSize: 16, color: C.warmInk, fontFamily: FONT.body },
  typedSend: { width: 48, height: 48, borderRadius: 8, backgroundColor: C.teal, alignItems: "center", justifyContent: "center" },
  typedSendText: { color: C.white, fontSize: 18, fontWeight: "800" },

  detecting: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 },
  inlineError: { backgroundColor: C.warnWash, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10, marginTop: 12, gap: 8 },
  inlineErrorText: { fontSize: 16, fontWeight: "700", color: C.warnInkDeep, fontFamily: FONT.body },
  retryBtn: { alignSelf: "flex-start", borderWidth: 2, borderColor: C.sessionOfflineBorder, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  retryBtnText: { fontSize: 16, fontWeight: "800", color: C.warnInkDeep, fontFamily: FONT.body },

  detectedCard: { padding: 16, marginTop: 16, gap: 10 },
  taskQuote: { borderLeftWidth: 4, borderLeftColor: C.warmControlBorder, paddingLeft: 10, gap: 2 },
  eyebrow: { fontSize: 14, fontWeight: "800", letterSpacing: 0.6, color: C.warmInkSoft, fontFamily: FONT.body },
  detectedRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 4 },
  detectedText: { fontSize: 16, fontWeight: "800", color: C.warmInk, fontFamily: FONT.body },
  objectiveNote: { fontSize: 16, fontWeight: "700", color: C.warmInkSoft, marginTop: 6, fontFamily: FONT.body },
  link: { fontSize: 16, fontWeight: "800", color: C.primaryDeep, textDecorationLine: "underline", fontFamily: FONT.body },
  tutorChip: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.primaryWashDeep, borderRadius: 6, paddingLeft: 4, paddingRight: 10, paddingVertical: 3 },
  tutorChipText: { fontSize: 14, fontWeight: "800", color: C.sessionCompleteFg, fontFamily: FONT.body },

  reviewCard: { padding: 16, marginTop: 16, gap: 8 },
  originalPage: { borderWidth: 1, borderColor: C.warmCardBorder, borderRadius: 8, backgroundColor: C.card, padding: 12, gap: 8 },
  originalImage: { width: "100%", height: 260, borderWidth: 1, borderColor: C.warmDivider, borderRadius: 8 },
  pdfPreview: { gap: 8 },
  reviewCount: { fontSize: 16, fontWeight: "700", color: C.warmInkSoft, fontFamily: FONT.body },
  recognitionList: { marginTop: 6, gap: 8, borderTopWidth: 1, borderTopColor: C.warmDivider, paddingTop: 10 },
  recognitionItem: { backgroundColor: C.warmSoftBg, borderWidth: 1, borderColor: C.warmCardBorder, borderRadius: 8, padding: 10 },
  recognitionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  recognitionNum: { fontSize: 14, fontWeight: "800", color: C.primaryDeep, fontFamily: FONT.body },
  recognitionPrompt: { marginTop: 4, fontSize: 15, fontWeight: "700", color: C.warmInk, fontFamily: FONT.body },
  recognitionInput: { borderWidth: 1, borderColor: C.warmControlBorder, borderRadius: 8, backgroundColor: C.card, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15, color: C.warmInk, fontFamily: FONT.body },
  editField: { gap: 4 },
  reviewBtnRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  linkBtn: { paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  linkBtnText: { fontSize: 16, fontWeight: "800", color: C.primaryDeep, textDecorationLine: "underline", fontFamily: FONT.body },

  lockIcon: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  lockBadge: { position: "absolute", right: -4, bottom: -4, width: 22, height: 22, borderRadius: 6, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },

  continueSection: { marginTop: 16, backgroundColor: C.tealWash, borderWidth: 2, borderColor: C.successBorderTint, borderRadius: 12, padding: 16 },
  continueHead: { fontSize: 16, fontWeight: "800", letterSpacing: 0.5, color: C.successInkDeep, fontFamily: FONT.body },
  continueRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.card, borderWidth: 1, borderColor: C.successBorderTint, borderRadius: 8, paddingHorizontal: 13, paddingVertical: 9 },
  continueTitle: { fontSize: 16, fontWeight: "800", color: C.warmInk, fontFamily: FONT.body },
  continueSub: { fontSize: 16, fontWeight: "700", color: C.successInkDeep, marginTop: 1, fontFamily: FONT.body },
  continueArrow: { fontSize: 18, color: C.successInkDeep, fontWeight: "800" },

  recentHead: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, marginBottom: 10, color: C.warmInk },
  recentRow: { flexDirection: "row", alignItems: "center", gap: 11, borderWidth: 1, borderColor: C.warmCardBorder, backgroundColor: C.card, borderRadius: 8, padding: 12 },
  recentTitle: { fontWeight: "800", fontSize: 16, color: C.warmInk, fontFamily: FONT.body },
  recentMeta: { fontSize: 14, marginTop: 1, color: C.warmInkSoft, fontFamily: FONT.body },
  recentStatus: { fontWeight: "800", fontSize: 14, fontFamily: FONT.body },

  softBtn: { borderWidth: 1.5, borderColor: C.warmControlBorder, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 15, alignItems: "center", justifyContent: "center" },
  softBtnText: { fontSize: 16, fontWeight: "800", color: C.warmInkSoft, fontFamily: FONT.body },
  dim: { opacity: 0.55 },
  primary: { width: "100%", borderRadius: 8, overflow: "hidden" },
  primaryGrad: { flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  primaryText: { color: C.white, fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16 },
});
