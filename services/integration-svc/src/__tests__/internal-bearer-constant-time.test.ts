/**
 * Bearer INTERNAL_SERVICE_TOKEN guard of the integration-svc internal routes
 * (SIS health report, instructional focus, classroom-sync re-resolve; red
 * team 2026-11-04, SEC-2). The guard compared `auth.slice(7) !== expected`; it now uses the
 * shared constant-time receiver check with the same accepted value: the
 * configured token only, 503 (fail closed) when none is configured.
 *
 * The existing route tests cover a missing header and the configured token;
 * these pin a WRONG token: same length, shorter, longer, the public dev
 * value, the bare token without the Bearer scheme, and a lower-case scheme.
 *
 * No database: an allowed request is one the handler answers itself
 * (503, no database) before it would read anything. Synthetic values only.
 */
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import { registerInternalReportsRoutes } from "../routes/internal-reports.js";
import { registerInternalInstructionalFocusRoutes } from "../routes/internal-instructional-focus.js";
import { registerTeacherClassSyncRoutes } from "../routes/teacher-class-sync.js";

const TOKEN = "synthetic-integration-token-0123456789";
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
    name: "integration-svc internal reports",
    source: "../routes/internal-reports.ts",
    method: "GET",
    url: "/api/internal/reports/sis-health?tenantId=synthetic-tenant",
    register: (app) => registerInternalReportsRoutes(app, null),
    past: { status: 503, error: /database is not provisioned/ },
  },
  {
    name: "integration-svc instructional focus",
    source: "../routes/internal-instructional-focus.ts",
    method: "GET",
    url: "/api/internal/classroom-sync/learners/synthetic-learner/instructional-focus",
    register: (app) => registerInternalInstructionalFocusRoutes(app, null),
    past: { status: 503, error: /database is not provisioned/ },
  },
  {
    name: "integration-svc classroom-sync re-resolve",
    source: "../routes/teacher-class-sync.ts",
    method: "POST",
    url: "/api/internal/classroom-sync/classes/synthetic-class/re-resolve",
    register: (app) => registerTeacherClassSyncRoutes(app, null),
    past: { status: 503, error: /database unavailable/ },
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
      expect(res.status).toBe(gate.past.status);
      if (gate.past.error) expect(res.error).toMatch(gate.past.error);
      expect(res.error).not.toMatch(/Service token required|INTERNAL_SERVICE_TOKEN is not configured/);
    });

    it("denies wrong and wrong-length tokens with 401", async () => {
      for (const [label, authorization] of WRONG) {
        const res = await probe(gate, TOKEN, authorization);
        expect(res.status, label).toBe(401);
        expect(res.error, label).toBe("Service token required");
      }
    });

    it("fails closed (503) when no token is configured, whatever is presented", async () => {
      for (const authorization of [`Bearer ${TOKEN}`, "Bearer aivo-internal-dev-token", "Bearer undefined", undefined]) {
        const res = await probe(gate, undefined, authorization);
        expect(res.status, String(authorization)).toBe(503);
        expect(res.error, String(authorization)).toBe("INTERNAL_SERVICE_TOKEN is not configured");
      }
    });

    it("does not compare the bearer with an equality operator", () => {
      const src = readFileSync(fileURLToPath(new URL(gate.source, import.meta.url)), "utf8");
      expect(src).toMatch(/matchesLegacyInternalSecret\(auth\.slice\(7\), expected\)/);
      expect(src).not.toMatch(/auth\.slice\(7\)\s*[!=]==/);
    });
  });
}
