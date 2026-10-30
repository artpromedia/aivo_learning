import * as React from "react";
import { View, Text, Pressable, TextInput, ActivityIndicator, Image, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import { C, FONT, GRADIENT, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { HomeworkAssignment, LearnerEngagement, LessonRun } from "@mobile/shared";
import { getTutorShell } from "@aivo/lesson-shell";
import type { TutorKey } from "@aivo/billing-entitlements";
import { confirmHomeworkIntake, lessonShellHomeworkIntake, rejectHomeworkIntake, type HomeworkIntakeResult } from "@/lib/api/lesson-shell";
import { correctHomeworkAssignment, type HomeworkCorrection } from "@/lib/api/homework-correction";
import { homeworkCapturePresentation, isOpenHomework } from "@/components/home/contract";
import { useLearnerPresentationResolution } from "@mobile/presentationResolution";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { useLocale } from "@mobile/i18n";
import { AssignedToYou } from "@mobile/components/assignedToYou";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { BackToHome } from "@mobile/components/LearnerBits";
import { TutorTile } from "@mobile/components/TutorTile";
import { HomeworkPhaseBar, useHomeworkMsg } from "@mobile/components/homeworkJourney";

const CLOUD = require("@assets/cloud-coach.png");

/**
 * Homework capture + review journey · the W3 intake (Aivo redesign
 * docs/design-implementation/specs/w3-spec.md phases 1–3), mirroring
 * apps/web/src/components/learner/HomeworkIntakeClient.tsx +
 * homework-capture/screens.tsx over the REAL pipelines:
 *
 * · Photo / gallery (expo-image-picker, base64) → tutor-svc OCR/adapt
 *   (api.uploadHomework) → the counts-only reading check (§5.7, over what
 *   the wire really returns) → the assignment workspace (homework-session).
 * · Typed / subject chip → the REAL local intake (lessonShellHomeworkIntake)
 *   → the subject tutor's shell in homework mode (the same stage RouteIntent
 *   a /learner/stage/<tutorId>?mode=homework deep link produces, ADR 0021).
 * · Support-profile deltas (§10: short title, hidden subtitles, Non-Verbal's
 *   capture-lanes-only trim) come from the SHARED contract resolver
 *   (homeworkCapturePresentation), never per-screen hand-coding.
 *
 * Intentional differences from the web intake, mirrored honestly:
 * · No PDF option · no document-picker module ships in this app, and a dead
 *   option card is worse than a missing one. Photo/gallery/typed are the
 *   REAL capture lanes.
 * · No voice option · web renders voice ONLY where SpeechRecognition really
 *   exists; no speech-recognition seam exists on this app, so it composes
 *   out by the same rule (expo-speech is TTS, not recognition).
 * · A refused camera/photo permission surfaces the OS's real answer as an
 *   inline message + the other capture lanes (web can't even ask · its OS
 *   picker owns the whole interaction).
 * · No offline held-file screen: this screen has no durable offline path
 *   today, so a failed upload says so and keeps the page for a real retry -
 *   it never promises an auto-resend that doesn't exist.
 */
type Screen =
  | { kind: "capture" }
  | { kind: "processing" }
  | { kind: "review"; assignment: HomeworkAssignment & { version?: number; tutorSlug?: string; intakeId?: string; correction?: HomeworkCorrection } }
  | { kind: "ocrError" }
  | { kind: "unavailable" }
  | { kind: "subLock"; detectedSubject: string | null };

/** Wire error codes that mean "tutor-svc is absent", rendered truthfully. */
const SERVICE_ABSENT = new Set(["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "TUTOR_SERVICE_UNCONFIGURED"]);

/**
 * tutor-svc's own gate map (SUBJECT_TO_SKU in routes/homework.ts) · the
 * subjects the OCR pipeline can detect and the tutor each routes to. Mirrors
 * web's DETECTED_SUBJECT_TO_TUTOR so the review chip and the upgrade request
 * name the same tutor the server will use.
 */
const DETECTED_SUBJECT_TO_TUTOR: Record<string, TutorKey> = {
  MATH: "nova",
  ELA: "sage",
  SCIENCE: "spark",
  HISTORY: "chrono",
  CODING: "pixel",
};

const DETECTED_SUBJECT_LABEL_KEY: Record<string, string> = {
  MATH: "subjectLabelMath",
  ELA: "subjectLabelEla",
  SCIENCE: "subjectLabelScience",
  HISTORY: "subjectLabelHistory",
  CODING: "subjectLabelCoding",
};

/** The existing REAL local intake's subject chips (chip pick → subject tutor). */
const SUBJECT_CHIPS = [
  { key: "math", emoji: "🔢", labelKey: "subjectMath" },
  { key: "reading", emoji: "📚", labelKey: "subjectReading" },
  { key: "science", emoji: "🔬", labelKey: "subjectScience" },
  { key: "other", emoji: "✨", labelKey: "subjectOther" },
] as const;

export function Homework({ tablet }: { tablet?: boolean }) {
  const { navigate } = useApp();
  const { t, msg } = useHomeworkMsg("learner.lesson.homework");
  const tm = useTranslations("mobile.pages.homework");
  const tFull = useTranslations();
  const { locale } = useLocale();
  const errorText = useErrorText();
  const learnerId = useSessionUserId();

  // §10 composition from the SHARED contract, over the D0 safe resolution:
  // while the profile is loading/failed the capture uses the cached envelope's
  // profile, else the SUPPORTED composition · the safer-not-less-supported
  // default the server DTO also uses. Never the retired standard fallback.
  // (homeworkCapturePresentation itself has no safe_unknown branch yet.)
  const learner = useData(() => api.getLearner(learnerId), [learnerId], undefined as never);
  const resolution = useLearnerPresentationResolution(learnerId, learner);
  const pres = homeworkCapturePresentation(resolution.profile ?? "supported");

  const past = useData<HomeworkAssignment[]>(() => api.listHomework(learnerId), [learnerId], []);
  // Web parity (/parent/learners/[learnerId]/homework): the homework surface
  // also reads recent lesson runs so guardians see the lessons tied to
  // homework (reviewed divergence in the strict parity checker).
  const runs = useData<LessonRun[]>(() => api.listLessonRuns(learnerId), [learnerId], []);
  // Real star balance from family-svc engagement · only rendered once it
  // loads, never a made-up number.
  const eng = useData<LearnerEngagement | undefined>(() => api.getLearnerEngagement(learnerId), [learnerId], undefined as never);

  const [screen, setScreen] = React.useState<Screen>({ kind: "capture" });
  const [inlineError, setInlineError] = React.useState<string | null>(null);
  const [text, setText] = React.useState("");
  const [detecting, setDetecting] = React.useState(false);
  const [detected, setDetected] = React.useState<HomeworkIntakeResult | null>(null);
  const [correcting, setCorrecting] = React.useState(false);
  const [confirmingUpload, setConfirmingUpload] = React.useState(false);
  const [correctionUnavailable, setCorrectionUnavailable] = React.useState(false);
  const [supportedSubjects, setSupportedSubjects] = React.useState<string[] | null>(null);
  /** The last picked page, retained in memory for an honest retry. */
  const heldRef = React.useRef<{ base64: string; mimeType: string } | null>(null);
  const busyRef = React.useRef(false);
  const correctionBusyRef = React.useRef(false);
  const confirmUploadBusyRef = React.useRef(false);
  const correctionKeyRef = React.useRef<{ assignmentId: string; subject: string; version: number; key: string } | null>(null);
  const textRef = React.useRef<TextInput>(null);

  /* ---------------- photo / gallery → tutor-svc OCR ---------------- */

  /** One real upload attempt → the screen it truthfully lands on. */
  const upload = React.useCallback(
    async (held: { base64: string; mimeType: string }): Promise<Screen> => {
      const res = await api.uploadHomework(learnerId, { imageBase64: held.base64, mimeType: held.mimeType });
      if (res.status === "success") {
        const assignment = res.data;
        if (!assignment?.id || assignment.status === "FAILED" || (assignment.problemCount ?? 0) === 0) {
          return { kind: "ocrError" };
        }
        heldRef.current = null;
        return { kind: "review", assignment };
      }
      const code = res.error?.code ?? "";
      const details = (res.error?.details ?? {}) as { locked?: boolean; detectedSubject?: string };
      if (code === "SUBSCRIPTION_REQUIRED" || details.locked === true) {
        return { kind: "subLock", detectedSubject: details.detectedSubject ?? null };
      }
      if (SERVICE_ABSENT.has(code)) return { kind: "unavailable" };
      // tutor-svc's own 502 is "OCR processing failed" · a reading failure.
      if (code === "SVC_502") return { kind: "ocrError" };
      return { kind: "capture" };
    },
    [learnerId],
  );

  const sendImage = React.useCallback(
    async (base64?: string, mimeType?: string) => {
      if (!base64 || busyRef.current) return;
      const held = { base64, mimeType: mimeType ?? "image/jpeg" };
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
    // 16a equivalent: the OS's real refusal, surfaced inline with the other
    // capture lanes still live · never a dead end.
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
    if (result.status === "success" && result.data) {
      setDetected(result.data);
      setScreen({ kind: "capture" });
    } else {
      setInlineError(errorText(result.error, t("uploadError")));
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
          setInlineError(t("reviewCorrectionFailure"));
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

  const confirmUploadReview = async (assignment: HomeworkAssignment & { correction?: HomeworkCorrection }) => {
    if (confirmUploadBusyRef.current) return;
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
      const confirmed = await confirmHomeworkIntake(correction.intakeId);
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
    if (!detected) return;
    // D05: the detected objective binds only after the learner confirms —
    // confirm the persisted intake, then carry intakeId in the RouteIntent so
    // the stage's prepare resolves entrySource=homework_upload.
    let intakeId = "";
    if (detected.intakeId) {
      const confirmed = await confirmHomeworkIntake(detected.intakeId);
      if (confirmed.status !== "success" || confirmed.data?.status !== "confirmed") {
        setInlineError(errorText(confirmed.error, t("uploadError")));
        return;
      }
      intakeId = detected.intakeId;
    }
    // The SAME RouteIntent a /learner/stage/<tutorId>?mode=homework deep link
    // produces (ADR 0021) · TutorStage consumes intent.mode and prepares its
    // own durable shell session (ADR 0004); nothing is opened here.
    navigate("stage", {
      intent: navIntent({
        canonicalPath: `/learner/stage/${detected.tutorSlug}?mode=homework${intakeId ? `&intakeId=${intakeId}` : ""}`,
        role: "learner",
        screen: "stage",
        params: { tutorId: detected.tutorSlug, ...(intakeId ? { intakeId } : {}) },
        query: intakeId ? { mode: "homework", intakeId } : { mode: "homework" },
        mode: "homework",
        parentDestination: "homework",
      }),
      stageTutor: detected.tutorSlug,
    });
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
    // Open the assignment-SPECIFIC workspace with the same intent a
    // /learner/homework/<id> deep link produces.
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
    { id: "photo", emoji: "📷", label: t("optPhoto"), sub: t("optPhotoSub"), onPress: () => void takePhoto() },
    { id: "gallery", emoji: "🖼️", label: t("optGallery"), sub: t("optGallerySub"), onPress: () => void pickPhoto() },
    ...(pres.showTypedPath
      ? [{
          id: "type",
          emoji: "⌨️",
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

  const subjectLabel = (detectedSubject: string | null | undefined): string => {
    const key = detectedSubject ? DETECTED_SUBJECT_LABEL_KEY[detectedSubject.toUpperCase()] : undefined;
    return key ? t(key) : t("subjectLabelOther");
  };

  return (
    <View>
      <BackToHome />
      <View style={[s.page, tablet && { maxWidth: 640 }]}>
        <View style={s.headRow}>
          <Text style={{ fontSize: 30 }} accessibilityElementsHidden>🎒</Text>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[s.title, tablet && { fontSize: 28 }]} accessibilityRole="header">{t("title")}</Text>
            <Text style={s.promise}>{t("promise")}</Text>
          </View>
          {eng.data ? (
            <View style={s.starPill} accessibilityLabel={tm("starsLabel", { stars: eng.data.stars })}>
              <Text style={{ fontSize: 14 }}>⭐</Text>
              <Text style={s.starPillText}>{eng.data.stars}</Text>
            </View>
          ) : null}
        </View>

        {/* §4.2 journey strip · hidden on the sub-lock screen, per spec. */}
        {screen.kind !== "subLock" ? <HomeworkPhaseBar phase={phase} /> : null}

        {screen.kind === "processing" ? (
          <View style={[s.card, s.processing]} accessibilityLiveRegion="polite" testID="homework-processing">
            <View style={s.processingThumb}>
              <Text style={{ fontSize: 18 }}>📄</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[s.cardTitle, { fontSize: pres.vars.h2 - 3 }]}>{t("processingTitle")}</Text>
              <Text style={s.cardBody}>{t("processingBody")}</Text>
            </View>
            <ActivityIndicator color={C.primary} />
          </View>
        ) : null}

        {screen.kind === "review" ? (
          <ReviewCheck
            assignment={screen.assignment}
            showTypedPath={pres.showTypedPath}
            detecting={detecting || correcting}
            errorText={inlineError}
            correctionUnavailable={correctionUnavailable}
            confirming={confirmingUpload}
            supportedSubjects={supportedSubjects}
            vars={pres.vars}
            subjectLabel={subjectLabel}
            onConfirm={() => void confirmUploadReview(screen.assignment)}
            onRetake={() => void takePhoto()}
            onTypeInstead={startTypedNewTask}
            onPickSubject={(subject) => void correctSubject(subject)}
          />
        ) : null}

        {screen.kind === "ocrError" ? (
          <View style={[s.card, s.centerCard, { borderRadius: pres.vars.radius }]} testID="homework-ocr-error">
            <Image source={CLOUD} style={{ width: 90, height: 70, opacity: 0.9 }} resizeMode="contain" accessibilityElementsHidden />
            <Text style={[s.cardTitle, { fontSize: pres.vars.h2, textAlign: "center" }]} accessibilityRole="header">{t("ocrErrTitle")}</Text>
            <Text style={[s.cardBody, { textAlign: "center" }]}>{t("ocrErrBody")}</Text>
            <Pressable onPress={() => void takePhoto()} accessibilityRole="button" style={[s.primary, shadowPurple(10), { alignSelf: "stretch" }]}>
              <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: pres.vars.ctaHeight }]}>
                <Text style={[s.primaryText, { fontSize: pres.vars.ctaFont }]}>{t("ocrErrRetake")}</Text>
              </LinearGradient>
            </Pressable>
            <Pressable onPress={goCapture} accessibilityRole="button" style={[s.softBtn, { minHeight: 48, alignSelf: "stretch" }]}>
              <Text style={s.softBtnText}>{pres.showTypedPath ? t("ocrErrType") : t("ocrErrPick")}</Text>
            </Pressable>
          </View>
        ) : null}

        {screen.kind === "unavailable" ? (
          <View style={[s.card, s.centerCard, { borderRadius: pres.vars.radius }]} testID="homework-unavailable">
            <Text style={{ fontSize: 38 }} accessibilityElementsHidden>📷</Text>
            <Text style={[s.cardTitle, { fontSize: pres.vars.h2, textAlign: "center" }]} accessibilityRole="header">{t("unavailableTitle")}</Text>
            <Text style={[s.cardBody, { textAlign: "center" }]}>{t("unavailableBody")}</Text>
            {heldRef.current ? (
              <Pressable
                onPress={() => {
                  // Honest re-probe: the retry IS the real upload again.
                  const held = heldRef.current;
                  if (held) void sendImage(held.base64, held.mimeType);
                }}
                accessibilityRole="button"
                style={[s.primary, shadowPurple(10), { alignSelf: "stretch" }]}
              >
                <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: pres.vars.ctaHeight }]}>
                  <Text style={[s.primaryText, { fontSize: pres.vars.ctaFont }]}>{t("unavailableRetry")}</Text>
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

        {screen.kind === "capture" ? (
          <>
            {/* §5.16 resume · REAL in-flight assignments continue first. The
                list read degrades to [] when tutor-svc is absent, so this
                section simply isn't there rather than promising work that
                can't be reopened. */}
            <ContinueAssignments
              assignments={past.data ?? []}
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
            <Text style={[s.captureTitle, { fontSize: pres.vars.h2 }]} accessibilityRole="header">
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
                  style={[s.optionCard, { borderRadius: pres.vars.radius }, detecting && s.dim]}
                >
                  <Text style={{ fontSize: 28 }} accessibilityElementsHidden>{option.emoji}</Text>
                  <Text style={s.optionLabel}>{option.label}</Text>
                  {pres.showOptionSubtitles ? <Text style={s.optionSub}>{option.sub}</Text> : null}
                </Pressable>
              ))}
            </View>

            <Text style={s.orPick}>{t("orPickSubject")}</Text>
            <View style={s.chipsGrid} accessibilityLabel={t("intakePrompt")}>
              {SUBJECT_CHIPS.map((chip) => (
                <Pressable
                  key={chip.key}
                  onPress={() => void detect(chip.key)}
                  disabled={detecting}
                  accessibilityRole="button"
                  style={[s.subjectChip, { borderRadius: pres.vars.radius }, detecting && s.dim]}
                >
                  <Text style={{ fontSize: 19 }} accessibilityElementsHidden>{chip.emoji}</Text>
                  <Text style={s.subjectChipText}>{t(chip.labelKey)}</Text>
                </Pressable>
              ))}
            </View>

            {pres.showTypedPath ? (
              <View style={s.typedRow}>
                <TextInput
                  ref={textRef}
                  value={text}
                  onChangeText={setText}
                  editable={!detecting}
                  placeholder={t("describePlaceholder")}
                  placeholderTextColor={C.warmInkFaint}
                  accessibilityLabel={t("describePlaceholder")}
                  multiline
                  style={[s.typedInput, { maxHeight: 120 }]}
                  testID="homework-typed-intake"
                />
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
                      if (held) void sendImage(held.base64, held.mimeType);
                    }}
                    accessibilityRole="button"
                    style={[s.retryBtn, { minHeight: 44 }]}
                  >
                    <Text style={s.retryBtnText}>{t("tryUploadAgain")}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {/* Typed-path subject check (§5.7 register): the detected banner
                IS the reading check for typed entry · nothing was OCR'd. */}
            {detected && !detecting ? (
              <View style={[s.card, s.detectedCard, { borderRadius: pres.vars.radius }]} accessibilityLiveRegion="polite" testID="homework-detected">
                <Text style={s.eyebrow}>{t("detectedEyebrow")}</Text>
                {/* D05 ObjectiveConfirmCard: objective guess + confidence on
                    EVERY intake path (typed + upload) before binding. */}
                <Text style={s.objectiveNote}>
                  {t("objective", { subject: String((detected.objectiveGuess as { subject?: unknown } | null)?.subject ?? detected.detectedSubject) })}
                  {" · "}
                  {t("confidence", { level: t(`confLabel.${detected.confidence}`) })}
                </Text>
                {/* HW-01: the exact question the server persisted. */}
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
                <Pressable onPress={startShell} accessibilityRole="button" testID="homework-detected-start" style={[s.primary, shadowPurple(10)]}>
                  <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: pres.vars.ctaHeight }]}>
                    <Text style={[s.primaryText, { fontSize: pres.vars.ctaFont }]}>{t("looksRight")}</Text>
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
                      // HW-01 correction: reject the pending intake so nothing
                      // binds, and return the learner to their own words.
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
  );
}

/* ------------------------------------------------------------------ */
/* §5.7 reading check · counts only, over what the wire really has     */
/* ------------------------------------------------------------------ */

function ReviewCheck({
  assignment, showTypedPath, detecting, errorText, correctionUnavailable = false, confirming = false, supportedSubjects = null,
  vars, subjectLabel, onConfirm, onRetake, onTypeInstead, onPickSubject,
}: {
  assignment: HomeworkAssignment & { version?: number; tutorSlug?: string; intakeId?: string; correction?: HomeworkCorrection };
  showTypedPath: boolean;
  detecting: boolean;
  errorText: string | null;
  correctionUnavailable?: boolean;
  confirming?: boolean;
  supportedSubjects?: string[] | null;
  vars: { radius: number; h2: number; ctaHeight: number; ctaFont: number };
  subjectLabel: (detectedSubject: string | null | undefined) => string;
  onConfirm: () => void;
  onRetake: () => void;
  onTypeInstead: () => void;
  onPickSubject: (subject: string) => void;
}) {
  const { t } = useHomeworkMsg("learner.lesson.homework");
  const [notRightOpen, setNotRightOpen] = React.useState(false);
  const [wrongSubjectOpen, setWrongSubjectOpen] = React.useState(false);
  const label = subjectLabel(assignment.detectedSubject ?? assignment.subject);
  const subjectOptions = supportedSubjects === null
    ? SUBJECT_CHIPS.map((chip) => ({ key: chip.key, label: t(chip.labelKey), emoji: chip.emoji }))
    : supportedSubjects.map((subject) => ({
        key: subject,
        label: subjectLabel(subject),
        emoji: SUBJECT_CHIPS.find((chip) => chip.key.toUpperCase() === subject.toUpperCase())?.emoji ?? "📚",
      }));
  const tutorKey = assignment.detectedSubject
    ? DETECTED_SUBJECT_TO_TUTOR[assignment.detectedSubject.toUpperCase()]
    : undefined;
  const tutorName = tutorKey ? (getTutorShell(tutorKey)?.name ?? tutorKey) : null;

  return (
    <View style={[s.card, s.reviewCard, { borderRadius: vars.radius }]} testID="homework-review">
      <Text style={s.eyebrow}>{t("reviewEyebrow")}</Text>
      <View style={s.detectedRow}>
        <Text style={[s.cardTitle, { fontSize: vars.h2 }]} accessibilityRole="header">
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

      <Pressable
        onPress={onConfirm}
        disabled={confirming}
        accessibilityRole="button"
        accessibilityState={{ disabled: confirming }}
        testID="homework-review-start"
        style={[s.primary, shadowPurple(10), confirming && { opacity: 0.6 }]}
      >
        <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: vars.ctaHeight }]}>
          <Text style={[s.primaryText, { fontSize: vars.ctaFont }]}>{correctionUnavailable ? t("reviewKeepDetected") : t("reviewStart")}</Text>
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
            <Text style={s.softBtnText}>📷 {t("reviewRetake")}</Text>
          </Pressable>
          {showTypedPath ? (
            <Pressable onPress={onTypeInstead} accessibilityRole="button" style={[s.softBtn, { minHeight: 48, flex: 1 }]}>
              <Text style={s.softBtnText}>⌨️ {t("reviewTypeInstead")}</Text>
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
                style={[s.subjectChip, { borderRadius: 16 }, detecting && s.dim]}
              >
                <Text style={{ fontSize: 17 }} accessibilityElementsHidden>{option.emoji}</Text>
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
  const tutorKey = detectedSubject ? DETECTED_SUBJECT_TO_TUTOR[detectedSubject.toUpperCase()] : undefined;
  const label = subjectLabel(detectedSubject);

  async function askGrownup() {
    if (!tutorKey || askState === "sending") return;
    setAskState("sending");
    const res = await api.requestParentUpgrade(learnerId, { tutorKey });
    // Server-confirmed only: "sent" never renders for a request that failed.
    setAskState(res.status === "success" ? "sent" : "failed");
  }

  return (
    <View style={[s.card, s.centerCard, { borderRadius: vars.radius }]} testID="homework-sublock">
      <View>
        <Text style={{ fontSize: 42 }} accessibilityElementsHidden>📝</Text>
        <Text style={s.lockBadge} accessibilityElementsHidden>🔒</Text>
      </View>
      {askState !== "sent" ? (
        <>
          <Text style={[s.cardTitle, { fontSize: vars.h2, textAlign: "center" }]} accessibilityRole="header">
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
              style={[s.primary, shadowPurple(10), { alignSelf: "stretch" }, askState === "sending" && s.dim]}
            >
              <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: vars.ctaHeight }]}>
                <Text style={[s.primaryText, { fontSize: vars.ctaFont }]}>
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
          <Text style={[s.cardTitle, { fontSize: vars.h2, textAlign: "center", color: C.sessionSavedFg }]} accessibilityLiveRegion="polite" testID="homework-sublock-sent">
            {t("lockSentTitle")} ✓
          </Text>
          <Text style={[s.cardBody, { textAlign: "center" }]}>{t("lockSentBody")}</Text>
          <Pressable onPress={onPickAnother} accessibilityRole="button" style={[s.primary, shadowPurple(10), { alignSelf: "stretch" }]}>
            <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: vars.ctaHeight }]}>
              <Text style={[s.primaryText, { fontSize: vars.ctaFont }]}>{t("lockOther")}</Text>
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
  assignments, ctaHeight, onOpen,
}: {
  assignments: HomeworkAssignment[];
  ctaHeight: number;
  onOpen: (assignmentId: string) => void;
}) {
  const { msg } = useHomeworkMsg("learner.lesson.homework");
  const open = assignments.filter((a) => isOpenHomework(a.status));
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
            <Text style={{ fontSize: 20 }} accessibilityElementsHidden>📚</Text>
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
  page: { width: "100%", maxWidth: 460, alignSelf: "center" },
  headRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.warmInk },
  promise: { fontSize: 13, fontWeight: "700", color: C.teal, marginTop: 2, fontFamily: FONT.body },
  starPill: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: C.warmCardBorder, backgroundColor: C.card, borderRadius: RADIUS.pill, paddingHorizontal: 11, paddingVertical: 5 },
  starPillText: { fontWeight: "800", fontSize: 14, color: C.warmInk, fontFamily: FONT.body },

  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.warmCardBorder },
  cardTitle: { fontFamily: FONT.headingMd, fontWeight: "600", color: C.warmInk },
  cardBody: { fontSize: 13.5, fontWeight: "600", lineHeight: 20, color: C.warmInkSoft, marginTop: 4, fontFamily: FONT.body },
  centerCard: { alignItems: "center", gap: 10, padding: 22, marginTop: 16, ...shadow(3) },
  processing: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, padding: 14, marginTop: 16 },
  processingThumb: { width: 38, height: 50, borderRadius: 6, borderWidth: 1, borderColor: C.warmStageIdle, backgroundColor: C.warmSoftBg, alignItems: "center", justifyContent: "center" },

  captureTitle: { fontFamily: FONT.headingMd, fontWeight: "600", color: C.warmInk, marginTop: 18 },
  optionsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 10 },
  optionCard: { flexGrow: 1, flexBasis: "45%", minHeight: 104, borderWidth: 1.5, borderColor: C.warmCardBorder, backgroundColor: C.card, alignItems: "center", justifyContent: "center", gap: 4, padding: 12 },
  optionLabel: { fontSize: 14, fontWeight: "800", color: C.warmInk, textAlign: "center", fontFamily: FONT.body },
  optionSub: { fontSize: 11.5, fontWeight: "600", color: C.warmInkSoft, textAlign: "center", fontFamily: FONT.body },

  orPick: { fontSize: 13.5, fontWeight: "600", color: C.warmInkSoft, marginTop: 16, fontFamily: FONT.body },
  chipsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  subjectChip: { flexGrow: 1, flexBasis: "45%", minHeight: 64, borderWidth: 1.5, borderColor: C.warmCardBorder, backgroundColor: C.card, alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 10, paddingVertical: 8 },
  subjectChipText: { fontSize: 14, fontWeight: "800", color: C.warmInk, fontFamily: FONT.body },

  typedRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 },
  typedInput: { flex: 1, borderWidth: 1, borderColor: C.warmControlBorder, borderRadius: RADIUS.pill, backgroundColor: C.card, paddingHorizontal: 16, minHeight: 48, fontSize: 15, color: C.warmInk, fontFamily: FONT.body },
  typedSend: { width: 48, height: 48, borderRadius: RADIUS.pill, backgroundColor: C.teal, alignItems: "center", justifyContent: "center" },
  typedSendText: { color: C.white, fontSize: 18, fontWeight: "800" },

  detecting: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 },
  inlineError: { backgroundColor: C.warnWash, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, marginTop: 12, gap: 8 },
  inlineErrorText: { fontSize: 13, fontWeight: "700", color: C.warnInkDeep, fontFamily: FONT.body },
  retryBtn: { alignSelf: "flex-start", borderWidth: 2, borderColor: C.sessionOfflineBorder, backgroundColor: C.card, borderRadius: RADIUS.pill, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  retryBtnText: { fontSize: 13, fontWeight: "800", color: C.warnInkDeep, fontFamily: FONT.body },

  detectedCard: { padding: 16, marginTop: 16, gap: 10 },
  taskQuote: { borderLeftWidth: 4, borderLeftColor: C.warmControlBorder, paddingLeft: 10, gap: 2 },
  eyebrow: { fontSize: 11.5, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase", color: C.warmInkSoft, fontFamily: FONT.body },
  detectedRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 4 },
  detectedText: { fontSize: 15, fontWeight: "800", color: C.warmInk, fontFamily: FONT.body },
  objectiveNote: { fontSize: 12.5, fontWeight: "700", color: C.warmInkSoft, marginTop: 6, fontFamily: FONT.body },
  link: { fontSize: 13.5, fontWeight: "800", color: C.primaryDeep, textDecorationLine: "underline", fontFamily: FONT.body },
  tutorChip: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.primaryWashDeep, borderRadius: RADIUS.pill, paddingLeft: 4, paddingRight: 10, paddingVertical: 3 },
  tutorChipText: { fontSize: 13, fontWeight: "800", color: C.sessionCompleteFg, fontFamily: FONT.body },

  reviewCard: { padding: 16, marginTop: 16, gap: 8 },
  reviewCount: { fontSize: 13.5, fontWeight: "700", color: C.warmInkSoft, fontFamily: FONT.body },
  reviewBtnRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  linkBtn: { paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  linkBtnText: { fontSize: 12.5, fontWeight: "800", color: C.primaryDeep, textDecorationLine: "underline", fontFamily: FONT.body },

  lockBadge: { position: "absolute", right: -12, bottom: -4, fontSize: 15 },

  continueSection: { marginTop: 16, backgroundColor: C.tealWash, borderWidth: 2, borderColor: C.successBorderTint, borderRadius: 18, padding: 13 },
  continueHead: { fontSize: 12.5, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: C.successInkDeep, fontFamily: FONT.body },
  continueRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.card, borderWidth: 1, borderColor: C.successBorderTint, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 9 },
  continueTitle: { fontSize: 14, fontWeight: "800", color: C.warmInk, fontFamily: FONT.body },
  continueSub: { fontSize: 12, fontWeight: "700", color: C.successInkDeep, marginTop: 1, fontFamily: FONT.body },
  continueArrow: { fontSize: 17, color: C.successInkDeep, fontWeight: "800" },

  recentHead: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, marginBottom: 10, color: C.warmInk },
  recentRow: { flexDirection: "row", alignItems: "center", gap: 11, borderWidth: 1, borderColor: C.warmCardBorder, backgroundColor: C.card, borderRadius: RADIUS.lg, padding: 12, ...shadow(2) },
  recentTitle: { fontWeight: "800", fontSize: 14, color: C.warmInk, fontFamily: FONT.body },
  recentMeta: { fontSize: 12, marginTop: 1, color: C.warmInkSoft, fontFamily: FONT.body },
  recentStatus: { fontWeight: "800", fontSize: 11.5, fontFamily: FONT.body },

  softBtn: { borderWidth: 1.5, borderColor: C.warmControlBorder, backgroundColor: C.card, borderRadius: RADIUS.pill, paddingHorizontal: 15, alignItems: "center", justifyContent: "center" },
  softBtnText: { fontSize: 13, fontWeight: "800", color: C.warmInkSoft, fontFamily: FONT.body },
  dim: { opacity: 0.55 },
  primary: { width: "100%", borderRadius: RADIUS.lg, overflow: "hidden" },
  primaryGrad: { flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  primaryText: { color: C.white, fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16 },
});
