/**
 * Bearer INTERNAL_SERVICE_TOKEN guard of the billing-svc internal routes
 * (subscription report, Focus add-on contract entitlements; red team
 * 2026-11-04, SEC-2). The guard compared `auth.slice(7) !== expected`; it now uses the
 * shared constant-time receiver check with the same accepted value: the
 * configured token only, 503 (fail closed) when none is configured.
 *
 * The existing route tests cover a missing header and the configured token;
 * these pin a WRONG token: same length, shorter, longer, the public dev
 * value, the bare token without the Bearer scheme, and a lower-case scheme.
 *
 * No database: an allowed request is one the handler answers itself
 * (503 with no database, 400 for an empty body) before it would read anything. Synthetic values only.
 */
import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import { registerInternalReportsRoutes } from "../src/routes/internal-reports.js";
import { registerFocusAddonRoutes } from "../src/routes/focus-addons.js";

const TOKEN = "synthetic-billing-token-0123456789";
const SAVED = process.env.INTERNAL_SERVICE_TOKEN;

afterEach(() => {
  if (SAVED === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = SAVED;
});

type Gate = {
  name: string;
  source: string;
  method: "GET" | "POST";
  url: string;
  register: (app: any) => void;
  /** Status and error text of a request that got PAST the guard. */
  past: { status: number; error?: RegExp };
};

const GATES: Gate[] = [
  {
    name: "billing-svc internal reports",
    source: "../src/routes/internal-reports.ts",
    method: "GET",
    url: "/api/internal/reports/subscriptions?tenantId=synthetic-tenant",
    register: (app) => registerInternalReportsRoutes(app, null),
    past: { status: 503, error: /database is not provisioned/ },
  },
  {
    name: "billing-svc Focus add-on contract entitlements",
    source: "../src/routes/focus-addons.ts",
    method: "POST",
    url: "/api/internal/focus-addons/contract-entitlements",
    register: (app) => registerFocusAddonRoutes(app, null),
    past: { status: 400, error: /contractId and a valid addOnId are required/ },
  },
];

async function probe(
  gate: Gate,
  configured: string | undefined,
  authorization: string | undefined,
): Promise<{ status: number; error: string }> {
  if (configured === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = configured;
  const app = Fastify({ logger: false });
  gate.register(app);
  await app.ready();
  try {
    const res = await app.inject({
      method: gate.method,
      url: gate.url,
      headers: authorization === undefined ? {} : { authorization },
      ...(gate.method === "POST" ? { payload: {} } : {}),
    });
    let error = "";
    try {
      error = String((res.json() as { error?: unknown }).error ?? "");
    } catch {
      /* not JSON */
    }
    return { status: res.statusCode, error };
  } finally {
    await app.close();
  }
}

const WRONG: Array<[string, string | undefined]> = [
  ["same length", `Bearer ${TOKEN.slice(0, -1)}X`],
  ["shorter", `Bearer ${TOKEN.slice(0, 8)}`],
  ["longer", `Bearer ${TOKEN}-and-more`],
  ["public dev token", "Bearer aivo-internal-dev-token"],
  ["empty bearer", "Bearer "],
  ["no scheme", TOKEN],
  ["lower-case scheme", `bearer ${TOKEN}`],
  ["missing", undefined],
];

for (const gate of GATES) {
  describe(`${gate.name}: Bearer INTERNAL_SERVICE_TOKEN`, () => {
    it("lets the configured token past the guard", async () => {
      const res = await probe(gate, TOKEN, `Bearer ${TOKEN}`);
      assert.equal(res.status, gate.past.status);
      if (gate.past.error) assert.match(res.error, gate.past.error);
      assert.doesNotMatch(res.error, /Service token required|INTERNAL_SERVICE_TOKEN is not configured/);
    });

    it("denies wrong and wrong-length tokens with 401", async () => {
      for (const [label, authorization] of WRONG) {
        const res = await probe(gate, TOKEN, authorization);
        assert.equal(res.status, 401, label);
        assert.equal(res.error, "Service token required", label);
      }
    });

    it("fails closed (503) when no token is configured, whatever is presented", async () => {
      for (const authorization of [`Bearer ${TOKEN}`, "Bearer aivo-internal-dev-token", "Bearer undefined", undefined]) {
        const res = await probe(gate, undefined, authorization);
        assert.equal(res.status, 503, String(authorization));
        assert.equal(res.error, "INTERNAL_SERVICE_TOKEN is not configured", String(authorization));
      }
    });

    it("does not compare the bearer with an equality operator", () => {
      const src = readFileSync(fileURLToPath(new URL(gate.source, import.meta.url)), "utf8");
      assert.match(src, /matchesLegacyInternalSecret\(auth\.slice\(7\), expected\)/);
      assert.doesNotMatch(src, /auth\.slice\(7\)\s*[!=]==/);
    });
  });
}
