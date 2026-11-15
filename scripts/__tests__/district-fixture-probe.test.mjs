// =============================================================================
// district-fixture-probe.test.mjs
// -----------------------------------------------------------------------------
// O34: the staging district-fixture probe mints its DISTRICT_ADMIN bearer at
// run time instead of reading a stored one (identity-svc access tokens live
// 15 minutes, so a stored STAGING_DISTRICT_ADMIN_TOKEN was dead before the
// next deploy).
//
// Covered:
//   - scripts/smoke/district-staging-probe.mjs against a LOCAL fixture
//     identity-svc + admin-svc (no network egress): password -> TOTP -> the
//     overview with that bearer -> sign-out; the bearer is handed to the mask
//     hook and never appears in a result or failure; every refusal (wrong
//     TOTP, email MFA, a session without MFA, wrong role, wrong tenant,
//     overview 401, a contract violation) is a failure, and the session is
//     signed out on every path after the mint;
//   - deploy-staging.yml district-fixture-probe: no workflow reads a stored
//     STAGING_DISTRICT_ADMIN_TOKEN; the probe's inputs come from the fixture
//     variables and secrets (password and TOTP from secrets only); the
//     waiver step, EXECUTED in bash with a stub `node`, fails closed when any
//     credential is missing and no waiver is set, waives loudly only with the
//     literal waiver value, runs the probe when provisioned, propagates its
//     exit status, and never echoes a credential.
//
// Run: node --test scripts/__tests__/district-fixture-probe.test.mjs
// =============================================================================

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  EXPECTED_SOURCE_ENVELOPES,
  PROBE_INPUTS,
  ProbeFailure,
  mintDistrictAdminToken,
  readProbeEnv,
  runProbe,
} from "../smoke/district-staging-probe.mjs";
import { totp } from "../smoke/platform-login-gate.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const PROBE = join(ROOT, "scripts", "smoke", "district-staging-probe.mjs");
const WORKFLOWS = join(ROOT, ".github", "workflows");
const PYTHON = process.platform === "win32" ? "python" : "python3";

const SECRET = "JBSWY3DPEHPK3PXP";
const NOW = 1_790_000_000_000;
const TENANT = "8a1f0d2e-3b4c-4d5e-8f60-718293a4b5c6";
const ACCESS = "eyJhbGciOiJSUzI1NiJ9.CANARY-ACCESS-TOKEN-5c1e.sig";
const REFRESH = "CANARY-REFRESH-7d2a";
const ENV = {
  PLATFORM_GATE_DISTRICT_EMAIL: "gate-district@example.test",
  PLATFORM_GATE_DISTRICT_PASSWORD: "CANARY-PASSWORD-91f3",
  PLATFORM_GATE_DISTRICT_TOTP_SECRET: SECRET,
  STAGING_DISTRICT_TENANT_ID: TENANT,
};

function overviewBody() {
  return {
    windowDays: 7,
    sources: Object.fromEntries(EXPECTED_SOURCE_ENVELOPES.map((k) => [k, { state: "ok" }])),
  };
}

/** identity-svc district door + verify-mfa + logout, and admin-svc's overview. `mode` injects one fault. */
async function fixtureStack(mode = "ok") {
  const seen = { logins: 0, verifies: 0, logouts: [], overviewAuth: [] };
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = raw ? JSON.parse(raw) : {};
      const json = (status, payload, headers = {}) => {
        res.writeHead(status, { "content-type": "application/json", ...headers });
        res.end(JSON.stringify(payload));
      };
      if (req.url === "/api/auth/district-login" && req.method === "POST") {
        seen.logins++;
        if (body.email !== ENV.PLATFORM_GATE_DISTRICT_EMAIL || body.password !== ENV.PLATFORM_GATE_DISTRICT_PASSWORD) {
          return json(401, { error: "Invalid credentials" });
        }
        if (mode === "noMfa") return json(200, { accessToken: ACCESS, user: { role: "DISTRICT_ADMIN", tenantId: TENANT } });
        return json(200, { mfaPending: true, mfaToken: "mfa-challenge", mfaMethod: mode === "emailMfa" ? "email" : "totp" });
      }
      if (req.url === "/api/auth/verify-mfa" && req.method === "POST") {
        seen.verifies++;
        // The fixed test clock, or (for the CLI, which runs on the real
        // clock) the current or previous 30 s step, as identity-svc allows.
        const accepted = [totp(SECRET, NOW), totp(SECRET, Date.now()), totp(SECRET, Date.now() - 30_000)];
        if (body.mfaToken !== "mfa-challenge" || !accepted.includes(body.code)) return json(401, { error: "Invalid code" });
        const role = mode === "wrongRole" ? "SCHOOL_ADMIN" : "DISTRICT_ADMIN";
        const tenantId = mode === "wrongTenant" ? "00000000-0000-4000-8000-000000000000" : TENANT;
        return json(200, { accessToken: ACCESS, user: { id: "u1", role, tenantId } }, {
          "set-cookie": `refreshToken=${REFRESH}; Path=/; HttpOnly; SameSite=Lax`,
        });
      }
      if (req.url === "/api/auth/logout" && req.method === "POST") {
        seen.logouts.push(req.headers.cookie ?? "");
        return json(200, { success: true });
      }
      if (req.url === `/admin/districts/${TENANT}/overview?period=7d`) {
        seen.overviewAuth.push(req.headers.authorization ?? "");
        if (mode === "overview401" || req.headers.authorization !== `Bearer ${ACCESS}`) {
          return json(401, { error: "unauthorized", echoed: req.headers.authorization ?? "" });
        }
        if (mode === "missingEnvelope") {
          const b = overviewBody();
          delete b.sources.rosterHealth;
          return json(200, b, { "x-request-id": "rid-1" });
        }
        return json(200, overviewBody(), { "x-request-id": "rid-1" });
      }
      json(404, { error: "not found" });
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, seen, close: () => new Promise((r) => server.close(r)) };
}

function ctxFor(stack, overrides = {}) {
  const masked = [];
  return {
    masked,
    ctx: {
      identityBase: stack.base,
      adminBase: stack.base,
      now: () => NOW,
      validate: () => ({ ok: true }),
      mask: (v) => masked.push(v),
      ...overrides,
    },
  };
}

async function failureOf(promise) {
  try {
    await promise;
  } catch (err) {
    assert.ok(err instanceof ProbeFailure, `expected a ProbeFailure, got ${err}`);
    return err.message;
  }
  assert.fail("expected the probe to fail");
}

function assertNoSecrets(text) {
  for (const canary of [ACCESS, REFRESH, ENV.PLATFORM_GATE_DISTRICT_PASSWORD, ENV.PLATFORM_GATE_DISTRICT_EMAIL, SECRET]) {
    assert.ok(!text.includes(canary), `output leaked a credential: ${text}`);
  }
}

describe("district-staging-probe: run-time district-admin bearer", () => {
  test("mints password -> TOTP, probes with that bearer, masks it, and signs the session out", async () => {
    const stack = await fixtureStack();
    try {
      const { ctx, masked } = ctxFor(stack);
      const line = await runProbe(ctx, ENV);
      assert.match(line, /^PASS district-staging-probe: 200 contract-valid overview/);
      assert.match(line, /bearer minted at run time/);
      assertNoSecrets(line);
      assert.equal(stack.seen.logins, 1);
      assert.equal(stack.seen.verifies, 1);
      assert.deepEqual(stack.seen.overviewAuth, [`Bearer ${ACCESS}`]);
      assert.deepEqual(stack.seen.logouts, [`refreshToken=${REFRESH}`]);
      assert.ok(masked.includes(ACCESS), "the access token must be masked as soon as it exists");
      assert.ok(masked.includes(REFRESH), "the refresh cookie must be masked too");
    } finally {
      await stack.close();
    }
  });

  test("a missing credential fails before any request, naming inputs, never values", async () => {
    for (const name of PROBE_INPUTS) {
      const stack = await fixtureStack();
      try {
        const env = { ...ENV, [name]: "" };
        assert.deepEqual(readProbeEnv(env).missing, [name]);
        const message = await failureOf(runProbe(ctxFor(stack).ctx, env));
        assert.match(message, new RegExp(`not provisioned: ${name}`));
        assertNoSecrets(message);
        assert.equal(stack.seen.logins, 0);
      } finally {
        await stack.close();
      }
    }
  });

  test("a stored bearer is no longer an input", () => {
    assert.ok(!PROBE_INPUTS.includes("STAGING_DISTRICT_ADMIN_TOKEN"));
    const { missing } = readProbeEnv({ STAGING_DISTRICT_ADMIN_TOKEN: ACCESS, STAGING_DISTRICT_TENANT_ID: TENANT });
    assert.deepEqual(missing, PROBE_INPUTS.filter((n) => n !== "STAGING_DISTRICT_TENANT_ID"));
  });

  for (const [mode, pattern, minted] of [
    ["emailMfa", /MFA method is email, not totp/, false],
    ["noMfa", /without MFA/, false],
    ["wrongRole", /signed in as SCHOOL_ADMIN, not DISTRICT_ADMIN/, true],
    ["wrongTenant", /does not belong to STAGING_DISTRICT_TENANT_ID/, true],
    ["overview401", /overview returned 401 \(want 200\)/, true],
    ["missingEnvelope", /per-source envelopes missing: rosterHealth/, true],
  ]) {
    test(`fails closed on ${mode}${minted ? " and still signs the minted session out" : ""}`, async () => {
      const stack = await fixtureStack(mode);
      try {
        const message = await failureOf(runProbe(ctxFor(stack).ctx, ENV));
        assert.match(message, pattern);
        assertNoSecrets(message);
        assert.deepEqual(stack.seen.logouts, minted ? [`refreshToken=${REFRESH}`] : []);
      } finally {
        await stack.close();
      }
    });
  }

  test("a wrong TOTP secret is refused at verify-mfa", async () => {
    const stack = await fixtureStack();
    try {
      const message = await failureOf(
        mintDistrictAdminToken(ctxFor(stack).ctx, { ...readProbeEnv(ENV), totpSecret: "KRSXG5DSNFXGOIDB" }),
      );
      assert.match(message, /MFA verification refused \(401/);
      assertNoSecrets(message);
    } finally {
      await stack.close();
    }
  });

  test("a contract violation fails and signs out", async () => {
    const stack = await fixtureStack();
    try {
      const { ctx } = ctxFor(stack, { validate: () => ({ ok: false, mismatches: ["sources: invalid_type"] }) });
      const message = await failureOf(runProbe(ctx, ENV));
      assert.match(message, /violates the DistrictOverview contract/);
      assert.equal(stack.seen.logouts.length, 1);
    } finally {
      await stack.close();
    }
  });

  test("the CLI fails closed and quietly when unprovisioned (no request, no value printed)", () => {
    const res = spawnSync(process.execPath, [PROBE], {
      encoding: "utf8",
      env: { PATH: process.env.PATH, GITHUB_ACTIONS: "true", PLATFORM_GATE_DISTRICT_PASSWORD: ENV.PLATFORM_GATE_DISTRICT_PASSWORD },
    });
    assert.equal(res.status, 1, res.stderr);
    assert.match(res.stderr, /FAIL district-staging-probe: not provisioned: PLATFORM_GATE_DISTRICT_EMAIL, PLATFORM_GATE_DISTRICT_TOTP_SECRET, STAGING_DISTRICT_TENANT_ID/);
    assertNoSecrets(res.stdout + res.stderr);
  });

  // The CLI end to end, as the workflow runs it: main() must hand the mask
  // hook to the mint under GitHub Actions and load the contract build by
  // path. Run from a copy of the probe beside a stub admin-contracts build so
  // the test needs no package build.
  test("the CLI under Actions masks the minted bearer before any other output and prints it nowhere else", async () => {
    const stack = await fixtureStack();
    const tree = mkdtempSync(join(tmpdir(), "district-probe-cli-"));
    try {
      const smoke = join(tree, "scripts", "smoke");
      const dist = join(tree, "packages", "admin-contracts", "dist");
      spawnSync("mkdir", ["-p", smoke, dist]);
      for (const f of ["district-staging-probe.mjs", "platform-login-gate.mjs"]) {
        writeFileSync(join(smoke, f), readFileSync(join(ROOT, "scripts", "smoke", f)));
      }
      writeFileSync(join(dist, "index.js"), "export function validateDistrictOverview() { return { ok: true, mismatches: [] }; }\n");
      const res = await new Promise((resolveRun) => {
        const child = spawn(process.execPath, [join(smoke, "district-staging-probe.mjs")], {
          env: { PATH: process.env.PATH, GITHUB_ACTIONS: "true", PROBE_BASE_URL: stack.base, PROBE_IDENTITY_BASE_URL: stack.base, ...ENV },
        });
        let stdout = "";
        let stderr = "";
        child.stdout.on("data", (c) => (stdout += c));
        child.stderr.on("data", (c) => (stderr += c));
        child.on("close", (status) => resolveRun({ status, stdout, stderr }));
      });
      assert.equal(res.status, 0, res.stderr);
      const lines = res.stdout.split("\n").filter(Boolean);
      assert.equal(lines[0], `::add-mask::${ACCESS}`, "the bearer is masked before any other output");
      assert.ok(lines.includes(`::add-mask::${REFRESH}`), "the refresh cookie is masked too");
      assert.match(lines.at(-1), /^PASS district-staging-probe: 200 contract-valid overview/);
      const unmasked = (res.stdout + res.stderr).split("\n").filter((l) => !l.startsWith("::add-mask::"));
      assertNoSecrets(unmasked.join("\n"));
      assert.deepEqual(stack.seen.overviewAuth, [`Bearer ${ACCESS}`]);
      assert.deepEqual(stack.seen.logouts, [`refreshToken=${REFRESH}`]);
    } finally {
      rmSync(tree, { recursive: true, force: true });
      await stack.close();
    }
  });

  test("the contract import names the admin-contracts build by path (scripts/ is not a workspace package)", () => {
    const src = readFileSync(PROBE, "utf8");
    assert.doesNotMatch(src, /from\s+["']@aivo\/admin-contracts["']/);
    assert.match(src, /"packages", "admin-contracts", "dist", "index\.js"/);
    const pkg = JSON.parse(readFileSync(join(ROOT, "packages", "admin-contracts", "package.json"), "utf8"));
    assert.equal(pkg.exports["."].import, "./dist/index.js");
  });
});

// ── deploy-staging.yml ──────────────────────────────────────────────────────

function loadJobs(file) {
  const res = spawnSync(
    PYTHON,
    ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(WORKFLOWS, file)],
    { encoding: "utf8" },
  );
  assert.equal(res.status, 0, res.stderr);
  return JSON.parse(res.stdout).jobs;
}

const job = loadJobs("deploy-staging.yml")["district-fixture-probe"];
const probeStep = job.steps.find((s) => typeof s.run === "string" && s.run.includes("scripts/smoke/district-staging-probe.mjs"));

describe("deploy-staging.yml district-fixture-probe (O34)", () => {
  test("no workflow reads a stored district-admin bearer", () => {
    for (const file of ["deploy-staging.yml", "deploy-production.yml", "reusable-smoke.yml", "e2e.yml"]) {
      if (!existsSync(join(WORKFLOWS, file))) continue;
      assert.doesNotMatch(readFileSync(join(WORKFLOWS, file), "utf8"), /STAGING_DISTRICT_ADMIN_TOKEN/, file);
    }
  });

  test("the probe's inputs come from the fixture variables and secrets", () => {
    for (const name of PROBE_INPUTS) assert.ok(job.env[name], `job env must set ${name}`);
    assert.equal(job.env.PLATFORM_GATE_DISTRICT_EMAIL, "${{ vars.STAGING_PLATFORM_GATE_DISTRICT_EMAIL }}");
    assert.equal(job.env.PLATFORM_GATE_DISTRICT_PASSWORD, "${{ secrets.STAGING_PLATFORM_GATE_DISTRICT_PASSWORD }}");
    assert.equal(job.env.PLATFORM_GATE_DISTRICT_TOTP_SECRET, "${{ secrets.STAGING_PLATFORM_GATE_DISTRICT_TOTP_SECRET }}");
    assert.equal(job.env.STAGING_DISTRICT_TENANT_ID, "${{ vars.STAGING_DISTRICT_TENANT_ID }}");
    assert.equal(job.env.PROBE_WAIVER, "${{ vars.DISTRICT_STAGING_PROBE_WAIVER }}");
    assert.equal(job.env.PROBE_NAMESPACE, "aivo-staging");
    assert.deepEqual([].concat(job.needs), ["smoke-backend"]);
    assert.ok(probeStep, "a step must run scripts/smoke/district-staging-probe.mjs");
    assert.ok(!("continue-on-error" in probeStep) && !("continue-on-error" in job));
  });

  // Execute the step exactly as Actions does (bash -e) with a stub `node`.
  function runStep(env, nodeExit = 0) {
    const dir = mkdtempSync(join(tmpdir(), "district-probe-step-"));
    try {
      const bin = join(dir, "bin");
      spawnSync("mkdir", ["-p", bin]);
      writeFileSync(join(bin, "node"), `#!/usr/bin/env bash\necho "$@" > "${dir}/node-called"\nexit ${nodeExit}\n`);
      chmodSync(join(bin, "node"), 0o755);
      const summary = join(dir, "summary.md");
      writeFileSync(summary, "");
      const script = join(dir, "step.sh");
      writeFileSync(script, probeStep.run);
      const res = spawnSync("bash", ["-e", script], {
        encoding: "utf8",
        env: { PATH: `${bin}:${process.env.PATH}`, GITHUB_STEP_SUMMARY: summary, ...env },
      });
      return {
        status: res.status,
        out: res.stdout + res.stderr,
        summary: readFileSync(summary, "utf8"),
        nodeArgs: existsSync(join(dir, "node-called")) ? readFileSync(join(dir, "node-called"), "utf8").trim() : null,
      };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  const creds = {
    PLATFORM_GATE_DISTRICT_EMAIL: ENV.PLATFORM_GATE_DISTRICT_EMAIL,
    PLATFORM_GATE_DISTRICT_PASSWORD: ENV.PLATFORM_GATE_DISTRICT_PASSWORD,
    PLATFORM_GATE_DISTRICT_TOTP_SECRET: SECRET,
    STAGING_DISTRICT_TENANT_ID: TENANT,
  };

  test("unprovisioned and unwaived: fails closed without running the probe", () => {
    const r = runStep({ PROBE_WAIVER: "" });
    assert.equal(r.status, 1);
    assert.match(r.out, /::error title=District staging probe unprovisioned::/);
    assert.equal(r.nodeArgs, null);
  });

  for (const name of ["PLATFORM_GATE_DISTRICT_EMAIL", "PLATFORM_GATE_DISTRICT_PASSWORD", "PLATFORM_GATE_DISTRICT_TOTP_SECRET"]) {
    test(`one missing credential (${name}) without a waiver fails closed`, () => {
      const r = runStep({ ...creds, [name]: "" });
      assert.equal(r.status, 1);
      assert.match(r.out, /::error title=District staging probe unprovisioned::/);
      assert.equal(r.nodeArgs, null);
      assertNoSecrets(r.out);
    });
  }

  test("only the literal waiver value waives, and it waives loudly", () => {
    const waived = runStep({ PROBE_WAIVER: "pending-fixture-provisioning" });
    assert.equal(waived.status, 0);
    assert.match(waived.out, /::warning title=District staging probe WAIVED::/);
    assert.match(waived.summary, /District staging probe: WAIVED \(loud\)/);
    assert.equal(waived.nodeArgs, null);
    for (const other of ["true", "1", "pending", "Pending-Fixture-Provisioning"]) {
      const r = runStep({ PROBE_WAIVER: other });
      assert.equal(r.status, 1, `waiver value ${other} must not waive`);
    }
  });

  test("provisioned: runs the probe (even with the waiver still set) and propagates its verdict", () => {
    const ok = runStep({ ...creds, PROBE_WAIVER: "pending-fixture-provisioning" });
    assert.equal(ok.status, 0);
    assert.equal(ok.nodeArgs, "scripts/smoke/district-staging-probe.mjs");
    assert.doesNotMatch(ok.out, /WAIVED/);
    const failed = runStep(creds, 1);
    assert.equal(failed.status, 1);
    assertNoSecrets(ok.out + failed.out);
  });
});
