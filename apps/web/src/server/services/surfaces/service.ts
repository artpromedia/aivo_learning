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

const INPUT_METHODS = [
  { icon: "👆", label: "Touch" }, { icon: "⌨️", label: "Keyboard" }, { icon: "🔘", label: "Switch-scan" },
  { icon: "👁️", label: "Eye-gaze" }, { icon: "🗣️", label: "Voice / AAC" },
];

const norm = (v: string) => v.replace(/\s+/g, "").toLowerCase();

export interface SurfacePayload {
  strokes?: number; vertices?: number; area?: number; tickLabel?: string; expr?: string; chars?: number;
}

/**
 * A grade-differentiated math problem for the number-line surface (F-09). Instead of ONE global
 * hardcoded problem for every learner, we resolve a real problem to the learner's grade band and
 * (when available) their math functioning level from the Brain Clone — so a Grade-2 learner and a
 * Grade-4 learner see appropriately different work. Each entry carries the number-line ticks + the
 * scored answer so grading stays server-side and correct per problem.
 */
export interface MathProblem { problem: string; ticks: string[]; answer: string }

/** Parse a "Grade N" / "K" / bare number string into an ordinal grade (K = 0). */
function gradeOrdinal(grade: string): number {
  if (/k|kinder/i.test(grade)) return 0;
  const n = Number(/\d+/.exec(grade)?.[0] ?? NaN);
  return Number.isFinite(n) ? n : 3; // default to Grade 3 when unknown
}

/** Grade-band → number-line problem bank. Bands mirror the K-2 / 3-5 / 6-8 / 9-12 progression. */
const PROBLEM_BANK: { maxGrade: number; problem: MathProblem }[] = [
  // K–2: whole-number addition within 10 on a 0–10 number line.
  { maxGrade: 2, problem: { problem: "What is 3 + 4?", ticks: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"], answer: "7" } },
  // 3–5: fraction subtraction on a 0–1 number line (the original problem — keeps Grade-3 behavior).
  { maxGrade: 5, problem: { problem: "What is 2/3 − 1/6?", ticks: ["0", "1/6", "1/3", "1/2", "2/3", "5/6", "1"], answer: "1/2" } },
  // 6–8: integer arithmetic on a signed number line.
  { maxGrade: 8, problem: { problem: "What is −3 + 5?", ticks: ["-5", "-4", "-3", "-2", "-1", "0", "1", "2", "3", "4", "5"], answer: "2" } },
];
// 9–12 fallback: solving a one-step linear equation, placed on an integer line.
const HS_PROBLEM: MathProblem = { problem: "Solve for x: 2x = 6", ticks: ["0", "1", "2", "3", "4", "5", "6"], answer: "3" };

/** Resolve the learner's number-line problem from their grade (self-contained, deterministic). */
export function resolveMathProblem(grade: string): MathProblem {
  const g = gradeOrdinal(grade);
  const band = PROBLEM_BANK.find((b) => g <= b.maxGrade);
  return band ? band.problem : HS_PROBLEM;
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

function gradeMath(p: SurfacePayload, answer: string): number {
  const got = p.tickLabel ?? p.expr;
  if (!got) return -1;
  return norm(got) === norm(answer) ? 1 : 0;
}

/** Load the learner's grade so surface content resolves to the right problem (F-09). */
async function learnerGrade(db: Db, tenantId: string, learnerId: string): Promise<string> {
  const [row] = await db
    .select({ grade: s.learners.grade })
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, tenantId), eq(s.learners.id, learnerId)))
    .limit(1);
  return row?.grade ?? "Grade 3";
}

export async function getSurfaces(db: Db, actor: Actor, learnerId: string): Promise<LearnerSurfacesData | null> {
  if (!(await canParticipate(db, actor, learnerId))) return null;
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_surfaces", resource: "learn/surfaces", subjectId: learnerId });
  const mp = resolveMathProblem(await learnerGrade(db, actor.tenantId, learnerId));
  return { problem: mp.problem, ticks: mp.ticks, answerLabel: mp.answer, inputMethods: INPUT_METHODS };
}

export async function captureSurface(
  db: Db, actor: Actor, learnerId: string, input: { surface: WorkSurfaceKind; payload: SurfacePayload },
): Promise<SurfaceCaptureResult | null> {
  if (!(await canParticipate(db, actor, learnerId))) return null;
  const description = describeSurface(input.surface, input.payload);
  // Grade the number-line/expression answer against the learner's OWN resolved problem, so a Grade-2
  // learner isn't graded against a Grade-3 fraction key.
  const answer = input.surface === "math" ? resolveMathProblem(await learnerGrade(db, actor.tenantId, learnerId)).answer : "";
  const correct = input.surface === "math" ? gradeMath(input.payload, answer) : -1;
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
