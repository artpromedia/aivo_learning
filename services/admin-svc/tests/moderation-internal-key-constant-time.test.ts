/**
 * POST /api/admin-svc/internal/moderation (ai-svc posts flagged content
 * here) compared x-internal-key with `!==` (red team 2026-11-04, SEC-2). It
 * now uses the shared constant-time receiver check; the accepted value is
 * unchanged: the configured INTERNAL_SERVICE_KEY, else the dev key outside
 * production, else nothing.
 *
 * routes/moderation.ts captures the key when it is loaded, so each posture
 * runs in a fresh process. No database: the routes are registered against a
 * store that throws on any use, and an allowed request is one the handler
 * answers (400, empty body) before it would write anything. Synthetic values
 * only.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const KEY = "synthetic-admin-internal-key-0123456789";
const DEV_KEY = "aivo-internal-dev-key";
const MODULE_URL = new URL("../src/routes/moderation.ts", import.meta.url).href;

const PROBE = `
const { default: Fastify } = await import("fastify");
const { registerModerationRoutes } = await import(${JSON.stringify(MODULE_URL)});
const untouchable = new Proxy({}, {
  get(_t, prop) {
    if (typeof prop === "symbol" || prop === "then") return undefined;
    throw new Error("the store was used (" + String(prop) + ")");
  },
});
const app = Fastify({ logger: false });
registerModerationRoutes(app, untouchable);
await app.ready();
const out = [];
for (const presented of JSON.parse(process.env.PROBE_PRESENTED)) {
  const res = await app.inject({
    method: "POST",
    url: "/api/admin-svc/internal/moderation",
    headers: presented === null ? {} : { "x-internal-key": presented },
    payload: {},
  });
  out.push(res.statusCode);
}
await app.close();
process.stdout.write(JSON.stringify(out));
`;

/** One status per presented value; `null` means no x-internal-key header. */
function probe(
  posture: { NODE_ENV: string; INTERNAL_SERVICE_KEY?: string },
  presented: Array<string | null>,
): number[] {
  const env: Record<string, string | undefined> = {
    ...process.env,
    NODE_ENV: posture.NODE_ENV,
    PROBE_PRESENTED: JSON.stringify(presented),
  };
  if (posture.INTERNAL_SERVICE_KEY === undefined) delete env.INTERNAL_SERVICE_KEY;
  else env.INTERNAL_SERVICE_KEY = posture.INTERNAL_SERVICE_KEY;
  const stdout = execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", PROBE], {
    env: env as NodeJS.ProcessEnv,
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 240_000,
    cwd: fileURLToPath(new URL("..", import.meta.url)),
  });
  return JSON.parse(stdout.toString("utf8")) as number[];
}

const PAST_THE_GATE = 400; // "content, flagReason, contentType required"
const wrong = (secret: string): Array<string | null> => [
  `${secret.slice(0, -1)}X`, // same length
  secret.slice(0, 8), // shorter
  `${secret}-and-more`, // longer
  "", // empty
  null, // missing
];

describe("admin-svc internal moderation x-internal-key gate", () => {
  for (const NODE_ENV of ["production", "test"]) {
    it(`allows the configured key and denies wrong and wrong-length ones (NODE_ENV=${NODE_ENV})`, { timeout: 300_000 }, () => {
      const presented = [KEY, ...wrong(KEY), DEV_KEY];
      const [allowed, ...denied] = probe({ NODE_ENV, INTERNAL_SERVICE_KEY: KEY }, presented);
      assert.equal(allowed, PAST_THE_GATE);
      for (const [index, status] of denied.entries()) {
        assert.equal(status, 401, String(presented[index + 1]));
      }
    });
  }

  it("production without INTERNAL_SERVICE_KEY refuses every caller", { timeout: 300_000 }, () => {
    const presented = [KEY, DEV_KEY, "undefined", "", null];
    for (const [index, status] of probe({ NODE_ENV: "production" }, presented).entries()) {
      assert.equal(status, 401, String(presented[index]));
    }
  });

  it("outside production the dev key still works, and only that exact value", { timeout: 300_000 }, () => {
    const [allowed, ...denied] = probe({ NODE_ENV: "test" }, [DEV_KEY, ...wrong(DEV_KEY)]);
    assert.equal(allowed, PAST_THE_GATE);
    for (const status of denied) assert.equal(status, 401);
  });

  it("does not compare the key with an equality operator", () => {
    const src = readFileSync(new URL("../src/routes/moderation.ts", import.meta.url), "utf8");
    assert.match(src, /matchesLegacyInternalSecret\(key, INTERNAL_KEY\)/);
    assert.doesNotMatch(src, /key\s*[!=]==\s*INTERNAL_KEY/);
  });
});
