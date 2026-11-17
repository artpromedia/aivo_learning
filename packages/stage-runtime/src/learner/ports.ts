import type { CommandStatus, StageCommand, StageEvent, StageReceipt } from "./events.js";
import type { LearnerStageState } from "./machine.js";
import type { AttemptEvidence, LearnerStageCapabilities, Workspace, WorkspaceDraft } from "@aivo/tutor-surface-protocol";
import type { SpatialCuePort, SpatialEffectPreferences } from "./spatial.js";

export interface LearnerStageRenderContext {
  /** Optional cosmetic cues; semantic announcements remain owned by the renderer. */
  spatialEffects?: { port: Omit<SpatialCuePort, "announce">; preferences: SpatialEffectPreferences };
  state: LearnerStageState;
  updateDraft(draft: WorkspaceDraft): void;
  submit(): void;
  dispatch(event: StageEvent): void;
}
export interface LearnerStageExtensionSlots<Node> {
  workspaces?: Partial<Record<Workspace["kind"], (context: LearnerStageRenderContext) => Node>>;
  inputKinds?: Partial<Record<AttemptEvidence["kind"], (context: LearnerStageRenderContext) => Node>>;
  responseModes?: Partial<Record<LearnerStageCapabilities["responseModes"][number], (context: LearnerStageRenderContext) => Node>>;
  audio?: (context: LearnerStageRenderContext) => Node;
  coach?: (context: LearnerStageRenderContext) => Node;
}
export function stageInputKind(workspace: Workspace): AttemptEvidence["kind"] | null {
  switch (workspace.kind) {
    case "choices": return "selection";
    case "text": return "text";
    case "spatial": case "fraction-bar": case "registered-studio": return "manipulation";
    case "ink": return "ink-ref";
    case "speech": return "voice-ref";
    case "instruction": return null;
    default: { const never: never = workspace; return never; }
  }
}

export interface JournalScope { tenantId: string; learnerId: string; sessionId: string; accountId: string }
export interface JournalEntry { command: StageCommand; status: CommandStatus; createdAt: number; expiresAt: number; attempts: number }
export interface CommandJournal {
  readonly scope: JournalScope;
  readonly durable: boolean;
  append(command: StageCommand): Promise<JournalEntry>;
  pending(): Promise<readonly JournalEntry[]>;
  status(commandId: string, status: CommandStatus): Promise<void>;
  purge(): Promise<void>;
}
export interface AuthorityPort {
  execute(command: StageCommand, signal: AbortSignal): Promise<StageReceipt>;
  reconcile?(command: StageCommand, signal: AbortSignal): Promise<StageReceipt | null>;
}
export interface StageClock {
  now(): number;
  random(): number;
  setTimeout(callback: () => void, delay: number): unknown;
  clearTimeout(handle: unknown): void;
}
export interface StageEffectsPorts {
  journal: CommandJournal;
  authority: AuthorityPort;
  clock: StageClock;
  online(): boolean;
  isScopeActive(scope: JournalScope): boolean;
  dispatch(event: StageEvent): void;
}
export interface ProtectedJournalStorage {
  readonly encrypted: true;
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  withLock<T>(key: string, work: () => Promise<T>): Promise<T>;
}

import type { AudioSegment, CapturePolicy, SpeechAttemptReceipt, StageIdentity } from "@aivo/tutor-surface-protocol";
export type CaptureState = "requesting-permission" | "recording" | "stopped" | "cancelled" | "unavailable" | "processing";
export type CaptureFailure = "permission-denied" | "no-microphone" | "interrupted" | "upload-failed" | "revoked" | "unsupported" | "too-large" | "offline" | "no-consent" | "service-unavailable";
export type MediaEvent =
  | { type: "AUDIO_STARTED" | "AUDIO_ENDED" | "AUDIO_INTERRUPTED"; stage: StageIdentity; playbackId: string; cueId: string }
  | { type: "AUDIO_CUE"; stage: StageIdentity; playbackId: string; cueId: string; charStart: number; charEnd: number; mediaMs?: number }
  | { type: "CAPTURE_STATE"; stage: StageIdentity; captureId: string; state: CaptureState; reason?: CaptureFailure }
  | { type: "SPEECH_RECEIPT_READY"; stage: StageIdentity; captureId: string; commandId: string; receipt: SpeechAttemptReceipt; transcript?: string | null };
/** What an engine reports for one playback; the owner stamps stage/cue and drops stale generations. */
export type PlaybackSignal =
  | { type: "AUDIO_STARTED" | "AUDIO_ENDED" | "AUDIO_INTERRUPTED"; playbackId: string }
  | { type: "AUDIO_CUE"; playbackId: string; charStart?: number; charEnd?: number; mediaMs?: number };
export type CaptureSignal = Extract<MediaEvent, { captureId: string }>;
export interface MediaCapabilities { playback: boolean; boundaries: boolean; authoredMedia: boolean; capture: boolean; voices: readonly string[] | null }
export interface MediaPort {
  capabilities(locale: string): MediaCapabilities;
  play(segment: AudioSegment, playbackId: string, signal: AbortSignal, window?: { startMs: number; endMs: number }): void;
  stop(playbackId: string): void;
  beginCapture(stage: StageIdentity, captureId: string, policy: CapturePolicy, signal: AbortSignal): Promise<void>;
  /** `submission.commandId` is the attempt key minted on the learner's deliberate Stop/Submit; retries reuse it. */
  stopCapture(captureId: string, submission?: { commandId: string }): Promise<void>;
  cancelCapture(captureId: string): void;
  subscribe(listener: (signal: PlaybackSignal | CaptureSignal) => void): () => void;
}
