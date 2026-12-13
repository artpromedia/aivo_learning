import { z } from "zod";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { fetchWithDeadline, READ_TIMEOUT_MS, WRITE_TIMEOUT_MS } from "@/lib/api/wire/timeout";
import type { StageSurfaceResponse } from "./beatAdapter";

const id = z.string().min(1);
const mode = z.enum(["exact", "rubric", "process", "hybrid"]);
export const servedSurfaceIdSchema = z.string().uuid();
const servedSurfacePinsSchema = z.array(z.object({ surfaceId: id, servedSurfaceId: servedSurfaceIdSchema }));
export function parseServedSurfacePins(raw: unknown): Map<string, string | undefined> {
  const parsed = servedSurfacePinsSchema.safeParse(raw);
  const pins = new Map<string, string | undefined>();
  if (parsed.success) for (const pin of parsed.data) {
    // An ambiguous serve is not a license to choose the latest row.
    pins.set(pin.surfaceId, pins.has(pin.surfaceId) ? undefined : pin.servedSurfaceId);
  }
  return pins;
}
export type SurfaceScope = { learnerId: string; sessionId?: string; actorId?: string; actorRole?: string; tenantId?: string; stepId?: string; planVersion?: number; contentVersion?: string };
export function surfaceConfirmationPolicy(scope?: SurfaceScope, receipt?: SurfaceReceipt, artifactAvailable = true): "adult_required" | "rubric_review_required" | "artifact_review_required" | "text" {
  const role = scope?.actorRole?.toUpperCase();
  if (!role || !["PARENT", "TEACHER", "THERAPIST", "SCHOOL_ADMIN", "DISTRICT_ADMIN", "PLATFORM_ADMIN", "SUPPORT", "CUSTOMER_CARE"].includes(role)) return "adult_required";
  if (receipt?.mode === "rubric" || receipt?.mode === "hybrid") return "rubric_review_required";
  return artifactAvailable ? "text" : "artifact_review_required";
}
// Local request context, NOT a wire envelope or new backend authority.
export type ServedSurface = SurfaceScope & { servedSurfaceId: string; surfaceId: string; scoringMode: z.infer<typeof mode> };
export function parseServedSurfaceId(raw: unknown): string | undefined {
  const result = servedSurfaceIdSchema.safeParse(raw);
  return result.success ? result.data : undefined;
}
export function scoringTarget(servedSurfaceId: unknown, surfaceId: unknown, scoringMode: unknown = "process") {
  return { servedSurfaceId, surfaceId, scoringMode };
}
export function bindScoringTarget(raw: unknown, scope?: SurfaceScope): ServedSurface | undefined {
  const result = z.object({ servedSurfaceId: servedSurfaceIdSchema, surfaceId: id, scoringMode: mode }).strict().safeParse(raw);
  return result.success && scope?.learnerId ? { ...result.data, ...scope } : undefined;
}
export const surfaceScopeKey = (binding: ServedSurface) => JSON.stringify([
  binding.tenantId, binding.actorId, binding.learnerId, binding.sessionId, binding.stepId,
  binding.planVersion, binding.contentVersion, binding.surfaceId, binding.servedSurfaceId,
]);

const receiptSchema = z.object({
  surfaceId: id, learnerId: id, sessionId: id.nullable(), tutorKey: z.string().nullable(),
  receiptId: id.nullable(), correct: z.boolean().nullable(), score: z.number().finite(),
  feedback: z.string(), misconceptions: z.array(z.string()), mode,
  verdict: z.enum(["confirmed", "needs_confirmation"]),
  outcome: z.enum(["scored", "unreadable", "participation"]).optional(),
  participation: z.enum(["engaged", "none"]).optional(),
  // Not live B05 authority until the server implements the ledger join.
  supportEvidence: z.object({ state: z.enum(["independent", "supported", "insufficient", "unrecorded"]), ledgerVersion: z.number().int().nonnegative() }).optional(),
  servedSurfaceId: servedSurfaceIdSchema, operationId: id, originalReceiptId: id.optional(),
});
export type SurfaceReceipt = z.infer<typeof receiptSchema>;
export function parseSurfaceReceipt(raw: unknown, binding: ServedSurface): SurfaceReceipt | null {
  const result = receiptSchema.safeParse(raw);
  if (!result.success) return null;
  const r = result.data;
  if (r.surfaceId !== binding.surfaceId || r.learnerId !== binding.learnerId || r.sessionId !== (binding.sessionId ?? null)) return null;
  if (r.servedSurfaceId !== binding.servedSurfaceId) return null;
  if (r.verdict === "needs_confirmation" && r.correct !== null) return null;
  if (r.verdict === "confirmed" && r.correct === null && r.outcome !== "participation" && r.outcome !== "unreadable") return null;
  return r;
}

export function receiptEvidence(receipt: SurfaceReceipt): "needs_confirmation" | "ux_only" | "participation" | "independent" | "supported" | "insufficient" {
  if (receipt.verdict === "needs_confirmation") return "needs_confirmation";
  if (receipt.outcome === "participation") return "participation";
  if (!receipt.receiptId) return "ux_only";
  if (receipt.originalReceiptId) return "participation";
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
    segmentId: binding.stepId, servedSurfaceId: binding.servedSurfaceId,
    surface: { id: binding.surfaceId, scoring: { mode: binding.scoringMode } },
    response: { ...parsed.data, surfaceId: binding.surfaceId },
  }) };
}
export function makeConfirmationOperation(binding: ServedSurface, receipt: SurfaceReceipt, text: string, operationId: string): SurfaceOperation | null {
  if (!parseSurfaceReceipt(receipt, binding) || !receipt.receiptId || receipt.verdict !== "needs_confirmation" || !text.trim() || text.trim().length > 4000 || surfaceConfirmationPolicy(binding, receipt) !== "text") return null;
  return { id: operationId, binding, originalReceiptId: receipt.receiptId,
    path: `/api/tutor/scoring-receipts/${encodeURIComponent(receipt.receiptId)}/confirmation`,
    body: JSON.stringify({ operationId, interpretation: { text: text.trim() } }) };
}

export type SurfaceFailure = "unauthorized" | "stale" | "unavailable" | "unknown" | "failed" | "profile_withdrawn" | "profile_outage" | "reviewer_required" | "not_confirmable" | "already_confirmed" | "artifact_unavailable";
export type SurfaceOutcome = { status: "receipt"; receipt: SurfaceReceipt } | { status: "queued" } | { status: SurfaceFailure };
export async function sendSurfaceOperation(operation: SurfaceOperation, recover = false): Promise<SurfaceOutcome> {
  const b = operation.binding;
  // Recovery is a read of the same operation; it never re-sends the write.
  const outcome = recover
    ? await fetchWithDeadline(apiUrl(`/api/bff/tutor/api/tutor/surface-submissions/${encodeURIComponent(operation.id)}?learnerId=${encodeURIComponent(b.learnerId)}`), {
      method: "GET", cache: "no-store", headers: { ...authHeaders(), accept: "application/json" },
    }, { timeoutMs: READ_TIMEOUT_MS, retry: false })
    : await fetchWithDeadline(apiUrl(`/api/bff/tutor${operation.path}`), {
      method: "POST", cache: "no-store",
      headers: { ...authHeaders(), accept: "application/json", "content-type": "application/json", "Idempotency-Key": operation.id },
      body: operation.body,
    }, { timeoutMs: WRITE_TIMEOUT_MS, retry: false });
  if (outcome.kind !== "response") return { status: "unknown" };
  const { res } = outcome;
  const raw: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const e = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
    const code = e.code ?? e.error;
    if (code === "profile_authority_withdrawn") return { status: "profile_withdrawn" };
    if (code === "profile_temporarily_unavailable") return { status: "profile_outage" };
    if (operation.originalReceiptId && code === "reviewer_required" && res.status === 403) return { status: "reviewer_required" };
    if (operation.originalReceiptId && code === "not_confirmable" && res.status === 409) return { status: "not_confirmable" };
    if (operation.originalReceiptId && code === "already_confirmed" && res.status === 409) return { status: "already_confirmed" };
    if (operation.originalReceiptId && code === "artifact_unavailable" && res.status === 422) return { status: "artifact_unavailable" };
    if (recover && res.status === 404 && code === "operation_not_found") return { status: "unknown" };
    if (res.status === 401 || res.status === 403) return { status: "unauthorized" };
    if (res.status === 409) return { status: "stale" };
    if ([404, 501].includes(res.status)) return { status: "unavailable" };
    return { status: res.status >= 500 ? "unknown" : "failed" };
  }
  let payload = raw;
  if (recover) {
    const parsed = z.object({ contractVersion: z.literal("surface-operation.v1"), operationId: id, status: z.literal("confirmed"), receipt: z.unknown() }).safeParse(raw);
    if (!parsed.success || parsed.data.operationId !== operation.id) return { status: "unknown" };
    payload = parsed.data.receipt;
  }
  const receipt = parseSurfaceReceipt(payload, b);
  if (
    !receipt ||
    receipt.operationId !== operation.id ||
    (operation.originalReceiptId && (
      receipt.originalReceiptId !== operation.originalReceiptId ||
      receipt.verdict !== "confirmed" ||
      (receipt.correct !== null && !receipt.receiptId) ||
      (receipt.receiptId !== null && receipt.receiptId === operation.originalReceiptId)
    ))
  ) return { status: "unknown" };
  return { status: "receipt", receipt };
}
