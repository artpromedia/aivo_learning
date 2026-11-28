/**
 * Shared fixtures for the date-of-birth / grade-placement suites
 * (dob-grade-*.test.ts). Real Postgres on DATABASE_URL; each call seeds its
 * own tenant so suites never see each other's rows.
 */
import crypto from "node:crypto";
import { Writable } from "node:stream";

export const SKIP = !process.env.DATABASE_URL;

export interface TestApp {
  app: any;
  db: any;
  /**
   * Every log line the app wrote (JSON strings), for the privacy checks:
   * Fastify's own request lines and the route lines, which go through
   * identityRouteLog because the service runs Fastify with `logger: false`
   * (P1 review: the route lines used to be `req.log` / `app.log`).
   */
  logLines: string[];
  /** Puts the real identityRouteLog logger back. */
  restoreRouteLog?: () => void;
}

export async function buildApp(): Promise<TestApp> {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerUserRoutes } = await import("../../src/routes/users.js");
  const { identityRouteLog } = await import("../../src/lib/route-log.js");
  const { createLogger } = await import("@aivo/observability");
  const logLines: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      logLines.push(String(chunk));
      cb();
    },
  });
  const db = createDb(process.env.DATABASE_URL!);
  const realRouteLogger = identityRouteLog.logger;
  const prevLevel = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = "debug";
  identityRouteLog.logger = createLogger("identity-svc.routes", undefined, stream);
  if (prevLevel === undefined) delete process.env.LOG_LEVEL;
  else process.env.LOG_LEVEL = prevLevel;
  const restoreRouteLog = () => {
    identityRouteLog.logger = realRouteLogger;
  };
  const app = Fastify({ logger: { level: "trace", stream } });
  await app.register(cookie);
  (app as any).db = db;
  await registerUserRoutes(app);
  await app.ready();
  return { app, db, logLines, restoreRouteLog };
}

export async function closeApp(t: TestApp | null) {
  if (!t) return;
  t.restoreRouteLog?.();
  await t.app.close();
  await t.db.$client?.end?.({ timeout: 5 });
}

export function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

export async function tokenFor(claims: Record<string, unknown>): Promise<string> {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims as any);
}

export async function seedTenant(db: any, type = "B2C_FAMILY") {
  const { tenants } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `DOB Tenant ${stamp()}`, type, ...(type === "B2C_FAMILY" ? {} : { licensingTier: "B2B_SEAT_LICENSED" }) } as any)
    .returning();
  return tenant;
}

export async function seedUser(db: any, tenantId: string, role: string, extra: Record<string, unknown> = {}) {
  const { users } = await import("@aivo/db");
  const s = stamp();
  const [user] = await db
    .insert(users)
    .values({ email: `dob-${role.toLowerCase()}-${s}@example.test`, name: `${role} ${s}`, role, tenantId, ...extra } as any)
    .returning();
  const token = await tokenFor({ sub: user.id, role, tenantId, email: user.email, name: user.name });
  return { user, token };
}

/** A family tenant and its parent (token included). */
export async function seedParent(db: any) {
  const tenant = await seedTenant(db);
  const parent = await seedUser(db, tenant.id, "PARENT");
  return { tenant, parent: parent.user, token: parent.token };
}

/** A learner row inserted directly (legacy shapes, other roles' fixtures). */
export async function insertLearner(db: any, tenantId: string, parentId: string, values: Record<string, unknown> = {}) {
  const { learners, users } = await import("@aivo/db");
  const [child] = await db
    .insert(users)
    .values({ name: "Child", role: "LEARNER", tenantId } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: child.id, parentId, name: "Dob Child", ...values } as any)
    .returning();
  return { learner, learnerUser: child };
}

export async function createLearner(app: any, token: string, payload: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/api/users/learners",
    headers: { authorization: `Bearer ${token}`, "idempotency-key": `dob-${crypto.randomUUID()}` },
    payload: { name: `Avery Test ${crypto.randomUUID().slice(0, 8)}`, ...payload },
  });
}

/** `YYYY-MM-DD` for a child who turns `years` old `daysAgo` days before today (UTC). */
export function dobForAge(years: number, daysAgo = 40): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear() - years, now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}
