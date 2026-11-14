/**
 * Learner work surfaces (S5) — ink / geometry / number-line+math / scratchpad. Captures what a learner
 * produced, a screen-reader description (`describeSurface`), and emits telemetry.
 *
 * B12: the math task is OWNED by learning-svc. Before this change the web-local fallback resolved a
 * different number-line task per grade from a local bank and graded it against a local key (the
 * Grade-3 "2/3 − 1/6 = 1/2" among them), so the two surfaces disagreed and a key lived in the web
 * tier. Now:
 *   - `getSurfaces` reaches the canonical API (`GET /api/learning/surfaces/math/task`) when
 *     learning-svc is configured, through the same service auth the BFF uses, and returns the task
 *     + attempt it serves (state `ready`);
 *   - when learning-svc is unconfigured or unreachable it returns an EXPLICIT `unavailable` state —
 *     it never resolves a task of its own and holds no key;
 *   - `captureSurface` still records ink / geometry / scratchpad (never scored). A `math` capture is
 *     not scored here: it answers `state: "unavailable"` so no second scoring path exists; math
 *     answers go to `POST /api/learning/surfaces/math/attempts/:attemptId/answer`.
 * Tenant-scoped + audited; learner-self gated.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { canParticipate } from "../special-needs/service";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import type { LearnerSurfacesData, MathSurfaceInstructionalLevel, MathSurfaceTaskPublic, SurfaceCaptureResult, WorkSurfaceKind } from "@/lib/contracts/types";

const INPUT_METHODS = [
  { icon: "👆", label: "Touch" }, { icon: "⌨️", label: "Keyboard" }, { icon: "🔘", label: "Switch-scan" },
  { icon: "👁️", label: "Eye-gaze" }, { icon: "🗣️", label: "Voice / AAC" },
];

export interface SurfacePayload {
  strokes?: number; vertices?: number; area?: number; tickLabel?: string; expr?: string; chars?: number;
}

/** Pure, testable screen-reader description of what was produced on a surface. */
export function describeSurface(surface: WorkSurfaceKind, p: SurfacePayload): string {
  switch (surface) {
    case "ink": return `Drew ${p.strokes ?? 0} stroke${(p.strokes ?? 0) === 1 ? "" : "s"}.`;
    case "geometry": return `Shape with ${p.vertices ?? 0} vertices${p.area != null ? `, area ${p.area} cm²` : ""}.`;
    case "math": return p.tickLabel ? `Selected ${p.tickLabel} on the number line.` : p.expr ? `Entered ${p.expr}.` : "No answer yet.";
    case "scratchpad": return "Scratch work saved — not scored.";
  }
}

/** The canonical-task fetch, injectable for tests. Returns the wire body or a typed failure. */
export type CanonicalTaskFetch = (learnerId: string) => Promise<
  | { kind: "ok"; body: Record<string, unknown> }
  | { kind: "unconfigured" }
  | { kind: "unreachable" }
  | { kind: "refused"; status: number; code: string | null }
>;

/** Reuse the BFF's session-bound service auth; no supplied learner id widens scope. */
export const fetchCanonicalMathTask: CanonicalTaskFetch = async (learnerId) => {
  const base = serviceBaseUrl("learning");
  if (!base) return { kind: "unconfigured" };
  try {
    const { getSession } = await import("@/lib/auth/session");
    const { mintServiceToken } = await import("@/lib/services/auth");
    const session = await getSession();
    if (!session) return { kind: "unreachable" };
    const token = session.accessToken ?? (await mintServiceToken(session));
    if (!token) return { kind: "unreachable" };
    const url = buildUpstreamUrl(base, ["api", "learning", "surfaces", "math", "task"], `?learnerId=${encodeURIComponent(learnerId)}&subject=math`);
    const response = await fetch(url, { headers: { authorization: `Bearer ${token}`, accept: "application/json" }, signal: AbortSignal.timeout(5000), cache: "no-store" });
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (!response.ok) {
      return { kind: "refused", status: response.status, code: typeof body?.code === "string" ? body.code : null };
    }
    if (!body || typeof body !== "object") return { kind: "unreachable" };
    return { kind: "ok", body };
  } catch {
    return { kind: "unreachable" };
  }
};

const UNAVAILABLE_BY_CODE: Record<string, LearnerSurfacesData & { state: "unavailable" }> = {
  instructional_level_unresolved: { state: "unavailable", reason: "instructional_level_unresolved", retryable: false, inputMethods: INPUT_METHODS },
  profile_authority_withdrawn: { state: "unavailable", reason: "profile_authority_withdrawn", retryable: false, inputMethods: INPUT_METHODS },
  profile_temporarily_unavailable: { state: "unavailable", reason: "profile_temporarily_unavailable", retryable: true, inputMethods: INPUT_METHODS },
};

/** Validate the canonical body's shape (a task with no key) before trusting it. */
function readyFromWire(body: Record<string, unknown>): LearnerSurfacesData | null {
  const task = body.task as Partial<MathSurfaceTaskPublic> | undefined;
  const level = body.instructionalLevel as Partial<MathSurfaceInstructionalLevel> | undefined;
  if (!task || typeof task.taskId !== "string" || typeof task.problem !== "string" || !Array.isArray(task.ticks)) return null;
  if (typeof body.attemptId !== "string" || typeof body.taskVersion !== "number" || !level || typeof level.source !== "string") return null;
  if ("answerLabel" in body || "key" in task || "answer" in task) return null; // never render a payload that carries a key
  return {
    state: "ready",
    problem: task.problem,
    ticks: task.ticks as string[],
    inputMethods: INPUT_METHODS,
    task: task as MathSurfaceTaskPublic,
    taskVersion: body.taskVersion,
    attemptId: body.attemptId,
    instructionalLevel: level as MathSurfaceInstructionalLevel,
  };
}

export async function getSurfaces(
  db: Db,
  actor: Actor,
  learnerId: string,
  deps: { fetchTask?: CanonicalTaskFetch } = {},
): Promise<LearnerSurfacesData | null> {
  if (!(await canParticipate(db, actor, learnerId))) return null;
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_surfaces", resource: "learn/surfaces", subjectId: learnerId });
  const fetchTask = deps.fetchTask ?? fetchCanonicalMathTask;
  const result = await fetchTask(learnerId);
  if (result.kind === "ok") {
    const ready = readyFromWire(result.body);
    if (ready) return ready;
    return { state: "unavailable", reason: "learning_svc_unavailable", retryable: true, inputMethods: INPUT_METHODS };
  }
  if (result.kind === "refused" && result.code && UNAVAILABLE_BY_CODE[result.code]) return UNAVAILABLE_BY_CODE[result.code];
  if (result.kind === "unconfigured") return { state: "unavailable", reason: "learning_svc_unconfigured", retryable: false, inputMethods: INPUT_METHODS };
  return { state: "unavailable", reason: "learning_svc_unavailable", retryable: true, inputMethods: INPUT_METHODS };
}

export async function captureSurface(
  db: Db, actor: Actor, learnerId: string, input: { surface: WorkSurfaceKind; payload: SurfacePayload },
): Promise<SurfaceCaptureResult | null> {
  if (!(await canParticipate(db, actor, learnerId))) return null;
  const description = describeSurface(input.surface, input.payload);
  if (input.surface === "math") {
    // No local key, no local verdict: the canonical attempt API scores math.
    await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "surface_math_unavailable", resource: "learn/surfaces/math", subjectId: learnerId, details: { reason: "learning_svc_unavailable" } });
    return { surface: "math", description, correct: -1, state: "unavailable", reason: "learning_svc_unavailable" };
  }
  await db.insert(s.surfaceSubmissions).values({ tenantId: actor.tenantId, learnerId, surface: input.surface, payload: input.payload, description, correct: -1 });
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "surface_submission", resource: `learn/surfaces/${input.surface}`, subjectId: learnerId, details: { surface: input.surface, correct: -1 } });
  await publish(db, { type: EVENTS.SURFACE_SUBMITTED, tenantId: actor.tenantId, subjectId: learnerId, source: "surfaces", payload: { learnerId, surface: input.surface, correct: -1 } });
  return { surface: input.surface, description, correct: -1, state: "captured" };
}

export async function recentSubmissions(db: Db, actor: Actor, learnerId: string) {
  return db.select().from(s.surfaceSubmissions)
    .where(and(eq(s.surfaceSubmissions.tenantId, actor.tenantId), eq(s.surfaceSubmissions.learnerId, learnerId)))
    .orderBy(desc(s.surfaceSubmissions.createdAt)).limit(10);
}
