/**
 * E4 reconciliation (offline-reconcile/v1): per-operation, idempotent,
 * version-checked replay of work done offline.
 *
 * Each op lands once in offline_reconciliation_ops (unique grant + opId).
 * The same opId with the same payload replays its recorded disposition
 * (`duplicate`); the same opId with a different payload is refused for that
 * op only. Work is never erased because a score cannot be accepted: an
 * ineligible grant turns progress into `preserved_unscored` (payload kept for
 * review) and completion into "post it anyway, it will be saved, not scored".
 * Assessment evidence is NOT scored here — it completes through the existing
 * completion validator against the server-held keys of the grant's session.
 */
import { and, eq, inArray } from "drizzle-orm";
import { lessonSessions, offlineReconciliationOps } from "@aivo/db";
import { OFFLINE_OP_KINDS, type OfflineOpDisposition, type OfflineEvidenceState } from "@aivo/aivo-intelligence-contracts";
import { canonicalJson } from "./signing.js";
import { sha256 } from "./catalog.js";
import type { GrantStanding } from "./eligibility.js";

export const MAX_OPS_PER_RECONCILE = 200;
const MAX_OP_PAYLOAD_BYTES = 64 * 1024;
const OP_ID_RE = /^[A-Za-z0-9._:-]{1,128}$/;

export interface ReconcileOpInput {
  opId: string;
  kind: string;
  occurredAt?: string | null;
  monotonicElapsedMs?: number | null;
  payload: Record<string, unknown>;
}

export interface ReconcileOpResult {
  opId: string;
  kind: string;
  disposition: OfflineOpDisposition;
  reason: string | null;
  evidenceState: OfflineEvidenceState | null;
  result: Record<string, unknown>;
  replayed: boolean;
}

/** Interface owned by E2 (services/projects/revisions.ts). */
type WriteArtifactRevision = (
  db: any,
  input: {
    tenantId: string;
    learnerId: string;
    artifactId: string;
    actorUserId: string;
    authorKind: "learner" | "adult";
    clientRevisionId: string;
    baseRevisionId: string | null;
    content: { blocks: unknown[] };
    mediaIds: string[];
    deviceId?: string | null;
    changeNote?: string | null;
    contributions?: unknown[];
    accessSupports?: string[];
  },
) => Promise<{ disposition: "saved" | "conflict" | "duplicate" | "refused_archived" | "not_found" | "invalid"; reason?: string; revision?: any; head?: any; artifact?: any }>;

let revisionWriter: WriteArtifactRevision | null | undefined;
/** Test seam: inject the E2 writer (or null to simulate it being absent). */
export function setArtifactRevisionWriterForTests(writer: WriteArtifactRevision | null | undefined): void {
  revisionWriter = writer;
}
async function loadRevisionWriter(): Promise<WriteArtifactRevision | null> {
  if (revisionWriter !== undefined) return revisionWriter;
  try {
    const modulePath = "../projects/revisions.js";
    const mod = (await import(modulePath)) as { writeArtifactRevision?: WriteArtifactRevision };
    revisionWriter = typeof mod.writeArtifactRevision === "function" ? mod.writeArtifactRevision : null;
  } catch {
    revisionWriter = null;
  }
  return revisionWriter;
}

export function validateOps(raw: unknown): { ok: true; ops: ReconcileOpInput[] } | { ok: false; status: 400 | 413; code: string; message: string } {
  if (!Array.isArray(raw)) return { ok: false, status: 400, code: "invalid_request", message: "ops must be an array" };
  if (raw.length > MAX_OPS_PER_RECONCILE)
    return { ok: false, status: 413, code: "too_many_operations", message: `send at most ${MAX_OPS_PER_RECONCILE} operations per request` };
  const ops: ReconcileOpInput[] = [];
  for (const r of raw) {
    const op = r as Record<string, unknown>;
    const payload = op?.payload ?? {};
    if (!op || typeof op.opId !== "string" || !OP_ID_RE.test(op.opId) || typeof op.kind !== "string" || typeof payload !== "object" || Array.isArray(payload))
      return { ok: false, status: 400, code: "invalid_request", message: "each op needs opId, kind and an object payload" };
    if (Buffer.byteLength(JSON.stringify(payload)) > MAX_OP_PAYLOAD_BYTES)
      return { ok: false, status: 400, code: "invalid_request", message: `op ${op.opId} payload is too large` };
    ops.push({
      opId: op.opId,
      kind: op.kind,
      occurredAt: typeof op.occurredAt === "string" && Number.isFinite(Date.parse(op.occurredAt)) ? op.occurredAt : null,
      monotonicElapsedMs: Number.isInteger(op.monotonicElapsedMs) && (op.monotonicElapsedMs as number) >= 0 ? (op.monotonicElapsedMs as number) : null,
      payload: payload as Record<string, unknown>,
    });
  }
  return { ok: true, ops };
}

function digestOf(op: ReconcileOpInput): string {
  return sha256(canonicalJson({ kind: op.kind, payload: op.payload }));
}

export async function reconcileOps(
  db: any,
  input: {
    grant: any;
    standing: GrantStanding;
    accountAuthorized: boolean;
    actorUserId: string;
    authorKind: "learner" | "adult";
    deviceId: string;
    ops: ReconcileOpInput[];
  },
): Promise<{ results: ReconcileOpResult[]; newOpIds: string[] }> {
  const { grant, standing, ops } = input;
  const existing = ops.length
    ? await db
        .select()
        .from(offlineReconciliationOps)
        .where(and(eq(offlineReconciliationOps.grantId, grant.id), inArray(offlineReconciliationOps.opId, ops.map((o) => o.opId))))
    : [];
  const byOpId = new Map<string, any>(existing.map((r: any) => [r.opId, r]));
  const [session] = await db
    .select({ id: lessonSessions.id, status: lessonSessions.status, sessionData: lessonSessions.sessionData })
    .from(lessonSessions)
    .where(eq(lessonSessions.id, grant.lessonSessionId))
    .limit(1);
  const ineligibleReason = standing.usable ? null : (standing.reasons.find((r) => r !== "expired") ?? standing.reasons[0] ?? "grant_not_usable");
  const results: ReconcileOpResult[] = [];
  const newOpIds: string[] = [];
  const seenInRequest = new Map<string, string>();

  for (const op of ops) {
    const digest = digestOf(op);
    const prior = byOpId.get(op.opId);
    if (prior || seenInRequest.has(op.opId)) {
      const priorDigest = prior?.payloadDigest ?? seenInRequest.get(op.opId);
      if (priorDigest === digest) {
        const replay = prior ?? results.find((r) => r.opId === op.opId);
        results.push({
          opId: op.opId,
          kind: op.kind,
          disposition: "duplicate",
          reason: prior ? (prior.dispositionReason ?? null) : "repeated_in_request",
          evidenceState: prior?.evidenceState ?? replay?.evidenceState ?? null,
          result: { originalDisposition: prior?.disposition ?? replay?.disposition, ...(prior?.result ?? replay?.result ?? {}) },
          replayed: true,
        });
      } else {
        results.push({ opId: op.opId, kind: op.kind, disposition: "invalid", reason: "idempotency_key_conflict", evidenceState: null, result: {}, replayed: false });
      }
      continue;
    }
    seenInRequest.set(op.opId, digest);

    let disposition: OfflineOpDisposition;
    let reason: string | null = null;
    let evidenceState: OfflineEvidenceState | null = null;
    let result: Record<string, unknown> = {};
    if (!(OFFLINE_OP_KINDS as readonly string[]).includes(op.kind)) {
      // Not persisted: the ledger's kind vocabulary is closed. The client keeps it.
      results.push({ opId: op.opId, kind: op.kind, disposition: "invalid", reason: "unknown_op_kind", evidenceState: null, result: {}, replayed: false });
      continue;
    }
    if (op.kind === "reflection") {
      // E5 learner voice owns reflections; it takes its own client key.
      disposition = "invalid";
      reason = "owner_route_required";
      result = { ownerRoute: "/api/family/learner/voice/reflections" };
    } else if (op.kind === "progress" || op.kind === "practice_feedback_viewed") {
      const detail =
        op.kind === "progress"
          ? { cursor: typeof op.payload.cursor === "string" || typeof op.payload.cursor === "number" ? op.payload.cursor : null }
          : { itemIds: Array.isArray(op.payload.itemIds) ? (op.payload.itemIds as unknown[]).filter((x) => typeof x === "string").slice(0, 100) : [] };
      if (standing.usable && input.accountAuthorized) {
        disposition = "accepted";
        result = detail;
      } else {
        disposition = "preserved_unscored";
        reason = ineligibleReason;
        result = { ...detail, preserved: op.payload };
      }
    } else if (op.kind === "artifact_revision") {
      ({ disposition, reason, result } = await replayArtifactRevision(db, input, op));
    } else {
      // completion_ready — the client posts the observation to the existing
      // completion route; this answers whether that evidence can still count.
      const completed = session?.status === "COMPLETED";
      const offlineState = ((session?.sessionData ?? {}) as any)?.completionObservation?.offline?.evidenceState as OfflineEvidenceState | undefined;
      const eligible = standing.usable && input.accountAuthorized;
      evidenceState = completed ? (offlineState ?? "validated") : eligible ? "pending_validation" : "saved_not_scored";
      disposition = eligible ? "accepted" : "preserved_unscored";
      reason = eligible ? null : ineligibleReason;
      result = {
        completion: {
          allowed: !!session && !completed,
          sessionId: grant.lessonSessionId,
          route: `/api/learning/sessions/${grant.lessonSessionId}/complete`,
          reason: completed ? "already_completed" : reason,
          evidenceState,
        },
      };
    }

    const [inserted] = await db
      .insert(offlineReconciliationOps)
      .values({
        tenantId: grant.tenantId,
        learnerId: grant.learnerId,
        grantId: grant.id,
        opId: op.opId,
        kind: op.kind,
        payloadDigest: digest,
        clientOccurredAt: op.occurredAt ? new Date(op.occurredAt) : null,
        monotonicElapsedMs: op.monotonicElapsedMs ?? null,
        disposition,
        dispositionReason: reason,
        evidenceState,
        // Invalid ops keep their payload so nothing a child did is dropped silently.
        result: disposition === "invalid" ? { ...result, preserved: op.payload } : result,
      })
      .onConflictDoNothing()
      .returning({ id: offlineReconciliationOps.id });
    if (!inserted) {
      // A concurrent reconcile recorded this op first: answer with its row.
      const [row] = await db
        .select()
        .from(offlineReconciliationOps)
        .where(and(eq(offlineReconciliationOps.grantId, grant.id), eq(offlineReconciliationOps.opId, op.opId)))
        .limit(1);
      results.push({
        opId: op.opId,
        kind: op.kind,
        disposition: row?.payloadDigest === digest ? "duplicate" : "invalid",
        reason: row?.payloadDigest === digest ? row?.dispositionReason ?? null : "idempotency_key_conflict",
        evidenceState: row?.evidenceState ?? null,
        result: row?.result ?? {},
        replayed: true,
      });
      continue;
    }
    newOpIds.push(op.opId);
    results.push({ opId: op.opId, kind: op.kind, disposition, reason, evidenceState, result, replayed: false });
  }
  return { results, newOpIds };
}

async function replayArtifactRevision(
  db: any,
  input: { grant: any; accountAuthorized: boolean; actorUserId: string; authorKind: "learner" | "adult"; deviceId: string },
  op: ReconcileOpInput,
): Promise<{ disposition: OfflineOpDisposition; reason: string | null; result: Record<string, unknown> }> {
  const p = op.payload as Record<string, unknown>;
  // The artifact belongs to the learner's project, not to the package: a
  // revoked/recalled PACKAGE never blocks saving the child's own work. Only
  // an account that lost its relationship cannot write — then it is kept.
  if (!input.accountAuthorized) return { disposition: "rejected_ineligible", reason: "account_relationship_ended", result: { preserved: op.payload } };
  const content = p.content as { blocks?: unknown } | undefined;
  if (typeof p.artifactId !== "string" || typeof p.clientRevisionId !== "string" || !content || !Array.isArray(content.blocks))
    return { disposition: "invalid", reason: "artifact_revision_payload_invalid", result: {} };
  // Provenance is never taken from the device: a learner's offline save is
  // learner-authored as derived by the owner; an adult account must declare
  // one of the two whitelisted kinds (same rule as the online route).
  const { declaredAdultContribution } = await import("../projects/revisions.js");
  const adultContribution = input.authorKind === "adult" ? declaredAdultContribution(p.adultContribution) : undefined;
  if (input.authorKind === "adult" && !adultContribution)
    return { disposition: "invalid", reason: "adult_contribution_required", result: { preserved: op.payload } };
  const writer = await loadRevisionWriter();
  if (!writer) return { disposition: "preserved_unscored", reason: "artifact_owner_unavailable", result: { preserved: op.payload } };
  const out = await writer(db, {
    tenantId: input.grant.tenantId,
    learnerId: input.grant.learnerId,
    artifactId: p.artifactId,
    actorUserId: input.actorUserId,
    authorKind: input.authorKind,
    clientRevisionId: p.clientRevisionId,
    baseRevisionId: typeof p.baseRevisionId === "string" ? p.baseRevisionId : null,
    content: { blocks: content.blocks as unknown[] },
    mediaIds: Array.isArray(p.mediaIds) ? (p.mediaIds as unknown[]).filter((m): m is string => typeof m === "string") : [],
    deviceId: input.deviceId.slice(0, 80),
    changeNote: typeof p.changeNote === "string" ? p.changeNote.slice(0, 280) : null,
    contributions: adultContribution ?? undefined,
    accessSupports: Array.isArray(p.accessSupports) ? (p.accessSupports as unknown[]).filter((s): s is string => typeof s === "string") : undefined,
  });
  const revisionId = out.revision?.id ?? null;
  const headId = out.head?.id ?? out.artifact?.headRevisionId ?? null;
  switch (out.disposition) {
    case "saved":
      return { disposition: "accepted", reason: null, result: { revisionId, headRevisionId: headId } };
    case "duplicate":
      return { disposition: "duplicate", reason: "revision_already_saved", result: { revisionId, headRevisionId: headId } };
    case "conflict":
      // Both versions are preserved by the owner; the learner reconciles.
      return { disposition: "conflict", reason: out.reason ?? "base_revision_not_head", result: { revisionId, headRevisionId: headId, artifactStatus: out.artifact?.status ?? "conflicted" } };
    default:
      return { disposition: "invalid", reason: out.reason ?? out.disposition, result: { preserved: op.payload } };
  }
}

export function tallyDispositions(results: ReconcileOpResult[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of results) out[r.disposition] = (out[r.disposition] ?? 0) + 1;
  return out;
}
