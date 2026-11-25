import * as React from "react";
import { View, Pressable, ActivityIndicator, Image, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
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
import { useErrorText } from "@mobile/lib/useErrorText";
import { TutorTile } from "@mobile/components/TutorTile";
import { HomeworkPhaseBar, useHomeworkMsg } from "@mobile/components/homeworkJourney";
import { DiscoveryHoldScreen } from "@mobile/components/DiscoveryHoldScreen";
import { discoveryFailure } from "@/lib/discovery-hold";

const CLOUD = require("@assets/cloud-coach.png");

function nextRequestKey(prefix: string): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? `${prefix}-${crypto.randomUUID()}`
    : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

type Screen =
  | { kind: "capture" }
  | { kind: "processing" }
  | { kind: "review"; assignment: HomeworkAssignment & { version?: number; tutorSlug?: string; intakeId?: string; correction?: HomeworkCorrection } }
  | { kind: "ocrError" }
  | { kind: "unavailable" }
  | { kind: "subLock"; detectedSubject: string | null }
  | { kind: "minutesPaused"; resetAt: string | null };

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
  const { navigate, setScreen: setAppScreen } = useApp();
  const { t } = useHomeworkMsg("learner.lesson.homework");
  const tm = useTranslations("mobile.pages.homework");
  const offer = useTranslations("familyOfferCopy");
  const tFull = useTranslations();
  const { locale } = useLocale();
  const errorText = useErrorText();
  const learnerId = useSessionUserId();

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
  const [detecting, setDetecting] = React.useState(false);
  const [detected, setDetected] = React.useState<HomeworkIntakeResult | null>(null);
  const [confirmingDetected, setConfirmingDetected] = React.useState(false);
  const [correcting, setCorrecting] = React.useState(false);
  const [confirmingUpload, setConfirmingUpload] = React.useState(false);
  const [correctionUnavailable, setCorrectionUnavailable] = React.useState(false);
  const [supportedSubjects, setSupportedSubjects] = React.useState<string[] | null>(null);
  const [recognizedQuestions, setRecognizedQuestions] = React.useState<HomeworkRecognizedQuestion[]>([]);
  const [discoveryGate, setDiscoveryGate] = React.useState<"hold" | "unavailable" | null>(null);
  const discoveryRetryRef = React.useRef<() => void>(() => {});
  /** The last picked page, retained in memory with its stable idempotencyKey for an honest retry. */
  const heldRef = React.useRef<{ base64: string; mimeType: string; idempotencyKey: string } | null>(null);
  const busyRef = React.useRef(false);
  const confirmingDetectedRef = React.useRef(false);
  const correctionBusyRef = React.useRef(false);
  const confirmUploadBusyRef = React.useRef(false);
  const correctionKeyRef = React.useRef<{ assignmentId: string; signature: string; version: number; key: string } | null>(null);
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
        if (normalized.length > 0) {
          setRecognizedQuestions(normalized);
        }
      } catch {
        // Optional unmetered preview read; workspace still shows every problem.
      }
    };
    void read();
    return () => {
      alive = false;
    };
  }, [reviewAssignmentId]);

  /* ---------------- photo / gallery → tutor-svc OCR ---------------- */

  /** One real upload attempt → the screen it truthfully lands on. */
  const upload = React.useCallback(
    async (held: { base64: string; mimeType: string; idempotencyKey: string }): Promise<Screen> => {
      const res = await api.uploadHomework(
        learnerId,
        { imageBase64: held.base64, mimeType: held.mimeType },
        { idempotencyKey: held.idempotencyKey },
      );
      const discovery = res.status === "error" ? discoveryFailure(res.error) : null;
      if (discovery) {
        discoveryRetryRef.current = () => void sendImage(held.base64, held.mimeType, held.idempotencyKey);
        setDiscoveryGate(discovery);
        return { kind: "capture" };
      }
      if (res.status === "success") {
        const assignment = res.data;
        if (!assignment?.id || assignment.status === "FAILED" || (assignment.problemCount ?? 0) === 0) {
          return { kind: "ocrError" };
        }
        heldRef.current = null;
        return { kind: "review", assignment };
      }
      const code = res.error?.code ?? "";
      const details = (res.error?.details ?? {}) as {
        locked?: boolean;
        detectedSubject?: string;
        reason?: string;
        resetAt?: string;
      };
      if (
        code === "HOMEWORK_MINUTES_EXHAUSTED" ||
        details.reason === "homework_monthly_minutes_exhausted"
      ) {
        return {
          kind: "minutesPaused",
          resetAt: typeof details.resetAt === "string" ? details.resetAt : null,
        };
      }
      if (code === "SUBSCRIPTION_REQUIRED" || details.locked === true) {
        return { kind: "subLock", detectedSubject: details.detectedSubject ?? null };
      }
      if (SERVICE_ABSENT.has(code)) return { kind: "unavailable" };
      if (code === "SVC_502") return { kind: "ocrError" };
      return { kind: "capture" };
    },
    [learnerId],
  );

  const sendImage = React.useCallback(
    async (base64?: string, mimeType?: string, existingKey?: string) => {
      if (!base64 || busyRef.current) return;
      const held = {
        base64,
        mimeType: mimeType ?? "image/jpeg",
        idempotencyKey: existingKey ?? nextRequestKey("hw-upload"),
      };
      heldRef.current = held;
      setInlineError(null);
      busyRef.current = true;
      setScreen({ kind: "processing" });
      const next = await upload(held);
      busyRef.current = false;
      if (next.kind === "capture") setInlineError(t("uploadError"));
      setScreen(next);
    },
    [t, upload],
  );

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { setInlineError(tm("cameraAccess")); return; }
    const res = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.6 });
    if (!res.canceled) await sendImage(res.assets[0]?.base64 ?? undefined, res.assets[0]?.mimeType ?? undefined);
  };
  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { setInlineError(tm("photoAccess")); return; }
    const res = await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.6 });
    if (!res.canceled) await sendImage(res.assets[0]?.base64 ?? undefined, res.assets[0]?.mimeType ?? undefined);
  };

  /* ---------------- typed / subject chip → local intake ---------------- */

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
  };

  const applyUploadCorrection = async (patch: {
    subject?: string;
    questionCorrections?: Array<{ index: number; promptText: string }>;
  }) => {
    if (screen.kind !== "review" || correctionBusyRef.current) return;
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
          ...(patch.subject ? { subject: patch.subject } : {}),
          ...(patch.questionCorrections ? { questionCorrections: patch.questionCorrections } : {}),
        },
        request.key,
      );
      const discovery = result.status === "error" ? discoveryFailure(result.error) : null;
      if (discovery) {
        discoveryRetryRef.current = () => void applyUploadCorrection(patch);
        setDiscoveryGate(discovery);
        return;
      }
      if (result.status === "success") {
        const corrected = result.data;
        if (!corrected || corrected.assignmentId !== assignment.id) {
          setInlineError(t("reviewCorrectionFailure"));
          return;
        }
        correctionKeyRef.current = null;
        const normalizedUpdated = normalizeRecognitionQuestions(corrected);
        if (normalizedUpdated.length > 0) {
          setRecognizedQuestions(normalizedUpdated);
        } else if (patch.questionCorrections?.length) {
          setRecognizedQuestions((prev) =>
            prev.map((q) => {
              const edit = patch.questionCorrections?.find((c) => c.index === q.index);
              return edit ? { ...q, text: edit.promptText, promptText: edit.promptText, corrected: true, editedByLearner: true } : q;
            }),
          );
        }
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
          setInlineError(t("reviewCorrectionFailure"));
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
        setInlineError(t("reviewCorrectionStale"));
      } else if (result.error?.code === "subject_not_supported_for_upload") {
        setSupportedSubjects(Array.isArray(details.supportedSubjects)
          ? details.supportedSubjects.filter((value): value is string => typeof value === "string")
          : []);
        setInlineError(t("reviewSubjectUnsupported"));
      } else {
        setInlineError(t("reviewCorrectionFailure"));
      }
    } catch {
      setCorrectionUnavailable(true);
    } finally {
      correctionBusyRef.current = false;
      setCorrecting(false);
    }
  };

  const correctSubject = async (subject: string) => {
    await applyUploadCorrection({ subject });
  };

  const correctQuestionWording = async (index: number, promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    await applyUploadCorrection({ questionCorrections: [{ index, promptText: trimmed }] });
  };

  const confirmUploadReview = async (assignment: HomeworkAssignment & { correction?: HomeworkCorrection }) => {
    if (confirmUploadBusyRef.current || correctionBusyRef.current) return;
    confirmUploadBusyRef.current = true;
    setConfirmingUpload(true);
    let navigated = false;
    try {
      if (!assignment.correction) {
        openWorkspace(assignment.id);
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
    if (!detected || confirmingDetectedRef.current) return;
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
    setScreen({ kind: "capture" });
  };
  const startTypedNewTask = () => {
    setText("");
    goCapture();
    requestAnimationFrame(() => textRef.current?.focus());
  };

  const openWorkspace = (assignmentId: string) => {
    navigate("homework-session", {
      intent: navIntent({
        canonicalPath: `/learner/homework/${assignmentId}`,
        role: "learner",
        screen: "homework-session",
        params: { assignmentId },
        parentDestination: "homework",
      }),
    });
  };

  /* ---------------- capture options (order is the contract's) ---------------- */

  const allOptions = [
    { id: "photo", icon: "notes", label: t("optPhoto"), sub: t("optPhotoSub"), onPress: () => void takePhoto() },
    { id: "gallery", icon: "resources", label: t("optGallery"), sub: t("optGallerySub"), onPress: () => void pickPhoto() },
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
            vars={pres.vars}
            subjectLabel={subjectLabel}
            chipLabel={chipLabel}
            onConfirm={() => void confirmUploadReview(screen.assignment)}
            onRetake={() => void takePhoto()}
            onTypeInstead={startTypedNewTask}
            onPickSubject={(subject) => void correctSubject(subject)}
            onSaveQuestion={(index, promptText) => void correctQuestionWording(index, promptText)}
          />
        ) : null}

        {screen.kind === "ocrError" ? (
          <View style={[s.card, s.centerCard]} testID="homework-ocr-error">
            <Image source={CLOUD} style={{ width: 90, height: 70, opacity: 0.9 }} resizeMode="contain" accessibilityElementsHidden />
            <Text style={[s.cardTitle, { fontSize: homeworkHeadingSize(pres.vars.h2), textAlign: "center" }]} accessibilityRole="header">{t("ocrErrTitle")}</Text>
            <Text style={[s.cardBody, { textAlign: "center" }]}>{t("ocrErrBody")}</Text>
            <Pressable onPress={() => void takePhoto()} accessibilityRole="button" style={[s.primary, { alignSelf: "stretch" }]}>
              <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: pres.vars.ctaHeight }]}>
                <Text style={[s.primaryText, { fontSize: homeworkActionSize(pres.vars.ctaFont) }]}>{t("ocrErrRetake")}</Text>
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
            <Text style={{ fontFamily: FONT.body, fontSize: 14, color: C.ink2, lineHeight: 20 }}>
              {screen.resetAt
                ? offer("homeworkReset", { date: new Date(screen.resetAt).toLocaleDateString(locale) })
                : offer("homeworkResetUnknown")}
            </Text>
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
                {offer("savedNotes")}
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
            <View style={s.optionsGrid} accessibilityLabel={t("optionsAria")}>
              {options.map((option) => (
                <Pressable
                  key={option.id}
                  onPress={option.onPress}
                  disabled={detecting}
                  accessibilityRole="button"
                  testID={`homework-opt-${option.id}`}
                  style={[s.optionCard, detecting && s.dim]}
                >
                  <Icon name={option.icon} size={24} color={C.teal} />
                  <Text style={s.optionLabel}>{option.label}</Text>
                  {pres.showOptionSubtitles ? <Text style={s.optionSub}>{option.sub}</Text> : null}
                </Pressable>
              ))}
            </View>

            <Text style={s.orPick}>{t("orPickSubject")}</Text>
            <View style={s.chipsGrid} accessibilityLabel={t("intakePrompt")} testID="homework-subject-chips">
              {SUBJECT_CHIPS.map((chip) => (
                <Pressable
                  key={chip.key}
                  onPress={() => void detect(chip.key)}
                  disabled={detecting}
                  accessibilityRole="button"
                  testID={`homework-chip-${chip.key}`}
                  style={[s.subjectChip, detecting && s.dim]}
                >
                  <Icon name={chip.icon} size={20} color={C.teal} />
                  <Text style={s.subjectChipText}>{chipLabel(chip.key, chip.fallbackLabel, chip.legacyLabelKey)}</Text>
                </Pressable>
              ))}
            </View>

            {pres.showTypedPath ? (
              <View style={s.typedRow}>
                <View style={s.typedField}>
                <MobileField
                  label={t("describePlaceholder")}
                  ref={textRef}
                  value={text}
                  onChangeText={setText}
                  editable={!detecting}
                  placeholder=""
                  placeholderTextColor={C.warmInkFaint}
                  accessibilityLabel={t("describePlaceholder")}
                  multiline
                  style={[s.typedInput, { maxHeight: 120 }]}
                  testID="homework-typed-intake"
                />
                </View>
                <Pressable
                  onPress={() => void detect()}
                  disabled={detecting || !text.trim()}
                  accessibilityRole="button"
                  accessibilityLabel={t("looksRight")}
                  style={[s.typedSend, (detecting || !text.trim()) && s.dim]}
                >
                  <Text style={s.typedSendText}>→</Text>
                </Pressable>
              </View>
            ) : null}

            {detecting ? (
              <View style={s.detecting}>
                <ActivityIndicator color={C.primary} />
                <Text style={s.cardBody}>{t("detecting")}</Text>
              </View>
            ) : null}

            {inlineError ? (
              <View style={s.inlineError} accessibilityLiveRegion="polite">
                <Text style={s.inlineErrorText}>{inlineError}</Text>
                {heldRef.current ? (
                  <Pressable
                    onPress={() => {
                      const held = heldRef.current;
                      if (held) void sendImage(held.base64, held.mimeType, held.idempotencyKey);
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
  vars,
  subjectLabel,
  chipLabel,
  onConfirm,
  onRetake,
  onTypeInstead,
  onPickSubject,
  onSaveQuestion,
}: {
  assignment: HomeworkAssignment & { version?: number; tutorSlug?: string; intakeId?: string; correction?: HomeworkCorrection };
  recognizedQuestions: HomeworkRecognizedQuestion[];
  showTypedPath: boolean;
  detecting: boolean;
  errorText: string | null;
  correctionUnavailable?: boolean;
  confirming?: boolean;
  supportedSubjects?: string[] | null;
  vars: { radius: number; h2: number; ctaHeight: number; ctaFont: number };
  subjectLabel: (detectedSubject: string | null | undefined) => string;
  chipLabel: (domainKey: string, fallback: string, legacyKey?: string) => string;
  onConfirm: () => void;
  onRetake: () => void;
  onTypeInstead: () => void;
  onPickSubject: (subject: string) => void;
  onSaveQuestion: (index: number, promptText: string) => void;
}) {
  const { t, msg } = useHomeworkMsg("learner.lesson.homework");
  const [notRightOpen, setNotRightOpen] = React.useState(false);
  const [wrongSubjectOpen, setWrongSubjectOpen] = React.useState(false);
  const [editingIndex, setEditingIndex] = React.useState<number | null>(null);
  const [draftPrompt, setDraftPrompt] = React.useState("");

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
  const startDisabled = confirming || detecting;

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

      {recognizedQuestions.length > 0 ? (
        <View style={s.recognitionList} testID="homework-recognition-preview">
          <Text style={s.eyebrow}>{msg("reviewRecognizedHead", "Questions I read on your page")}</Text>
          {recognizedQuestions.map((q) => {
            const isEditing = editingIndex === q.index;
            return (
              <View key={q.index} style={s.recognitionItem}>
                <View style={s.recognitionHead}>
                  <Text style={s.recognitionNum}>
                    {msg("reviewQuestionNum", "Q{n}", { n: q.questionNumber })}
                  </Text>
                  {!isEditing ? (
                    <Pressable
                      onPress={() => {
                        setEditingIndex(q.index);
                        setDraftPrompt(q.promptText);
                      }}
                      disabled={detecting}
                      accessibilityRole="button"
                      testID={`homework-edit-question-${q.index}`}
                      style={s.linkBtn}
                    >
                      <Text style={s.linkBtnText}>{msg("fixQuestion", "Fix wording")}</Text>
                    </Pressable>
                  ) : null}
                </View>
                {isEditing ? (
                  <View style={{ gap: 8, marginTop: 6 }}>
                    <TextInput
                      value={draftPrompt}
                      onChangeText={setDraftPrompt}
                      editable={!detecting}
                      multiline
                      accessibilityLabel={msg("editQuestionAria", "Edit question {n}", { n: q.questionNumber })}
                      testID={`homework-edit-input-${q.index}`}
                      style={s.recognitionInput}
                    />
                    <View style={s.reviewBtnRow}>
                      <Pressable
                        onPress={() => {
                          onSaveQuestion(q.index, draftPrompt);
                          setEditingIndex(null);
                        }}
                        disabled={detecting || !draftPrompt.trim()}
                        accessibilityRole="button"
                        testID={`homework-save-question-${q.index}`}
                        style={[s.softBtn, { minHeight: 44 }, (detecting || !draftPrompt.trim()) && s.dim]}
                      >
                        <Text style={s.softBtnText}>{msg("saveQuestionEdit", "Save question")}</Text>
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
  reviewCount: { fontSize: 16, fontWeight: "700", color: C.warmInkSoft, fontFamily: FONT.body },
  recognitionList: { marginTop: 6, gap: 8, borderTopWidth: 1, borderTopColor: C.warmDivider, paddingTop: 10 },
  recognitionItem: { backgroundColor: C.warmSoftBg, borderWidth: 1, borderColor: C.warmCardBorder, borderRadius: 8, padding: 10 },
  recognitionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  recognitionNum: { fontSize: 14, fontWeight: "800", color: C.primaryDeep, fontFamily: FONT.body },
  recognitionPrompt: { marginTop: 4, fontSize: 15, fontWeight: "700", color: C.warmInk, fontFamily: FONT.body },
  recognitionInput: { borderWidth: 1, borderColor: C.warmControlBorder, borderRadius: 8, backgroundColor: C.card, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15, color: C.warmInk, fontFamily: FONT.body },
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
