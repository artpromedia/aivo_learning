import {
  LearnerRecognitionProjectionSchema,
  LearnerRecognitionProjectionV2Schema,
  RecognitionEventSchema,
  projectCompletionReceiptV2ToV1,
} from "@aivo/tutor-surface-protocol";
import type { CeremonyState, GovernedEvidenceOutcome, RecognitionEvent } from "@aivo/tutor-surface-protocol";

export interface CompletionRecognitionResult {
  readonly sessionId: string;
  readonly learnerRecognition?: unknown;
  readonly queued?: boolean;
  readonly resumeNeeded?: boolean;
}

export function ceremonyFromCompletion(result: CompletionRecognitionResult): CeremonyState {
  if (result.resumeNeeded) return { kind: "resume-needed", sessionId: result.sessionId };
  const parsedV2 = LearnerRecognitionProjectionV2Schema.safeParse(result.learnerRecognition);
  if (parsedV2.success && parsedV2.data.receipt.sessionId === result.sessionId) {
    const receipt = projectCompletionReceiptV2ToV1(parsedV2.data.receipt);
    const { grant } = parsedV2.data;
    return typeof grant === "string" ? { kind: "received", receipt, grant } : { kind: "granted", receipt, grant };
  }
  const parsed = LearnerRecognitionProjectionSchema.safeParse(result.learnerRecognition);
  if (!parsed.success || parsed.data.receipt.sessionId !== result.sessionId) {
    return { kind: "saving", sessionId: result.sessionId, queued: result.queued === true };
  }
  const { receipt, grant } = parsed.data;
  return typeof grant === "string" ? { kind: "received", receipt, grant } : { kind: "granted", receipt, grant };
}

export function extractGovernedEvidenceOutcome(result: CompletionRecognitionResult): GovernedEvidenceOutcome | null {
  const parsedV2 = LearnerRecognitionProjectionV2Schema.safeParse(result.learnerRecognition);
  if (parsedV2.success && parsedV2.data.receipt.sessionId === result.sessionId) {
    return parsedV2.data.receipt.evidenceOutcome;
  }
  return null;
}

export function reduceRecognition(state: CeremonyState, event: RecognitionEvent): CeremonyState {
  const parsed = RecognitionEventSchema.safeParse(event);
  if (!parsed.success || (state.kind !== "received" && state.kind !== "granted")) return state;
  if (parsed.data.completionId !== state.receipt.completionId) return state;
  if (parsed.data.type !== "RECOGNITION_READ" || state.kind === "granted" || state.grant === "ineligible") return state;
  return { kind: "granted", receipt: state.receipt, grant: parsed.data.grant };
}

export interface CeremonyMarkerStore {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
}

export function presentationMarkerKey(accountId: string, completionId: string): string {
  return `learner-recognition:v1:${JSON.stringify([accountId, completionId])}`;
}

export async function shouldPlayCeremony(store: CeremonyMarkerStore, accountId: string, completionId: string): Promise<boolean> {
  if (!accountId || !completionId) return false;
  try { return await store.getItem(presentationMarkerKey(accountId, completionId)) === null; }
  catch { return false; }
}

/** Mark on first presentation or dismissal, never when a late grant arrives. */
export async function markCeremonyPresented(store: CeremonyMarkerStore, accountId: string, completionId: string): Promise<boolean> {
  if (!accountId || !completionId) return false;
  try { await store.setItem(presentationMarkerKey(accountId, completionId), "presented"); return true; }
  catch { return false; }
}
