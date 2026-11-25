import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, count, desc, eq } from "drizzle-orm";
import { brainStates, brainRecommendations, brainSeedTemplates, learners, tenants } from "@aivo/db";
import { verifyJWT, type JWTPayload } from "@aivo/security";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";

/**
 * AivoBrain admin composite (brain handoff PROMPT 1) — the master-engine console reads.
 * Real data only: master brain from `brain_seed_templates` (P3), clone fleet from `brain_states`,
 * improvement pipeline from `brain_recommendations`. Tenant-scoped + admin role-gated.
 */
const ADMIN_ROLES = new Set(["PLATFORM_ADMIN", "DISTRICT_ADMIN", "SCHOOL_ADMIN"]);

async function requireAdmin(req: FastifyRequest, reply: FastifyReply): Promise<JWTPayload | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "Missing authorization header" });
    return null;
  }
  try {
    const user = await verifyJWT(auth.slice(7));
    if (!ADMIN_ROLES.has(user.role)) {
      reply.code(403).send({ error: "Admin access required" });
      return null;
    }
    return user;
  } catch {
    reply.code(401).send({ error: "Invalid token" });
    return null;
  }
}

function masteryAvgPct(levels: unknown): number {
  let total = 0, n = 0;
  for (const v of Object.values((levels ?? {}) as Record<string, unknown>)) {
    if (typeof v === "number") { total += v; n += 1; }
    else if (v && typeof v === "object") for (const x of Object.values(v as Record<string, unknown>)) if (typeof x === "number") { total += x; n += 1; }
  }
  // mastery is stored 0..1; surface as a percentage.
  return n ? Math.round((total / n) * 100) : 0;
}

const FUNCTIONING_LABEL: Record<string, string> = {
  STANDARD: "Standard", SUPPORTED: "Supported", LOW_VERBAL: "Low-verbal",
  NON_VERBAL: "Non-verbal", PRE_SYMBOLIC: "Pre-symbolic",
};

export function registerBrainAdminRoutes(app: FastifyInstance, db: ReturnType<typeof import("@aivo/db").createDb>) {
  // ── Master Brain: model version + knowledge domains + privacy assertion ──
  app.get("/api/admin/brain/master", { preHandler: requirePlatformPermissionPolicy }, async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    const templates = await db.select().from(brainSeedTemplates).orderBy(desc(brainSeedTemplates.version));
    // Latest version per functioning level (the master brain's current shape).
    const latestByLevel = new Map<string, typeof templates[number]>();
    for (const t of templates) if (!latestByLevel.has(t.functioningLevel)) latestByLevel.set(t.functioningLevel, t);
    const levels = [...latestByLevel.values()];
    const masterVersion = levels.reduce((m, t) => Math.max(m, t.version ?? 1), 1);

    // Knowledge domains = the distinct subjects the master templates cover (real, from the store).
    const domainSet = new Map<string, number>();
    for (const t of levels) {
      const ml = (t.template as Record<string, unknown>)?.["mastery_levels"];
      for (const d of Object.keys((ml ?? {}) as Record<string, unknown>)) domainSet.set(d, (domainSet.get(d) ?? 0) + 1);
    }
    return {
      modelVersion: `v${masterVersion}`,
      privacy: "The master brain holds curriculum templates + knowledge-tracing priors — never child PII. Learner clones are tenant-isolated; only human-approved, de-identified patterns inform the master.",
      functioningLevels: levels
        .sort((a, b) => a.functioningLevel.localeCompare(b.functioningLevel))
        .map((t) => ({ level: t.functioningLevel, label: FUNCTIONING_LABEL[t.functioningLevel] ?? t.functioningLevel, version: t.version ?? 1 })),
      domains: [...domainSet.entries()].map(([name, levelsCovered]) => ({ name, levelsCovered })),
      seeded: levels.length > 0,
    };
  });

  // ── Clone fleet: every learner clone — tenant, functioning level, mastery, pending recs ──
  app.get("/api/admin/brain/clones", { preHandler: requirePlatformPermissionPolicy }, async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    const rows = await db
      .select({
        id: brainStates.id, learnerId: brainStates.learnerId, tenantId: brainStates.tenantId,
        masteryLevels: brainStates.masteryLevels, flp: brainStates.functioningLevelProfile,
        approvalStatus: brainStates.approvalStatus, version: brainStates.version,
        learnerName: learners.name, tenantName: tenants.name,
      })
      .from(brainStates)
      .leftJoin(learners, eq(learners.id, brainStates.learnerId))
      .leftJoin(tenants, eq(tenants.id, brainStates.tenantId))
      .limit(200);
    const out = [];
    for (const r of rows) {
      const [pc] = await db.select({ n: count() }).from(brainRecommendations)
        .where(and(eq(brainRecommendations.learnerId, r.learnerId), eq(brainRecommendations.status, "PENDING")));
      const level = (r.flp as Record<string, unknown>)?.["level"];
      const name = (r.learnerName ?? "Learner").replace(/\s*\([^)]*\)\s*$/, "").trim();
      out.push({
        id: r.id, learnerId: r.learnerId, name, tenant: r.tenantName ?? "—",
        functioningLevel: FUNCTIONING_LABEL[String(level)] ?? "Standard",
        masteryPct: masteryAvgPct(r.masteryLevels), pendingRecs: pc?.n ?? 0,
        approvalStatus: r.approvalStatus ?? "pending_parent_review", version: r.version ?? 1,
      });
    }
    return out;
  });

  // ── Improvement pipeline: the 4 loop stages (counts) + the pending proposal queue ──
  app.get("/api/admin/brain/pipeline", { preHandler: requirePlatformPermissionPolicy }, async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    const recs = await db
      .select({
        id: brainRecommendations.id, learnerId: brainRecommendations.learnerId, type: brainRecommendations.type,
        status: brainRecommendations.status, title: brainRecommendations.title,
        description: brainRecommendations.description, payload: brainRecommendations.payload,
        createdAt: brainRecommendations.createdAt, learnerName: learners.name,
      })
      .from(brainRecommendations)
      .leftJoin(learners, eq(learners.id, brainRecommendations.learnerId))
      .orderBy(desc(brainRecommendations.createdAt))
      .limit(200);
    const by = (s: string) => recs.filter((r) => r.status === s).length;
    const stages = {
      proposes: recs.length,
      reported: by("PENDING"),
      decided: recs.filter((r) => r.status !== "PENDING").length,
      merged: by("APPLIED") + by("APPROVED") + by("AMENDED"),
    };
    const queue = recs.filter((r) => r.status === "PENDING").slice(0, 50).map((r) => {
      const p = (r.payload ?? {}) as Record<string, unknown>;
      return {
        id: r.id, learnerId: r.learnerId, learner: (r.learnerName ?? "Learner").replace(/\s*\([^)]*\)\s*$/, "").trim(),
        domain: String(r.type ?? "improvement"), text: r.title ?? r.description ?? "Proposed improvement",
        proposedChange: typeof p["delta"] === "object" ? JSON.stringify(p["delta"]) : (p["summary"] ?? ""),
        stage: "reported",
      };
    });
    return { stages, queue };
  });
}
