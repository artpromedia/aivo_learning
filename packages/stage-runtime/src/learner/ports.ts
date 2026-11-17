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
