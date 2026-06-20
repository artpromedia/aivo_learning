import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { count, eq } from "drizzle-orm";
import { tenants, users, learners } from "@aivo/db";
import { verifyJWT, type JWTPayload } from "@aivo/security";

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

/**
 * Platform overview composite (M4/Phase-2): the admin console's KPIs / users / districts, read from
 * the shared tenants/users/learners tables, gated on an admin role. Shapes match the frontend
 * Kpi / AdminUser / DistrictRow contracts (pass-through adapters on the web side).
 */
export function registerPlatformOverviewDemoRoutes(app: FastifyInstance, db: ReturnType<typeof import("@aivo/db").createDb>) {
  app.get("/api/admin/overview/kpis", async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    const [t] = await db.select({ n: count() }).from(tenants);
    const [u] = await db.select({ n: count() }).from(users);
    const [l] = await db.select({ n: count() }).from(learners);
    return [
      { label: "Tenants", value: String(t?.n ?? 0) },
      { label: "Users", value: String(u?.n ?? 0) },
      { label: "Learners", value: String(l?.n ?? 0) },
      { label: "Active today", value: String(l?.n ?? 0) },
    ];
  });

  app.get("/api/admin/overview/users", async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    const rows = await db.select().from(users).limit(50);
    return rows.map((u) => ({
      id: u.id,
      name: u.name ?? u.email ?? "User",
      email: u.email ?? "",
      role: (u.role ?? "").toLowerCase(),
      tenant: u.tenantId ?? "",
      lastActive: u.lastLoginAt instanceof Date ? u.lastLoginAt.toISOString() : new Date().toISOString(),
      status: u.deactivatedAt ? "suspended" : u.emailVerified ? "active" : "invited",
    }));
  });

  app.get("/api/admin/overview/districts", async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    const rows = await db.select().from(tenants).limit(50);
    const out = [];
    for (const t of rows) {
      const [l] = await db.select({ n: count() }).from(learners).where(eq(learners.tenantId, t.id));
      out.push({
        id: t.id,
        name: t.name,
        schools: 1,
        learners: l?.n ?? 0,
        plan: "family",
        status: "live",
      });
    }
    return out;
  });
}
