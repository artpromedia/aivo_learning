/**
 * Learner view of the server-composed teaching plan (red-team D01).
 *
 * tutor-svc composes and persists a TutorLearningPlanV2 when the agent
 * session opens (routes/agentSession.ts → composeAndPersistPlanForSession)
 * and serves the latest version at
 *
 *   GET {AGENT_SESSION_ROUTE}/:agentSessionId/plan
 *     LEARNER caller → { status, plan: learnerPlanView(doc) }
 *       learnerPlanView = { planId, planVersion, goal, contextAnchor,
 *                           whyThis, stages: [{ segmentId, stage,
 *                           responseMethodOptions }] }
 *     404 → no plan for this session (deterministic lesson only)
 *
 * The path is the server-advertised agent route (`agentic.sessionRoute` on
 * prepare), never a hardcoded string. Everything rendered comes from this
 * payload: nothing here derives a goal, a response method or a theme from a
 * local guess. Unknown response methods are dropped, a malformed plan is
 * `unavailable`, and a missing plan is `none` — never an invented plan.
 *
 * The learner view deliberately carries no adaptation list and no "interest
 * applied" flag (contextAnchor is the interest label OR the content title),
 * so a surface must not claim a theme was delivered from contextAnchor.
 */
import type { Result } from "@/lib/contracts/types";
import { TUTOR_RESPONSE_METHODS, TUTOR_PLAN_STAGES, type TutorResponseMethod, type TutorPlanStage } from "@aivo/aivo-intelligence-contracts";
import { jsonCall } from "./lesson-shell";

export interface LearnerPlanStage {
  segmentId: string;
  stage: TutorPlanStage;
  responseMethodOptions: TutorResponseMethod[];
}

export interface LearnerTeachingPlan {
  planId: string;
  planVersion: number;
  /** Server objective statement, verbatim. */
  goal: string;
  /** Server learner-safe "why this" sentence, verbatim. */
  whyThis: string;
  stages: LearnerPlanStage[];
  /** Plan status row (active / superseded …) when the server sends it. */
  status: string | null;
}

export type LearnerPlanRead =
  | { kind: "ready"; plan: LearnerTeachingPlan }
  | { kind: "none" }
  | { kind: "unavailable"; offline: boolean };

const METHODS: ReadonlySet<string> = new Set(TUTOR_RESPONSE_METHODS);
const STAGES: ReadonlySet<string> = new Set(TUTOR_PLAN_STAGES);

function agentPlanPath(sessionRoute: string, agentSessionId: string): string | null {
  if (!/^\/[A-Za-z0-9/_-]+$/.test(sessionRoute)) return null;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(agentSessionId)) return null;
  return `/api/bff/tutor${sessionRoute}/${agentSessionId}/plan`;
}

/** Strict parse of the learner plan view; null when any required field is off-contract. */
export function parseLearnerPlan(body: unknown): LearnerTeachingPlan | null {
  if (!body || typeof body !== "object") return null;
  const envelope = body as { status?: unknown; plan?: unknown };
  const p = envelope.plan as Record<string, unknown> | null | undefined;
  if (!p || typeof p !== "object") return null;
  if (typeof p.planId !== "string" || p.planId.length === 0) return null;
  if (typeof p.planVersion !== "number" || !Number.isInteger(p.planVersion) || p.planVersion < 1) return null;
  if (typeof p.goal !== "string" || p.goal.trim().length === 0) return null;
  const whyThis = typeof p.whyThis === "string" ? p.whyThis.trim() : "";
  const stagesRaw = Array.isArray(p.stages) ? p.stages : [];
  const stages: LearnerPlanStage[] = [];
  for (const s of stagesRaw) {
    if (!s || typeof s !== "object") continue;
    const row = s as Record<string, unknown>;
    if (typeof row.segmentId !== "string" || typeof row.stage !== "string" || !STAGES.has(row.stage)) continue;
    const methods = Array.isArray(row.responseMethodOptions)
      ? (row.responseMethodOptions.filter((m) => typeof m === "string" && METHODS.has(m)) as TutorResponseMethod[])
      : [];
    stages.push({ segmentId: row.segmentId, stage: row.stage as TutorPlanStage, responseMethodOptions: methods });
  }
  return {
    planId: p.planId,
    planVersion: p.planVersion,
    goal: p.goal.trim(),
    whyThis,
    stages,
    status: typeof envelope.status === "string" ? envelope.status : null,
  };
}

/** Every response method the plan offers across its stages, in contract order. */
export function planResponseMethods(plan: LearnerTeachingPlan): TutorResponseMethod[] {
  const offered = new Set(plan.stages.flatMap((s) => s.responseMethodOptions));
  return TUTOR_RESPONSE_METHODS.filter((m) => offered.has(m));
}

function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function getAgentLearningPlan(sessionRoute: string, agentSessionId: string): Promise<Result<unknown>> {
  const path = agentPlanPath(sessionRoute, agentSessionId);
  if (!path) {
    return Promise.resolve({
      status: "error",
      error: { code: "AGENT_ROUTE_INVALID", message: "Agent session route from the server was not usable" },
    });
  }
  return jsonCall<unknown>(path, undefined, "GET", "PLAN");
}

/** Read + classify: ready (parsed), none (server has no plan: 404), or unavailable. */
export async function readAgentLearningPlan(sessionRoute: string, agentSessionId: string): Promise<LearnerPlanRead> {
  const res = await getAgentLearningPlan(sessionRoute, agentSessionId);
  if (res.status === "success") {
    const plan = parseLearnerPlan(res.data);
    return plan ? { kind: "ready", plan } : { kind: "unavailable", offline: false };
  }
  const code = res.error?.code ?? "";
  // Only tutor-svc's own "no learning plan for this session" 404 means none.
  // A BFF refusal (NOT_FOUND envelope), a missing agent session, an expired
  // login or a 5xx is unavailable: the plan may exist, we just can't read it.
  if (code === "SVC_404" && /no learning plan/i.test(res.error?.message ?? "")) return { kind: "none" };
  return { kind: "unavailable", offline: code === "NETWORK" || isOffline() };
}
