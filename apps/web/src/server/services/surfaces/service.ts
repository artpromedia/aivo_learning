/**
 * Learner work surfaces (S5) — ink / geometry / number-line+math / scratchpad. Captures what a learner
 * produced, a screen-reader description (`describeSurface`), and optional correctness; emits telemetry.
 * Ports the concept of `learner-surfaces` (AIVO-LMS) — InkCanvas/geometry/math/scratchpad + describeSurface
 * — onto the in-app backend. Scratchpad is never scored. Tenant-scoped + audited; learner-self gated.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { canParticipate } from "../special-needs/service";
import type { LearnerSurfacesData, SurfaceCaptureResult, WorkSurfaceKind } from "@/lib/contracts/types";

// The number-line/math problem the surface poses (2/3 − 1/6 = 1/2).
const MATH_PROBLEM = "What is 2/3 − 1/6?";
const TICKS = ["0", "1/6", "1/3", "1/2", "2/3", "5/6", "1"];
const ANSWER = "1/2";
const INPUT_METHODS = [
  { icon: "👆", label: "Touch" }, { icon: "⌨️", label: "Keyboard" }, { icon: "🔘", label: "Switch-scan" },
  { icon: "👁️", label: "Eye-gaze" }, { icon: "🗣️", label: "Voice / AAC" },
];

const norm = (v: string) => v.replace(/\s+/g, "").toLowerCase();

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

function gradeMath(p: SurfacePayload): number {
  const got = p.tickLabel ?? p.expr;
  if (!got) return -1;
  return norm(got) === norm(ANSWER) ? 1 : 0;
}

export async function getSurfaces(db: Db, actor: Actor, learnerId: string): Promise<LearnerSurfacesData | null> {
  if (!(await canParticipate(db, actor, learnerId))) return null;
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_surfaces", resource: "learn/surfaces", subjectId: learnerId });
  return { problem: MATH_PROBLEM, ticks: TICKS, answerLabel: ANSWER, inputMethods: INPUT_METHODS };
}

export async function captureSurface(
  db: Db, actor: Actor, learnerId: string, input: { surface: WorkSurfaceKind; payload: SurfacePayload },
): Promise<SurfaceCaptureResult | null> {
  if (!(await canParticipate(db, actor, learnerId))) return null;
  const description = describeSurface(input.surface, input.payload);
  const correct = input.surface === "math" ? gradeMath(input.payload) : -1;
  await db.insert(s.surfaceSubmissions).values({ tenantId: actor.tenantId, learnerId, surface: input.surface, payload: input.payload, description, correct });
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "surface_submission", resource: `learn/surfaces/${input.surface}`, subjectId: learnerId, details: { surface: input.surface, correct } });
  await publish(db, { type: EVENTS.SURFACE_SUBMITTED, tenantId: actor.tenantId, subjectId: learnerId, source: "surfaces", payload: { learnerId, surface: input.surface, correct } });
  return { surface: input.surface, description, correct };
}

export async function recentSubmissions(db: Db, actor: Actor, learnerId: string) {
  return db.select().from(s.surfaceSubmissions)
    .where(and(eq(s.surfaceSubmissions.tenantId, actor.tenantId), eq(s.surfaceSubmissions.learnerId, learnerId)))
    .orderBy(desc(s.surfaceSubmissions.createdAt)).limit(10);
}
