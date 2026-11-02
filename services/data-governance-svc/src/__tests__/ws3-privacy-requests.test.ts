/**
 * C6 (WS3) — privacy requests (DSAR queue + detail):
 *
 *   - GET /dsar: cursor pages are disjoint and exhaustive, `total` is the
 *     snapshot match count (a request filed mid-paging moves neither),
 *     `q` searches ids/emails, `type` filters, `summary` covers the whole
 *     scope; a district admin's queue and summary never include another
 *     tenant; typed 422s; store failure is 503, never an empty queue;
 *     a platform admin's read is audited and an audit failure refuses it.
 *   - GET /dsar/:id: unknown and malformed ids are a typed 404
 *     privacy_request_not_found; a store failure is a typed 503; another
 *     tenant's request is a typed 403 for a district admin.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { registerEnterpriseAuthHook } from "@aivo/enterprise-core";
import { registerDsarRoutes, type DsarReadAudit } from "../routes/dsar/index.js";
import * as store from "../services/dsar-store.js";

function capture(name: string, status: number, body: unknown) {
  const dir = process.env.WS3_FIXTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}.json`, JSON.stringify({ status, body }, null, 2));
}

const TENANT_A = "aaaaaaaa-1111-4111-8111-111111111111";
const TENANT_B = "bbbbbbbb-2222-4222-8222-222222222222";
const platform = { "x-actor-id": "op-1", "x-actor-role": "platform_admin", "x-tenant-id": TENANT_A };
const districtA = { "x-actor-id": "da-1", "x-actor-role": "district_admin", "x-tenant-id": TENANT_A };

/** A drizzle stand-in whose every query fails, as an unreachable DB would. */
const brokenDb = {
  select() {
    throw new Error("connection refused");
  },
};

let app: FastifyInstance;
let audits: DsarReadAudit[];
let auditFails = false;

async function build() {
  const a = Fastify();
  registerEnterpriseAuthHook(a, { sourceService: "data-governance-svc" });
  registerDsarRoutes(a, {
    auditRead: async (row) => {
      if (auditFails) throw new Error("audit down");
      audits.push(row);
    },
  });
  await a.ready();
  return a;
}

async function seed() {
  const created: store.DsarRequest[] = [];
  const types = ["access", "erasure", "portability"] as const;
  for (let i = 0; i < 7; i++) {
    created.push(
      await store.createDsar({
        tenantId: i < 5 ? TENANT_A : TENANT_B,
        type: types[i % 3],
        subjectId: `subject-${i}`,
        subjectEmail: `person${i}@example.test`,
        requesterId: "requester-1",
        requesterRole: "parent",
      }),
    );
    // Distinct, strictly increasing createdAt values.
    await new Promise((r) => setTimeout(r, 3));
  }
  return created;
}

beforeEach(async () => {
  store.clearDsarStoreForTest();
  audits = [];
  auditFails = false;
  app = await build();
});
afterEach(async () => {
  store.clearDsarStoreForTest();
  await app.close();
});

describe("GET /dsar (C6 search + cursor + summary)", () => {
  it("pages are disjoint, exhaustive and snapshot-pinned; summary covers the scope", async () => {
    const created = await seed();
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    let total: number | null = null;
    do {
      const res = await app.inject({
        url: `/dsar?limit=3${cursor ? `&cursor=${cursor}` : ""}`,
        headers: platform,
      });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      if (pages === 0) capture("dsar-queue.200", res.statusCode, body);
      total ??= body.total;
      expect(body.total).toBe(total);
      // summary is the live scope (KPI strip), not the paging snapshot.
      expect(body.summary.total).toBe(pages === 0 ? 7 : 8);
      expect(body.readAt).toBeTruthy();
      seen.push(...body.requests.map((r: any) => r.id));
      if (pages === 0) {
        await store.createDsar({ tenantId: TENANT_A, type: "access", subjectId: "late" });
      }
      cursor = body.nextCursor;
      pages += 1;
    } while (cursor && pages < 10);
    expect(total).toBe(7);
    expect(pages).toBe(3);
    expect(seen).toHaveLength(7);
    expect(new Set(seen).size).toBe(7);
    // Newest first.
    expect(seen).toEqual([...created].reverse().map((r) => r.id));
    // Platform reads span tenants: one audit row per page.
    expect(audits.filter((a) => a.eventType === "privacy.request.queue_read")).toHaveLength(3);
  });

  it("q searches identifiers and email; type filters; summary counts by status/type", async () => {
    await seed();
    const byEmail = await app.inject({ url: "/dsar?q=PERSON3@", headers: platform });
    expect(byEmail.json().total).toBe(1);
    expect(byEmail.json().requests[0].subjectId).toBe("subject-3");
    const byType = await app.inject({ url: "/dsar?type=erasure", headers: platform });
    expect(byType.json().total).toBe(2);
    expect(byType.json().requests.every((r: any) => r.type === "erasure")).toBe(true);
    const summary = byType.json().summary;
    expect(summary.byType).toMatchObject({ access: 3, erasure: 2, portability: 2 });
    expect(summary.byStatus.intake).toBe(7);
    expect(summary.open).toBe(7);
    expect(typeof summary.sourceAsOf).toBe("string");
  });

  it("a district admin's queue and summary are tenant-scoped and not audited as cross-tenant", async () => {
    await seed();
    const res = await app.inject({ url: "/dsar", headers: districtA });
    expect(res.statusCode).toBe(200);
    expect(res.json().total).toBe(5);
    expect(res.json().summary.total).toBe(5);
    expect(res.json().requests.every((r: any) => r.tenantId === TENANT_A)).toBe(true);
    expect(audits).toHaveLength(0);
  });

  it("typed 422s and fail-closed 503s", async () => {
    for (const [q, code] of [
      ["?limit=0", "invalid_limit"],
      ["?limit=201", "invalid_limit"],
      ["?status=bogus", "invalid_status"],
      ["?type=bogus", "invalid_type"],
      ["?cursor=nope", "invalid_cursor"],
    ] as const) {
      const r = await app.inject({ url: `/dsar${q}`, headers: platform });
      expect(r.statusCode, q).toBe(422);
      expect(r.json().code, q).toBe(code);
      if (code === "invalid_cursor") capture("dsar-queue.422", r.statusCode, r.json());
    }
    const teacher = await app.inject({
      url: "/dsar",
      headers: { ...platform, "x-actor-role": "teacher" },
    });
    expect(teacher.statusCode).toBe(403);
    expect(teacher.json().code).toBe("dsar_processor_required");

    store.initDsarStoreFromDb(brokenDb);
    const down = await app.inject({ url: "/dsar", headers: platform });
    expect(down.statusCode).toBe(503);
    expect(down.json().code).toBe("temporarily_unavailable");
    expect(down.json().requests).toBeUndefined();
    store.clearDsarStoreForTest();

    await seed();
    auditFails = true;
    const noAudit = await app.inject({ url: "/dsar", headers: platform });
    expect(noAudit.statusCode).toBe(503);
    expect(noAudit.json().reason).toBe("audit_unavailable");
    expect(noAudit.json().requests).toBeUndefined();
  });
});

describe("GET /dsar/:id (C6 typed not-found vs unavailable)", () => {
  it("found / typed 404 / typed 403 / typed 503", async () => {
    const [first, , , , , other] = await seed();
    const ok = await app.inject({ url: `/dsar/${first.id}`, headers: platform });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().request.id).toBe(first.id);
    expect(ok.json().readAt).toBeTruthy();
    capture("dsar-detail.200", ok.statusCode, ok.json());
    expect(audits.some((a) => a.eventType === "privacy.request.detail_read" && a.resourceId === first.id)).toBe(true);

    const unknown = await app.inject({ url: "/dsar/00000000-0000-4000-8000-000000000000", headers: platform });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json().code).toBe("privacy_request_not_found");
    capture("dsar-detail.404", unknown.statusCode, unknown.json());
    const malformed = await app.inject({ url: "/dsar/not-a-uuid", headers: platform });
    expect(malformed.statusCode).toBe(404);
    expect(malformed.json().code).toBe("privacy_request_not_found");

    const foreign = await app.inject({ url: `/dsar/${other.id}`, headers: districtA });
    expect(foreign.statusCode).toBe(403);
    expect(foreign.json().code).toBe("privacy_request_out_of_scope");

    store.initDsarStoreFromDb(brokenDb);
    const down = await app.inject({ url: `/dsar/${first.id}`, headers: platform });
    expect(down.statusCode).toBe(503);
    expect(down.json().code).toBe("temporarily_unavailable");
    capture("dsar-detail.503", down.statusCode, down.json());
  });
});
