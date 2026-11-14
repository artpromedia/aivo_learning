// @vitest-environment node
/**
 * C12 verification probe — the seam the unit suites mock on both sides, run
 * for real: the SHIPPING BFF route handler (this directory's route.ts) posts
 * over HTTP to the SHIPPING comms-svc public intake listening on a local port,
 * which commits to the real database, and the SHIPPING admin-svc sales routes
 * then list the lead by the visitor's reference.
 *
 *   discovery + partner through the BFF → 200 with a reference (received, not
 *   booked) → the sales queue shows each reference exactly once with its type;
 *   the same key replayed through the BFF → duplicate:true, same reference;
 *   an edited payload under that key through the BFF → 409 ENQUIRY_CONFLICT
 *   carrying the ORIGINAL reference and the correction path; the queue still
 *   holds exactly one lead per reference.
 *
 * P11 — the second block is ONE real-service run of the whole chain: the
 * shipping BFF route handler → comms-svc and admin-svc as SEPARATE PROCESSES
 * booted from their deployable entrypoints (src/index.ts start()) → the
 * canonical lead and its durable handoff row → admin-svc's own scheduler
 * (`admin.outbox-drain`) delivering the signed CRM webhook to a receiver
 * this test runs → the platform-admin lead queue reading `delivered`. The
 * route handler runs in this process (not behind a Next server); nothing on
 * the path is mocked — the per-IP limiter is the real non-production window.
 *
 * Skipped without DATABASE_URL (the shared, migrated @aivo/db Postgres — NOT
 * this app's PGlite); with AIVO_REQUIRE_REAL_SERVICE_JOURNEYS=1 (ci.yml job
 * `real-service-journeys`) a missing DATABASE_URL FAILS instead. The second
 * block boots admin-svc with its schedulers against DATABASE_URL, so point it
 * at a disposable database. The service modules are imported by path, as
 * the other cross-seam suites under src/server/__tests__ do for the mobile
 * client.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import http from "node:http";
import net from "node:net";
import { spawn, type ChildProcess } from "node:child_process";
import * as jose from "jose";
import { ENQUIRY_NEXT_STEP } from "@/components/marketing/intake/enquiry-contract";

const DB_URL = process.env.DATABASE_URL;
if (!DB_URL && process.env.AIVO_REQUIRE_REAL_SERVICE_JOURNEYS === "1") {
  throw new Error(
    "AIVO_REQUIRE_REAL_SERVICE_JOURNEYS=1 but DATABASE_URL is not set — the enquiry → platform-admin lead journey must execute against a migrated platform database, not skip",
  );
}

// Computed specifiers on purpose: apps/web's tsconfig includes its tests, and
// a literal path here would pull the whole comms-svc / admin-svc source trees
// into this app's typecheck. vite-node resolves the computed absolute path at
// runtime exactly as it would the literal form.
const REPO_ROOT = new URL("../../../../../../../../", import.meta.url).pathname;
const load = (rel: string): Promise<any> => import(/* @vite-ignore */ `${REPO_ROOT}${rel}`);

type Envelope = {
  status: string;
  data?: { success: boolean; reference: string | null; duplicate: boolean; status?: string; appointment?: null; nextStep?: unknown };
  error?: { code: string; details?: Record<string, unknown> };
};

/** The full receipt the BFF answers (UX pack M-2): a received request, never an appointment. */
const receipt = (reference: string, duplicate: boolean) => ({
  success: true,
  reference,
  duplicate,
  status: "received",
  appointment: null,
  nextStep: ENQUIRY_NEXT_STEP.discovery,
});

describe.skipIf(!DB_URL)("C12 probe: BFF → live comms-svc → real DB → sales list", () => {
  let db: any;
  let dbMod: any;
  let comms: any;
  let sales: any;
  let salesAuth: Record<string, string>;
  let savedCommsUrl: string | undefined;
  const contactIds: string[] = [];

  beforeAll(async () => {
    dbMod = await load("packages/db/dist/index.js");
    db = dbMod.createDb(DB_URL);
    const fastify = await load("services/comms-svc/node_modules/fastify/fastify.js");
    const Fastify = fastify.default ?? fastify;
    const { registerNotificationRoutes } = await load("services/comms-svc/src/routes/notifications.ts");
    comms = Fastify({ logger: false });
    registerNotificationRoutes(comms, db);
    await comms.listen({ port: 0, host: "127.0.0.1" });
    const address = comms.server.address() as { port: number };
    savedCommsUrl = process.env.COMMS_SVC_URL;
    process.env.COMMS_SVC_URL = `http://127.0.0.1:${address.port}`;

    const { requirePlatformActor } = await load("services/admin-svc/src/lib/namespace-guards.ts");
    const { registerLeadRoutes } = await load("services/admin-svc/src/routes/leads.ts");
    sales = Fastify({ logger: false });
    await sales.register(async (platform: any) => {
      platform.addHook("preHandler", requirePlatformActor);
      registerLeadRoutes(platform, db);
    });
    await sales.ready();
    const security = await load("packages/security/dist/index.js");
    salesAuth = {
      authorization: `Bearer ${await security.signJWT({ sub: "c1200000-0000-4000-8000-00000000ac01", role: "SALES", email: "sales@aivo.dev" })}`,
    };
  });

  afterAll(async () => {
    if (savedCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
    else process.env.COMMS_SVC_URL = savedCommsUrl;
    if (db && contactIds.length > 0) {
      const { contactSubmissions, leadSubmissions, adaptiveEventOutbox, leadHandoffIdempotencyKey } = dbMod;
      const { inArray } = await load("packages/db/node_modules/drizzle-orm/index.js");
      const leads = await db.select({ id: leadSubmissions.id }).from(leadSubmissions).where(inArray(leadSubmissions.contactSubmissionId, contactIds));
      const leadIds = leads.map((l: { id: string }) => l.id);
      if (leadIds.length > 0) {
        await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
        await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
      }
      await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    }
    await comms?.close();
    await sales?.close();
    if (db) await dbMod.closeDb(db);
  });

  async function post(body: Record<string, unknown>) {
    const { POST } = await import("../route");
    const res = await POST(
      new Request("http://localhost/api/marketing/enquiry", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.77" },
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, body: (await res.json()) as Envelope };
  }

  it("each kind lands once in the sales queue; replay = duplicate; edited replay = 409 with the original reference", async () => {
    const run = crypto.randomUUID().slice(0, 8);
    const { contactSubmissions } = dbMod;
    const { eq } = await load("packages/db/node_modules/drizzle-orm/index.js");
    const keyD = crypto.randomUUID();
    const keyP = crypto.randomUUID();
    const discovery = {
      kind: "discovery",
      name: "Jordan Ellis",
      email: `web-${run}-d@district.example`,
      organization: "Lincoln Unified School District",
      role: "district",
      message: "Exploring a readiness pilot for next term.",
      idempotencyKey: keyD,
      hp: "",
    };
    const partner = {
      kind: "partner",
      name: "Priya Foundation",
      email: `web-${run}-p@foundation.example`,
      organization: "Bright Futures Foundation",
      role: "foundation",
      message: "Co-funding a district cohort.",
      idempotencyKey: keyP,
      hp: "",
    };

    const d = await post(discovery);
    expect(d.status).toBe(200);
    expect(d.body.status).toBe("success");
    expect(d.body.data?.duplicate).toBe(false);
    expect(d.body.data?.reference).toMatch(/^AIVO-[0-9A-F]{8}$/);
    const p = await post(partner);
    expect(p.status).toBe(200);
    expect(p.body.data?.reference).toMatch(/^AIVO-[0-9A-F]{8}$/);
    const refD = d.body.data!.reference!;
    const refP = p.body.data!.reference!;
    for (const key of [keyD, keyP]) {
      const [row] = await db.select({ id: contactSubmissions.id }).from(contactSubmissions).where(eq(contactSubmissions.idempotencyKey, key));
      expect(row).toBeTruthy();
      contactIds.push(row.id);
    }

    // Lost response / duplicate click through the BFF.
    const again = await post(discovery);
    expect(again.status).toBe(200);
    expect(again.body.data).toEqual(receipt(refD, true));

    // Edited after an ambiguous failure, same key, through the BFF.
    const edited = await post({ ...discovery, message: "Edited pilot scope" });
    expect(edited.status).toBe(409);
    expect(edited.body.error?.code).toBe("ENQUIRY_CONFLICT");
    expect(edited.body.error?.details).toEqual({ reference: refD, correction: "resubmit_with_new_key" });

    // The sales list — through the mounted, guarded admin-svc routes.
    const list = async (q: string) => {
      const r = await sales.inject({ method: "GET", url: `/api/admin-svc/leads${q}`, headers: salesAuth });
      expect(r.statusCode).toBe(200);
      return r.json() as { leads: Array<{ reference: string; type: string; message: string | null; handoffStatus: string }>; total: number };
    };
    const byD = await list(`?reference=${refD}`);
    expect(byD.total).toBe(1);
    expect(byD.leads[0]).toMatchObject({ reference: refD, type: "discovery", message: discovery.message, handoffStatus: "pending" });
    const byP = await list(`?reference=${refP}`);
    expect(byP.total).toBe(1);
    expect(byP.leads[0]).toMatchObject({ reference: refP, type: "partner", handoffStatus: "pending" });
    const both = await list(`?search=web-${run}-&pageSize=50`);
    expect(both.total).toBe(2);
    expect(both.leads.filter((l) => l.reference === refD)).toHaveLength(1);
    expect(both.leads.filter((l) => l.reference === refP)).toHaveLength(1);

    // An unrelated role cannot read the queue.
    const security = await load("packages/security/dist/index.js");
    const district = `Bearer ${await security.signJWT({ sub: "c1200000-0000-4000-8000-00000000ac02", role: "DISTRICT_ADMIN", email: "da@district.example", tenantId: "t_1" })}`;
    const denied = await sales.inject({ method: "GET", url: `/api/admin-svc/leads?reference=${refD}`, headers: { authorization: district } });
    expect(denied.statusCode).toBe(403);
  });
});

// ── P11: one real-service run, web route → comms-svc → lead → admin-svc handoff ──

interface ServiceProcess {
  label: string;
  baseUrl: string;
  output(): string;
  stop(): Promise<void>;
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const port = (srv.address() as net.AddressInfo).port;
      srv.close(() => resolve(port));
    });
  });
}

/**
 * Boot a service from its deployable entrypoint as its own process (the
 * service's own tsx, its own module graph and connection pool) and wait for
 * its liveness route. Keys and secrets travel in env only, never argv.
 */
async function startService(label: string, serviceDir: string, env: Record<string, string>): Promise<ServiceProcess> {
  const port = await freePort();
  const cwd = `${REPO_ROOT}${serviceDir}`;
  const childEnv: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "test", PORT: String(port), ...env };
  delete childEnv.NATS_URL; // not under test: each process keeps its pod-local bus
  let buffer = "";
  const child: ChildProcess = spawn(`${cwd}/node_modules/.bin/tsx`, [`${cwd}/src/index.ts`], {
    cwd,
    env: childEnv,
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  const keep = (d: Buffer) => {
    buffer = (buffer + d.toString("utf8")).slice(-8000);
  };
  child.stdout?.on("data", keep);
  child.stderr?.on("data", keep);
  let exited: number | null | undefined;
  child.on("exit", (code) => {
    exited = code;
  });
  const stop = async () => {
    if (exited !== undefined) return;
    const done = new Promise<void>((r) => child.once("exit", () => r()));
    try {
      if (child.pid) process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill("SIGTERM");
    }
    const timer = setTimeout(() => {
      try {
        if (child.pid) process.kill(-child.pid, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    }, 3000);
    await done;
    clearTimeout(timer);
  };
  const baseUrl = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 90_000;
  for (;;) {
    if (exited !== undefined) throw new Error(`${label} exited (${exited}) during boot:\n${buffer}`);
    try {
      const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(1000) });
      if (res.status === 200) break;
    } catch {
      /* not listening yet */
    }
    if (Date.now() > deadline) {
      await stop();
      throw new Error(`${label} did not answer /health within 90s:\n${buffer}`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return { label, baseUrl, output: () => buffer, stop };
}

interface CrmDelivery {
  headers: http.IncomingHttpHeaders;
  raw: string;
  body: { event?: string; lead?: { id?: string; email?: string; type?: string; source?: string } } | null;
}

describe.skipIf(!DB_URL)("P11 one real-service run: public enquiry → canonical platform-admin lead → admin-svc CRM handoff", () => {
  const CRM_SECRET = `p11-crm-${crypto.randomUUID()}`;
  const deliveries: CrmDelivery[] = [];
  const contactIds: string[] = [];
  let crm: http.Server | null = null;
  let crmUrl: string;
  let comms: ServiceProcess | null = null;
  let admin: ServiceProcess | null = null;
  let db: any;
  let dbMod: any;
  let savedCommsUrl: string | undefined;
  let privateKey: CryptoKey;
  let jwtEnv: Record<string, string>;

  const bearer = async (claims: Record<string, unknown>) =>
    `Bearer ${await new jose.SignJWT({ ...claims, token_use: "access" })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuedAt()
      .setIssuer("aivo:identity-svc")
      .setExpirationTime("30m")
      .sign(privateKey)}`;

  // admin-svc installs the per-request access-token authority check
  // (docs/security/access-token-authority.md), so every bearer below names a
  // real account: a platform operator signed in with a live sessions row
  // (platform tokens without a session are refused), and a customer admin
  // whose users row carries the role and tenant the token claims.
  const seeded = { users: [] as string[], tenants: [] as string[] };
  async function seedAccount(role: string, email: string, tenantId: string | null) {
    const { users, sessions } = dbMod;
    const id = crypto.randomUUID();
    await db.insert(users).values({ id, tenantId, name: `P11 ${role}`, role, email, emailVerified: true });
    seeded.users.push(id);
    const sid = crypto.randomUUID();
    await db.insert(sessions).values({
      id: sid,
      userId: id,
      refreshToken: crypto.createHash("sha256").update(crypto.randomUUID()).digest("hex"),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      provider: "e2e-fixture",
      authenticatedAt: new Date(),
    });
    return { id, sid };
  }

  beforeAll(async () => {
    dbMod = await load("packages/db/dist/index.js");
    db = dbMod.createDb(DB_URL);
    const keys = await jose.generateKeyPair("RS256", { extractable: true });
    privateKey = keys.privateKey;
    jwtEnv = { JWT_PRIVATE_KEY: await jose.exportPKCS8(keys.privateKey), JWT_PUBLIC_KEY: await jose.exportSPKI(keys.publicKey) };

    // The CRM the handoff delivers to: records every signed POST, answers 200.
    const server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        let body: CrmDelivery["body"] = null;
        try {
          body = JSON.parse(raw);
        } catch {
          /* recorded as unparsable */
        }
        deliveries.push({ headers: req.headers, raw, body });
        res.writeHead(200, { "content-type": "application/json" });
        res.end('{"ok":true}');
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    crm = server;
    crmUrl = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}/crm/leads`;

    comms = await startService("comms-svc", "services/comms-svc", {
      DATABASE_URL: DB_URL!,
      ...jwtEnv,
      // Transactional mail is not under test and must never leave the runner.
      EMAIL_OUTBOX_WORKER_DISABLED: "1",
    });
    savedCommsUrl = process.env.COMMS_SVC_URL;
    process.env.COMMS_SVC_URL = comms.baseUrl;
  }, 150_000);

  afterAll(async () => {
    if (savedCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
    else process.env.COMMS_SVC_URL = savedCommsUrl;
    await admin?.stop();
    await comms?.stop();
    const server = crm;
    if (server) await new Promise<void>((r) => server.close(() => r()));
    if (db && contactIds.length > 0) {
      const { contactSubmissions, leadSubmissions, adaptiveEventOutbox, leadHandoffIdempotencyKey } = dbMod;
      const { inArray } = await load("packages/db/node_modules/drizzle-orm/index.js");
      const leads = await db.select({ id: leadSubmissions.id }).from(leadSubmissions).where(inArray(leadSubmissions.contactSubmissionId, contactIds));
      const leadIds = leads.map((l: { id: string }) => l.id);
      if (leadIds.length > 0) {
        await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
        await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
      }
      await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    }
    if (db && seeded.users.length > 0) {
      const { users, sessions, tenants } = dbMod;
      const { inArray } = await load("packages/db/node_modules/drizzle-orm/index.js");
      await db.delete(sessions).where(inArray(sessions.userId, seeded.users));
      await db.delete(users).where(inArray(users.id, seeded.users));
      if (seeded.tenants.length > 0) await db.delete(tenants).where(inArray(tenants.id, seeded.tenants));
    }
    if (db) await dbMod.closeDb(db);
  }, 60_000);

  async function post(body: Record<string, unknown>) {
    const { POST } = await import("../route");
    const res = await POST(
      new Request("http://localhost/api/marketing/enquiry", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.78" },
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, body: (await res.json()) as Envelope };
  }

  it("a public enquiry becomes exactly one canonical platform-admin lead whose admin-svc handoff reaches the CRM exactly once", async () => {
    const { contactSubmissions, leadSubmissions, adaptiveEventOutbox, leadHandoffIdempotencyKey } = dbMod;
    const { eq } = await load("packages/db/node_modules/drizzle-orm/index.js");
    const run = crypto.randomUUID().slice(0, 8);
    const enquiry = {
      kind: "discovery",
      name: "Morgan Reyes",
      email: `p11-${run}@district.example`,
      organization: "P11 Certification Unified School District",
      role: "district",
      message: "One-run certification enquiry: readiness pilot next term.",
      idempotencyKey: crypto.randomUUID(),
      hp: "",
    };

    // 1. The public route: received (a reference), never "booked".
    const first = await post(enquiry);
    expect(first.status).toBe(200);
    expect(first.body.data?.duplicate).toBe(false);
    const reference = first.body.data!.reference!;
    expect(reference).toMatch(/^AIVO-[0-9A-F]{8}$/);

    // 2. comms-svc committed the receipt, ONE canonical lead and its durable
    //    handoff row in one transaction — before admin-svc is even running.
    const [contact] = await db.select({ id: contactSubmissions.id }).from(contactSubmissions).where(eq(contactSubmissions.idempotencyKey, enquiry.idempotencyKey));
    expect(contact).toBeTruthy();
    contactIds.push(contact.id);
    const leadRows = await db.select().from(leadSubmissions).where(eq(leadSubmissions.contactSubmissionId, contact.id));
    expect(leadRows).toHaveLength(1);
    const leadId = String(leadRows[0].id);
    const outboxOf = async () =>
      (await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, leadHandoffIdempotencyKey(leadId))))[0];
    expect(await outboxOf()).toMatchObject({ eventType: "lead.handoff.requested", sourceService: "admin-svc", status: "pending" });

    // A lost response / double click: the same key answers the same reference, no second lead.
    const replay = await post(enquiry);
    expect(replay.status).toBe(200);
    expect(replay.body.data).toEqual(receipt(reference, true));
    expect(await db.select({ id: leadSubmissions.id }).from(leadSubmissions).where(eq(leadSubmissions.contactSubmissionId, contact.id))).toHaveLength(1);

    // 3. admin-svc boots; its own scheduler (admin.outbox-drain, first tick
    //    shortly after boot) drains the handoff to the CRM.
    admin = await startService("admin-svc", "services/admin-svc", {
      DATABASE_URL: DB_URL!,
      ...jwtEnv,
      CRM_WEBHOOK_URL: crmUrl,
      CRM_WEBHOOK_SECRET: CRM_SECRET,
      COMMS_SVC_URL: comms!.baseUrl,
    });
    const adminUrl = admin.baseUrl;
    const operator = await seedAccount("PLATFORM_ADMIN", `ops-${run}@aivo.test`, null);
    const platformAdmin = await bearer({ sub: operator.id, sid: operator.sid, role: "PLATFORM_ADMIN", email: `ops-${run}@aivo.test` });
    const queue = async () => {
      const res = await fetch(`${adminUrl}/api/admin-svc/leads?reference=${reference}`, { headers: { authorization: platformAdmin } });
      expect(res.status).toBe(200);
      return (await res.json()) as { total: number; leads: Array<{ id: string; reference: string; type: string; email: string; message: string | null; handoffStatus: string }> };
    };
    // Two separate writes settle a delivery, in this order: deliverLeadHandoff
    // marks the LEAD `delivered` (what the queue reads) before it returns, and
    // only then does drainAdaptiveOutboxOnce mark the OUTBOX row `delivered`.
    // Wait (one bounded deadline) until both have landed, so the assertions
    // below read settled state instead of racing the drain's second write.
    let view = await queue();
    let outbox = await outboxOf();
    const deadline = Date.now() + 60_000;
    while ((view.leads[0]?.handoffStatus !== "delivered" || outbox?.status !== "delivered") && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 500));
      view = await queue();
      outbox = await outboxOf();
    }
    expect(view.total, "exactly one canonical lead per reference in the platform-admin queue").toBe(1);
    expect(view.leads[0]).toMatchObject({ id: leadId, reference, type: "discovery", email: enquiry.email, message: enquiry.message, handoffStatus: "delivered" });

    // 4. The CRM received exactly one delivery of this lead, signed over its exact body.
    const mine = deliveries.filter((d) => d.body?.lead?.id === leadId);
    expect(mine, `admin-svc log tail:\n${admin.output().slice(-2000)}`).toHaveLength(1);
    const signed = crypto.createHmac("sha256", CRM_SECRET).update(mine[0].raw).digest("hex");
    expect(mine[0].headers["x-aivo-signature"]).toBe(signed);
    expect(mine[0].headers["x-aivo-delivery-key"]).toBe(leadId);
    expect(mine[0].body).toMatchObject({ event: "lead.created", lead: { id: leadId, email: enquiry.email, type: "discovery", source: "discovery_page" } });
    expect(await outboxOf()).toMatchObject({ status: "delivered" });

    // 5. A replay after delivery is still the same reference and lands nothing new.
    const late = await post(enquiry);
    expect(late.body.data).toEqual(receipt(reference, true));
    expect((await queue()).total).toBe(1);
    expect(deliveries.filter((d) => d.body?.lead?.id === leadId)).toHaveLength(1);

    // 6. The queue is platform-only: a customer admin is refused.
    const [district] = await db.insert(dbMod.tenants).values({ name: `P11 District ${run}`, type: "B2B_DISTRICT" }).returning({ id: dbMod.tenants.id });
    seeded.tenants.push(district.id);
    const districtAdmin = await seedAccount("DISTRICT_ADMIN", `da-${run}@district.example`, district.id);
    const customer = await bearer({ sub: districtAdmin.id, sid: districtAdmin.sid, role: "DISTRICT_ADMIN", email: `da-${run}@district.example`, tenantId: district.id });
    const denied = await fetch(`${adminUrl}/api/admin-svc/leads?reference=${reference}`, { headers: { authorization: customer } });
    expect(denied.status).toBe(403);
    expect(await denied.text()).not.toContain(enquiry.email);
  }, 240_000);
});
