/**
 * C6 (WS3) — GET /api/impersonation/history: snapshot-pinned cursor pages
 * plus a snapshot total.
 *
 *   - pages are disjoint and exhaustive, newest first, and `total` counts
 *     the snapshot the first page saw — a session started mid-paging moves
 *     neither the total nor the page set;
 *   - a platform reviewer's (cross-tenant) read is audited before the body
 *     is returned, and an audit failure refuses the read (503);
 *   - a store failure is 503 temporarily_unavailable, never an empty list;
 *   - a customer admin only ever sees their own sessions (adminId ignored);
 *   - malformed cursor/limit are typed 422s; anonymous is a typed 401.
 *
 * In-memory store + real JWTs; no database needed.
 */
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import Fastify from "fastify";
import { initKeys, signJWT, type JWTPayload } from "@aivo/security";
import {
  registerImpersonationRoutes,
  type ImpersonationDeps,
} from "../src/routes/impersonation.js";
import {
  createInMemoryImpersonationStore,
  type ImpersonationStore,
} from "../src/lib/impersonation-store.js";

before(async () => {
  await initKeys();
});

/** Optional fixture capture for docs/redesign/addendum/ws3-cross-service-reads.md. */
function capture(name: string, status: number, body: unknown) {
  const dir = process.env.WS3_FIXTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}.json`, JSON.stringify({ status, body }, null, 2));
}

const token = (role: string, sub: string) =>
  signJWT({ sub, tenantId: "t1", role } as unknown as JWTPayload, "15m");

function seededStore(n: number): ImpersonationStore {
  const store = createInMemoryImpersonationStore();
  const base = Date.parse("2026-11-01T10:00:00.000Z");
  for (let i = 0; i < n; i++) {
    store.create({
      actorId: i % 3 === 0 ? "district-admin-1" : "admin-1",
      subjectId: `learner-${i}`,
      tenantId: "t1",
      // Two sessions share each start instant so the id tiebreak is exercised.
      startedAt: new Date(base + Math.floor(i / 2) * 60_000).toISOString(),
      endsAt: new Date(base + Math.floor(i / 2) * 60_000 + 900_000).toISOString(),
      endedAt: i % 2 === 0 ? new Date(base + Math.floor(i / 2) * 60_000 + 300_000).toISOString() : null,
      reason: `ticket SUP-${1000 + i}`,
      allowWrites: false,
      consentBasis: "GUARDIAN_CONSENT",
      ip: null,
      ua: null,
      justificationTicketId: null,
    });
  }
  return store;
}

const clock = { now: Date.parse("2026-11-02T09:00:00.000Z") };

function deps(store: ImpersonationStore, audit?: ImpersonationDeps["audit"]) {
  const audited: any[] = [];
  const d: ImpersonationDeps = {
    store,
    resolveSubject: async () => null,
    resolveConsent: async () => ({
      hasSubjectConsent: false,
      hasGuardianConsent: false,
      justificationTicketId: null,
      platformOverride: false,
      breakGlassCode: null,
      hasOpenIncident: false,
    }),
    resolveTenantSettings: async () => ({ enabled: true }),
    audit: audit ?? ((e) => void audited.push(e)),
    now: () => clock.now,
  };
  return { d, audited };
}

describe("GET /api/impersonation/history (C6 cursor + snapshot total)", () => {
  it("pages are disjoint, exhaustive, newest-first, and the total is snapshot-pinned", async () => {
    const store = seededStore(11);
    const { d, audited } = deps(store);
    const app = Fastify();
    registerImpersonationRoutes(app, d);
    const reviewer = await token("PLATFORM_ADMIN", "admin-9");

    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    let firstTotal: number | null = null;
    do {
      const res = await app.inject({
        url: `/api/impersonation/history?limit=4${cursor ? `&cursor=${cursor}` : ""}`,
        headers: { authorization: `Bearer ${reviewer}` },
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json();
      if (pages === 0) capture("impersonation-history.200", res.statusCode, body);
      assert.deepEqual(body.items, body.sessions, "items mirrors sessions");
      firstTotal ??= body.total;
      assert.equal(body.total, firstTotal, "total is stable across pages");
      assert.ok(body.readAt && body.totalAsOf);
      for (const s of body.sessions) seen.push(s.id);
      cursor = body.nextCursor;
      pages += 1;
      if (pages === 1) {
        // A session started AFTER the snapshot must not leak into later pages.
        store.create({
          actorId: "admin-1",
          subjectId: "late",
          tenantId: "t1",
          startedAt: "2026-11-02T09:00:01.000Z",
          endsAt: "2026-11-02T09:30:00.000Z",
          endedAt: null,
          reason: "late",
          allowWrites: false,
          consentBasis: null,
          ip: null,
          ua: null,
          justificationTicketId: null,
        });
      }
    } while (cursor && pages < 10);

    assert.equal(pages, 3);
    assert.equal(firstTotal, 11);
    assert.equal(seen.length, 11, "exhaustive");
    assert.equal(new Set(seen).size, 11, "disjoint");
    const all = (store.all() as any[]).filter((s) => s.subjectId !== "late");
    assert.deepEqual(
      new Set(seen),
      new Set(all.map((s) => s.id)),
      "exactly the snapshot rows",
    );
    // Reviewer reads are cross-tenant: one audit row per page.
    assert.equal(audited.filter((e) => e.action === "auth.impersonation.history_read").length, 3);

    // A fresh first page (a later snapshot) sees the late session.
    clock.now = Date.parse("2026-11-02T09:05:00.000Z");
    const fresh = await app.inject({
      url: "/api/impersonation/history?limit=4",
      headers: { authorization: `Bearer ${reviewer}` },
    });
    assert.equal(fresh.json().total, 12);
    assert.equal(fresh.json().sessions[0].subjectId, "late");
    await app.close();
  });

  it("legacy callers (no limit) get the first 200 with the old `sessions` key", async () => {
    const { d } = deps(seededStore(5));
    const app = Fastify();
    registerImpersonationRoutes(app, d);
    const res = await app.inject({
      url: "/api/impersonation/history",
      headers: { authorization: `Bearer ${await token("PLATFORM_ADMIN", "admin-9")}` },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().sessions.length, 5);
    assert.equal(res.json().nextCursor, null);
    await app.close();
  });

  it("adminId narrows a reviewer's read; a customer admin only sees their own sessions", async () => {
    const { d, audited } = deps(seededStore(9));
    const app = Fastify();
    registerImpersonationRoutes(app, d);
    const narrowed = await app.inject({
      url: "/api/impersonation/history?adminId=district-admin-1",
      headers: { authorization: `Bearer ${await token("PLATFORM_ADMIN", "admin-9")}` },
    });
    assert.equal(narrowed.json().total, 3);
    assert.ok(narrowed.json().sessions.every((s: any) => s.actorId === "district-admin-1"));

    const own = await app.inject({
      // A customer admin cannot widen their read with adminId.
      url: "/api/impersonation/history?adminId=admin-1",
      headers: { authorization: `Bearer ${await token("DISTRICT_ADMIN", "district-admin-1")}` },
    });
    assert.equal(own.statusCode, 200);
    assert.equal(own.json().total, 3);
    assert.ok(own.json().sessions.every((s: any) => s.actorId === "district-admin-1"));
    // Own-history reads are not cross-tenant operator reads: not audited.
    assert.equal(audited.length, 1);
    await app.close();
  });

  it("typed 401 / 422s", async () => {
    const { d } = deps(seededStore(1));
    const app = Fastify();
    registerImpersonationRoutes(app, d);
    const auth = { authorization: `Bearer ${await token("PLATFORM_ADMIN", "admin-9")}` };
    const anon = await app.inject({ url: "/api/impersonation/history" });
    assert.equal(anon.statusCode, 401);
    assert.equal(anon.json().code, "authentication_required");
    for (const bad of ["0", "201", "abc", "1.5"]) {
      const r = await app.inject({ url: `/api/impersonation/history?limit=${bad}`, headers: auth });
      assert.equal(r.statusCode, 422, bad);
      assert.equal(r.json().code, "invalid_limit");
    }
    for (const bad of ["garbage", Buffer.from('{"t":"x","i":"y","s":"z"}').toString("base64url")]) {
      const r = await app.inject({ url: `/api/impersonation/history?cursor=${bad}`, headers: auth });
      assert.equal(r.statusCode, 422, bad);
      assert.equal(r.json().code, "invalid_cursor");
      if (bad === "garbage") capture("impersonation-history.422", r.statusCode, r.json());
    }
    await app.close();
  });

  it("fails closed: store outage and audit outage are 503, never an empty list", async () => {
    const broken = createInMemoryImpersonationStore();
    broken.historyPage = () => {
      throw new Error("db down");
    };
    const { d } = deps(broken);
    const app = Fastify();
    registerImpersonationRoutes(app, d);
    const auth = { authorization: `Bearer ${await token("PLATFORM_ADMIN", "admin-9")}` };
    const down = await app.inject({ url: "/api/impersonation/history", headers: auth });
    assert.equal(down.statusCode, 503);
    assert.equal(down.json().code, "temporarily_unavailable");
    capture("impersonation-history.503", down.statusCode, down.json());
    await app.close();

    const { d: d2 } = deps(seededStore(2), () => {
      throw new Error("audit down");
    });
    const app2 = Fastify();
    registerImpersonationRoutes(app2, d2);
    const noAudit = await app2.inject({ url: "/api/impersonation/history", headers: auth });
    assert.equal(noAudit.statusCode, 503);
    assert.equal(noAudit.json().reason, "audit_unavailable");
    assert.equal(noAudit.json().sessions, undefined, "no rows leave without an audit row");
    await app2.close();
  });
});
