import { CapturePolicySchema, SPEECH_CAPTURE_MAX_MS, SpeechAttemptReceiptSchema, type AttemptEvidence, type CapturePolicy, type CapturePurpose, type SpeechAttemptReceipt, type StageIdentity, type Workspace } from "@aivo/tutor-surface-protocol";
import { resolveAudioLocale } from "./audio.js";
import type { CaptureFailure, CaptureSignal, MediaPort, StageClock } from "./ports.js";

export type CaptureStatus = "idle" | "unavailable" | "requesting-permission" | "recording" | "processing" | "review" | "submitted" | "cancelled";
export type CaptureReason = CaptureFailure | Extract<CapturePolicy, { kind: "disabled" }>["reason"];
export interface StageCaptureState {
  status: CaptureStatus;
  stage: StageIdentity | null;
  captureId: string | null;
  policy: CapturePolicy | null;
  reason: CaptureReason | null;
  /** Minted on the deliberate Stop that sends the recording; the explicit Submit reuses it as the attempt key. */
  commandId: string | null;
  receipt: SpeechAttemptReceipt | null;
  /** Permitted text equivalent for review (dictation: editable text answer; never acoustic evidence). */
  transcript: string | null;
  announcement: { id: string; kind: CaptureStatus } | null;
}
const IDLE: StageCaptureState = { status: "idle", stage: null, captureId: null, policy: null, reason: null, commandId: null, receipt: null, transcript: null, announcement: null };

export const STAGE_CAPTURE_CLIENT_BUILD = "web-stage@1" as const;
export const HOMEWORK_CAPTURE_CLIENT_BUILD = "web-homework@1" as const;
export const DEFAULT_APPROVED_STAGE_CAPTURE_BUILDS = Object.freeze([
  STAGE_CAPTURE_CLIENT_BUILD,
  HOMEWORK_CAPTURE_CLIENT_BUILD,
  "mobile-stage@1",
] as const);

export function isCaptureClientBuildApproved(
  captureBuild: unknown,
  approvedBuilds: readonly string[] = DEFAULT_APPROVED_STAGE_CAPTURE_BUILDS,
): boolean {
  if (typeof captureBuild !== "string") return false;
  const trimmed = captureBuild.trim();
  return trimmed.length > 0 && trimmed.length <= 128 && approvedBuilds.includes(trimmed);
}

/** Fail-closed capture policy: org flag, per-learner speech_capture consent, approved client build, connectivity, served modality, engine and advertised service languages. */
export function resolveCapturePolicy(facts: {
  organizationEnabled: boolean; consented: boolean; online: boolean; engineSupported: boolean;
  workspace: Workspace | null; servedLocale: string; serviceLocales: readonly string[] | null;
  purpose: CapturePurpose; policyVersion: string | null;
  approvedCaptureBuild?: boolean; captureBuild?: string | null;
}): CapturePolicy {
  const disabled = (reason: Extract<CapturePolicy, { kind: "disabled" }>["reason"]): CapturePolicy => ({ kind: "disabled", reason });
  if (!facts.organizationEnabled || !facts.consented) return disabled("no-consent");
  if (facts.approvedCaptureBuild === false) return disabled("unsupported");
  if (facts.captureBuild !== undefined && !isCaptureClientBuildApproved(facts.captureBuild)) return disabled("unsupported");
  if (facts.workspace?.kind === "speech" && facts.workspace.audioPolicy === "alternative-required") return disabled("construct");
  if (facts.purpose === "assessed-speech" && facts.workspace?.kind !== "speech") return disabled("construct");
  if (!facts.online) return disabled("offline");
  if (!facts.engineSupported) return disabled("unsupported");
  if (!facts.policyVersion || !facts.serviceLocales) return disabled("policy-unavailable");
  const locale = resolveAudioLocale(facts.servedLocale, facts.serviceLocales);
  if (!locale) return disabled("unsupported");
  const policy = CapturePolicySchema.safeParse({ kind: "enabled", purpose: facts.purpose, locale: locale.locale, policyVersion: facts.policyVersion });
  return policy.success ? policy.data : disabled("policy-unavailable");
}

function sameStage(a: StageIdentity | null, b: StageIdentity | null): boolean {
  return !!a && !!b && a.sessionId === b.sessionId && a.problemId === b.problemId && a.revision === b.revision;
}
export interface StageCaptureController {
  getSnapshot(): StageCaptureState;
  subscribe(listener: () => void): () => void;
  /** Only from the learner's explicit Record press: the port may prompt for the microphone here and nowhere else. */
  record(stage: StageIdentity, policy: CapturePolicy): Promise<void>;
  stop(): Promise<void>;
  cancel(): void;
  /** One receipt, one explicit attempt: returns the voice-ref evidence once, then null. */
  takeEvidence(surfaceId: string): { commandId: string; evidence: Extract<AttemptEvidence, { kind: "voice-ref" }> } | null;
  /** Release a submission the authority refused, so the same receipt/key may be resent. */
  release(commandId: string): void;
  revoke(reason: CaptureReason): void;
  /** Lift a transient revoke (e.g. offline) once its cause clears; any other unavailable reason stands. */
  restore(reason: CaptureReason): void;
  reset(stage: StageIdentity | null): void;
  dispose(): void;
}
export function createStageCapture({ port, clock, newCommandId, maxMs = SPEECH_CAPTURE_MAX_MS, scopeId = "learner-stage" }: { port: MediaPort; clock: StageClock; newCommandId: () => string; maxMs?: number; scopeId?: string }): StageCaptureController {
  let state = IDLE;
  let generation = 0;
  let announcements = 0;
  let controller: AbortController | null = null;
  let limit: unknown = null;
  const listeners = new Set<() => void>();
  const set = (next: Partial<StageCaptureState>, announce = true) => {
    const status = next.status ?? state.status;
    state = { ...state, ...next, ...(announce && status !== state.status ? { announcement: { id: `${scopeId}:cap:${++announcements}`, kind: status } } : {}) };
    listeners.forEach((listener) => listener());
  };
  const clearLimit = () => { if (limit !== null) clock.clearTimeout(limit); limit = null; };
  const abortActive = () => {
    clearLimit();
    controller?.abort();
    controller = null;
    if (state.captureId && ["requesting-permission", "recording", "processing"].includes(state.status)) { try { port.cancelCapture(state.captureId); } catch { /* recorder already released */ } }
  };
  const stop = async () => {
    if (state.status !== "recording" || !state.captureId) return;
    clearLimit();
    const captureId = state.captureId;
    const commandId = state.commandId ?? newCommandId();
    set({ status: "processing", commandId });
    try { await port.stopCapture(captureId, { commandId }); }
    catch { if (state.captureId === captureId && (state.status as CaptureStatus) === "processing") set({ status: "unavailable", reason: "upload-failed" }); }
  };
  const unsubscribe = port.subscribe((signal) => {
    if (!("captureId" in signal)) return;
    const event = signal as CaptureSignal;
    if (event.captureId !== state.captureId || !sameStage(event.stage, state.stage)) return;
    if (event.type === "SPEECH_RECEIPT_READY") {
      const receipt = SpeechAttemptReceiptSchema.safeParse(event.receipt);
      if (state.status !== "processing" || !receipt.success || event.commandId !== state.commandId || state.receipt) return;
      set({ status: "review", receipt: receipt.data, transcript: typeof event.transcript === "string" ? event.transcript.slice(0, 2000) : null });
      return;
    }
    switch (event.state) {
      case "recording":
        if (state.status !== "requesting-permission") return;
        set({ status: "recording" });
        limit = clock.setTimeout(() => { void stop(); }, maxMs);
        return;
      case "processing": if (state.status === "recording") set({ status: "processing" }); return;
      case "stopped": return;
      case "cancelled": clearLimit(); set({ status: "cancelled", receipt: null, transcript: null }); return;
      case "unavailable": clearLimit(); controller = null; set({ status: "unavailable", reason: event.reason ?? "interrupted" });
    }
  });
  return {
    getSnapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    async record(stage, policy) {
      if (["requesting-permission", "recording", "processing"].includes(state.status)) return;
      const parsed = CapturePolicySchema.safeParse(policy);
      if (!parsed.success || parsed.data.kind === "disabled") { set({ ...IDLE, status: "unavailable", stage, policy: parsed.success ? parsed.data : null, reason: parsed.success && parsed.data.kind === "disabled" ? parsed.data.reason : "policy-unavailable", announcement: state.announcement }); return; }
      abortActive();
      const captureId = `${scopeId}:cap:${++generation}`;
      controller = new AbortController();
      set({ ...IDLE, status: "requesting-permission", stage, captureId, policy: parsed.data, announcement: state.announcement });
      try { await port.beginCapture(stage, captureId, parsed.data, controller.signal); }
      catch { if (state.captureId === captureId && (state.status as CaptureStatus) === "requesting-permission") set({ status: "unavailable", reason: "interrupted" }); }
    },
    stop,
    cancel() {
      if (state.status === "idle" || state.status === "submitted") return;
      abortActive();
      set({ status: "cancelled", receipt: null, transcript: null, commandId: null });
    },
    takeEvidence(surfaceId) {
      if (state.status !== "review" || !state.receipt || !state.commandId || state.policy?.kind !== "enabled" || state.policy.purpose !== "assessed-speech") return null;
      const { commandId, receipt } = state;
      set({ status: "submitted" });
      return { commandId, evidence: { kind: "voice-ref", surfaceId, attemptId: receipt.attemptId, digest: receipt.digest } };
    },
    release(commandId) { if (state.status === "submitted" && state.commandId === commandId) set({ status: "review" }, false); },
    revoke(reason) { abortActive(); set({ status: "unavailable", reason, receipt: null, transcript: null, commandId: null }); },
    restore(reason) { if (state.status === "unavailable" && state.reason === reason) set({ status: "idle", reason: null }); },
    reset(stage) { if (sameStage(stage, state.stage)) return; abortActive(); state = { ...IDLE, stage }; listeners.forEach((listener) => listener()); },
    dispose() { abortActive(); unsubscribe(); state = IDLE; listeners.forEach((listener) => listener()); listeners.clear(); },
  };
}
