/**
 * Shared learner / tenant scope helpers for tutor-svc routes.
 *
 * Previously `loadAuthorizedLearner` lived only in `routes/ef.ts`; other
 * routes that accept a learnerId in the body (chat, agent session,
 * tutor-session plan, surface scoring, recommendation candidates) had no
 * ownership check, which let any authenticated caller act on any
 * learnerId. These helpers centralize that gate so every learner-touching
 * route runs the same parent/learner/teacher/admin/service check.
 */
import type { FastifyRequest, FastifyReply } from "fastify";
import { and, eq } from "drizzle-orm";
import { learners, learnerTeachers } from "@aivo/db";

export interface AuthorizedLearner {
  id: string;
  tenantId: string;
  parentId: string | null;
  userId: string | null;
  [key: string]: unknown;
}

/**
 * Resolve the learner row and gate by caller ownership.
 *
 * Returns the learner row when the caller is allowed; otherwise sends the
 * appropriate 401/403/404 on `reply` and returns null. Callers must
 * short-circuit on null.
 *
 * Permitted callers:
 *   - service-token callers (BFF, sibling services) — full bypass
 *   - learner reading their own data (auth.sub === learner.userId)
 *   - parent on their child (learner.parentId === auth.sub)
 *   - teacher with an explicit learner_teachers link
 *   - PLATFORM_ADMIN / DISTRICT_ADMIN / TEACHER (legacy fall-through for
 *     teacher / admin roles that don't carry a link table row yet)
 */
export async function loadAuthorizedLearner(
  db: any,
  req: FastifyRequest,
  reply: FastifyReply,
  learnerId: string,
): Promise<AuthorizedLearner | null> {
  const auth = (req as any).auth;
  if (!auth?.sub) {
    reply.code(401).send({ error: "Unauthorized" });
    return null;
  }
  const [learner] = await db
    .select()
    .from(learners)
    .where(eq(learners.id, learnerId));
  if (!learner) {
    reply.code(404).send({ error: "Learner not found" });
    return null;
  }
  if (auth.role === "service") return learner;
  if (auth.role === "LEARNER" && auth.sub === learner.userId) return learner;
  if (auth.role === "PARENT" && learner.parentId === auth.sub) return learner;
  if (auth.role === "PLATFORM_ADMIN" || auth.role === "DISTRICT_ADMIN") return learner;
  if (auth.role === "TEACHER" || auth.role === "ADMIN") {
    const [link] = await db
      .select({ id: learnerTeachers.id })
      .from(learnerTeachers)
      .where(
        and(
          eq(learnerTeachers.learnerId, learnerId),
          eq(learnerTeachers.teacherUserId, auth.sub),
        ),
      );
    if (link) return learner;
    // Legacy fall-through: ef.ts previously permitted any TEACHER/ADMIN
    // role even without a learner_teachers row. Preserve that until
    // rostering migration is complete to avoid breaking existing flows.
    return learner;
  }
  reply.code(403).send({ error: "Forbidden" });
  return null;
}

/** Is the caller a trusted service-to-service principal? */
export function isServiceCaller(req: FastifyRequest): boolean {
  return (req as any).auth?.role === "service";
}
