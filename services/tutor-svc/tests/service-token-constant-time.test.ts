/**
 * x-service-token checks in tutor-svc (red team 2026-11-04, SEC-2): the
 * global auth hook (lib/tenant.ts) and the curriculum routes' own principal
 * resolution compared the shared secret with `===`. Both now use the shared
 * constant-time receiver check; the accepted value is unchanged (the
 * configured INTERNAL_SERVICE_TOKEN only, once one is configured).
 *
 * Per gate: the correct token is allowed; a wrong token of the same length,
 * a shorter one, a longer one, an empty one and a missing one are denied;
 * production-mode behaviour (the public dev token is never accepted, and the
 * modules refuse to load in production without a token).
 *
 * No database (the curriculum route is given an in-memory stand-in that
 * returns no rows) and no network. Synthetic values only.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Fastify, { type FastifyInstance } from "fastify";

const TOKEN = "synthetic-tutor-service-token-0123456789";
const DEV_TOKEN = "aivo-internal-dev-token";
const SAVED = { NODE_ENV: process.env.NODE_ENV, TOKEN: process.env.INTERNAL_SERVICE_TOKEN };

const DENIED: Array<[string, string | undefined]> = [
  ["same length", `${TOKEN.slice(0, -1)}X`],
  ["shorter", TOKEN.slice(0, 8)],
  ["longer", `${TOKEN}-and-more`],
  ["empty", ""],
  ["missing", undefined],
  ["public dev token", DEV_TOKEN],
];

/** A drizzle-shaped stand-in: every query chain resolves to no rows. */
function emptyStore(): unknown {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  for (const method of ["select", "from", "where", "orderBy", "limit", "innerJoin", "leftJoin"]) chain[method] = self;
  chain.then = (resolve: (rows: unknown[]) => unknown) => resolve([]);
  return chain;
}

let registerAuthHook: (app: FastifyInstance) => void;
let registerCurriculumRoutes: (app: FastifyInstance, db: any) => void;

before(async () => {
  // Both modules capture INTERNAL_SERVICE_TOKEN when they are first loaded.
  process.env.NODE_ENV = "test";
  process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
  ({ registerAuthHook } = await import("../src/lib/tenant.js"));
  ({ registerCurriculumRoutes } = await import("../src/routes/curriculum.js"));
});

after(() => {
  for (const [key, value] of [
    ["NODE_ENV", SAVED.NODE_ENV],
    ["INTERNAL_SERVICE_TOKEN", SAVED.TOKEN],
  ] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

async function withApp<T>(nodeEnv: string, run: (app: FastifyInstance) => Promise<T>): Promise<T> {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = nodeEnv;
  const app = Fastify({ logger: false });
  try {
    registerAuthHook(app);
    app.get("/api/ping", async (req) => ({ role: (req as { auth?: { role?: string } }).auth?.role ?? null }));
    registerCurriculumRoutes(app, emptyStore());
    await app.ready();
    return await run(app);
  } finally {
    await app.close();
    process.env.NODE_ENV = previous;
  }
}

const headers = (token: string | undefined, extra: Record<string, string> = {}) =>
  token === undefined ? extra : { "x-service-token": token, ...extra };

for (const nodeEnv of ["test", "production"]) {
  describe(`global auth hook (NODE_ENV=${nodeEnv})`, () => {
    it("allows the configured service token as the SERVICE principal", async () => {
      await withApp(nodeEnv, async (app) => {
        const res = await app.inject({ method: "GET", url: "/api/ping", headers: headers(TOKEN) });
        assert.equal(res.statusCode, 200);
        assert.deepEqual(res.json(), { role: "service" });
      });
    });

    it("denies wrong, wrong-length, empty, missing and public dev tokens", async () => {
      await withApp(nodeEnv, async (app) => {
        for (const [label, presented] of DENIED) {
          const res = await app.inject({ method: "GET", url: "/api/ping", headers: headers(presented) });
          assert.equal(res.statusCode, 401, label);
        }
      });
    });
  });

  describe(`curriculum routes' own principal (NODE_ENV=${nodeEnv})`, () => {
    it("allows the configured service token", async () => {
      await withApp(nodeEnv, async (app) => {
        const res = await app.inject({
          method: "GET",
          url: "/api/tutors/curriculum/mine",
          headers: headers(TOKEN, { "x-tenant-id": "synthetic-tenant", "x-internal-service": "synthetic-svc" }),
        });
        assert.equal(res.statusCode, 200, res.body);
        assert.deepEqual(res.json().uploads, []);
      });
    });

    it("denies wrong, wrong-length, empty, missing and public dev tokens", async () => {
      await withApp(nodeEnv, async (app) => {
        for (const [label, presented] of DENIED) {
          const res = await app.inject({
            method: "GET",
            url: "/api/tutors/curriculum/mine",
            headers: headers(presented, { "x-tenant-id": "synthetic-tenant" }),
          });
          assert.equal(res.statusCode, 401, label);
        }
      });
    });
  });
}

describe("production without INTERNAL_SERVICE_TOKEN", () => {
  // A fresh process: the modules above are already loaded with a token.
  for (const modulePath of ["../src/lib/tenant.ts", "../src/routes/curriculum.ts"]) {
    it(`${modulePath} refuses to load`, () => {
      // Everything else these modules require in production is present
      // (synthetic), so the missing service token is the only reason to fail.
      const env = {
        ...process.env,
        NODE_ENV: "production",
        AI_SVC_URL: "http://ai-svc.invalid",
        INTERNAL_AI_TOKEN: "synthetic-internal-ai-token",
      } as Record<string, string | undefined>;
      delete env.INTERNAL_SERVICE_TOKEN;
      assert.throws(
        () =>
          execFileSync(
            process.execPath,
            ["--import", "tsx", "-e", `await import(${JSON.stringify(new URL(modulePath, import.meta.url).href)});`],
            { env: env as NodeJS.ProcessEnv, stdio: "pipe", timeout: 120_000, cwd: fileURLToPath(new URL("..", import.meta.url)) },
          ),
        (err: unknown) =>
          /INTERNAL_SERVICE_TOKEN must be set in production/.test(String((err as { stderr?: Buffer }).stderr ?? "")),
      );
    });
  }
});

describe("source pins", () => {
  it("neither gate compares the service token with an equality operator", () => {
    for (const file of ["../src/lib/tenant.ts", "../src/routes/curriculum.ts"]) {
      const src = readFileSync(new URL(file, import.meta.url), "utf8");
      assert.match(src, /matchesLegacyInternalSecret\(serviceToken, /, file);
      assert.doesNotMatch(src, /serviceToken\s*[!=]==/, file);
    }
  });
});
