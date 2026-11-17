import type { AttemptEvidence, Workspace, WorkspaceDraft } from "@aivo/tutor-surface-protocol";

/** Self-attested "I said it out loud": an accessible equivalent, never acoustic evidence. */
export const SPEECH_SAID_ALOUD = "said-aloud";
export const SPEECH_ALTERNATIVE_MAX_LENGTH = 400;

type Alternative = Extract<WorkspaceDraft | AttemptEvidence, { kind: "text" | "selection" }>;
/**
 * Typed / dictated text or a self-attestation on a speech surface. These are the policy-governed
 * alternatives to an assessed recording; the server records them as `typed_fallback` (B10).
 */
export function speechAlternativeFits(workspace: Workspace, value: Alternative, final = false): boolean {
  if (workspace.kind !== "speech") return false;
  if (value.kind === "text") return value.value.length <= SPEECH_ALTERNATIVE_MAX_LENGTH && (!final || value.value.trim().length > 0);
  return value.ids.length === 1 && value.ids[0] === SPEECH_SAID_ALOUD;
}
export function speechAlternativeEvidence(workspace: Workspace, draft: WorkspaceDraft): AttemptEvidence | null {
  if ((draft.kind !== "text" && draft.kind !== "selection") || draft.surfaceId !== workspace.surfaceId || !speechAlternativeFits(workspace, draft, true)) return null;
  return draft.kind === "text" ? { kind: "text", surfaceId: draft.surfaceId, value: draft.value.trim() } : { kind: "selection", surfaceId: draft.surfaceId, ids: [SPEECH_SAID_ALOUD] };
}
