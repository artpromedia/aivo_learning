"use client";
import * as React from "react";
import { Mic, Square } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CaptureReason, StageCaptureController } from "@aivo/stage-runtime/learner";
import type { CapturePolicy, StageIdentity } from "@aivo/tutor-surface-protocol";
import { StageAction } from "./StageAction";
import { useCaptureState } from "./StageAudioControls";
import styles from "./StageAudioControls.module.css";
const REASON_KEY: Partial<Record<CaptureReason, string>> = { "permission-denied": "captureDenied", "no-microphone": "captureNoMic", "no-consent": "captureNoConsent", revoked: "captureNoConsent", offline: "captureOffline", "service-unavailable": "captureService", "policy-unavailable": "captureService", construct: "captureConstruct" };
/**
 * Explicit Record → Ready/Recording/Stop/Cancel → review of the permitted text → explicit Use.
 * The microphone is requested only inside the Record press; any failure keeps the learner's draft and
 * offers the approved tap/type alternative with one status message.
 */
export function StageSpeechCapture({ capture, stage, policy, surfaceId, minimumTarget, onEvidence }: { capture: StageCaptureController; stage: StageIdentity; policy: CapturePolicy; surfaceId: string; minimumTarget?: number; onEvidence: (submission: NonNullable<ReturnType<StageCaptureController["takeEvidence"]>>) => void }) {
  const t = useTranslations("stageAudio");
  const state = useCaptureState(capture);
  const [elapsed, setElapsed] = React.useState(0);
  React.useEffect(() => { capture.reset(stage); }, [capture, stage]);
  React.useEffect(() => {
    if (state.status !== "recording") { setElapsed(0); return; }
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500);
    return () => window.clearInterval(timer);
  }, [state.status, state.captureId]);
  const unavailable = state.status === "unavailable" || policy.kind === "disabled";
  const reason = state.status === "unavailable" ? state.reason : policy.kind === "disabled" ? policy.reason : null;
  const message = unavailable ? `${t(REASON_KEY[reason ?? "interrupted"] ?? "captureUnavailable")} ${t("captureFallback")}`
    : state.status === "requesting-permission" ? t("requesting") : state.status === "processing" ? t("processing") : state.status === "review" ? (state.transcript ? t("review", { text: state.transcript }) : t("reviewNoText")) : state.status === "cancelled" ? t("cancelled") : "";
  return <div className={styles.capture} data-testid="stage-speech-capture" data-status={unavailable ? "unavailable" : state.status}>
    <div className={styles.captureRow}>
      {(state.status === "idle" || state.status === "cancelled" || state.status === "unavailable" || state.status === "submitted") && <StageAction actionId="stage-record" label={t("record")} primary minimumTarget={minimumTarget} disabled={policy.kind === "disabled" || state.status === "submitted"} onPress={() => capture.record(stage, policy)}><Mic aria-hidden className="size-5" /> {t("record")}</StageAction>}
      {state.status === "recording" && <>
        <span className={styles.recording} data-testid="stage-recording-indicator"><span className={styles.dot} aria-hidden />{t("recording")} {t("seconds", { count: elapsed })}</span>
        <StageAction actionId="stage-record-stop" label={t("stopRecording")} primary minimumTarget={minimumTarget} onPress={() => capture.stop()}><Square aria-hidden className="size-5" /> {t("stopRecording")}</StageAction>
      </>}
      {(state.status === "requesting-permission" || state.status === "recording" || state.status === "processing") && <StageAction actionId="stage-record-cancel" label={t("cancel")} minimumTarget={minimumTarget} onPress={() => capture.cancel()}>{t("cancel")}</StageAction>}
      {state.status === "review" && <>
        <StageAction actionId="stage-record-use" label={t("useRecording")} primary minimumTarget={minimumTarget} onPress={() => { const submission = capture.takeEvidence(surfaceId); if (submission) onEvidence(submission); }}>{t("useRecording")}</StageAction>
        <StageAction actionId="stage-record-again" label={t("recordAgain")} minimumTarget={minimumTarget} onPress={() => capture.cancel()}>{t("recordAgain")}</StageAction>
      </>}
    </div>
    <p className={styles.status} role="status" aria-live="polite" data-announcement={state.announcement?.id}>{message}</p>
  </div>;
}
