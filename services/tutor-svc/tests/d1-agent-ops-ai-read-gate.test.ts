/**
 * Round 2 D1 — the tutor-ops console reads gate on the `ai.read`
 * capability instead of the literal PLATFORM_ADMIN role.
 *
 *  - every platform-family role is checked against its baseline in
 *    @aivo/security (decidePlatformCapability): holders of `ai.read` read
 *    every ops GET; the others get the typed 403;
 *  - customer roles, impersonation tokens and narrowed bags without
 *    `ai:read` are refused (a PLATFORM_ADMIN's narrowed bag included);
 *    a narrowed bag that names `ai:read` is admitted;
 *  - internal service callers keep working (named or not, as before);
 *  - writes keep the stricter gate: an `ai.read` holder other than
 *    PLATFORM_ADMIN is still refused on a write.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { PLATFORM_ADMIN_ROLES, decidePlatformCapability } from "@aivo/security";
import { _resetTutorControlsCacheForTest } from "../src/agent/tutor-controls.js";
import { _resetTutorLifecycleCacheForTest } from "../src/agent/tutor-lifecycle.js";
import { makeApp, makeFakeDb, makeState } from "./agent-ops-fake-db.js";

const SUB = "d1d10000-0000-4000-8000-000000000001";
const TRACE_ID = "00000000-0000-4000-8000-0000000000d1";
const READS = [
  "/api/tutor/agent/ops/readiness",
  "/api/tutor/agent/ops/nova/incidents",
  "/api/tutor/agent/ops/nova/traces",
  `/api/tutor/agent/ops/nova/traces/${TRACE_ID}`,
  "/api/tutor/agent/ops/nova/outcomes",
  "/api/tutor/agent/ops/nova/audit",
];

beforeEach(() => {
  delete process.env.AGENT_ENABLED_TUTORS;
  process.env.NODE_ENV = "test";
  delete process.env.ENV;
  delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  _resetTutorControlsCacheForTest();
  _resetTutorLifecycleCacheForTest();
});

async function readAll(auth: Record<string, unknown> | null) {
  const app = makeApp(makeFakeDb(makeState({})), auth);
  try {
    const out: Array<{ url: string; status: number; body: any }> = [];
    for (const url of READS) {
      const res = await app.inject({ method: "GET", url });
      let body: any = null;
      try {
        body = res.json();
      } catch {
        body = res.body;
      }
      out.push({ url, status: res.statusCode, body });
    }
    return out;
  } finally {
    await app.close();
  }
}

function assertAdmitted(results: Awaited<ReturnType<typeof readAll>>, who: string) {
  for (const r of results) {
    // Past the gate: whatever the fake store answers, never an auth refusal.
    assert.ok(r.status !== 401 && r.status !== 403, `${who} ${r.url} → ${r.status} ${JSON.stringify(r.body)}`);
  }
  assert.equal(results[0].status, 200, `${who} reads the readiness matrix`);
}

function assertRefused(results: Awaited<ReturnType<typeof readAll>>, who: string, reason: string) {
  for (const r of results) {
    assert.equal(r.status, 403, `${who} ${r.url}`);
    assert.equal(r.body.code, "platform_operator_required", `${who} ${r.url}`);
    assert.equal(r.body.required_capability, "ai.read");
    assert.equal(r.body.reason, reason, `${who} ${r.url}`);
  }
}

describe("tutor-ops reads: ai.read capability gate", () => {
  it("each platform role follows its ai.read baseline", async () => {
    const holders: string[] = [];
    for (const role of PLATFORM_ADMIN_ROLES) {
      const results = await readAll({ sub: SUB, role, tenantId: "" });
      if (decidePlatformCapability({ role }, "ai.read").allowed) {
        holders.push(role);
        assertAdmitted(results, role);
      } else {
        assertRefused(results, role, "missing_permission");
      }
    }
    // Pin the baseline this test ran against, so a baseline change is seen.
    assert.deepEqual(holders.sort(), ["DEVOPS", "ENGINEERING", "MARKETING", "PLATFORM_ADMIN", "SECURITY"]);
  });

  it("customer roles are refused", async () => {
    for (const role of ["DISTRICT_ADMIN", "SCHOOL_ADMIN", "TEACHER", "PARENT", "LEARNER"]) {
      assertRefused(await readAll({ sub: SUB, role, tenantId: "t-1" }), role, "not_platform_role");
    }
  });

  it("impersonation tokens are refused, even with a platform role", async () => {
    assertRefused(
      await readAll({ sub: SUB, role: "PLATFORM_ADMIN", tenantId: "", impersonatedBy: "d1d10000-0000-4000-8000-000000000002" }),
      "impersonated PLATFORM_ADMIN",
      "impersonated_token",
    );
    assertRefused(
      await readAll({ sub: SUB, role: "ENGINEERING", tenantId: "", imp: true }),
      "imp ENGINEERING",
      "impersonated_token",
    );
  });

  it("narrowed bags: refused without ai:read, admitted with it", async () => {
    assertRefused(
      await readAll({ sub: SUB, role: "PLATFORM_ADMIN", tenantId: "", permissions: ["audit:read"] }),
      "narrowed PLATFORM_ADMIN",
      "missing_permission",
    );
    assertRefused(
      await readAll({ sub: SUB, role: "ENGINEERING", tenantId: "", permissions: [] }),
      "revoked ENGINEERING",
      "missing_permission",
    );
    assertAdmitted(await readAll({ sub: SUB, role: "SUPPORT", tenantId: "", permissions: ["ai:read"] }), "SUPPORT+ai:read");
  });

  it("internal service callers keep working; anonymous is 401", async () => {
    assertAdmitted(
      await readAll({ sub: "service", role: "service", tenantId: "", serviceName: "admin-svc" }),
      "named service",
    );
    assertAdmitted(await readAll({ sub: "service", role: "service", tenantId: "" }), "service");
    for (const r of await readAll(null)) {
      assert.equal(r.status, 401, r.url);
      assert.equal(r.body.code, "authentication_required");
    }
  });
});

describe("tutor-ops writes keep the stricter gate", () => {
  it("an ai.read holder other than PLATFORM_ADMIN cannot pause a tutor", async () => {
    for (const role of ["ENGINEERING", "DEVOPS", "SECURITY", "MARKETING"]) {
      const app = makeApp(makeFakeDb(makeState({})), { sub: SUB, role, tenantId: "" });
      try {
        const res = await app.inject({
          method: "POST",
          url: "/api/tutor/agent/ops/nova/pause",
          payload: { reason: "d1 gate check: must be refused" },
        });
        assert.equal(res.statusCode, 403, role);
        assert.equal(res.json().code, "platform_operator_required");
        assert.equal(res.json().required_capability, undefined, "the write gate is unchanged");
      } finally {
        await app.close();
      }
    }
    const admin = makeApp(makeFakeDb(makeState({})), { sub: SUB, role: "PLATFORM_ADMIN", tenantId: "" });
    try {
      const res = await admin.inject({
        method: "POST",
        url: "/api/tutor/agent/ops/nova/pause",
        payload: { reason: "d1 gate check: admitted" },
      });
      assert.notEqual(res.statusCode, 403, res.body);
      assert.notEqual(res.statusCode, 401, res.body);
    } finally {
      await admin.close();
    }
  });
});
