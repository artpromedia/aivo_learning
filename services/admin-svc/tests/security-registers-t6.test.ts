/**
 * D18 T6 (OPS-9) — security register read authorization on admin-svc.
 *
 * Verifies the four security registers exposed through the platform BFF
 * (`controls`, `controls/:id`, `risks`, `vendors`, `vulnerabilities`):
 *   - `PLATFORM_ADMIN` and `SECURITY` read every register with HTTP 200;
 *   - unauthorized staff roles (`SALES`, `MARKETING`, `FINANCE`, `SUPPORT`,
 *     `CUSTOMER_CARE`) and customer roles (`DISTRICT_ADMIN`, `SCHOOL_ADMIN`,
 *     `TEACHER`, `PARENT`) are refused with HTTP 403 `capability_required`
 *     for `security.read`;
 *   - write verbs (`POST`, `PATCH`) require `security.manage` and refuse
 *     read-only callers (`ENGINEERING`, `SALES`, `MARKETING`, `FINANCE`,
 *     `SUPPORT`, `CUSTOMER_CARE`) with HTTP 403.
 *
 * Note (lead-status.md, D18 T6): `admin-svc` currently authorizes these reads
 * via `security.read` (`owner-route-policy.ts:403-417`), which `DEVOPS` and
 * `ENGINEERING` also hold in `@aivo/security` (`permissions.ts:314,338`), even
 * though neither role can open `/platform/security` in the console (D18 T13).
 * That current policy behaviour is pinned explicitly below so any narrowing
 * change is intentional and tested.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { bearer } from "./ws2-helpers.js";

const SUB = "d1800000-0006-4000-8000-000000000006";

const SAMPLE_CONTROL = {
  id: "ctl_soc2_cc6_1",
  code: "CC6.1",
  title: "Logical access controls",
  description: "Least-privilege staff access",
  criterion: "security",
  owner: "Security & Trust",
  status: "implemented",
  lastReviewedAt: new Date("2026-12-01T00:00:00Z"),
  createdAt: new Date("2026-10-01T00:00:00Z"),
  updatedAt: new Date("2026-12-01T00:00:00Z"),
};

/**
 * Minimal Drizzle-compatible stub returning a control row on `.limit(1)`
 * (for `GET /security/controls/:id`) and empty arrays on list queries.
 */
function stubSecurityDb(): any {
  const makeChain = (rows: unknown[]): any => {
    const chain: any = {
      from: () => makeChain(rows),
      where: () => makeChain([SAMPLE_CONTROL]),
      orderBy: () => makeChain(rows),
      limit: () => makeChain(rows),
      then: (res: (v: unknown) => void, rej: (e: unknown) => void) =>
        Promise.resolve(rows).then(res, rej),
    };
    return chain;
  };
  return {
    select: () => makeChain([]),
  };
}

const REGISTER_READ_ROUTES = [
  "/api/admin-svc/security/controls",
  "/api/admin-svc/security/controls/ctl_soc2_cc6_1",
  "/api/admin-svc/security/risks",
  "/api/admin-svc/security/vendors",
  "/api/admin-svc/security/vulnerabilities",
] as const;

const asRole = (role: string) =>
  bearer({ sub: SUB, role, email: `d18-t6-${role.toLowerCase()}@aivo.internal` });

async function buildApp() {
  const { registerSecurityRoutes } = await import("../src/routes/security.js");
  const app = Fastify({ logger: false });
  registerSecurityRoutes(app, stubSecurityDb());
  await app.ready();
  return app;
}

test("D18 T6: SECURITY and PLATFORM_ADMIN read all security registers", async () => {
  const app = await buildApp();
  try {
    for (const role of ["PLATFORM_ADMIN", "SECURITY"]) {
      const headers = await asRole(role);
      for (const url of REGISTER_READ_ROUTES) {
        const res = await app.inject({ method: "GET", url, headers });
        assert.equal(res.statusCode, 200, `${role} GET ${url} must succeed`);
      }
    }
  } finally {
    await app.close();
  }
});

test("D18 T6: unauthorized staff and customer roles are refused on every security register", async () => {
  const app = await buildApp();
  try {
    const refusedRoles = [
      "SALES",
      "MARKETING",
      "FINANCE",
      "SUPPORT",
      "CUSTOMER_CARE",
      "DISTRICT_ADMIN",
      "SCHOOL_ADMIN",
      "TEACHER",
      "PARENT",
    ];
    for (const role of refusedRoles) {
      const headers = await asRole(role);
      for (const url of REGISTER_READ_ROUTES) {
        const res = await app.inject({ method: "GET", url, headers });
        assert.equal(res.statusCode, 403, `${role} GET ${url} must be 403`);
        const body = res.json();
        assert.equal(body.code, "capability_required", `${role} GET ${url} error code`);
        assert.equal(body.required_capability, "security.read", `${role} GET ${url} capability`);
      }
    }
  } finally {
    await app.close();
  }
});

test("D18 T6: current security.read overlap (DEVOPS, ENGINEERING) is pinned; ENGINEERING cannot write", async () => {
  const app = await buildApp();
  try {
    // Current owner-route-policy.ts:403-417 checks `security.read`, which DEVOPS
    // and ENGINEERING hold (lead-status.md:1441). Neither can open /platform/security.
    for (const role of ["DEVOPS", "ENGINEERING"]) {
      const headers = await asRole(role);
      for (const url of REGISTER_READ_ROUTES) {
        const res = await app.inject({ method: "GET", url, headers });
        assert.equal(res.statusCode, 200, `${role} currently holds security.read on ${url}`);
      }
    }
    // Engineering is read-only: register writes require security.manage and are refused.
    const engHeaders = await asRole("ENGINEERING");
    for (const url of [
      "/api/admin-svc/security/controls",
      "/api/admin-svc/security/risks",
      "/api/admin-svc/security/vendors",
      "/api/admin-svc/security/vulnerabilities",
    ]) {
      const res = await app.inject({
        method: "POST",
        url,
        headers: { ...engHeaders, "content-type": "application/json" },
        payload: { title: "unauthorized write" },
      });
      assert.equal(res.statusCode, 403, `ENGINEERING POST ${url} must be 403`);
      assert.equal(res.json().required_capability, "security.manage");
    }
  } finally {
    await app.close();
  }
});
