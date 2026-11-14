/**
 * speech-eval-svc's x-service-token check (routes/require-auth.ts) compared
 * the header with `===` (red team 2026-11-04, SEC-2). It now uses the shared
 * constant-time receiver check; the accepted value is unchanged: the
 * configured INTERNAL_SERVICE_TOKEN, else the dev token outside production,
 * else nothing (503: the guard fails closed).
 *
 * The module captures NODE_ENV when it is loaded, so each posture runs in a
 * fresh process. No database, no network. Synthetic values only.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const TOKEN = "synthetic-speech-eval-token-0123456789";
const DEV_TOKEN = "aivo-internal-dev-token";
const MODULE_URL = new URL("../src/routes/require-auth.ts", import.meta.url).href;

type Outcome = { status: number | null; role: string | null };

const PROBE = `
const { requireAuth } = await import(${JSON.stringify(MODULE_URL)});
const out = [];
for (const presented of JSON.parse(process.env.PROBE_PRESENTED)) {
  const req = { headers: presented === null ? {} : { "x-service-token": presented } };
  let status = null;
  const reply = { code(c) { status = c; return this; }, send() { return this; } };
  await requireAuth(req, reply);
  out.push({ status, role: req.auth?.role ?? null });
}
process.stdout.write(JSON.stringify(out));
`;

/** One outcome per presented value; `null` means no x-service-token header. */
function probe(
  posture: { NODE_ENV: string; INTERNAL_SERVICE_TOKEN?: string },
  presented: Array<string | null>,
): Outcome[] {
  const env: Record<string, string | undefined> = {
    ...process.env,
    NODE_ENV: posture.NODE_ENV,
    PROBE_PRESENTED: JSON.stringify(presented),
  };
  if (posture.INTERNAL_SERVICE_TOKEN === undefined) delete env.INTERNAL_SERVICE_TOKEN;
  else env.INTERNAL_SERVICE_TOKEN = posture.INTERNAL_SERVICE_TOKEN;
  const stdout = execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", PROBE], {
    env: env as NodeJS.ProcessEnv,
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 180_000,
    cwd: fileURLToPath(new URL("..", import.meta.url)),
  });
  return JSON.parse(stdout.toString("utf8")) as Outcome[];
}

const ALLOWED: Outcome = { status: null, role: "service" };
const DENIED: Outcome = { status: 401, role: null };
const wrong = (secret: string): string[] => [
  `${secret.slice(0, -1)}X`, // same length
  secret.slice(0, 8), // shorter
  `${secret}-and-more`, // longer
];

describe("speech-eval-svc x-service-token guard", () => {
  for (const NODE_ENV of ["production", "test"]) {
    it(`allows the configured token and denies wrong and wrong-length ones (NODE_ENV=${NODE_ENV})`, { timeout: 240_000 }, () => {
      const presented = [TOKEN, ...wrong(TOKEN), DEV_TOKEN, null];
      const [allowed, ...denied] = probe({ NODE_ENV, INTERNAL_SERVICE_TOKEN: TOKEN }, presented);
      assert.deepEqual(allowed, ALLOWED);
      for (const [index, outcome] of denied.entries()) {
        assert.deepEqual(outcome, DENIED, String(presented[index + 1]));
      }
    });
  }

  it("production without INTERNAL_SERVICE_TOKEN fails closed: no presented token is accepted", { timeout: 240_000 }, () => {
    const outcomes = probe({ NODE_ENV: "production" }, [TOKEN, DEV_TOKEN, "undefined"]);
    for (const outcome of outcomes) assert.deepEqual(outcome, { status: 503, role: null });
    assert.deepEqual(probe({ NODE_ENV: "production" }, [null]), [DENIED]);
  });

  it("outside production the dev token still works, and only that exact value", { timeout: 240_000 }, () => {
    const [allowed, ...denied] = probe({ NODE_ENV: "test" }, [DEV_TOKEN, ...wrong(DEV_TOKEN), null]);
    assert.deepEqual(allowed, ALLOWED);
    for (const outcome of denied) assert.deepEqual(outcome, DENIED);
  });

  it("does not compare the token with an equality operator", () => {
    const src = readFileSync(new URL("../src/routes/require-auth.ts", import.meta.url), "utf8");
    assert.match(src, /matchesLegacyInternalSecret\(presented, expected\)/);
    assert.doesNotMatch(src, /presented\s*[!=]==\s*expected/);
  });
});
