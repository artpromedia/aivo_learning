#!/usr/bin/env node
/**
 * boot-contract-parity.mjs — the credential matrix and the services' boot
 * contracts must say the same thing about production (SEC-3, red team
 * 2026-11-04).
 *
 * Before this check the matrix (docs/devops/environment-credential-matrix.json,
 * read by scripts/env/check-env.mjs and the secret preflight) and the boot
 * contracts (services/<svc>/src/boot-env.ts, enforced by assertBootEnv) drifted
 * apart: settings a service refuses to boot without were missing from the
 * matrix (SAFETY_MODERATOR_EMAIL, OCR_SVC_URL, PLATFORM_SESSION_KEY…), and
 * matrix-required settings had no boot enforcement and no recorded reason.
 *
 * Rules (each violation is one line naming the row / service / variable):
 *
 *   A. contract → matrix   every variable a boot contract requires in
 *      production is in a matrix row that is required in production, and that
 *      row's `bootContracts` lists it under the service.
 *   B. matrix → contract   every `bootContracts` entry names a service with a
 *      boot contract that requires the variable in production, and the
 *      variable is one of the row's names.
 *   C. completeness        every matrix row required in production at runtime
 *      either maps to boot contracts (`bootContracts`) or records where it is
 *      enforced instead (`bootEnforcement`), so a new required row cannot land
 *      without someone deciding how its absence is caught.
 *   D. helm agreement      every non-secret, non-service-discovery variable a
 *      boot contract requires is committed with a non-empty value in the helm
 *      env of BOTH values-staging.yaml and values-production.yaml (or the
 *      service's own values-<env>-<svc>.yaml), because assertBootEnv enforces
 *      staging like production.
 *
 * Contracts are read statically (no TypeScript loader): the `vars: [...]`
 * object literals of a BootEnvContract, integration-svc's EnvRule list
 * (`requiredIn: "production"` / "always" / unset), and tutor-svc's guardrail
 * flag assert. A required entry whose name cannot be resolved to a string is
 * a hard error, never silently skipped.
 *
 * Usage: node scripts/ci/boot-contract-parity.mjs [--json]
 * Exit: 0 clean, 1 violations, 2 unreadable input.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { effectiveStatus, expandNames, ROW_NAME_OVERRIDES } from "./secret-preflight-live.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(__dirname, "..", "..");

/** Statuses that mean "not a production requirement" (mirrors isRowRequired). */
const NOT_REQUIRED_STATUSES = new Set(["optional", "deprecated", "documented_but_unused"]);

/** Names delivered by the aivo-svc-urls ConfigMap (service discovery), not helm env. */
const SERVICE_DISCOVERY_RE = /_SVC_URL$/;

export function rowNames(row) {
  return ROW_NAME_OVERRIDES[row.id] || expandNames(row.name);
}

export function rowRequiredInProduction(row) {
  if (!(row.requiredEnvironments || []).includes("production")) return false;
  return !NOT_REQUIRED_STATUSES.has(effectiveStatus(row.status, "production"));
}

// ── static contract extraction ───────────────────────────────────────────────

/** Index of the bracket that closes the one at `open` (string/comment aware). */
function matchBracket(src, open) {
  const pairs = { "[": "]", "{": "}", "(": ")" };
  const stack = [pairs[src[open]]];
  let i = open + 1;
  while (i < src.length && stack.length) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") {
      i = src.indexOf("\n", i);
      if (i < 0) return -1;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      i = src.indexOf("*/", i + 2) + 2;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      i++;
      while (i < src.length && src[i] !== c) i += src[i] === "\\" ? 2 : 1;
      i++;
      continue;
    }
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === stack[stack.length - 1]) stack.pop();
    i++;
  }
  return stack.length ? -1 : i - 1;
}

/** Top-level `{...}` object literals inside an array literal body. */
function topLevelObjects(body) {
  const out = [];
  let i = 0;
  while (i < body.length) {
    const c = body[i];
    if (c === "/" && body[i + 1] === "/") {
      i = body.indexOf("\n", i);
      if (i < 0) break;
      continue;
    }
    if (c === "/" && body[i + 1] === "*") {
      i = body.indexOf("*/", i + 2) + 2;
      continue;
    }
    if (c === "{") {
      const end = matchBracket(body, i);
      if (end < 0) break;
      out.push(body.slice(i, end + 1));
      i = end + 1;
      continue;
    }
    i++;
  }
  return out;
}

function stringConstants(src) {
  const consts = {};
  for (const m of src.matchAll(/(?:export\s+)?const\s+([A-Z][A-Z0-9_]*)\s*=\s*["']([^"']+)["']/g)) consts[m[1]] = m[2];
  return consts;
}

function entryName(obj, consts) {
  const lit = /\bname:\s*["']([^"']+)["']/.exec(obj);
  if (lit) return lit[1];
  const ident = /\bname:\s*([A-Za-z_$][\w$]*)/.exec(obj);
  if (ident) return consts[ident[1]] ?? { unresolved: ident[1] };
  return null;
}

/**
 * Parse one boot-env.ts source. Returns { kind, required: string[], optional:
 * string[], errors: string[] } or null when the file declares no contract.
 */
export function parseContractSource(service, src) {
  const consts = stringConstants(src);
  const errors = [];
  const required = [];
  const optional = [];
  const take = (name, isRequired, obj) => {
    if (name && typeof name === "object") {
      if (isRequired) errors.push(`${service}: required entry names unresolved identifier ${name.unresolved}`);
      return;
    }
    if (!name) {
      errors.push(`${service}: contract entry without a name: ${obj.replace(/\s+/g, " ").slice(0, 80)}`);
      return;
    }
    (isRequired ? required : optional).push(name);
  };

  if (/BootEnvContract\b/.test(src) && /\bvars:\s*\[/.test(src)) {
    const at = src.search(/\bvars:\s*\[/);
    const open = src.indexOf("[", at);
    const close = matchBracket(src, open);
    if (close < 0) return { kind: "BootEnvContract", required, optional, errors: [`${service}: unbalanced vars array`] };
    for (const obj of topLevelObjects(src.slice(open + 1, close))) {
      take(entryName(obj, consts), !/\brequired:\s*false\b/.test(obj), obj);
    }
    return { kind: "BootEnvContract", required, optional, errors };
  }
  const rules = /:\s*EnvRule\[\]\s*=\s*\[/.exec(src);
  if (rules) {
    const open = src.indexOf("[", rules.index + rules[0].length - 1);
    const close = matchBracket(src, open);
    for (const obj of topLevelObjects(src.slice(open + 1, close))) {
      const req = /\brequiredIn:\s*["'](\w+)["']/.exec(obj);
      const mode = req ? req[1] : "always";
      take(entryName(obj, consts), mode === "production" || mode === "always", obj);
    }
    return { kind: "EnvRule", required, optional, errors };
  }
  if (/export function assertTutorBootEnv\b/.test(src) && consts.GUARDRAIL_FLAG_ENV) {
    return { kind: "tutor-guardrail", required: [consts.GUARDRAIL_FLAG_ENV], optional, errors };
  }
  return null;
}

/**
 * The module a boot-env.ts re-exports `bootEnvContract` from, as a path
 * relative to the service's src/ (".ts"), or null. Only a same-package
 * relative re-export counts: `export { …, bootEnvContract, … } from "./x.js"`.
 */
export function reexportedContractPath(src) {
  const m = /export\s*\{[^}]*\bbootEnvContract\b[^}]*\}\s*from\s*["']\.\/([\w./-]+)\.js["']/.exec(src);
  if (!m || m[1].split("/").includes("..")) return null;
  return `${m[1]}.ts`;
}

/** { [service]: { required:Set, optional:Set, kind, file } } plus parse errors. */
export function loadBootContracts(repoRoot = REPO_ROOT) {
  const contracts = {};
  const errors = [];
  const servicesDir = join(repoRoot, "services");
  for (const svc of readdirSync(servicesDir).sort()) {
    const file = join(servicesDir, svc, "src", "boot-env.ts");
    if (!existsSync(file)) continue;
    const src = readFileSync(file, "utf8");
    let rel = `services/${svc}/src/boot-env.ts`;
    let parsed = parseContractSource(svc, src);
    if (!parsed) {
      // A boot-env.ts that only re-exports bootEnvContract from a sibling
      // module (learning-svc keeps it in src/lib/boot-env.ts so the test
      // helpers can import it): read the contract where it is defined.
      const target = reexportedContractPath(src);
      const targetFile = target && join(servicesDir, svc, "src", target);
      if (targetFile && existsSync(targetFile)) {
        parsed = parseContractSource(svc, readFileSync(targetFile, "utf8"));
        rel = `services/${svc}/src/${target}`;
      }
    }
    if (!parsed) continue;
    errors.push(...parsed.errors);
    contracts[svc] = {
      kind: parsed.kind,
      file: rel,
      required: new Set(parsed.required),
      optional: new Set(parsed.optional),
    };
  }
  return { contracts, errors };
}

// ── helm env (committed, non-empty) ──────────────────────────────────────────

/** Top-level `env:` map keys with a non-empty value in a helm values file. */
export function helmEnvKeys(text) {
  const keys = new Set();
  const lines = text.split("\n");
  const start = lines.findIndex((l) => /^env:\s*$/.test(l));
  if (start < 0) return keys;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^\S/.test(line)) break; // next top-level key
    const m = /^ {2}([A-Z][A-Z0-9_]*):\s*(.*)$/.exec(line);
    if (!m) continue;
    const value = m[2].replace(/\s+#.*$/, "").trim();
    if (value === "" || value === '""' || value === "''") continue; // the chart skips empty env
    keys.add(m[1]);
  }
  return keys;
}

/** `data:` keys with a non-empty value in a ConfigMap manifest. */
export function configMapDataKeys(text) {
  const keys = new Set();
  const lines = text.split("\n");
  const start = lines.findIndex((l) => /^data:\s*$/.test(l));
  if (start < 0) return keys;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^\S/.test(lines[i])) break;
    const m = /^ {2}([A-Z][A-Z0-9_]*):\s*(.*)$/.exec(lines[i]);
    if (m && m[2].replace(/\s+#.*$/, "").trim().replace(/^["']|["']$/g, "") !== "") keys.add(m[1]);
  }
  return keys;
}

/** ConfigMaps a values file may envFrom, by name → committed manifest. */
const ENV_FROM_CONFIGMAPS = {
  "aivo-enterprise-flags": "infra/k8s/base/enterprise/feature-flags-configmap.yaml",
};

export function loadHelmEnv(repoRoot = REPO_ROOT) {
  const dir = join(repoRoot, "infra", "helm", "aivo-service");
  const text = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), "utf8") : "");
  const configMaps = {};
  for (const [name, file] of Object.entries(ENV_FROM_CONFIGMAPS)) {
    const p = join(repoRoot, file);
    configMaps[name] = existsSync(p) ? configMapDataKeys(readFileSync(p, "utf8")) : new Set();
  }
  // A values file's env map plus every committed ConfigMap it envFroms.
  const delivered = (f) => {
    const t = text(f);
    const keys = helmEnvKeys(t);
    for (const [name, cmKeys] of Object.entries(configMaps)) {
      if (new RegExp(`configMapRef:\\s*\\n\\s*name:\\s*${name}\\b`).test(t)) for (const k of cmKeys) keys.add(k);
    }
    return keys;
  };
  const out = {};
  for (const env of ["staging", "production"]) {
    out[env] = { shared: delivered(`values-${env}.yaml`), perService: {} };
    for (const f of readdirSync(dir)) {
      const m = new RegExp(`^values-${env}-(.+)\\.yaml$`).exec(f);
      if (m) out[env].perService[m[1]] = delivered(f);
    }
  }
  return out;
}

// ── the rules ────────────────────────────────────────────────────────────────

export function checkParity(matrix, contracts, helm) {
  const problems = [];
  const rows = matrix.credentials || [];

  // Index: (service, var) pairs the matrix maps to boot contracts.
  const mapped = new Map(); // `${svc}\u0000${name}` -> row ids
  for (const row of rows) {
    const bc = row.bootContracts;
    if (bc === undefined) continue;
    if (!bc || typeof bc !== "object" || Array.isArray(bc)) {
      problems.push(`B ${row.id}: bootContracts must be an object { "<service>": ["VAR", …] }`);
      continue;
    }
    const names = new Set(rowNames(row));
    for (const [svc, vars] of Object.entries(bc)) {
      const contract = contracts[svc];
      if (!contract) {
        problems.push(`B ${row.id}: bootContracts names ${svc}, which has no boot contract`);
        continue;
      }
      for (const v of vars || []) {
        if (!names.has(v)) problems.push(`B ${row.id}: bootContracts.${svc} lists ${v}, which is not one of the row's names (${[...names].join(", ")})`);
        if (!contract.required.has(v)) {
          problems.push(`B ${row.id}: matrix says ${svc} refuses to boot without ${v}, but ${contract.file} does not require it in production`);
        }
        const key = `${svc}\u0000${v}`;
        mapped.set(key, [...(mapped.get(key) || []), row.id]);
      }
    }
    if (!rowRequiredInProduction(row) && Object.keys(bc).length) {
      problems.push(`A ${row.id}: maps to boot contracts but is not required in production (requiredEnvironments/status)`);
    }
  }

  // A. every contract-required var is mapped by a production-required row.
  for (const [svc, contract] of Object.entries(contracts)) {
    for (const v of [...contract.required].sort()) {
      if (!mapped.has(`${svc}\u0000${v}`)) {
        problems.push(`A ${svc}: ${contract.file} requires ${v} in production, but no matrix row lists it under bootContracts.${svc}`);
      }
    }
  }

  // C. completeness.
  for (const row of rows) {
    if (!rowRequiredInProduction(row) || row.runtime !== true) continue;
    const hasContracts = row.bootContracts && Object.keys(row.bootContracts).length > 0;
    const hasReason = typeof row.bootEnforcement === "string" && row.bootEnforcement.trim().length > 0;
    if (!hasContracts && !hasReason) {
      problems.push(`C ${row.id} (${row.name}): required in production at runtime but neither bootContracts nor bootEnforcement is recorded`);
    }
  }

  // D. helm agreement for non-secret config the contracts require.
  const secretNames = new Set();
  for (const row of rows) if (row.secret) for (const n of rowNames(row)) secretNames.add(n);
  for (const [svc, contract] of Object.entries(contracts)) {
    for (const v of contract.required) {
      if (secretNames.has(v) || SERVICE_DISCOVERY_RE.test(v)) continue;
      for (const env of ["staging", "production"]) {
        const h = helm[env];
        if (!h) continue;
        const delivered = h.shared.has(v) || (h.perService[svc] && h.perService[svc].has(v));
        if (!delivered) {
          problems.push(`D ${svc}: requires non-secret ${v} at boot, but values-${env}.yaml (or values-${env}-${svc}.yaml) does not set it — the ${env} rollout would crash-loop`);
        }
      }
    }
  }
  return problems;
}

function main() {
  const json = process.argv.includes("--json");
  let matrix;
  try {
    matrix = JSON.parse(readFileSync(join(REPO_ROOT, "docs/devops/environment-credential-matrix.json"), "utf8"));
  } catch (e) {
    console.error(`FATAL: cannot read the credential matrix: ${e.message}`);
    process.exit(2);
  }
  const { contracts, errors } = loadBootContracts();
  const problems = [...errors.map((e) => `parse ${e}`), ...checkParity(matrix, contracts, loadHelmEnv())];
  if (json) {
    console.log(JSON.stringify({ services: Object.keys(contracts), problems }, null, 2));
  } else {
    console.log(`boot-contract parity — ${Object.keys(contracts).length} boot contracts vs ${matrix.credentials.length} matrix rows`);
    for (const p of problems) console.log(`  ${p}`);
    console.log(problems.length ? `FAIL: ${problems.length} problem(s)` : "PASS: matrix, boot contracts and helm env agree for production");
  }
  process.exit(problems.length ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
