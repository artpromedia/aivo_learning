/**
 * Cross-domain learning support + coordinated-unit goal report — the native
 * clients for the same learning-svc routes the web uses
 * (cross-domain-controls/v1, /projects/:id/goal-report). The wire shapes are
 * the web's own types, so the two surfaces cannot drift.
 */
import type { CrossDomainControl, CrossDomainView } from "@/lib/api/learning-experience/cross-domain";
import type { GoalReport } from "@/lib/api/learning-experience/projects";
import { lxCall, newIdempotencyKey, type LxResult } from "./transport";

export type { CrossDomainControl, CrossDomainView, GoalReport };

const LEARNING = "/api/bff/learning/api/learning";
const base = (learnerId: string) => `${LEARNING}/learners/${encodeURIComponent(learnerId)}/cross-domain`;

export function getCrossDomain(learnerId: string): Promise<LxResult<CrossDomainView>> {
  return lxCall<CrossDomainView>(base(learnerId));
}

export function declineCrossDomain(
  learnerId: string,
  input: { scope: CrossDomainControl["scope"]; target?: string | null },
): Promise<LxResult<{ control: CrossDomainControl; replayed: boolean }>> {
  return lxCall(`${base(learnerId)}/controls`, {
    method: "POST",
    body: { clientRequestId: newIdempotencyKey(), scope: input.scope, ...(input.target ? { target: input.target } : {}) },
  });
}

export function withdrawCrossDomainDecline(learnerId: string, controlId: string): Promise<LxResult<{ control: CrossDomainControl }>> {
  return lxCall(`${base(learnerId)}/controls/${encodeURIComponent(controlId)}/revoke`, { method: "POST", body: {} });
}

export async function getProjectGoalReport(projectId: string): Promise<LxResult<GoalReport>> {
  const r = await lxCall<{ report: GoalReport }>(`${LEARNING}/projects/${encodeURIComponent(projectId)}/goal-report`);
  return r.ok ? { ok: true, data: r.data.report } : r;
}
