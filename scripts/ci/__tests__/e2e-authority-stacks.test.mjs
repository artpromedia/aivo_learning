// =============================================================================
// e2e-authority-stacks.test.mjs
// -----------------------------------------------------------------------------
// S14: the e2e stacks run with the per-request access-token authority check
// (R7, docs/security/access-token-authority.md) on, and the fullstack
// release-certification launcher and the public enquiry browser journey run
// in a dispatchable workflow (e2e.yml, which has workflow_dispatch).
//
// Covered:
//   - e2e.yml authority-stacks: runs on every e2e.yml trigger (no `if:`, no
//     continue-on-error), ONE production web build with the measured runner
//     settings (heap 5120 MB, NEXT_BUILD_CACHE=off, NEXT_BUILD_TARGET=server)
//     and memory telemetry BEFORE any stack boots; the fullstack lane and the
//     public enquiry journey reuse that build's dist dir instead of building
//     again or running `next dev` for the web app; every stack step samples
//     memory; the public enquiry journey is judged by assert-journeys-ran
//     with its floor; the authority probe step runs after the fullstack lane;
//   - the other stacks keep their jobs in e2e.yml (iep-canonical,
//     baseline-stack, lms-stack);
//   - the authority check is on in every stack that boots identity-svc,
//     admin-svc or billing-svc: their entrypoints call
//     installPlatformAuthority(db) unconditionally, and the fullstack and lms
//     launchers boot those entrypoints;
//   - the fullstack launcher keeps 013de3f09 (every bearer names a sessions
//     row);
//   - scripts/e2e/assert-access-token-authority.mjs: its verdict fails a
//     service that honours a revoked or session-less bearer, and its tokens
//     verify under the stack's public key.
//
// Run: node --test scripts/ci/__tests__/e2e-authority-stacks.test.mjs
// =============================================================================

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AUTHORITY_TARGETS, judge, signAccessToken } from "../../e2e/assert-access-token-authority.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const PYTHON = process.platform === "win32" ? "python" : "python3";
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

function loadWorkflow(rel) {
  const res = spawnSync(
    PYTHON,
    ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(ROOT, rel)],
    { encoding: "utf8" },
  );
  assert.equal(res.status, 0, res.stderr);
  return JSON.parse(res.stdout);
}

const e2e = loadWorkflow(".github/workflows/e2e.yml");
const webBuild = e2e.jobs["web-build"];
const job = e2e.jobs["authority-stacks"];
const discoveryJob = e2e.jobs["discovery-ui"];
// PyYAML reads the bare `on:` key as boolean true.
const triggers = e2e.on ?? e2e[true];

const stepIndex = (steps, pred) => steps.findIndex(pred);
const runOf = (s) => (typeof s.run === "string" ? s.run : "");
const buildIdx = stepIndex(webBuild.steps, (s) => /pnpm --filter @aivo\/web build/.test(runOf(s)));
const unpackIdx = stepIndex(job.steps, (s) => /tar -xf/.test(runOf(s)));
const fullstackIdx = stepIndex(job.steps, (s) => /pnpm e2e:fullstack/.test(runOf(s)));
const probeIdx = stepIndex(job.steps, (s) => /scripts\/e2e\/fullstack-authority-probe\.sh/.test(runOf(s)));
const enquiryIdx = stepIndex(job.steps, (s) => /test:public-enquiry/.test(runOf(s)));

describe("e2e.yml authority-stacks (S14)", () => {
  test("is dispatchable on a branch and runs on every e2e.yml trigger", () => {
    assert.ok(webBuild, "e2e.yml must define the shared web-build job");
    assert.ok(job, "e2e.yml must define the authority-stacks job");
    assert.ok("workflow_dispatch" in triggers, "e2e.yml must keep workflow_dispatch");
    assert.equal(job.if, undefined, "the job must not be gated by an if:");
    assert.equal(job["continue-on-error"], undefined);
    for (const s of job.steps) assert.equal(s["continue-on-error"], undefined, `step ${s.name} must not continue on error`);
    assert.equal(job["runs-on"], "ubuntu-latest");
    assert.deepEqual(job.needs, ["web-build"], "authority-stacks consumes the shared web-build artifact");
    assert.deepEqual(discoveryJob.needs, ["web-build"], "discovery-ui consumes the same shared web-build artifact");
  });

  test("ONE shared production web build with the measured runner settings and telemetry, before any stack", () => {
    const builds = webBuild.steps.filter((s) => /pnpm --filter @aivo\/web build/.test(runOf(s)));
    assert.equal(builds.length, 1, "exactly one web build in web-build");
    assert.equal(job.steps.filter((s) => /pnpm --filter @aivo\/web build/.test(runOf(s))).length, 0, "authority-stacks must not rebuild @aivo/web");
    assert.equal(discoveryJob.steps.filter((s) => /pnpm --filter @aivo\/web build/.test(runOf(s))).length, 0, "discovery-ui must not rebuild @aivo/web");
    const build = builds[0];
    assert.equal(build.env.NODE_OPTIONS, "--max-old-space-size=5120");
    assert.equal(build.env.NEXT_BUILD_CACHE, "off");
    assert.equal(build.env.NEXT_BUILD_TARGET, "server");
    assert.equal(build.env.NEXT_SKIP_BUILD_CHECKS, "1");
    assert.ok(build.env.NEXT_DIST_DIR, "the build names its dist dir");
    for (const k of Object.keys({ ...(webBuild.env ?? {}), ...(build.env ?? {}) })) {
      assert.ok(!k.startsWith("NEXT_PUBLIC_"), `shared web-build must not bake ${k} at build time`);
    }
    assert.match(runOf(build), /\/usr\/bin\/time -f '[^']*%M kB'/);
    assert.match(runOf(build), /free -m/);
    for (const idx of [fullstackIdx, probeIdx, enquiryIdx]) {
      assert.ok(idx > unpackIdx, "every stack step comes after unpacking the shared build");
    }
    assert.ok(buildIdx >= 0 && unpackIdx >= 0 && fullstackIdx > 0 && probeIdx > 0 && enquiryIdx > 0);
  });

  test("the stacks reuse that build: no second build, no web dev server, one stack at a time", () => {
    const dist = webBuild.steps[buildIdx].env.NEXT_DIST_DIR;
    const fullstack = job.steps[fullstackIdx];
    assert.equal(fullstack.env.FULLSTACK_SKIP_WEB_BUILD, "1");
    assert.equal(fullstack.env.NEXT_DIST_DIR, dist, "the fullstack launcher's next start must serve the shared build");
    assert.equal(discoveryJob.env.DISCOVERY_UI_SKIP_WEB_BUILD, "1");
    assert.equal(discoveryJob.env.NEXT_DIST_DIR, dist, "discovery-ui must serve the same shared build");
    const enquiry = job.steps[enquiryIdx];
    assert.equal(enquiry.env.E2E_PUBLIC_ENQUIRY_WEB_DIST_DIR, dist, "the enquiry harness must serve the shared build");
    assert.ok(enquiry.env.E2E_PUBLIC_ENQUIRY_REDIS_URL, "the production web build needs its rate-limit store");
    for (const s of job.steps) {
      const run = runOf(s);
      assert.doesNotMatch(run, /next dev/, `step ${s.name} must not start a web dev server`);
      // The only background process a step may start is its memory sampler.
      const backgrounded = run.split("\n").filter((l) => /&\s*$/.test(l) && !/&&\s*$/.test(l));
      for (const l of backgrounded) assert.match(l, /^\s*done \) &$/, `step ${s.name} backgrounds more than its sampler: ${l}`);
    }
    // the authority probe boots after the fullstack lane has torn down, and
    // the enquiry stack after both.
    assert.ok(fullstackIdx < probeIdx && probeIdx < enquiryIdx);
    assert.match(read("e2e/fullstack/run.sh"), /FULLSTACK_SKIP_WEB_BUILD/);
    assert.match(read("e2e/fullstack/launcher.ts"), /\.\.\.process\.env,\s*\n\s*DATABASE_URL: webDbUrl/, "next start inherits NEXT_DIST_DIR from the step");
    assert.match(read("apps/web/next.config.mjs"), /distDir: process\.env\.NEXT_DIST_DIR \|\| "\.next"/);
  });

  test("every stack step records memory telemetry", () => {
    for (const idx of [fullstackIdx, enquiryIdx]) {
      const run = runOf(job.steps[idx]);
      assert.match(run, /echo "\[memory\]/, `${job.steps[idx].name} samples memory`);
      assert.match(run, /\/usr\/bin\/time -f '[^']*%M kB'/, `${job.steps[idx].name} records the largest process's peak`);
    }
    assert.match(runOf(job.steps[probeIdx]), /free -m/);
  });

  test("the verdicts cannot pass on a skipped or partial run", () => {
    const fullstack = runOf(job.steps[fullstackIdx]);
    assert.match(fullstack, /exit "\$\{lane_exit\}"/, "the fullstack step exits with the lane's status");
    assert.match(read("e2e/fullstack/run.sh"), /assert-journeys-ran\.mjs/);
    assert.match(read("e2e/fullstack/run.sh"), /FULLSTACK_MIN_JOURNEYS:-19/);
    const enquiry = runOf(job.steps[enquiryIdx]);
    assert.match(enquiry, /assert-journeys-ran\.mjs "\$\{JOURNEY_RESULTS_FILE\}" \\\n\s*--min 2 --runner-exit "\$\{runner_exit\}"/);
    assert.match(read("package.json"), /"e2e:fullstack": "bash e2e\/fullstack\/run\.sh"/);
  });

  test("the other stacks keep their e2e.yml jobs", () => {
    const runs = (jobId) => e2e.jobs[jobId].steps.map(runOf).join("\n");
    assert.match(runs("api-iep-golden"), /pnpm e2e:iep-canonical/);
    assert.match(runs("baseline-readiness"), /pnpm e2e:baseline-readiness/);
    assert.match(runs("lms-passback"), /pnpm e2e:lms-passback/);
  });
});

describe("the authority check is on in the stacks that boot identity, admin or billing", () => {
  const entrypoints = {
    "identity-svc": "services/identity-svc/src/index.ts",
    "admin-svc": "services/admin-svc/src/index.ts",
    "billing-svc": "services/billing-svc/src/index.ts",
  };

  test("each entrypoint installs it at boot, unconditionally", () => {
    for (const [svc, rel] of Object.entries(entrypoints)) {
      const lines = read(rel).split("\n");
      const call = lines.findIndex((l) => /^\s*installPlatformAuthority\(db\);\s*$/.test(l));
      assert.ok(call >= 0, `${svc} must call installPlatformAuthority(db)`);
      // Not behind a flag: the nearest preceding non-comment line is not an if/else opener.
      let prev = call - 1;
      while (prev >= 0 && /^\s*(\/\/|$)/.test(lines[prev])) prev--;
      assert.doesNotMatch(lines[prev], /\b(if|else)\b.*\{\s*$/, `${svc}: installPlatformAuthority must not be conditional`);
    }
  });

  test("the fullstack launcher boots all three entrypoints and backs each bearer with a session (013de3f09)", () => {
    const launcher = read("e2e/fullstack/launcher.ts");
    for (const rel of Object.values(entrypoints)) {
      assert.ok(launcher.includes(`path.join(ROOT, ${rel.split("/").map((p) => JSON.stringify(p)).join(", ")})`), `launcher spawns ${rel}`);
    }
    assert.match(launcher, /const signInSession = async/);
    assert.match(launcher, /sidecarDb\.insert\(dbmod\.sessions\)/);
    assert.match(launcher, /const sid = await signInSession\(u\.id\);/);
    assert.match(launcher, /sub: u\.id,\s*\n\s*sid,/);
  });

  test("the lms stack boots identity-svc through its entrypoint's buildApp", () => {
    assert.match(read("e2e/utils/lms-stack/launcher.ts"), /load\("services\/identity-svc\/src\/index\.ts"\)/);
    assert.match(read(entrypoints["identity-svc"]), /export async function buildApp\(\)[\s\S]*installPlatformAuthority\(db\);/);
  });
});

describe("scripts/e2e/assert-access-token-authority.mjs", () => {
  test("probes one authenticated route in each of the three services", () => {
    assert.deepEqual(AUTHORITY_TARGETS.map((t) => t.service), ["identity-svc", "admin-svc", "billing-svc"]);
  });

  test("passes only when live is served (2xx) and revoked + session-less are 401", () => {
    assert.deepEqual(judge({ live: 200, revoked: 401, sessionless: 401 }), []);
    assert.deepEqual(judge({ live: 204, revoked: 401, sessionless: 401 }), []);
    // A live bearer refused for scope, or a route that is gone, proves nothing
    // about the authority check: the route has to serve the live bearer.
    assert.match(judge({ live: 403, revoked: 401, sessionless: 401 }).join(), /live bearer got 403, want 2xx/);
    assert.match(judge({ live: 404, revoked: 401, sessionless: 401 }).join(), /live bearer got 404, want 2xx/);
    assert.match(judge({ live: 302, revoked: 401, sessionless: 401 }).join(), /live bearer got 302, want 2xx/);
    // A signature-only service answers all three alike.
    assert.equal(judge({ live: 200, revoked: 200, sessionless: 200 }).length, 2);
    assert.match(judge({ live: 200, revoked: 200, sessionless: 401 }).join(), /revoked bearer got 200/);
    assert.match(judge({ live: 200, revoked: 401, sessionless: 200 }).join(), /session-less platform bearer got 200/);
    assert.match(judge({ live: 401, revoked: 401, sessionless: 401 }).join(), /live bearer refused/);
    assert.match(judge({ live: 0, revoked: 401, sessionless: 401 }).join(), /live bearer got 0/);
    assert.match(judge({ live: 503, revoked: 401, sessionless: 401 }).join(), /live bearer got 503/);
  });

  test("its tokens are RS256, identity-issued and verify under the stack's public key", () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
      modulusLength: 2048,
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
      publicKeyEncoding: { type: "spki", format: "pem" },
    });
    const token = signAccessToken(privateKey, { sub: "u", sid: "s", token_use: "access", role: "PLATFORM_ADMIN" }, 1_000);
    const [h, p, sig] = token.split(".");
    assert.ok(crypto.verify("sha256", Buffer.from(`${h}.${p}`), publicKey, Buffer.from(sig, "base64url")));
    assert.deepEqual(JSON.parse(Buffer.from(h, "base64url")), { alg: "RS256", typ: "JWT" });
    const claims = JSON.parse(Buffer.from(p, "base64url"));
    assert.equal(claims.iss, "aivo:identity-svc");
    assert.equal(claims.exp - claims.iat, 900);
    assert.equal(claims.sid, "s");
  });
});
