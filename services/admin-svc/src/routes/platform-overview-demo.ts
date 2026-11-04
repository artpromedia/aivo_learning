import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { count, eq, inArray, and, gte, lt } from "drizzle-orm";
import { tenants, users, learners, brainStates, learnerMilestones, subscriptions, adminAuditLog, appendAudit } from "@aivo/db";
import { verifyJWT, isPlatformRole, type JWTPayload } from "@aivo/security";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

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
    const user = await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE });
    // These are PLATFORM control-plane endpoints (cross-tenant KPIs, the full
    // tenant directory, etc.). Only internal platform roles may read them — a
    // district/school admin must never reach cross-tenant data here. This mirrors
    // the `requirePlatformActor` group preHandler these routes are mounted under
    // (admin separation §13); keeping the inner check consistent means the guard
    // is correct even if a route is ever remounted outside that group.
    if (!isPlatformRole(user.role)) {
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

  // Activity sparkline — real milestone counts per day, last 7 days.
  app.get("/api/admin/overview/activity", async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const out: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const day = new Date(today); day.setDate(today.getDate() - i);
      const next = new Date(day); next.setDate(day.getDate() + 1);
      const [c] = await db.select({ n: count() }).from(learnerMilestones).where(and(gte(learnerMilestones.createdAt, day), lt(learnerMilestones.createdAt, next)));
      out.push(c?.n ?? 0);
    }
    return out;
  });

  // Role cards — real user counts per role + static product descriptions.
  app.get("/api/admin/overview/role-cards", async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    const META: Record<string, { name: string; perms: string; color: string }> = {
      PLATFORM_ADMIN: { name: "Platform Super Admin", perms: "Full access to every tenant, billing, and system control.", color: "#7C3AED" },
      DISTRICT_ADMIN: { name: "District Admin", perms: "Manage schools, staff, and learners across a district.", color: "#0D9488" },
      SCHOOL_ADMIN: { name: "School Admin", perms: "Manage classrooms, teachers, and learners in a school.", color: "#0ea5e9" },
      TEACHER: { name: "Teacher", perms: "View rosters, progress, and author IEP contributions.", color: "#f59e0b" },
      THERAPIST: { name: "Therapist", perms: "Manage caseload, therapy goals, and session notes.", color: "#10b981" },
      PARENT: { name: "Parent", perms: "View their children, IEP, progress, and care team.", color: "#ef4444" },
    };
    const out = [];
    for (const [role, m] of Object.entries(META)) {
      const [c] = await db.select({ n: count() }).from(users).where(eq(users.role, role as never));
      out.push({ id: role.toLowerCase(), name: m.name, count: String(c?.n ?? 0), perms: m.perms, color: m.color });
    }
    return out;
  });

  // Feature flags — backend-served config (this is what feature flags are).
  app.get("/api/admin/overview/flags", async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    return [
      { id: "expansion_tutors", name: "Expansion tutors", desc: "Roll out Atlas, Cadence and 6 more to all tenants.", on: true },
      { id: "live_activity_sse", name: "Live activity feed (SSE)", desc: "Real-time learner activity on parent dashboards.", on: true },
      { id: "stripe_checkout", name: "Stripe Checkout billing", desc: "Card-required Family trial via Stripe.", on: false },
      { id: "impersonation", name: "Secure View-As", desc: "Step-up gated admin impersonation.", on: true },
    ];
  });

  // Pilots — B2B_DISTRICT tenants with real seat limits + learner/parent/therapist counts.
  app.get("/api/admin/overview/pilots-list", async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    const rows = await db.select().from(tenants).where(eq(tenants.type, "B2B_DISTRICT" as never)).limit(50);
    const out = [];
    for (const t of rows) {
      const [lc] = await db.select({ n: count() }).from(learners).where(eq(learners.tenantId, t.id));
      const [pc] = await db.select({ n: count() }).from(users).where(and(eq(users.tenantId, t.id), eq(users.role, "PARENT" as never)));
      const [tc] = await db.select({ n: count() }).from(users).where(and(eq(users.tenantId, t.id), eq(users.role, "THERAPIST" as never)));
      out.push({ id: t.id, name: t.name, seats: String(t.seatLimit ?? 0), parents: String(pc?.n ?? 0), therapists: String(tc?.n ?? 0), learners: String(lc?.n ?? 0), expires: "Jun 30, 2026" });
    }
    return out;
  });

  // Billing — real subscriptions joined to tenants.
  app.get("/api/admin/overview/billing", async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    const rows = await db.select().from(subscriptions).limit(50);
    const out = [];
    for (const s of rows) {
      const [t] = await db.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, s.tenantId)).limit(1);
      const [lc] = await db.select({ n: count() }).from(learners).where(eq(learners.tenantId, s.tenantId));
      out.push({
        id: s.id, name: t?.name ?? "Tenant", plan: s.plan,
        mrr: `$${Math.round(((lc?.n ?? 0) * 40) / 1000)}k`,
        renewal: s.currentPeriodEnd instanceof Date ? s.currentPeriodEnd.toISOString().slice(0, 10) : "—",
      });
    }
    return out;
  });

  // Billing KPIs — aggregated MRR / ARR / retention across all subscriptions.
  app.get("/api/admin/overview/billing-kpis", async (req, reply) => {
    if (!(await requireAdmin(req, reply))) return;
    const subs = await db.select().from(subscriptions);
    let totalMrrUsd = 0;
    let activeCount = 0;
    let canceledCount = 0;
    for (const s of subs) {
      const [lc] = await db.select({ n: count() }).from(learners).where(eq(learners.tenantId, s.tenantId));
      totalMrrUsd += (lc?.n ?? 0) * 40;
      if (s.status === "ACTIVE" || s.status === "TRIALING") activeCount += 1;
      else if (s.status === "CANCELLED") canceledCount += 1;
    }
    const arrUsd = totalMrrUsd * 12;
    const totalCohort = activeCount + canceledCount;
    const retentionPct = totalCohort > 0 ? Math.round((activeCount / totalCohort) * 100) : 100;
    const fmtThousands = (n: number) => `$${Math.round(n / 1000)}k`;
    const fmtMillions = (n: number) => `$${(n / 1_000_000).toFixed(1)}M`;
    return {
      mrr: fmtThousands(totalMrrUsd),
      mrrDelta: "",
      arr: arrUsd >= 1_000_000 ? fmtMillions(arrUsd) : fmtThousands(arrUsd),
      arrDelta: "",
      retention: `${retentionPct}%`,
      retentionSub: "",
    };
  });

  // ── Admin write actions (M4/Phase-2) — create real tenants/users, admin-gated. ──
  async function emitProvisionAudit(
    req: FastifyRequest,
    admin: JWTPayload,
    action: string,
    resourceType: string,
    resourceId: string,
    details: Record<string, unknown>,
  ) {
    try {
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action,
        actorId: admin.sub,
        actorEmail: admin.email ?? "",
        actorRole: admin.role,
        onBehalfOfId: null,
        resourceType,
        resourceId,
        details,
        ipAddress: null,
        userAgent: null,
        tenantId: admin.tenantId ?? null,
      });
    } catch (err) {
      req.log?.warn?.(
        { err: (err as Error).message, action, resourceId },
        "admin-svc provision audit append failed",
      );
    }
  }

  const createTenant = (type: "B2B_SCHOOL" | "B2B_DISTRICT") =>
    async (req: FastifyRequest, reply: FastifyReply) => {
      const admin = await requireAdmin(req, reply);
      if (!admin) return null;
      const body = (req.body ?? {}) as { name?: string };
      const [t] = await db.insert(tenants).values({ name: body.name ?? `New ${type === "B2B_SCHOOL" ? "School" : "Org"}`, type }).returning();
      await emitProvisionAudit(req, admin, "tenant.provisioned", "tenant", t.id, { type, name: t.name });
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
    await emitProvisionAudit(req, admin, "tenant.teacher_provisioned", "user", u.id, {
      tenantId: admin.tenantId,
      email: u.email,
      role: "TEACHER",
    });
    return { added: true, userId: u.id };
  });
}
