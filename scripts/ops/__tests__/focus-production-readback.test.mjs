/**
 * DV-3: the Focus production read-back resolves the deployed flag values the
 * way the kubelet does, lists the tenant overrides that turn focusSessions on,
 * and is read-only by construction: only `get deployment|configmap`, one
 * SELECT in a READ ONLY transaction, no Secret reads, no URL in output.
 * Every case runs against fixture inputs; nothing touches a real cluster or DB.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  OVERRIDES_SQL,
  assertReadOnlyKubectl,
  assertReadOnlySql,
  formatReport,
  parseArgs,
  pgEnvFromUrl,
  readback,
  resolveContainerVar,
} from "../focus-production-readback.mjs";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "..", "focus-production-readback.mjs");
const DB_URL = "postgres://readonly:s3cr3t-pw@db.internal:5432/identity?sslmode=require";

const webDeployment = {
  spec: {
    template: {
      spec: {
        containers: [
          {
            name: "app",
            envFrom: [
              { secretRef: { name: "aivo-common-env" } },
              { configMapRef: { name: "aivo-svc-urls" } },
              { configMapRef: { name: "aivo-web-flags-7h2k" } },
            ],
            env: [{ name: "STRIPE_PRICE_PRO_TRIAL30", value: "price_x" }],
          },
        ],
      },
    },
  },
};
const billingDeployment = {
  spec: {
    template: {
      spec: {
        containers: [
          {
            name: "billing-svc",
            envFrom: [{ configMapRef: { name: "aivo-svc-urls" } }, { secretRef: { name: "billing-svc-secrets" } }],
            env: [
              { name: "AIVO_FEATURE_FOCUS_SESSIONS", value: "false" },
              { name: "STRIPE_SECRET_KEY", valueFrom: { secretKeyRef: { name: "billing-svc-secrets", key: "STRIPE_SECRET_KEY" } } },
            ],
          },
        ],
      },
    },
  },
};
const configMaps = {
  "aivo-svc-urls": { data: { IDENTITY_URL: "http://identity" } },
  "aivo-web-flags-7h2k": { data: { AIVO_FEATURE_FOCUS_SESSIONS: "false", AIVO_FEATURE_FOCUS_SESSION_V2_PROTOCOL: "true" } },
};
const psqlRows = [
  // A row as an older query shape would return it, with a person-like tenant name: never printed.
  JSON.stringify({ tenantId: "11111111-1111-1111-1111-111111111111", tenantType: "B2C_FAMILY", tenantName: "Jane Doe's Family", focusSessions: true }),
  JSON.stringify({ tenantId: "22222222-2222-2222-2222-222222222222", tenantType: "DISTRICT", focusSessions: false }),
].join("\n");

function fakeRun({ deployments = { "web-learner": webDeployment, "billing-svc": billingDeployment }, psqlOut = psqlRows } = {}) {
  const calls = [];
  const run = async (cmd, args, opts = {}) => {
    calls.push({ cmd, args, env: opts.env ?? {} });
    if (cmd === "kubectl") {
      const kind = args[args.indexOf("get") + 1];
      const name = args[args.indexOf("get") + 2];
      const src = kind === "deployment" ? deployments : configMaps;
      if (!src[name]) return { code: 1, stdout: "", stderr: `Error from server (NotFound): ${kind}s "${name}" not found` };
      return { code: 0, stdout: JSON.stringify(src[name]), stderr: "" };
    }
    if (cmd === "psql") return { code: 0, stdout: psqlOut + "\n", stderr: "" };
    throw new Error(`unexpected ${cmd}`);
  };
  return { run, calls };
}

const opts = (over = {}) => ({ ...parseArgs(["--context", "prod-ctx"]), ...over });

test("prints the deployed AIVO_FEATURE_FOCUS_SESSIONS and AIVO_KILL_FOCUS for web and billing", async () => {
  const { run } = fakeRun();
  const report = await readback(opts(), { run, env: {} });
  assert.deepEqual(report.kube.web.flags.AIVO_FEATURE_FOCUS_SESSIONS, {
    value: "false",
    source: "configmap aivo-web-flags-7h2k",
    effective: false,
  });
  // aivo-common-env is a Secret listed BEFORE the flags configmap, so it cannot override it.
  assert.equal(report.kube.web.flags.AIVO_FEATURE_FOCUS_SESSIONS.unresolved, undefined);
  assert.equal(report.kube.web.flags.AIVO_KILL_FOCUS.value, null);
  assert.equal(report.kube.web.flags.AIVO_KILL_FOCUS.effective, false);
  assert.deepEqual(report.kube.web.flags.AIVO_KILL_FOCUS.unresolved, ["secret aivo-common-env"]);
  assert.equal(report.kube.billing.container, "billing-svc");
  assert.deepEqual(report.kube.billing.flags.AIVO_FEATURE_FOCUS_SESSIONS, { value: "false", source: "env", effective: false });
  const text = formatReport(report);
  assert.match(text, /web \(web-learner, container app\):\n {4}AIVO_FEATURE_FOCUS_SESSIONS = "false" → off \[configmap aivo-web-flags-7h2k\]/);
  assert.match(text, /AIVO_KILL_FOCUS = \(unset\) → off \[unset; could also be set by secret aivo-common-env \(not read\)\]/);
  assert.match(text, /billing \(billing-svc, container billing-svc\):\n {4}AIVO_FEATURE_FOCUS_SESSIONS = "false" → off \[env\]/);
});

test("kubelet precedence: explicit env beats envFrom, and a later envFrom source beats an earlier one", () => {
  const cms = new Map([
    ["a", { value: { data: { AIVO_FEATURE_FOCUS_SESSIONS: "true" } } }],
    ["b", { value: { data: { AIVO_FEATURE_FOCUS_SESSIONS: "false" } } }],
  ]);
  const later = { envFrom: [{ configMapRef: { name: "a" } }, { configMapRef: { name: "b" } }] };
  assert.equal(resolveContainerVar(later, cms, "AIVO_FEATURE_FOCUS_SESSIONS").value, "false");
  const explicit = { ...later, env: [{ name: "AIVO_FEATURE_FOCUS_SESSIONS", value: "1" }] };
  assert.deepEqual(resolveContainerVar(explicit, cms, "AIVO_FEATURE_FOCUS_SESSIONS"), { value: "1", source: "env" });
  const secretAfter = { envFrom: [{ configMapRef: { name: "a" } }, { secretRef: { name: "s" } }] };
  assert.deepEqual(resolveContainerVar(secretAfter, cms, "AIVO_FEATURE_FOCUS_SESSIONS"), {
    value: "true",
    source: "configmap a",
    unresolved: ["secret s"],
  });
  const fromKey = { env: [{ name: "AIVO_KILL_FOCUS", valueFrom: { configMapKeyRef: { name: "a", key: "AIVO_FEATURE_FOCUS_SESSIONS" } } }] };
  assert.equal(resolveContainerVar(fromKey, cms, "AIVO_KILL_FOCUS").value, "true");
});

test("lists only the tenant overrides that turn focusSessions ON, inside a READ ONLY transaction, without the URL anywhere", async () => {
  const { run, calls } = fakeRun();
  const report = await readback(opts({ context: null }), { run, env: { FOCUS_READBACK_DATABASE_URL: DB_URL } });
  assert.equal(report.kube, undefined);
  assert.deepEqual(report.tenantOverrides, {
    enabling: [{ tenantId: "11111111-1111-1111-1111-111111111111", tenantType: "B2C_FAMILY", focusSessions: true }],
    overridesTotal: 2,
  });
  assert.equal(calls.length, 1);
  const [psql] = calls;
  assert.equal(psql.cmd, "psql");
  assert.ok(!psql.args.join(" ").includes("s3cr3t-pw") && !psql.args.join(" ").includes("postgres://"), "URL never in argv");
  assert.equal(psql.env.PGOPTIONS, "-c default_transaction_read_only=on");
  assert.equal(psql.env.PGPASSWORD, "s3cr3t-pw");
  assert.equal(psql.env.PGSSLMODE, "require");
  assert.ok(psql.args.includes(OVERRIDES_SQL));
  const out = formatReport(report) + JSON.stringify(report);
  assert.ok(!out.includes("Jane Doe") && !OVERRIDES_SQL.includes("t.name"), "no tenant names in the query or the output");
  assert.ok(!out.includes("s3cr3t-pw") && !out.includes("db.internal"), "no connection detail in output");
  assert.match(formatReport(report), /tenant overrides turning focusSessions ON: 1 \(of 2 focusSessions overrides\)\n {4}11111111-1111-1111-1111-111111111111 \(B2C_FAMILY\)/);
});

test("read-only by construction: only get deployment|configmap, never a Secret, never a write", async () => {
  const { run, calls } = fakeRun();
  await readback(opts(), { run, env: { FOCUS_READBACK_DATABASE_URL: DB_URL } });
  const kubectl = calls.filter((c) => c.cmd === "kubectl");
  assert.ok(kubectl.length >= 4);
  for (const c of kubectl) {
    assert.equal(c.args[c.args.indexOf("get") - 0], "get");
    assert.ok(["deployment", "configmap"].includes(c.args[c.args.indexOf("get") + 1]), c.args.join(" "));
    assert.ok(c.args.includes("prod-ctx") && c.args.includes("aivo-prod"));
  }
  assert.ok(!kubectl.some((c) => c.args.includes("secret") || c.args.includes("secrets")));
  for (const bad of [
    ["--context", "c", "-n", "n", "get", "secret", "billing-svc-secrets", "-o", "json"],
    ["--context", "c", "-n", "n", "patch", "deployment", "web-learner"],
    ["--context", "c", "set", "env", "deployment/web-learner", "AIVO_KILL_FOCUS=1"],
    ["--context", "c", "get", "deployment"],
  ]) {
    assert.throws(() => assertReadOnlyKubectl(bad), /refusing kubectl/);
  }
  assert.doesNotThrow(() => assertReadOnlySql(OVERRIDES_SQL));
  assert.throws(() => assertReadOnlySql("BEGIN TRANSACTION READ ONLY; UPDATE district_settings SET feature_overrides = '{}'; ROLLBACK;"), /writes/);
  assert.throws(() => assertReadOnlySql("SELECT 1;"), /read-only transaction/);
});

test("argument handling: the URL is never accepted on argv; at least one source is required", async () => {
  assert.throws(() => parseArgs(["--database-url", DB_URL]), /environment variable/);
  assert.throws(() => parseArgs([`--database-url=${DB_URL}`]), /environment variable/);
  assert.throws(() => parseArgs(["--bogus"]), /unknown argument/);
  await assert.rejects(readback(parseArgs([]), { run: fakeRun().run, env: {} }), /--context/);
  assert.deepEqual(pgEnvFromUrl("postgresql://u@h/db"), { PGHOST: "h", PGUSER: "u", PGDATABASE: "db" });
  assert.throws(() => pgEnvFromUrl("mysql://u@h/db"), /postgres/);
});

test("a deployment that cannot be read is an ERROR line and a non-zero exit, never a guessed value", async () => {
  const { run } = fakeRun({ deployments: { "web-learner": webDeployment } });
  const report = await readback(opts(), { run, env: {} });
  assert.match(report.kube.billing.error, /kubectl get deployment billing-svc failed \(exit 1\)/);
  assert.match(formatReport(report), /billing \(billing-svc\): ERROR/);
});

test("CLI end to end against fixture kubectl/psql binaries on PATH", () => {
  const dir = mkdtempSync(join(tmpdir(), "focus-readback-"));
  const log = join(dir, "calls.log");
  const fixtures = join(dir, "fixtures.json");
  writeFileSync(fixtures, JSON.stringify({ deployment: { "web-learner": webDeployment, "billing-svc": billingDeployment }, configmap: configMaps }));
  const fake = (name, body) => {
    const p = join(dir, name);
    writeFileSync(p, `#!/usr/bin/env node\n${body}\n`);
    chmodSync(p, 0o755);
  };
  fake(
    "kubectl",
    `const fs=require("fs");const a=process.argv.slice(2);fs.appendFileSync(${JSON.stringify(log)},"kubectl "+a.join(" ")+"\\n");
const i=a.indexOf("get");const f=JSON.parse(fs.readFileSync(${JSON.stringify(fixtures)},"utf8"));const v=(f[a[i+1]]||{})[a[i+2]];
if(!v){process.stderr.write("not found");process.exit(1)}process.stdout.write(JSON.stringify(v));`,
  );
  fake(
    "psql",
    `const fs=require("fs");fs.appendFileSync(${JSON.stringify(log)},"psql "+process.argv.slice(2).join(" ")+" PGOPTIONS="+process.env.PGOPTIONS+"\\n");
process.stdout.write(${JSON.stringify(psqlRows)}+"\\n");`,
  );
  const res = spawnSync(process.execPath, [SCRIPT, "--context", "prod-ctx"], {
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, FOCUS_READBACK_DATABASE_URL: DB_URL },
    encoding: "utf8",
  });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /web \(web-learner, container app\):/);
  assert.match(res.stdout, /tenant overrides turning focusSessions ON: 1/);
  assert.ok(!res.stdout.includes("s3cr3t-pw") && !res.stderr.includes("s3cr3t-pw"));
  const calls = readFileSync(log, "utf8").trim().split("\n");
  assert.ok(calls.every((c) => / get (deployment|configmap) /.test(c) || c.startsWith("psql ")), calls.join("\n"));
  assert.ok(calls.some((c) => c.includes("PGOPTIONS=-c default_transaction_read_only=on")));
  assert.ok(!calls.join("\n").includes("s3cr3t-pw"));
});
