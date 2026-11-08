/**
 * Learner work surfaces (S5) — canonical port of the web BFF surfaces service.
 * GET serves the learner's grade-resolved PUBLIC math task (identity + problem +
 * ticks, never the answer key); POST scores against the same server-resolved
 * task and refuses a stale task identity (409). POST captures a submission with an
 * a11y description + correctness into surface_submissions (scratchpad unscored).
 * Tenant/learner access is enforced by requireLearnerAccess (token or internal).
 */
import { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { learners, surfaceSubmissions } from "@aivo/db";
import { requireLearnerAccess } from "../lib/tenant.js";
import { emitLessonAudit } from "../lib/audit.js";

// Same task bank + grade bands as the web BFF (apps/web/src/server/services/surfaces/service.ts);
// surfaces-task-parity.test.ts in apps/web pins the two copies together.
interface MathTask { taskId: string; version: number; problem: string; ticks: string[]; answer: string }
const MATH_TASKS: { maxGrade: number; task: MathTask }[] = [
  { maxGrade: 2, task: { taskId: "math-nl-k2-add-within-10", version: 1, problem: "What is 3 + 4?", ticks: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"], answer: "7" } },
  { maxGrade: 5, task: { taskId: "math-nl-g35-fraction-subtract", version: 1, problem: "What is 2/3 − 1/6?", ticks: ["0", "1/6", "1/3", "1/2", "2/3", "5/6", "1"], answer: "1/2" } },
  { maxGrade: 8, task: { taskId: "math-nl-g68-integer-add", version: 1, problem: "What is −3 + 5?", ticks: ["-5", "-4", "-3", "-2", "-1", "0", "1", "2", "3", "4", "5"], answer: "2" } },
];
const HS_TASK: MathTask = { taskId: "math-nl-g912-one-step-linear", version: 1, problem: "Solve for x: 2x = 6", ticks: ["0", "1", "2", "3", "4", "5", "6"], answer: "3" };
function gradeOrdinal(grade: string): number {
  if (/k|kinder/i.test(grade)) return 0;
  const n = Number(/\d+/.exec(grade)?.[0] ?? NaN);
  return Number.isFinite(n) ? n : 3;
}
export function resolveMathTask(grade: string | null | undefined): MathTask {
  const g = gradeOrdinal(grade ?? "");
  return MATH_TASKS.find((b) => g <= b.maxGrade)?.task ?? HS_TASK;
}
async function learnerMathTask(db: any, tenantId: string, learnerId: string): Promise<MathTask> {
  const [row] = await db.select({ gradeLevel: learners.gradeLevel }).from(learners)
    .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)));
  return resolveMathTask(row?.gradeLevel);
}
const INPUT_METHODS = [
  { icon: "👆", label: "Touch" }, { icon: "⌨️", label: "Keyboard" }, { icon: "🔘", label: "Switch-scan" },
  { icon: "👁️", label: "Eye-gaze" }, { icon: "🗣️", label: "Voice / AAC" },
];
const norm = (v: string) => v.replace(/\s+/g, "").toLowerCase();

type WorkSurfaceKind = "ink" | "geometry" | "math" | "scratchpad";
interface SurfacePayload { strokes?: number; vertices?: number; area?: number; tickLabel?: string; expr?: string; chars?: number; taskId?: string; taskVersion?: number }

function describeSurface(surface: WorkSurfaceKind, p: SurfacePayload): string {
  switch (surface) {
    case "ink": return `Drew ${p.strokes ?? 0} stroke${(p.strokes ?? 0) === 1 ? "" : "s"}.`;
    case "geometry": return `Shape with ${p.vertices ?? 0} vertices${p.area != null ? `, area ${p.area} cm²` : ""}.`;
    case "math": return p.tickLabel ? `Selected ${p.tickLabel} on the number line.` : p.expr ? `Entered ${p.expr}.` : "No answer yet.";
    default: return "Scratch work saved — not scored.";
  }
}
function gradeMath(p: SurfacePayload, answer: string): number {
  const got = p.tickLabel ?? p.expr;
  if (!got) return -1;
  return norm(got) === norm(answer) ? 1 : 0;
}

export function registerSurfaceRoutes(app: FastifyInstance, db: any): void {
  app.get("/api/learning/surfaces/:learnerId", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const task = await learnerMathTask(db, access.tenantId, learnerId);
    return { taskId: task.taskId, taskVersion: task.version, problem: task.problem, ticks: task.ticks, interaction: "number_line_or_expression", inputMethods: INPUT_METHODS };
  });

  app.post("/api/learning/surfaces/:learnerId", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
    if (!access) return;
    const body = (request.body ?? {}) as { surface?: WorkSurfaceKind; payload?: SurfacePayload };
    const surface = (["ink", "geometry", "math", "scratchpad"] as const).includes(body.surface as WorkSurfaceKind) ? (body.surface as WorkSurfaceKind) : "scratchpad";
    const payload = body.payload ?? {};
    const description = describeSurface(surface, payload);
    let correct = -1;
    if (surface === "math") {
      const task = await learnerMathTask(db, access.tenantId, learnerId);
      if ((payload.taskId !== undefined && payload.taskId !== task.taskId)
        || (payload.taskVersion !== undefined && payload.taskVersion !== task.version)) {
        return reply.code(409).send({ error: "SURFACE_TASK_CHANGED", current: { taskId: task.taskId, taskVersion: task.version } });
      }
      correct = gradeMath(payload, task.answer);
    }
    const submissionId = randomUUID();
    await db.insert(surfaceSubmissions).values({ id: submissionId, tenantId: access.tenantId, learnerId, surface, payload, description, correct });
    await emitLessonAudit({
      db,
      request,
      eventType: "WORK_SURFACE_SUBMITTED",
      tenantId: access.tenantId,
      learnerId,
      sessionId: submissionId,
      details: { submissionId, surface, correct },
    });
    return { surface, description, correct };
  });

  // Recent submissions (debug/telemetry; same scope as the capture).
  app.get("/api/learning/surfaces/:learnerId/recent", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    return db.select().from(surfaceSubmissions)
      .where(and(eq(surfaceSubmissions.tenantId, access.tenantId), eq(surfaceSubmissions.learnerId, learnerId)))
      .orderBy(desc(surfaceSubmissions.createdAt)).limit(10);
  });
}
