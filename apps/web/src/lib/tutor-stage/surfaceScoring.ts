import { z } from "zod";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { fetchWithDeadline, READ_TIMEOUT_MS, WRITE_TIMEOUT_MS } from "@/lib/api/wire/timeout";
import type { StageSurfaceResponse } from "./beatAdapter";

const id = z.string().min(1);
const mode = z.enum(["exact", "rubric", "process", "hybrid"]);
/** PROPOSED projection: a display ID alone is never a served binding. */
export const servedSurfaceSchema = z.object({
  contractVersion: z.literal("served-surface.v1"),
  tenantId: id,
  actorId: id,
  learnerId: id,
  sessionId: id,
  stepId: id,
  planVersion: z.number().int().nonnegative(),
  contentVersion: id,
  surfaceId: id,
  surfaceRevision: id,
  scoringMode: mode,
}).strict();
export type ServedSurface = z.infer<typeof servedSurfaceSchema>;
export type SurfaceScope = Pick<ServedSurface, "learnerId" | "sessionId"> & Partial<Pick<ServedSurface, "actorId" | "tenantId" | "stepId" | "planVersion" | "contentVersion">>;

export function parseServedSurface(raw: unknown): ServedSurface | undefined {
  const result = servedSurfaceSchema.safeParse(raw);
  return result.success ? result.data : undefined;
}
export function surfaceMatchesScope(binding: ServedSurface, scope?: SurfaceScope): boolean {
  return !!scope && binding.learnerId === scope.learnerId && binding.sessionId === scope.sessionId &&
    (scope.actorId === undefined || binding.actorId === scope.actorId) &&
    (scope.tenantId === undefined || binding.tenantId === scope.tenantId) &&
    (scope.stepId === undefined || binding.stepId === scope.stepId) &&
    (scope.planVersion === undefined || binding.planVersion === scope.planVersion) &&
    (scope.contentVersion === undefined || binding.contentVersion === scope.contentVersion);
}
export const surfaceScopeKey = (binding: ServedSurface) => JSON.stringify([
  binding.tenantId, binding.actorId, binding.learnerId, binding.sessionId, binding.stepId,
  binding.planVersion, binding.contentVersion, binding.surfaceId, binding.surfaceRevision,
]);

const receiptSchema = z.object({
  surfaceId: id, learnerId: id, sessionId: id.nullable(), tutorKey: z.string().nullable(),
  receiptId: id.nullable(), correct: z.boolean().nullable(), score: z.number().finite(),
  feedback: z.string(), misconceptions: z.array(z.string()), mode,
  verdict: z.enum(["confirmed", "needs_confirmation"]),
  // Not live B05 authority until the server implements the ledger join.
  supportEvidence: z.object({ state: z.enum(["independent", "supported", "insufficient", "unrecorded"]), ledgerVersion: z.number().int().nonnegative() }).optional(),
  servedSurface: servedSurfaceSchema.optional(), originalReceiptId: id.optional(),
});
export type SurfaceReceipt = z.infer<typeof receiptSchema>;
export function parseSurfaceReceipt(raw: unknown, binding: ServedSurface): SurfaceReceipt | null {
  const result = receiptSchema.safeParse(raw);
  if (!result.success) return null;
  const r = result.data;
  if (r.surfaceId !== binding.surfaceId || r.learnerId !== binding.learnerId || r.sessionId !== binding.sessionId || r.mode !== binding.scoringMode) return null;
  if (r.servedSurface && surfaceScopeKey(r.servedSurface) !== surfaceScopeKey(binding)) return null;
  if (r.verdict === "needs_confirmation" && r.correct !== null) return null;
  if (r.verdict === "confirmed" && r.correct === null) return null;
  return r;
}

export function receiptEvidence(receipt: SurfaceReceipt): "needs_confirmation" | "ux_only" | "participation" | "independent" | "supported" | "insufficient" {
  if (receipt.verdict === "needs_confirmation") return "needs_confirmation";
  if (!receipt.receiptId) return "ux_only";
  const support = receipt.supportEvidence?.state;
  return support === "independent" || support === "supported" || support === "insufficient" ? support : "participation";
}

const rawResponseSchema = z.object({
  answer: z.union([z.string(), z.number().finite(), z.boolean()]).optional(),
  selectedChoiceId: id.optional(), inkStrokes: z.array(z.unknown()).optional(),
  geometryActions: z.array(z.unknown()).optional(), durationMs: z.number().finite().nonnegative().optional(),
  scratchPadSessionId: id.optional(), recognitionBand: id.optional(),
}).strict();
export type RawSurfaceResponse = z.infer<typeof rawResponseSchema>;
export function stageResponseArtifact(response: StageSurfaceResponse): RawSurfaceResponse {
  switch (response.kind) {
    case "choice": return { selectedChoiceId: response.choiceId };
    case "math": case "number_line": case "free_text": return { answer: response.value };
    case "voice": return { answer: response.transcript };
    case "scratch_pad": return { inkStrokes: response.inkStrokes, durationMs: response.durationMs, scratchPadSessionId: response.sessionId, recognitionBand: response.recognitionBand };
  }
}
/** Explicitly supported raw domain fields only; no keyed rubric/correctness. */
export function domainResponseArtifact(value: unknown): RawSurfaceResponse | null {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return { answer: value };
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const parsed = rawResponseSchema.safeParse({
    answer: v.answer ?? v.text ?? v.transcript,
    selectedChoiceId: v.selectedChoiceId,
    inkStrokes: v.inkStrokes,
    geometryActions: v.geometryActions,
    durationMs: v.durationMs,
    scratchPadSessionId: v.scratchPadSessionId,
    recognitionBand: v.recognitionBand,
  });
  return parsed.success && hasArtifact(parsed.data) ? parsed.data : null;
}
function hasArtifact(raw: RawSurfaceResponse) {
  return raw.answer !== undefined || !!raw.selectedChoiceId || !!raw.inkStrokes?.length || !!raw.geometryActions?.length;
}
export interface SurfaceOperation { id: string; binding: ServedSurface; path: string; body: string; originalReceiptId?: string }
export function makeSurfaceOperation(binding: ServedSurface, raw: RawSurfaceResponse, operationId: string, tutorKey?: string): SurfaceOperation | null {
  const parsed = rawResponseSchema.safeParse(raw);
  if (!parsed.success || !hasArtifact(parsed.data)) return null;
  return { id: operationId, binding, path: "/api/tutor/surface-submit", body: JSON.stringify({
    operationId, learnerId: binding.learnerId, sessionId: binding.sessionId, tutorKey,
    segmentId: binding.stepId, servedSurface: binding,
    surface: { id: binding.surfaceId, revision: binding.surfaceRevision, scoring: { mode: binding.scoringMode } },
    response: { ...parsed.data, surfaceId: binding.surfaceId },
  }) };
}
export function makeConfirmationOperation(binding: ServedSurface, receipt: SurfaceReceipt, text: string, operationId: string): SurfaceOperation | null {
  if (!receipt.receiptId || receipt.verdict !== "needs_confirmation" || !text.trim()) return null;
  return { id: operationId, binding, originalReceiptId: receipt.receiptId,
    path: `/api/tutor/scoring-receipts/${encodeURIComponent(receipt.receiptId)}/confirmation`,
    body: JSON.stringify({ contractVersion: "surface-confirmation.v1", operationId, servedSurface: binding, originalReceiptId: receipt.receiptId, interpretation: { text } }) };
}

export type SurfaceFailure = "unauthorized" | "stale" | "unavailable" | "unknown" | "failed" | "profile_withdrawn" | "profile_outage";
export type SurfaceOutcome = { status: "receipt"; receipt: SurfaceReceipt } | { status: "queued" } | { status: SurfaceFailure };
export async function sendSurfaceOperation(operation: SurfaceOperation, recover = false): Promise<SurfaceOutcome> {
  const b = operation.binding;
  const path = recover ? `/api/tutor/surface-submissions/${encodeURIComponent(operation.id)}?learnerId=${encodeURIComponent(b.learnerId)}&sessionId=${encodeURIComponent(b.sessionId)}` : operation.path;
  const outcome = await fetchWithDeadline(apiUrl(`/api/bff/tutor${path}`), {
    method: recover ? "GET" : "POST", cache: "no-store",
    headers: { ...authHeaders(), accept: "application/json", ...(!recover ? { "content-type": "application/json", "Idempotency-Key": operation.id } : {}) },
    ...(!recover ? { body: operation.body } : {}),
  }, { timeoutMs: recover ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS, retry: false });
  if (outcome.kind !== "response") return { status: "unknown" };
  const { res } = outcome;
  const raw: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const e = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
    const code = e.code ?? e.error;
    if (code === "profile_authority_withdrawn") return { status: "profile_withdrawn" };
    if (code === "profile_temporarily_unavailable") return { status: "profile_outage" };
    if (res.status === 401 || res.status === 403) return { status: "unauthorized" };
    if (res.status === 409) return { status: "stale" };
    if ([404, 501].includes(res.status)) return { status: "unavailable" };
    return { status: res.status >= 500 ? "unknown" : "failed" };
  }
  let payload = raw;
  if (recover) {
    const parsed = z.object({ contractVersion: z.literal("surface-operation.v1"), operationId: id, servedSurface: servedSurfaceSchema, status: z.enum(["pending", "confirmed", "failed"]), receipt: z.unknown().optional() }).safeParse(raw);
    if (!parsed.success || parsed.data.operationId !== operation.id || surfaceScopeKey(parsed.data.servedSurface) !== surfaceScopeKey(b)) return { status: "unknown" };
    if (parsed.data.status === "pending") return { status: "queued" };
    if (parsed.data.status === "failed") return { status: "failed" };
    payload = parsed.data.receipt;
  }
  const receipt = parseSurfaceReceipt(payload, b);
  if (!receipt || (operation.originalReceiptId && (receipt.originalReceiptId !== operation.originalReceiptId || !receipt.servedSurface))) return { status: "unknown" };
  return { status: "receipt", receipt };
}
