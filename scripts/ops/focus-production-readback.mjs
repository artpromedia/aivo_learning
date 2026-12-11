#!/usr/bin/env node
/**
 * focus-production-readback.mjs — STRICTLY READ-ONLY read-back of the Focus
 * rollout actually deployed (docs/focus/rollout.md).
 *
 * Prints, for the web and billing deployments, the value each pod would see
 * for AIVO_FEATURE_FOCUS_SESSIONS and AIVO_KILL_FOCUS (explicit env beats
 * envFrom; a later envFrom entry beats an earlier one, as Kubernetes resolves
 * them), and every tenant override in district_settings.feature_overrides
 * that turns focusSessions on.
 *
 * Read-only by construction:
 *   - kubectl runs only `get deployment` and `get configmap`; any other verb,
 *     and any read of a Secret, is refused before it runs. A value that only a
 *     Secret could supply is reported as "set by secret <name>, not read".
 *   - psql runs one SELECT inside BEGIN TRANSACTION READ ONLY, with
 *     default_transaction_read_only=on as a second lock, and ROLLBACK.
 *   - Nothing but the two flag values and override rows is printed. The
 *     database URL is taken from an environment variable (never argv, never
 *     printed) and scrubbed from any error text.
 *
 * Usage (operator, at run time — never from CI):
 *   node scripts/ops/focus-production-readback.mjs --context <kube-context> \
 *     [--namespace aivo-prod] [--web-deployment web-learner] \
 *     [--billing-deployment billing-svc] [--json]
 *   FOCUS_READBACK_DATABASE_URL=postgres://… \
 *     node scripts/ops/focus-production-readback.mjs [--database-url-env NAME]
 * Either source alone is enough; with both, both sections print.
 */
import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";

export const FOCUS_FLAG_VARS = ["AIVO_FEATURE_FOCUS_SESSIONS", "AIVO_KILL_FOCUS"];
const TRUTHY = new Set(["1", "true", "yes", "on"]);
const FALSY = new Set(["0", "false", "no", "off", ""]);
const READ_ONLY_KINDS = new Set(["deployment", "configmap"]);

export const DEFAULTS = {
  namespace: "aivo-prod",
  webDeployment: "web-learner",
  billingDeployment: "billing-svc",
  databaseUrlEnv: "FOCUS_READBACK_DATABASE_URL",
};

export const OVERRIDES_SQL = [
  "BEGIN TRANSACTION READ ONLY;",
  "SELECT json_build_object('tenantId', ds.tenant_id::text, 'tenantType', t.type, 'focusSessions', ds.feature_overrides->'focusSessions')",
  "FROM district_settings ds LEFT JOIN tenants t ON t.id = ds.tenant_id",
  "WHERE ds.feature_overrides ? 'focusSessions' ORDER BY ds.tenant_id;",
  "ROLLBACK;",
].join(" ");

export function parseArgs(argv) {
  const out = { ...DEFAULTS, context: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (!v || v.startsWith("--")) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === "--context") out.context = next();
    else if (a === "--namespace") out.namespace = next();
    else if (a === "--web-deployment") out.webDeployment = next();
    else if (a === "--billing-deployment") out.billingDeployment = next();
    else if (a === "--database-url-env") out.databaseUrlEnv = next();
    else if (a === "--json") out.json = true;
    else if (a === "--database-url" || a.startsWith("--database-url=")) {
      throw new Error("pass the database URL through an environment variable (--database-url-env), never argv");
    } else throw new Error(`unknown argument: ${a}`);
  }
  return out;
}

/** How a flag value reads, with the same vocabulary as @aivo/feature-flags readBooleanFromSource. */
export function interpretBoolean(raw, defaultValue) {
  if (raw === undefined || raw === null) return defaultValue;
  const n = String(raw).trim().toLowerCase();
  if (TRUTHY.has(n)) return true;
  if (FALSY.has(n)) return false;
  return defaultValue;
}

/** Refuse anything but `kubectl … get deployment|configmap …`. */
export function assertReadOnlyKubectl(args) {
  const valueFlags = new Set(["--context", "-n", "--namespace", "-o", "--output"]);
  const positional = [];
  for (let j = 0; j < args.length; j++) {
    if (valueFlags.has(args[j])) {
      j++;
      continue;
    }
    if (!args[j].startsWith("-")) positional.push(args[j]);
  }
  if (positional[0] !== "get" || !READ_ONLY_KINDS.has(positional[1]) || positional.length !== 3) {
    throw new Error(`refusing kubectl ${positional.join(" ")}: only get deployment|configmap <name> is allowed`);
  }
}

export function assertReadOnlySql(sql) {
  if (!sql.startsWith("BEGIN TRANSACTION READ ONLY;") || !sql.trimEnd().endsWith("ROLLBACK;")) {
    throw new Error("refusing SQL outside a read-only transaction");
  }
  if (/\b(insert|update|delete|alter|drop|truncate|create|grant|revoke|copy)\b/i.test(sql.replace(/'[^']*'/g, ""))) {
    throw new Error("refusing SQL that writes");
  }
}

/** Strip anything that looks like a connection string (and the given URL) from text. */
export function scrub(text, secret) {
  let out = String(text ?? "");
  if (secret) out = out.split(secret).join("<redacted>");
  return out.replace(/postgres(?:ql)?:\/\/\S+/gi, "<redacted>");
}

function defaultRun(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { maxBuffer: 16 * 1024 * 1024, env: { ...process.env, ...(opts.env ?? {}) } }, (err, stdout, stderr) => {
      resolve({ code: err ? (typeof err.code === "number" ? err.code : 1) : 0, stdout: String(stdout), stderr: String(stderr) });
    });
  });
}

async function kubectlJson(run, ctx, kind, name) {
  const args = ["--context", ctx.context, "-n", ctx.namespace, "get", kind, name, "-o", "json"];
  assertReadOnlyKubectl(args);
  const res = await run("kubectl", args);
  if (res.code !== 0) return { error: `kubectl get ${kind} ${name} failed (exit ${res.code}): ${scrub(res.stderr).trim().split("\n")[0] ?? ""}` };
  try {
    return { value: JSON.parse(res.stdout) };
  } catch {
    return { error: `kubectl get ${kind} ${name} returned non-JSON output` };
  }
}

/**
 * Resolve one env var for a container the way the kubelet does: explicit
 * `env` wins; otherwise the LAST envFrom source that defines it. Secret
 * sources are never read: if one could supply (or override) the value, the
 * report names it instead.
 */
export function resolveContainerVar(container, configMaps, name) {
  const explicit = (container.env ?? []).find((e) => e.name === name);
  if (explicit) {
    if (explicit.value !== undefined) return { value: explicit.value, source: "env" };
    const cmRef = explicit.valueFrom?.configMapKeyRef;
    if (cmRef) {
      const cm = configMaps.get(cmRef.name);
      if (cm?.error) return { value: null, source: `configmap ${cmRef.name} unreadable`, unresolved: [cm.error] };
      const v = cm?.value?.data?.[cmRef.key];
      return { value: v ?? null, source: `configmap ${cmRef.name} key ${cmRef.key}` };
    }
    if (explicit.valueFrom?.secretKeyRef) {
      return { value: null, source: `secret ${explicit.valueFrom.secretKeyRef.name}, not read`, unresolved: [`secret ${explicit.valueFrom.secretKeyRef.name}`] };
    }
    return { value: null, source: "env valueFrom (not a literal)", unresolved: ["valueFrom"] };
  }
  const unresolved = [];
  const sources = [...(container.envFrom ?? [])].reverse();
  for (const src of sources) {
    const prefix = src.prefix ?? "";
    if (prefix && !name.startsWith(prefix)) continue;
    const key = name.slice(prefix.length);
    if (src.secretRef) {
      unresolved.push(`secret ${src.secretRef.name}`);
      continue;
    }
    if (src.configMapRef) {
      const cm = configMaps.get(src.configMapRef.name);
      if (cm?.error) {
        unresolved.push(`configmap ${src.configMapRef.name} unreadable`);
        continue;
      }
      const data = cm?.value?.data ?? {};
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        return { value: data[key], source: `configmap ${src.configMapRef.name}`, ...(unresolved.length ? { unresolved } : {}) };
      }
    }
  }
  return { value: null, source: "unset", ...(unresolved.length ? { unresolved } : {}) };
}

function configMapNames(container) {
  const names = new Set();
  for (const src of container.envFrom ?? []) if (src.configMapRef?.name) names.add(src.configMapRef.name);
  for (const e of container.env ?? []) if (e.valueFrom?.configMapKeyRef?.name) names.add(e.valueFrom.configMapKeyRef.name);
  return [...names];
}

export async function readDeploymentFlags(run, ctx, deploymentName) {
  const dep = await kubectlJson(run, ctx, "deployment", deploymentName);
  if (dep.error) return { deployment: deploymentName, error: dep.error };
  const containers = dep.value?.spec?.template?.spec?.containers ?? [];
  const container = containers.find((c) => c.name === "app") ?? containers[0];
  if (!container) return { deployment: deploymentName, error: "deployment has no containers" };
  const configMaps = new Map();
  for (const name of configMapNames(container)) configMaps.set(name, await kubectlJson(run, ctx, "configmap", name));
  const flags = {};
  for (const v of FOCUS_FLAG_VARS) {
    const r = resolveContainerVar(container, configMaps, v);
    flags[v] = { ...r, effective: interpretBoolean(r.value, false) };
  }
  return { deployment: deploymentName, container: container.name, flags };
}

/** libpq environment for a postgres:// URL, so the URL never reaches argv. */
export function pgEnvFromUrl(databaseUrl) {
  let u;
  try {
    u = new URL(databaseUrl);
  } catch {
    throw new Error("the database URL is not a valid URL");
  }
  if (u.protocol !== "postgres:" && u.protocol !== "postgresql:") throw new Error("the database URL must be postgres:// or postgresql://");
  const env = {};
  if (u.hostname) env.PGHOST = decodeURIComponent(u.hostname);
  if (u.port) env.PGPORT = u.port;
  if (u.username) env.PGUSER = decodeURIComponent(u.username);
  if (u.password) env.PGPASSWORD = decodeURIComponent(u.password);
  const db = decodeURIComponent(u.pathname.replace(/^\//, ""));
  if (db) env.PGDATABASE = db;
  const sslmode = u.searchParams.get("sslmode");
  if (sslmode) env.PGSSLMODE = sslmode;
  return env;
}

export async function readTenantOverrides(run, databaseUrl) {
  assertReadOnlySql(OVERRIDES_SQL);
  const res = await run("psql", ["-X", "-A", "-t", "-q", "-v", "ON_ERROR_STOP=1", "-c", OVERRIDES_SQL], {
    env: { ...pgEnvFromUrl(databaseUrl), PGOPTIONS: "-c default_transaction_read_only=on", PGAPPNAME: "focus-production-readback" },
  });
  if (res.code !== 0) return { error: `psql failed (exit ${res.code}): ${scrub(res.stderr, databaseUrl).trim().split("\n")[0] ?? ""}` };
  const rows = [];
  for (const line of res.stdout.split("\n")) {
    const s = line.trim();
    if (!s.startsWith("{")) continue;
    try {
      rows.push(JSON.parse(s));
    } catch {
      /* not a row */
    }
  }
  const on = rows.filter((r) => r.focusSessions === true || interpretBoolean(typeof r.focusSessions === "string" ? r.focusSessions : undefined, false));
  return {
    // Ids and tenant type only: a family tenant's name carries a parent's name.
    enabling: on.map((r) => ({ tenantId: r.tenantId, tenantType: r.tenantType ?? null, focusSessions: r.focusSessions })),
    overridesTotal: rows.length,
  };
}

export async function readback(opts, { run = defaultRun, env = process.env } = {}) {
  const report = { readOnly: true };
  const databaseUrl = (env[opts.databaseUrlEnv] ?? "").trim();
  if (!opts.context && !databaseUrl) {
    throw new Error(`give --context <kube-context> and/or set ${opts.databaseUrlEnv}`);
  }
  if (opts.context) {
    const ctx = { context: opts.context, namespace: opts.namespace };
    report.kube = {
      context: opts.context,
      namespace: opts.namespace,
      web: await readDeploymentFlags(run, ctx, opts.webDeployment),
      billing: await readDeploymentFlags(run, ctx, opts.billingDeployment),
    };
  }
  if (databaseUrl) report.tenantOverrides = await readTenantOverrides(run, databaseUrl);
  return report;
}

function fmtFlag(name, f) {
  const shown = f.value === null ? "(unset)" : JSON.stringify(f.value);
  const extra = f.unresolved?.length ? `; could also be set by ${f.unresolved.join(", ")} (not read)` : "";
  return `    ${name} = ${shown} → ${f.effective ? "on" : "off"} [${f.source}${extra}]`;
}

export function formatReport(report) {
  const lines = ["Focus production read-back (read-only)"];
  if (report.kube) {
    lines.push(`  kube context ${report.kube.context}, namespace ${report.kube.namespace}`);
    for (const role of ["web", "billing"]) {
      const d = report.kube[role];
      if (d.error) {
        lines.push(`  ${role} (${d.deployment}): ERROR ${d.error}`);
        continue;
      }
      lines.push(`  ${role} (${d.deployment}, container ${d.container}):`);
      for (const v of FOCUS_FLAG_VARS) lines.push(fmtFlag(v, d.flags[v]));
    }
  }
  if (report.tenantOverrides) {
    const t = report.tenantOverrides;
    if (t.error) lines.push(`  tenant overrides: ERROR ${t.error}`);
    else {
      lines.push(`  tenant overrides turning focusSessions ON: ${t.enabling.length} (of ${t.overridesTotal} focusSessions overrides)`);
      for (const r of t.enabling) lines.push(`    ${r.tenantId}${r.tenantType ? ` (${r.tenantType})` : ""}`);
    }
  }
  return lines.join("\n") + "\n";
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const report = await readback(opts);
  process.stdout.write(opts.json ? JSON.stringify(report, null, 2) + "\n" : formatReport(report));
  const failed = [report.kube?.web, report.kube?.billing, report.tenantOverrides].some((x) => x?.error);
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    process.stderr.write(`focus-production-readback: ${scrub(err?.message ?? err)}\n`);
    process.exitCode = 2;
  });
}
