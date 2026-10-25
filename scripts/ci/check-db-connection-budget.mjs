#!/usr/bin/env node
/**
 * check-db-connection-budget.mjs — B14 / G-009: the fleet's Postgres
 * connection math must fit under the pooler, structurally, in CI.
 *
 * What it proves, per environment (production, staging):
 *   1. Σ over every @aivo/db service of (effective HPA maxReplicas ×
 *      effective PG_POOL_MAX) ≤ the pooler's max_client_conn. The service
 *      list is derived from services/<svc>/package.json carrying a runtime
 *      dependency on "@aivo/db" (24 at the time of writing), never from a
 *      hard-coded list. Effective values resolve the way the deploy does:
 *      values-<env>-<svc>.yaml overrides values-<env>.yaml; a service whose
 *      values never set PG_POOL_MAX counts at the CODE default of 10
 *      (packages/db/src/index.ts) — the honest number, and usually the bug.
 *   2. The pooler's server-side pool (default_pool_size × pooler instances)
 *      ≤ 180, keeping ≥ 20 direct connections of headroom under
 *      max_connections=200 for migrations/ops.
 *   3. PG_POOLER=transaction is set in the shared env, so postgres.js runs
 *      with prepare:false behind the transaction pooler.
 *   4. The two D-02 pooler variants (Case A: CNPG Pooler in
 *      infra/terraform/envs/<env>/main.tf; Case B: standalone PgBouncer in
 *      infra/k8s/base/pgbouncer/pgbouncer.yaml, production only) agree on
 *      max_client_conn, so the budget holds whichever one the operator
 *      applies.
 *
 * Usage: node scripts/ci/check-db-connection-budget.mjs [--root <dir>]
 * Exit 0 when every environment fits; exit 1 with the arithmetic otherwise.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SELF), "..", "..");

const args = process.argv.slice(2);
const rootIdx = args.indexOf("--root");
const ROOT = rootIdx >= 0 ? path.resolve(args[rootIdx + 1]) : DEFAULT_ROOT;

/** Code default when no helm values set PG_POOL_MAX (packages/db createDb). */
const CODE_DEFAULT_POOL_MAX = 10;
/** Server-side ceiling: pooler backends must leave direct headroom under max_connections=200. */
const SERVER_POOL_LIMIT = 180;

const failures = [];

// ---------------------------------------------------------------------------
// Minimal YAML scalar extraction — the values files use a consistent style
// (the repo's CI gates parse them the same way; no yaml dependency at root).
// Supports: top-level `key:` blocks, one nesting level of `  key: value`,
// quoted or bare scalars, full-line and trailing comments.
// ---------------------------------------------------------------------------
function yamlScalars(file) {
  const out = {}; // { "<top>.<key>": "value", "<top>": "value" }
  if (!fs.existsSync(file)) return null;
  let top = null;
  for (const raw of fs.readFileSync(file, "utf8").split("\n")) {
    if (/^\s*#/.test(raw) || !raw.trim()) continue;
    const topMatch = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(raw);
    if (topMatch) {
      top = topMatch[1];
      const v = scalar(topMatch[2]);
      if (v !== null) out[top] = v;
      continue;
    }
    const nested = /^ {2}([A-Za-z_][\w-]*):\s*(.*)$/.exec(raw);
    if (nested && top) {
      const v = scalar(nested[2]);
      if (v !== null) out[`${top}.${nested[1]}`] = v;
    }
  }
  return out;
}

function scalar(rest) {
  let v = rest.trim();
  if (!v) return null;
  // strip trailing comment on a bare scalar
  if (!v.startsWith('"') && !v.startsWith("'")) v = v.replace(/\s+#.*$/, "").trim();
  if (v.startsWith('"') && v.includes('"', 1)) return v.slice(1, v.indexOf('"', 1));
  if (v.startsWith("'") && v.includes("'", 1)) return v.slice(1, v.indexOf("'", 1));
  return v || null;
}

function int(v, fallback = null) {
  const n = Number.parseInt(String(v), 10);
  return Number.isFinite(n) ? n : fallback;
}

// ---------------------------------------------------------------------------
// 1. The @aivo/db service list (derived, never hard-coded).
// ---------------------------------------------------------------------------
const servicesDir = path.join(ROOT, "services");
const dbServices = [];
for (const name of fs.existsSync(servicesDir) ? fs.readdirSync(servicesDir).sort() : []) {
  const pkgFile = path.join(servicesDir, name, "package.json");
  if (!fs.existsSync(pkgFile)) continue;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
    if (pkg.dependencies && Object.hasOwn(pkg.dependencies, "@aivo/db")) dbServices.push(name);
  } catch {
    failures.push(`${pkgFile}: unparseable package.json`);
  }
}
if (dbServices.length === 0) {
  failures.push(`found no services depending on @aivo/db under ${servicesDir} — detector broken?`);
}

// ---------------------------------------------------------------------------
// 2. Pooler limits — both D-02 variants, which must agree.
// ---------------------------------------------------------------------------
function poolerFromTerraform(env) {
  const file = path.join(ROOT, "infra", "terraform", "envs", env, "main.tf");
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  const block = /pooler\s*=\s*{([^}]*)}/.exec(text);
  if (!block) return null;
  const get = (key) => {
    const m = new RegExp(`${key}\\s*=\\s*(\\d+)`).exec(block[1]);
    return m ? Number(m[1]) : null;
  };
  return {
    source: path.relative(ROOT, file),
    instances: get("instances"),
    defaultPoolSize: get("default_pool_size"),
    maxClientConn: get("max_client_conn"),
  };
}

function poolerFromK8s() {
  const file = path.join(ROOT, "infra", "k8s", "base", "pgbouncer", "pgbouncer.yaml");
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  const envVal = (name) => {
    const m = new RegExp(`name:\\s*${name}\\s*\\n\\s*value:\\s*"(\\d+)"`).exec(text);
    return m ? Number(m[1]) : null;
  };
  const replicas = /replicas:\s*(\d+)/.exec(text);
  const poolMode = /name:\s*POOL_MODE\s*\n\s*value:\s*"(\w+)"/.exec(text);
  return {
    source: path.relative(ROOT, file),
    instances: replicas ? Number(replicas[1]) : null,
    defaultPoolSize: envVal("DEFAULT_POOL_SIZE"),
    maxClientConn: envVal("MAX_CLIENT_CONN"),
    poolMode: poolMode ? poolMode[1] : null,
  };
}

// ---------------------------------------------------------------------------
// 3. Per-environment budget.
// ---------------------------------------------------------------------------
const valuesDir = path.join(ROOT, "infra", "helm", "aivo-service");

function checkEnvironment(env) {
  const shared = yamlScalars(path.join(valuesDir, `values-${env}.yaml`));
  if (!shared) {
    failures.push(`${env}: missing infra/helm/aivo-service/values-${env}.yaml`);
    return;
  }
  const sharedMaxReplicas = int(shared["autoscaling.maxReplicas"]);
  const sharedPoolMax = int(shared["env.PG_POOL_MAX"], CODE_DEFAULT_POOL_MAX);
  if (sharedMaxReplicas === null) {
    failures.push(`${env}: autoscaling.maxReplicas not found in values-${env}.yaml`);
    return;
  }
  if (shared["env.PG_POOLER"] !== "transaction") {
    failures.push(
      `${env}: env.PG_POOLER must be "transaction" in values-${env}.yaml — ` +
        `postgres.js prepared statements break behind the transaction pooler (createDb prepare:false gate)`,
    );
  }

  let sum = 0;
  const rows = [];
  for (const svc of dbServices) {
    const per = yamlScalars(path.join(valuesDir, `values-${env}-${svc}.yaml`)) ?? {};
    const maxReplicas = int(per["autoscaling.maxReplicas"], sharedMaxReplicas);
    const poolMax = int(per["env.PG_POOL_MAX"], sharedPoolMax);
    sum += maxReplicas * poolMax;
    rows.push({ svc, maxReplicas, poolMax, budget: maxReplicas * poolMax });
  }

  const variants = [];
  const tf = poolerFromTerraform(env);
  if (tf) variants.push({ name: `Case A (CNPG Pooler, ${tf.source})`, ...tf });
  if (env === "production") {
    const k8s = poolerFromK8s();
    if (k8s) {
      variants.push({ name: `Case B (standalone PgBouncer, ${k8s.source})`, ...k8s });
      if (k8s.poolMode !== "transaction") {
        failures.push(`${env}: Case B POOL_MODE is "${k8s.poolMode}", expected "transaction"`);
      }
    }
  }
  if (variants.length === 0) {
    failures.push(`${env}: no pooler variant found (terraform pooler block or infra/k8s/base/pgbouncer)`);
    return;
  }

  const conns = new Set(variants.map((v) => v.maxClientConn));
  if (conns.size > 1) {
    failures.push(
      `${env}: the D-02 pooler variants disagree on max_client_conn: ` +
        variants.map((v) => `${v.name}=${v.maxClientConn}`).join(", "),
    );
  }

  for (const v of variants) {
    if (v.maxClientConn === null || v.defaultPoolSize === null || v.instances === null) {
      failures.push(`${env}: ${v.name} is missing max_client_conn / default_pool_size / instances`);
      continue;
    }
    if (sum > v.maxClientConn) {
      const worst = rows.sort((a, b) => b.budget - a.budget).slice(0, 5);
      failures.push(
        `${env}: Σ(maxReplicas × PG_POOL_MAX) = ${sum} over ${rows.length} @aivo/db services ` +
          `exceeds ${v.name} max_client_conn=${v.maxClientConn}. ` +
          `Largest: ${worst.map((r) => `${r.svc}=${r.maxReplicas}×${r.poolMax}`).join(", ")}. ` +
          `Lower PG_POOL_MAX / maxReplicas in infra/helm/aivo-service, or raise max_client_conn in BOTH variants.`,
      );
    }
    const serverPool = v.defaultPoolSize * v.instances;
    if (serverPool > SERVER_POOL_LIMIT) {
      failures.push(
        `${env}: ${v.name} server pool default_pool_size×instances = ${v.defaultPoolSize}×${v.instances} = ` +
          `${serverPool} exceeds ${SERVER_POOL_LIMIT} (must leave direct headroom under max_connections=200)`,
      );
    }
  }

  console.log(
    `${env}: ${rows.length} @aivo/db services, Σ(maxReplicas × PG_POOL_MAX) = ${sum} ` +
      `(limit ${variants.map((v) => v.maxClientConn).join("/")}), server pool ` +
      variants.map((v) => `${v.defaultPoolSize}×${v.instances}`).join(" / ") +
      ` (limit ${SERVER_POOL_LIMIT})`,
  );
}

checkEnvironment("production");
checkEnvironment("staging");

if (failures.length > 0) {
  console.error(`\n${path.relative(ROOT, SELF)}: DB connection budget FAILED:`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log("db connection budget: OK");
