import * as React from "react";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { View } from "react-native";
import { Text } from "../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import type { CaptureReason, StageCaptureController } from "@aivo/stage-runtime/learner";
import type { CapturePolicy, StageIdentity } from "@aivo/tutor-surface-protocol";
import type { StagePreferences } from "../../../../../packages/stage-ui/src/learner-stage-types";
import { StageAction } from "./StageAction.native";
import { useCapture } from "./StageAudioControlsNative";
const REASON_KEY: Partial<Record<CaptureReason, string>> = { "permission-denied": "captureDenied", "no-microphone": "captureNoMic", "no-consent": "captureNoConsent", revoked: "captureNoConsent", offline: "captureOffline", "service-unavailable": "captureService", "policy-unavailable": "captureService", construct: "captureConstruct" };
export function StageSpeechCaptureNative({ capture, stage, policy, surfaceId, preferences, minimumTarget, style, onEvidence }: { capture: StageCaptureController; stage: StageIdentity; policy: CapturePolicy; surfaceId: string; preferences: StagePreferences; minimumTarget?: number; style: object; onEvidence: (submission: NonNullable<ReturnType<StageCaptureController["takeEvidence"]>>) => void }) {
  const t = useTranslations("stageAudio");
  const state = useCapture(capture);
  React.useEffect(() => { capture.reset(stage); }, [capture, stage]);
  const unavailable = state.status === "unavailable" || policy.kind === "disabled";
  const reason = state.status === "unavailable" ? state.reason : policy.kind === "disabled" ? policy.reason : null;
  const message = unavailable ? `${t(REASON_KEY[reason ?? "interrupted"] ?? "captureUnavailable")} ${t("captureFallback")}`
    : state.status === "requesting-permission" ? t("requesting") : state.status === "processing" ? t("processing") : state.status === "review" ? (state.transcript ? t("review", { text: state.transcript }) : t("reviewNoText")) : state.status === "cancelled" ? t("cancelled") : "";
  const action = (id: string, label: string, onPress: () => void | Promise<void>, primary = false, disabled = false) => <StageAction actionId={id} label={label} primary={primary} disabled={disabled} preferences={preferences} minimumTarget={minimumTarget} onPress={onPress}>{label}</StageAction>;
  return <View testID="stage-speech-capture" accessibilityValue={{ text: unavailable ? "unavailable" : state.status }} style={{ gap: T.geometry.gap }}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: T.geometry.gap, alignItems: "center" }}>
      {["idle", "cancelled", "unavailable", "submitted"].includes(state.status) && action("stage-record", t("record"), () => capture.record(stage, policy), true, policy.kind === "disabled" || state.status === "submitted")}
      {state.status === "recording" && <><Text testID="stage-recording-indicator" style={[style, { fontWeight: "700" }]}>● {t("recording")}</Text>{action("stage-record-stop", t("stopRecording"), () => capture.stop(), true)}</>}
      {["requesting-permission", "recording", "processing"].includes(state.status) && action("stage-record-cancel", t("cancel"), () => capture.cancel())}
      {state.status === "review" && <>{action("stage-record-use", t("useRecording"), () => { const submission = capture.takeEvidence(surfaceId); if (submission) onEvidence(submission); }, true)}{action("stage-record-again", t("recordAgain"), () => capture.cancel())}</>}
    </View>
    <Text style={style} accessibilityLiveRegion="polite">{message}</Text>
  </View>;
}
