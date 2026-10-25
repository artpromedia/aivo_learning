/**
 * Learner work surfaces (S5) — canonical port of the web BFF surfaces service.
 * GET serves the math/number-line config; POST captures a submission with an
 * a11y description + correctness into surface_submissions (scratchpad unscored).
 * Tenant/learner access is enforced by requireLearnerAccess (token or internal).
 */
import { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { surfaceSubmissions } from "@aivo/db";
import { requireLearnerAccess } from "../lib/tenant.js";
import { emitLessonAudit } from "../lib/audit.js";

const MATH_PROBLEM = "What is 2/3 − 1/6?";
const TICKS = ["0", "1/6", "1/3", "1/2", "2/3", "5/6", "1"];
const ANSWER = "1/2";
const INPUT_METHODS = [
  { icon: "👆", label: "Touch" }, { icon: "⌨️", label: "Keyboard" }, { icon: "🔘", label: "Switch-scan" },
  { icon: "👁️", label: "Eye-gaze" }, { icon: "🗣️", label: "Voice / AAC" },
];
const norm = (v: string) => v.replace(/\s+/g, "").toLowerCase();

type WorkSurfaceKind = "ink" | "geometry" | "math" | "scratchpad";
interface SurfacePayload { strokes?: number; vertices?: number; area?: number; tickLabel?: string; expr?: string; chars?: number }

function describeSurface(surface: WorkSurfaceKind, p: SurfacePayload): string {
  switch (surface) {
    case "ink": return `Drew ${p.strokes ?? 0} stroke${(p.strokes ?? 0) === 1 ? "" : "s"}.`;
    case "geometry": return `Shape with ${p.vertices ?? 0} vertices${p.area != null ? `, area ${p.area} cm²` : ""}.`;
    case "math": return p.tickLabel ? `Selected ${p.tickLabel} on the number line.` : p.expr ? `Entered ${p.expr}.` : "No answer yet.";
    default: return "Scratch work saved — not scored.";
  }
}
function gradeMath(p: SurfacePayload): number {
  const got = p.tickLabel ?? p.expr;
  if (!got) return -1;
  return norm(got) === norm(ANSWER) ? 1 : 0;
}

export function registerSurfaceRoutes(app: FastifyInstance, db: any): void {
  app.get("/api/learning/surfaces/:learnerId", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    return { problem: MATH_PROBLEM, ticks: TICKS, answerLabel: ANSWER, inputMethods: INPUT_METHODS };
  });

  app.post("/api/learning/surfaces/:learnerId", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
    if (!access) return;
    const body = (request.body ?? {}) as { surface?: WorkSurfaceKind; payload?: SurfacePayload };
    const surface = (["ink", "geometry", "math", "scratchpad"] as const).includes(body.surface as WorkSurfaceKind) ? (body.surface as WorkSurfaceKind) : "scratchpad";
    const payload = body.payload ?? {};
    const description = describeSurface(surface, payload);
    const correct = surface === "math" ? gradeMath(payload) : -1;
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
