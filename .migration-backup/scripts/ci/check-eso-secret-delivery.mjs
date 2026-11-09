#!/usr/bin/env node
/**
 * ESO secret-delivery gate (red-team round 4, gap A — P0).
 *
 * Statically proves that every REQUIRED secretKeyRef consumed by the
 * pipeline-owned web workloads (infra/k8s/web/**) is actually DELIVERED by
 * the declarative ExternalSecrets in BOTH environments
 * (infra/k8s/external-secrets/{staging,production}/externalsecrets.yaml).
 *
 * The failure this prevents: a Deployment gains a `optional:false`
 * secretKeyRef (e.g. web-platform-admin-secrets/INTERNAL_SERVICE_KEY) while
 * the ExternalSecret never creates that key — the pod then refuses to start
 * on rollout and the gap is only discovered in the cluster. A manual
 * `kubectl patch` is explicitly NOT an acceptable delivery path.
 *
 * Rules:
 *   1. Every secretKeyRef with `optional` absent or false ("required") must
 *      name a Secret that is ESO-managed in BOTH staging and production, and
 *      each env's ExternalSecret must deliver that exact key — via an
 *      explicit `data[].secretKey` row, or via a `dataFrom` extract
 *      (wildcard: the whole Vault document lands in the Secret).
 *   2. Secrets provisioned by another declarative system are allowed only
 *      via the documented exception list below; anything else undelivered
 *      fails the gate.
 *   3. `optional: true` refs are reported informationally, never fatal.
 *
 * DEPENDENCY-FREE by the scripts/ci convention (neither `yaml` nor `js-yaml`
 * is importable from the repo root): the manifests use a consistent style,
 * and this parser handles both the inline (`secretKeyRef: { name: X, key: Y,
 * optional: Z }`) and block forms.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SELF = path.relative(ROOT, fileURLToPath(import.meta.url));

/**
 * Secrets required by a workload but deliberately provisioned OUTSIDE the
 * per-namespace ExternalSecrets. Each entry must say who owns delivery —
 * adding to this list is a reviewed decision, not a convenience.
 */
const NON_ESO_DELIVERY = new Map([
  // Created/updated by deploy-staging.yml / deploy-production.yml when the
  // dedicated web DB is provisioned (scripts/ops/provision-web-db.sh is the
  // manual recovery path). Not in Vault, so ESO cannot own it.
  ["aivo-web-env", "deploy workflow auto-provisions the dedicated web DB secret"],
]);

const WORKLOAD_GLOB_DIRS = [path.join(ROOT, "infra", "k8s", "web")];
const ESO_FILES = {
  staging: path.join(ROOT, "infra", "k8s", "external-secrets", "staging", "externalsecrets.yaml"),
  production: path.join(
    ROOT,
    "infra",
    "k8s",
    "external-secrets",
    "production",
    "externalsecrets.yaml",
  ),
};

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.ya?ml$/.test(entry.name)) yield full;
  }
}

/** Extract every secretKeyRef {name, key, optional, file, line} from a manifest. */
function extractSecretKeyRefs(file) {
  const refs = [];
  const lines = fs.readFileSync(file, "utf8").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const inline = line.match(
      /secretKeyRef:\s*\{\s*name:\s*([\w.-]+)\s*,\s*key:\s*([\w.-]+)\s*(?:,\s*optional:\s*(true|false)\s*)?\}/,
    );
    if (inline) {
      refs.push({
        name: inline[1],
        key: inline[2],
        optional: inline[3] === "true",
        file,
        line: i + 1,
      });
      continue;
    }
    if (/secretKeyRef:\s*$/.test(line)) {
      const indent = line.match(/^\s*/)[0].length;
      let name = null;
      let key = null;
      let optional = false;
      for (let j = i + 1; j < lines.length; j++) {
        const child = lines[j];
        if (child.trim() === "") continue;
        if (child.match(/^\s*/)[0].length <= indent) break;
        const nm = child.match(/^\s*name:\s*([\w.-]+)\s*$/);
        const km = child.match(/^\s*key:\s*([\w.-]+)\s*$/);
        const om = child.match(/^\s*optional:\s*(true|false)\s*$/);
        if (nm) name = nm[1];
        if (km) key = km[1];
        if (om) optional = om[1] === "true";
      }
      if (name && key) refs.push({ name, key, optional, file, line: i + 1 });
    }
  }
  return refs;
}

/**
 * Parse an externalsecrets.yaml into: target Secret name -> {explicitKeys,
 * hasWildcard}. `dataFrom` extracts land the whole Vault document, so any
 * key can come from them (wildcard).
 */
function parseExternalSecrets(file) {
  const targets = new Map();
  const docs = fs.readFileSync(file, "utf8").split(/^---\s*$/m);
  for (const doc of docs) {
    if (!/kind:\s*ExternalSecret/.test(doc)) continue;
    const target =
      doc.match(/target:\s*\{\s*name:\s*([\w.-]+)/) ??
      doc.match(/target:\s*\n\s+name:\s*([\w.-]+)/);
    if (!target) continue;
    const explicitKeys = new Set(
      [...doc.matchAll(/-\s*secretKey:\s*([\w.-]+)/g)].map((m) => m[1]),
    );
    const hasWildcard = /^\s*dataFrom:\s*$/m.test(doc);
    targets.set(target[1], { explicitKeys, hasWildcard });
  }
  return targets;
}

const eso = {
  staging: parseExternalSecrets(ESO_FILES.staging),
  production: parseExternalSecrets(ESO_FILES.production),
};

const allRefs = [];
for (const dir of WORKLOAD_GLOB_DIRS) {
  for (const file of walk(dir)) allRefs.push(...extractSecretKeyRefs(file));
}
if (allRefs.length === 0) {
  console.error(`${SELF}: found no secretKeyRef entries under infra/k8s/web — parser broken?`);
  process.exit(1);
}

const failures = [];
const notes = [];
for (const ref of allRefs) {
  const rel = path.relative(ROOT, ref.file);
  if (ref.optional) {
    notes.push(`optional  ${ref.name}/${ref.key} (${rel}:${ref.line}) — not gated`);
    continue;
  }
  if (NON_ESO_DELIVERY.has(ref.name)) {
    notes.push(
      `exception ${ref.name}/${ref.key} (${rel}:${ref.line}) — ${NON_ESO_DELIVERY.get(ref.name)}`,
    );
    continue;
  }
  for (const env of ["staging", "production"]) {
    const t = eso[env].get(ref.name);
    if (!t) {
      failures.push(
        `${ref.name}/${ref.key} (${rel}:${ref.line}) — no ExternalSecret targets "${ref.name}" in ${env} ` +
          `(${path.relative(ROOT, ESO_FILES[env])})`,
      );
      continue;
    }
    if (!t.explicitKeys.has(ref.key) && !t.hasWildcard) {
      failures.push(
        `${ref.name}/${ref.key} (${rel}:${ref.line}) — the ${env} ExternalSecret targeting ` +
          `"${ref.name}" delivers [${[...t.explicitKeys].join(", ")}] but NOT "${ref.key}"`,
      );
    }
  }
}

for (const n of notes) console.log(`  ${n}`);
if (failures.length > 0) {
  console.error(
    `\n${SELF}: ${failures.length} required secretKeyRef(s) are NOT delivered declaratively:\n` +
      failures.map((f) => `  - ${f}`).join("\n") +
      `\nA required key must be added to the environment's ExternalSecret (and the Vault doc), ` +
      `never patched into the cluster by hand.`,
  );
  process.exit(1);
}
console.log(
  `${SELF}: OK — every required secretKeyRef under infra/k8s/web is ESO-delivered in staging AND production ` +
    `(${allRefs.filter((r) => !r.optional).length} required refs checked).`,
);
