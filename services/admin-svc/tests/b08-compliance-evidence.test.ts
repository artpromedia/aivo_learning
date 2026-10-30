/**
 * B08 (BR09): compliance controls carry honest evidence states.
 *
 * Pins the audited dishonesty fixes:
 *   - NODE_ENV=production alone can NEVER make https-ingress pass — it is a
 *     configuration indicator (warn, evidenceState=configured);
 *   - zero tenant-isolation denials does NOT certify isolation — the
 *     control reads unknown, with denial observations kept separate;
 *   - flag-derived controls (step-up, audit-immutable, rate-limit,
 *     aes-at-rest) are configured indicators, never pass;
 *   - the internal MFA roster is the CANONICAL platform roster (all nine
 *     operator roles, ENGINEERING and SECURITY included) and customer
 *     organization admins are reported separately;
 *   - an unset CI-reported scanner status is unknown, never a quiet pass;
 *   - no control ever pairs status=pass with evidenceState=configured or
 *     unknown.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { users, auditEvents } from "@aivo/db";
import { PLATFORM_ADMIN_ROLES, ENTERPRISE_ADMIN_ROLES, signJWT } from "@aivo/security";
import { registerComplianceRoutes } from "../src/routes/compliance.js";

function fakeDb(rowsByTable: Map<unknown, unknown[]>) {
  return {
    select() {
      const q: any = {
        _rows: [] as unknown[],
        from(table: unknown) {
          q._rows = rowsByTable.get(table) ?? [];
          return q;
        },
        where() {
          return q;
        },
        then(resolve: any, reject: any) {
          return Promise.resolve(q._rows).then(resolve, reject);
        },
      };
      return q;
    },
  };
}

async function controlsWith(db: unknown): Promise<any[]> {
  const app = Fastify({ logger: false });
  registerComplianceRoutes(app, db);
  await app.ready();
  const auth = `Bearer ${await signJWT({
    sub: "b0800000-0000-4000-8000-0000000000aa",
    role: "SECURITY",
    email: "sec@aivo.test",
  } as any)}`;
  const res = await app.inject({
    method: "GET",
    url: "/api/admin-svc/compliance/controls",
    headers: { authorization: auth },
  });
  await app.close();
  assert.equal(res.statusCode, 200, res.body);
  return res.json().controls as any[];
}

test("configuration indicators never pass; unknown never maps to pass", async (t) => {
  const prevEnv = process.env.NODE_ENV;
  const prevGitleaks = process.env.GITLEAKS_CI_STATUS;
  process.env.NODE_ENV = "production";
  delete process.env.GITLEAKS_CI_STATUS;
  try {
    const controls = await controlsWith(
      fakeDb(
        new Map<unknown, unknown[]>([
          [users, [{ c: 9 }]],
          [auditEvents, [{ c: 0 }]], // zero denials in the window
        ]),
      ),
    );
    const byId = new Map(controls.map((c) => [c.id, c]));

    await t.test("NODE_ENV=production cannot verify TLS", () => {
      const https = byId.get("https-ingress");
      assert.equal(https.status, "warn");
      assert.equal(https.evidenceState, "configured");
      assert.match(https.evidence, /indicator only/i);
    });

    await t.test("zero isolation denials does not certify isolation", () => {
      const isolation = byId.get("tenant-isolation");
      assert.equal(isolation.status, "unknown");
      assert.equal(isolation.evidenceState, "observed");
      assert.match(isolation.evidence, /not enforcement verification/i);
    });

    await t.test("flag-derived controls are configured indicators, never pass", () => {
      for (const id of ["step-up-enforcement", "audit-immutable", "rate-limit", "aes-at-rest"]) {
        const control = byId.get(id);
        assert.equal(control.evidenceState, "configured", id);
        assert.notEqual(control.status, "pass", id);
      }
    });

    await t.test("unset CI-reported scanner status is unknown", () => {
      const gitleaks = byId.get("gitleaks-ci");
      assert.equal(gitleaks.status, "unknown");
      assert.equal(gitleaks.evidenceState, "unknown");
    });

    await t.test("internal MFA posture uses the canonical nine-role roster; customer admins separate", () => {
      const internal = byId.get("mfa-adoption");
      assert.match(internal.evidence, new RegExp(`across ${PLATFORM_ADMIN_ROLES.length} roles`));
      const customer = byId.get("mfa-adoption-customer-admins");
      assert.ok(customer, "customer-admin posture is its own control");
      assert.match(customer.evidence, new RegExp(`across ${ENTERPRISE_ADMIN_ROLES.length} roles`));
    });

    await t.test("pass is never backed by configured/unknown evidence", () => {
      for (const control of controls) {
        if (control.status === "pass") {
          assert.ok(
            control.evidenceState === "verified" || control.evidenceState === "observed",
            `${control.id} pass must be verified/observed, got ${control.evidenceState}`,
          );
        }
      }
    });
  } finally {
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
    if (prevGitleaks === undefined) delete process.env.GITLEAKS_CI_STATUS;
    else process.env.GITLEAKS_CI_STATUS = prevGitleaks;
  }
});

test("detected denials stay a visible signal (many denials → fail)", async () => {
  const controls = await controlsWith(
    fakeDb(
      new Map<unknown, unknown[]>([
        [users, [{ c: 9 }]],
        [auditEvents, [{ c: 25 }]],
      ]),
    ),
  );
  const isolation = controls.find((c) => c.id === "tenant-isolation");
  assert.equal(isolation.status, "fail");
  assert.match(isolation.evidence, /25 cross-tenant 403s/);
});
