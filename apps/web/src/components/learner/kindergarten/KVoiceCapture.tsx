"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { resolveAudioLocale } from "@aivo/stage-runtime/learner";
import type { LearnerWorkArtifactRef } from "@aivo/lesson-shell/client";
import type { StageSpeechAttemptRequest } from "@aivo/tutor-surface-protocol";
import { getStageSpeechCapabilities, uploadStageSpeechAttempt } from "@/lib/api/stage-speech";
import { saveKStepDraft, withdrawKStepDraft, type KDraftBody, type KExtendedAnswerBody } from "@/lib/api/k-lessons";
import { EMPTY_WORK, submissionFor, type KResult, type KStep, type KStepResult } from "./kModel";
import { captureDraftForStep, newKAttemptKey } from "./kWorkCapture";

const MAX_CAPTURE_MS = 20_000;

type LocalRecording = { blob: Blob; url: string; mimeType: StageSpeechAttemptRequest["mimeType"] };

export function KVoiceCapture({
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
  const locale = useLocale();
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
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const chunksRef = React.useRef<BlobPart[]>([]);
  const attemptKey = React.useRef<string | null>(null);
  const commandId = React.useRef<string | null>(null);

  React.useEffect(() => {
    let live = true;
    void getStageSpeechCapabilities().then((value) => { if (live) setCapabilities(value); });
    return () => {
      live = false;
      recorderRef.current?.stream?.getTracks().forEach((track) => track.stop());
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (local?.url) URL.revokeObjectURL(local.url);
    };
  }, [local?.url]);

  const releaseLocal = () => {
    if (local?.url) URL.revokeObjectURL(local.url);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    chunksRef.current = [];
    setLocal(null);
    setRecording(false);
    setProcessing(false);
  };

  const record = async () => {
    setNotice(null);
    setReceiptNotice(null);
    setDenied(false);
    if (!capabilities?.consented) {
      await deny("no_consent");
      return;
    }
    const resolved = resolveAudioLocale(locale, capabilities.languages);
    if (!resolved || !capabilities.policyVersion) {
      await deny("policy");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      await deny("unsupported");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      await deny("permission_denied");
      return;
    }
    const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType });
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      await deny("unsupported");
      return;
    }
    streamRef.current = stream;
    recorderRef.current = recorder;
    chunksRef.current = [];
    commandId.current = newKAttemptKey();
    attemptKey.current = newKAttemptKey();
    recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      const blob = new Blob(chunksRef.current, { type: mimeType });
      chunksRef.current = [];
      setProcessing(false);
      if (!blob.size) {
        void deny("unavailable");
        return;
      }
      setLocal({ blob, url: URL.createObjectURL(blob), mimeType: mimeType as LocalRecording["mimeType"] });
    };
    recorder.start();
    setRecording(true);
    window.setTimeout(() => {
      if (recorder.state === "recording") recorder.stop();
    }, MAX_CAPTURE_MS);
  };

  const stop = () => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== "recording") return;
    setProcessing(true);
    recorder.stop();
    setRecording(false);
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
    return result.data.revision;
  };

  const base64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("audio_read_failed"));
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(blob);
  });

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    let ref = voiceRef;
    let answerRevision = baseRevision;
    if (!ref && local) {
      const resolved = capabilities ? resolveAudioLocale(locale, capabilities.languages) : null;
      if (!resolved || !commandId.current) {
        setBusy(false);
        await deny("policy");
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
          audioBase64: await base64(local.blob),
        });
      } catch {
        upload = null;
      }
      if (!upload?.ok || upload.result.status === "unavailable") {
        setBusy(false);
        await deny(upload?.ok ? "unavailable" : upload?.reason === "no-consent" ? "no_consent" : upload?.reason === "unsupported" ? "unsupported" : "unavailable");
        return;
      }
      ref = { kind: "voice", attemptId: upload.result.receipt.attemptId, digest: upload.result.receipt.digest };
      setVoiceRef(ref);
      const savedRevision = await saveDraft(ref);
      if (savedRevision === null) {
        setBusy(false);
        setNotice(t("draftSaveFailed"));
        return;
      }
      setBaseRevision(savedRevision);
      answerRevision = savedRevision;
    }
    if (!ref) {
      setBusy(false);
      return;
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

  const tryAgain = () => {
    releaseLocal();
    setVoiceRef(null);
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
    attemptKey.current = null;
    commandId.current = null;
    releaseLocal();
    setDenied(false);
    setNotice(null);
  };

  return (
    <section className="rounded-3xl bg-[#FFFCF4] p-4" data-testid="k-voice-capture">
      {initial.artifactRef?.kind === "voice" ? <p role="status" data-testid="k-not-handed-in-yet">{t("notHandedInYet")}</p> : null}
      {!voiceRef && !local && !recording && !processing ? (
        <button type="button" data-testid={denied ? "k-ask-mic-again" : "k-voice-record"} disabled={!capabilities} onClick={() => void record()}>{denied ? t("askMicAgain") : t("recordVoice")}</button>
      ) : null}
      {recording ? <button type="button" data-testid="k-voice-stop" onClick={stop}>{t("stopRecording")}</button> : null}
      {processing ? <p role="status">{t("processingRecording")}</p> : null}
      {local ? (
        <div data-testid="k-voice-confirm">
          <button type="button" data-testid="k-voice-playback" onClick={() => { void audioRef.current?.play(); }}>{t("playItBack")}</button>
          <audio ref={audioRef} src={local.url} hidden />
          <button type="button" data-testid="k-voice-confirm-submit" disabled={busy} onClick={() => void confirm()}>{t("thatIsWhatISaid")}</button>
          <button type="button" data-testid="k-voice-try-again" disabled={busy} onClick={tryAgain}>{t("tryAgain")}</button>
        </div>
      ) : voiceRef ? (
        <div data-testid="k-voice-confirm">
          <button type="button" data-testid="k-voice-confirm-submit" disabled={busy} onClick={() => void confirm()}>{t("thatIsWhatISaid")}</button>
          <button type="button" data-testid="k-voice-try-again" disabled={busy} onClick={tryAgain}>{t("tryAgain")}</button>
          {baseRevision > 0 ? <button type="button" data-testid="k-voice-start-over" disabled={busy} onClick={() => void startOver()}>{t("startOver")}</button> : null}
        </div>
      ) : null}
      {receiptNotice ? <p role="status" data-testid="k-capture-denied">{receiptNotice}</p> : null}
      {notice ? <p role="alert" data-testid="k-voice-notice">{notice}</p> : null}
    </section>
  );
}
