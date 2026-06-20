import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { count, eq, inArray } from "drizzle-orm";
import { tenants, users, learners, brainStates } from "@aivo/db";
import { verifyJWT, type JWTPayload } from "@aivo/security";

const ADMIN_ROLES = new Set(["PLATFORM_ADMIN", "DISTRICT_ADMIN", "SCHOOL_ADMIN"]);
const COLORS = ["#7C3AED", "#0D9488", "#0ea5e9", "#f59e0b", "#ef4444", "#10b981"];
const initialsOf = (s: string) => (s.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("") || "?").toUpperCase();
const colorOf = (id: string) => COLORS[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % COLORS.length];
function masteryAvg(levels: unknown): number {
  let total = 0, n = 0;
  for (const v of Object.values((levels ?? {}) as Record<string, unknown>)) {
    if (typeof v === "number") { total += v; n += 1; }
    else if (v && typeof v === "object") for (const x of Object.values(v as Record<string, unknown>)) if (typeof x === "number") { total += x; n += 1; }
  }
  return n ? Math.round(total / n) : 0;
}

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

  // ── Admin sub-lists (M4/Phase-2) — real tenants/learners/team from shared tables. ──
  app.get("/api/admin/overview/tenants", async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    const rows = await db.select().from(tenants).limit(50);
    const out = [];
    for (const t of rows) {
      const [l] = await db.select({ n: count() }).from(learners).where(eq(learners.tenantId, t.id));
      const n = l?.n ?? 0;
      out.push({
        id: t.id, name: t.name,
        type: t.type === "B2B_SCHOOL" ? "School" : t.type === "B2B_DISTRICT" ? "District" : "Family",
        learners: n.toLocaleString(), mrr: `$${Math.round((n * 40) / 1000)}k`, status: "live",
      });
    }
    return out;
  });

  app.get("/api/admin/overview/learners", async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    const rows = await db.select().from(learners).limit(50);
    const out = [];
    for (const lr of rows) {
      const [b] = await db.select({ masteryLevels: brainStates.masteryLevels }).from(brainStates).where(eq(brainStates.learnerId, lr.id)).limit(1);
      const name = (lr.name ?? "Learner").replace(/\s*\([^)]*\)\s*$/, "").trim();
      out.push({
        id: lr.id, name, initials: initialsOf(name), avatarColor: colorOf(lr.id),
        tenant: lr.tenantId ?? "", level: Number(lr.gradeLevel) || 1, mastery: `${masteryAvg(b?.masteryLevels)}%`,
      });
    }
    return out;
  });

  app.get("/api/admin/overview/team", async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    const rows = await db
      .select()
      .from(users)
      .where(inArray(users.role, ["PLATFORM_ADMIN", "DISTRICT_ADMIN", "SCHOOL_ADMIN", "SALES", "SUPPORT"] as never))
      .limit(50);
    return rows.map((u) => ({
      id: u.id, name: u.name, email: u.email ?? "", initials: initialsOf(u.name), avatarColor: colorOf(u.id),
      role: (u.role ?? "").toLowerCase(), status: u.deactivatedAt ? "suspended" : "active",
    }));
  });

  // ── Admin write actions (M4/Phase-2) — create real tenants/users, admin-gated. ──
  const createTenant = (type: "B2B_SCHOOL" | "B2B_DISTRICT") =>
    async (req: FastifyRequest, reply: FastifyReply) => {
      if (!(await requireAdmin(req, reply))) return;
      const body = (req.body ?? {}) as { name?: string };
      const [t] = await db.insert(tenants).values({ name: body.name ?? `New ${type === "B2B_SCHOOL" ? "School" : "Org"}`, type }).returning();
      return t;
    };

  app.post("/api/admin/overview/pilots", async (req, reply) => {
    const t = await (createTenant("B2B_DISTRICT"))(req, reply);
    if (!t) return;
    return { provisioned: true, tenantId: t.id };
  });
  app.post("/api/admin/overview/enterprises", async (req, reply) => {
    const t = await (createTenant("B2B_DISTRICT"))(req, reply);
    if (!t) return;
    return { onboarded: true, tenantId: t.id };
  });
  app.post("/api/admin/overview/schools", async (req, reply) => {
    const t = await (createTenant("B2B_SCHOOL"))(req, reply);
    if (!t) return;
    return { added: true, tenantId: t.id };
  });
  app.post("/api/admin/overview/teachers", async (req, reply) => {
    const admin = await requireAdmin(req, reply);
    if (!admin) return;
    const body = (req.body ?? {}) as { name?: string; email?: string };
    const [u] = await db
      .insert(users)
      .values({ tenantId: admin.tenantId, name: body.name ?? "New Teacher", email: body.email ?? null, role: "TEACHER" as never, emailVerified: false })
      .returning();
    return { added: true, userId: u.id };
  });
}
