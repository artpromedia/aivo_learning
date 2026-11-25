import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../ApprovedType";
import { useTranslations, useLocale } from "@mobile/i18n";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { resolveAudioLocale } from "@aivo/stage-runtime/learner";
import type { LearnerWorkArtifactRef } from "@aivo/lesson-shell/client";
import type { StageSpeechAttemptRequest } from "@aivo/tutor-surface-protocol";
import { getStageSpeechCapabilities, uploadStageSpeechAttempt } from "@/lib/api/stage-speech";
import { saveKStepDraft, withdrawKStepDraft, type KDraftBody, type KExtendedAnswerBody } from "@/lib/api/k-lessons";
import { requestMicrophonePermission } from "@mobile/lib/microphonePermission";
import { createRetainedSpeechRecorder, playRetainedSpeech, setRetainedSpeechMode, speechCaptureBuild, type NativeRecorder } from "@mobile/components/learner-stage/nativeMediaPort";
import { EMPTY_WORK, submissionFor, type KResult, type KStep, type KStepResult } from "@/components/learner/kindergarten/kModel";
import { captureDraftForStep, newKAttemptKey } from "@/components/learner/kindergarten/kWorkCapture";
import { C, RADIUS } from "@mobile/theme";

type LocalRecording = { uri: string; mimeType: StageSpeechAttemptRequest["mimeType"] };
type FileLike = { size: number | null; base64(): Promise<string>; delete(): void };

function localFile(uri: string): FileLike | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File } = require("expo-file-system") as { File: new (path: string) => FileLike };
    return new File(uri);
  } catch {
    return null;
  }
}

export function KVoiceCaptureNative({
  sessionId,
  step,
  draft,
  onAnswer,
  onCaptureDenied,
  onComplete,
  onUnsupported,
}: {
  sessionId: string;
  step: KStep;
  draft: unknown;
  onAnswer: (body: KExtendedAnswerBody) => Promise<KResult<KStepResult>>;
  onCaptureDenied: (result: Extract<KResult<KStepResult>, { ok: true }>) => void;
  onComplete: (result: Extract<KResult<KStepResult>, { ok: true }>) => void;
  onUnsupported: () => void;
}) {
  const t = useTranslations("learner.kindergarten.work");
  const locale = useLocale().locale;
  const initial = React.useMemo(() => captureDraftForStep(draft, step), [draft, step]);
  const [baseRevision, setBaseRevision] = React.useState(initial.baseRevision);
  const [capabilities, setCapabilities] = React.useState<{ policyVersion: string | null; languages: string[]; consented: boolean } | null>(null);
  const [recording, setRecording] = React.useState(false);
  const [processing, setProcessing] = React.useState(false);
  const [local, setLocal] = React.useState<LocalRecording | null>(null);
  const [voiceRef, setVoiceRef] = React.useState<Extract<LearnerWorkArtifactRef, { kind: "voice" }> | null>(
    initial.artifactRef?.kind === "voice" ? initial.artifactRef : null,
  );
  const [denied, setDenied] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [receiptNotice, setReceiptNotice] = React.useState<string | null>(null);
  const recorder = React.useRef<NativeRecorder | null>(null);
  const stopPlayback = React.useRef<(() => void) | null>(null);
  const attemptKey = React.useRef<string | null>(null);
  const commandId = React.useRef<string | null>(null);
  const draftSaved = React.useRef(initial.artifactRef?.kind === "voice");

  React.useEffect(() => {
    let live = true;
    void getStageSpeechCapabilities().then((value) => { if (live) setCapabilities(value); });
    return () => {
      live = false;
      stopPlayback.current?.();
      if (local?.uri) localFile(local.uri)?.delete();
    };
  }, [local?.uri]);

  const releaseLocal = () => {
    stopPlayback.current?.();
    stopPlayback.current = null;
    if (local?.uri) localFile(local.uri)?.delete();
    setLocal(null);
    setRecording(false);
    setProcessing(false);
  };

  const deny = async (reason: "permission_denied" | "no_consent" | "policy" | "unsupported" | "unavailable") => {
    setDenied(true);
    setNotice(null);
    attemptKey.current ??= newKAttemptKey();
    const result = await onAnswer({
      ...submissionFor(step, EMPTY_WORK),
      responseMode: "capture_denied",
      attemptKey: attemptKey.current,
      baseRevision,
      captureDenied: { mode: "voice", reason },
    } as KExtendedAnswerBody);
    if (result.ok) {
      attemptKey.current = newKAttemptKey();
      onCaptureDenied(result);
      setReceiptNotice(t("captureDenied"));
    } else if (result.error === "work_modality_unsupported") {
      onUnsupported();
    } else {
      setNotice(result.error === "invalid_work" ? t("invalidWork") : t("submitFailed"));
    }
  };

  const record = async () => {
    setNotice(null);
    setReceiptNotice(null);
    setDenied(false);
    if (!capabilities?.consented) {
      await deny(capabilities === null ? "policy" : "no_consent");
      return;
    }
    const resolved = resolveAudioLocale(locale, capabilities.languages);
    if (!resolved || !capabilities.policyVersion) {
      await deny("policy");
      return;
    }
    if (!speechCaptureBuild()) {
      await deny("unsupported");
      return;
    }
    if (await requestMicrophonePermission() !== "granted") {
      await deny("permission_denied");
      return;
    }
    try {
      recorder.current = createRetainedSpeechRecorder();
      if (!recorder.current) return await deny("unsupported");
      await setRetainedSpeechMode({ allowsRecording: true, playsInSilentMode: true });
      await recorder.current.prepareToRecordAsync();
      recorder.current.record();
      commandId.current = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      attemptKey.current = newKAttemptKey();
      setRecording(true);
    } catch {
      await deny("unavailable");
    }
  };

  const stop = async () => {
    setProcessing(true);
    try {
      await recorder.current?.stop();
      await setRetainedSpeechMode({ allowsRecording: false, playsInSilentMode: true });
      const uri = recorder.current?.uri;
      if (!uri) {
        setProcessing(false);
        await deny("unavailable");
        return;
      }
      setLocal({ uri, mimeType: "audio/mp4" });
    } catch {
      await deny("unavailable");
    } finally {
      setRecording(false);
      setProcessing(false);
    }
  };

  const saveDraft = async (ref: Extract<LearnerWorkArtifactRef, { kind: "voice" }>) => {
    const result = await saveKStepDraft(sessionId, {
      ...submissionFor(step, EMPTY_WORK),
      responseMode: "voice",
      artifactRef: ref,
      interpretation: { status: "unconfirmed", text: null },
      baseRevision,
    } as KDraftBody);
    if (!result.ok) return null;
    setBaseRevision(result.data.revision);
    draftSaved.current = true;
    return result.data.revision;
  };

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    let ref = voiceRef;
    let answerRevision = baseRevision;
    if (!ref && local) {
      const resolved = capabilities ? resolveAudioLocale(locale, capabilities.languages) : null;
      const file = localFile(local.uri);
      if (!resolved || !commandId.current || !file?.size) {
        setBusy(false);
        await deny("unavailable");
        return;
      }
      let upload;
      try {
        upload = await uploadStageSpeechAttempt({
          ref: { sessionId, problemId: step.stepId, revision: step.taskVersion },
          commandId: commandId.current,
          purpose: "assessed-speech",
          locale: resolved.locale,
          mimeType: local.mimeType,
          audioBase64: await file.base64(),
        });
      } catch {
        upload = null;
      }
      if (!upload?.ok || upload.result.status === "unavailable") {
        releaseLocal();
        setBusy(false);
        await deny(upload?.ok ? "unavailable" : upload?.reason === "no-consent" ? "no_consent" : upload?.reason === "unsupported" ? "unsupported" : "unavailable");
        return;
      }
      ref = { kind: "voice", attemptId: upload.result.receipt.attemptId, digest: upload.result.receipt.digest };
      setVoiceRef(ref);
    }
    if (!ref) {
      setBusy(false);
      return;
    }
    if (!draftSaved.current) {
      const revision = await saveDraft(ref);
      if (revision === null) {
        setBusy(false);
        setNotice(t("draftSaveFailed"));
        return;
      }
      answerRevision = revision;
    }
    attemptKey.current ??= newKAttemptKey();
    const result = await onAnswer({
      ...submissionFor(step, EMPTY_WORK),
      responseMode: "voice",
      attemptKey: attemptKey.current,
      baseRevision: answerRevision,
      artifactRef: ref,
      interpretation: { status: "confirmed", text: null },
    } as KExtendedAnswerBody);
    setBusy(false);
    if (result.ok) {
      releaseLocal();
      return onComplete(result);
    }
    if (result.error === "work_modality_unsupported") return onUnsupported();
    setNotice(result.error === "invalid_work" ? t("invalidWork") : t("submitFailed"));
  };

  const tryAgain = () => {
    releaseLocal();
    setVoiceRef(null);
    draftSaved.current = false;
    attemptKey.current = null;
    commandId.current = null;
    void record();
  };

  const startOver = async () => {
    if (busy) return;
    setBusy(true);
    const result = await withdrawKStepDraft(sessionId, step.stepId, {
      taskId: step.taskId,
      taskVersion: step.taskVersion,
      baseRevision,
    });
    setBusy(false);
    if (!result.ok) {
      setNotice(t("submitFailed"));
      return;
    }
    setBaseRevision(result.data.revision);
    setVoiceRef(null);
    draftSaved.current = false;
    attemptKey.current = null;
    commandId.current = null;
    releaseLocal();
    setDenied(false);
    setNotice(null);
  };

  const playBack = () => {
    if (!local) return;
    try {
      stopPlayback.current?.();
      stopPlayback.current = playRetainedSpeech(local.uri);
    } catch {
      stopPlayback.current?.();
      stopPlayback.current = null;
    }
  };

  return (
    <View style={{ gap: 8, padding: 12, backgroundColor: C.card, borderRadius: RADIUS.lg }} testID="k-voice-capture">
      {initial.artifactRef?.kind === "voice" ? <Text accessibilityLiveRegion="polite" testID="k-not-handed-in-yet">{t("notHandedInYet")}</Text> : null}
      {!voiceRef && !local && !recording && !processing ? <Action label={denied ? t("askMicAgain") : t("recordVoice")} testID={denied ? "k-ask-mic-again" : "k-voice-record"} disabled={!capabilities} onPress={() => void record()} /> : null}
      {recording ? <Action label={t("stopRecording")} testID="k-voice-stop" onPress={() => void stop()} /> : null}
      {processing ? <Text accessibilityLiveRegion="polite">{t("processingRecording")}</Text> : null}
      {local ? (
        <View testID="k-voice-confirm" style={{ gap: 8 }}>
          <Action label={t("playItBack")} testID="k-voice-playback" disabled={busy} onPress={playBack} />
          <Action label={t("thatIsWhatISaid")} testID="k-voice-confirm-submit" disabled={busy} onPress={() => void confirm()} />
          <Action label={t("tryAgain")} testID="k-voice-try-again" disabled={busy} onPress={tryAgain} />
        </View>
      ) : voiceRef ? (
        <View testID="k-voice-confirm" style={{ gap: 8 }}>
          <Action label={t("thatIsWhatISaid")} testID="k-voice-confirm-submit" disabled={busy} onPress={() => void confirm()} />
          <Action label={t("tryAgain")} testID="k-voice-try-again" disabled={busy} onPress={tryAgain} />
          {baseRevision > 0 ? <Action label={t("startOver")} testID="k-voice-start-over" disabled={busy} onPress={() => void startOver()} /> : null}
        </View>
      ) : null}
      {receiptNotice ? <Text accessibilityLiveRegion="polite" testID="k-capture-denied">{receiptNotice}</Text> : null}
      {notice ? <Text accessibilityRole="alert" testID="k-voice-notice">{notice}</Text> : null}
    </View>
  );
}

function Action({ label, onPress, disabled = false, testID }: { label: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  return (
    <ScanTarget label={label} enabled={!disabled} onActivate={onPress}>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} testID={testID} onPress={onPress} style={{ minHeight: 56, justifyContent: "center", paddingHorizontal: 16, borderRadius: RADIUS.lg, backgroundColor: C.primary, opacity: disabled ? 0.55 : 1 }}>
        <Text style={{ color: C.white, fontWeight: "700" }}>{label}</Text>
      </Pressable>
    </ScanTarget>
  );
}
