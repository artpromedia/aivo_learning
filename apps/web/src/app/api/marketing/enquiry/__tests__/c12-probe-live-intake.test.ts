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
 * Skipped without DATABASE_URL (the shared, migrated @aivo/db Postgres — NOT
 * this app's PGlite). The service modules are imported by path, as the other
 * cross-seam suites under src/server/__tests__ do for the mobile client.
 */
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import type { RateLimitResult } from "@/server/core/ratelimit";

vi.mock("@/server/core/ratelimit", () => ({
  checkRateLimitPolicy: async (): Promise<RateLimitResult> => ({ ok: true, remaining: 4, resetAt: Date.now() + 60_000, retryAfterSeconds: 0 }),
}));

const DB_URL = process.env.DATABASE_URL;

// Computed specifiers on purpose: apps/web's tsconfig includes its tests, and
// a literal path here would pull the whole comms-svc / admin-svc source trees
// into this app's typecheck. vite-node resolves the computed absolute path at
// runtime exactly as it would the literal form.
const REPO_ROOT = new URL("../../../../../../../../", import.meta.url).pathname;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = (rel: string): Promise<any> => import(/* @vite-ignore */ `${REPO_ROOT}${rel}`);

type Envelope = {
  status: string;
  data?: { success: boolean; reference: string | null; duplicate: boolean };
  error?: { code: string; details?: Record<string, unknown> };
};

describe.skipIf(!DB_URL)("C12 probe: BFF → live comms-svc → real DB → sales list", () => {
  /* eslint-disable @typescript-eslint/no-explicit-any */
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
    expect(again.body.data).toEqual({ success: true, reference: refD, duplicate: true });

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
