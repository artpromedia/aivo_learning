#!/usr/bin/env node
/**
 * Config gate: a service storage helper that falls back to a directory under
 * the application must have durable storage configured by the deploy values.
 *
 * Why: family-svc and identity-svc store curriculum + syllabus documents in
 * the bucket named by SYLLABUS_S3_BUCKET and otherwise in
 * SYLLABUS_STORAGE_DIR || path.resolve(process.cwd(), "../../data/syllabi").
 * The service image runs from WORKDIR /app, so the fallback is /data/syllabi
 * on the container's root filesystem, which the aivo-service chart mounts
 * read-only (readOnlyRootFilesystem: true; only the chart's volumeMounts are
 * writable). Neither variable was set for staging or production, and every
 * teacher curriculum upload answered HTTP 500 (Mobile E2E run 43668927185,
 * alias curriculum.version_publishable). Even a writable pod directory would
 * split documents across the 2 staging replicas, so the bucket is the fix;
 * a directory under a mounted volume only keeps the gate from claiming a
 * crash the pod would not have.
 *
 * What it does:
 *   1. Scans services/<svc>/src/**\/*.ts (tests excluded) for a helper whose
 *      local directory is `process.env.<…DIR> || / ?? path.resolve|join(process.cwd(), …)`
 *      or a relative string literal (`env.<…DIR> || ".data/x"`, resolved
 *      against the working directory), and that reads a
 *      `process.env.<X>_S3_BUCKET` (or an injected `env.<X>_S3_BUCKET`) in the
 *      same file.
 *   2. Resolves the helper's service env per environment exactly as the
 *      deploy layers it — values.yaml → values-<env>.yaml →
 *      values-<env>-<svc>.yaml, later files winning per key, "" counting as
 *      unset (the chart skips empty env values) — and the effective
 *      volumeMounts list (a list: the last layer that sets it wins).
 *   3. A helper is configured in an environment when its bucket variable is
 *      set, or its directory variable points inside a mounted volume.
 *
 * Enforcement is limited to ENFORCED_BUCKET_VARS (the SYLLABUS family the
 * curriculum incident proved, and SCRATCH_PAD for learner turn-in, INK-03);
 * every other helper of the same shape is
 * reported with its status and never fails the gate. Only committed values
 * are trusted: a variable delivered solely through the aivo-common-env
 * Secret is invisible to review and does not count.
 *
 * Findings (all P0):
 *   STORAGE-FALLBACK-UNCONFIGURED   an enforced helper has neither a bucket
 *                                   nor a writable directory in an environment
 *   STORAGE-HELPER-NOT-FOUND        an enforced bucket variable matched no
 *                                   helper (the scanner no longer sees them)
 *
 * Self-test: scripts/ci/__tests__/check-storage-fallback-config.test.mjs.
 * Usage: node scripts/ci/check-storage-fallback-config.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readListedFile } from "./listed-files.mjs";
import { parseTopLevelEnv } from "./check-learning-svc-lesson-mode.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHART_REL = "infra/helm/aivo-service";
export const ENVIRONMENTS = ["staging", "production"];
export const ENFORCED_BUCKET_VARS = ["SYLLABUS_S3_BUCKET", "SCRATCH_PAD_S3_BUCKET"];

const finding = (file, rule, message) => ({ severity: "P0", file, rule, message });

const DIR_FALLBACK_RE =
  /process\.env\.([A-Z][A-Z0-9_]*DIR)\s*(?:\|\||\?\?)\s*path\.(?:resolve|join)\(\s*process\.cwd\(\)\s*(?:,\s*([^)]*))?\)/g;
// A relative string literal is resolved against process.cwd() (WORKDIR /app),
// so it lands on the read-only root filesystem just like path.resolve(cwd).
const DIR_LITERAL_FALLBACK_RE =
  /\benv\.([A-Z][A-Z0-9_]*DIR)\s*(?:\|\||\?\?)\s*["'`]((?!\/)[^"'`$]+)["'`]/g;
// `process.env.X` and an injected `env.X` (helpers that take `env = process.env`).
const BUCKET_RE = /\benv\.([A-Z][A-Z0-9_]*_S3_BUCKET)\b/g;

/**
 * Storage helpers in one source text: [{dirVar, fallback, bucketVar}] for
 * every directory-fallback × bucket pair in the file. `fallback` is the
 * literal path arguments after process.cwd() (for the report only).
 */
export function findStorageHelpers(sourceText) {
  const text = String(sourceText);
  const dirs = new Map();
  for (const m of text.matchAll(DIR_FALLBACK_RE)) {
    const args = (m[2] ?? "").split(",").map((a) => a.trim().replace(/^["'`]|["'`]$/g, "")).filter(Boolean);
    if (!dirs.has(m[1])) dirs.set(m[1], args.join("/"));
  }
  for (const m of text.matchAll(DIR_LITERAL_FALLBACK_RE)) {
    if (!dirs.has(m[1])) dirs.set(m[1], m[2].replace(/^\.\//, ""));
  }
  const buckets = [...new Set([...text.matchAll(BUCKET_RE)].map((m) => m[1]))];
  const out = [];
  for (const [dirVar, fallback] of dirs) {
    for (const bucketVar of buckets) out.push({ dirVar, fallback, bucketVar });
  }
  return out;
}

/** mountPath entries of a values file's top-level `volumeMounts:` list, or null when absent. */
export function parseTopLevelVolumeMounts(yamlText) {
  const lines = String(yamlText).split("\n");
  const start = lines.findIndex((l) => /^volumeMounts:\s*(#.*)?$/.test(l));
  if (start < 0) return null;
  if (/^volumeMounts:\s*\[\s*\]/.test(lines[start])) return [];
  const mounts = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line) && !/^#/.test(line)) break;
    const m = /^\s+(?:-\s+)?mountPath:\s*["']?([^"'#\s]+)["']?/.exec(line);
    if (m) mounts.push(m[1]);
  }
  return mounts;
}

/** Effective env map + volumeMounts for ordered layers [{file, text}]. */
export function resolveLayers(layers) {
  const env = {};
  const source = {};
  let mounts = [];
  for (const layer of layers) {
    const e = parseTopLevelEnv(layer.text);
    if (e) {
      for (const [k, v] of Object.entries(e)) {
        env[k] = v;
        source[k] = layer.file;
      }
    }
    const vm = parseTopLevelVolumeMounts(layer.text);
    if (vm !== null) mounts = vm;
  }
  return { env, source, mounts };
}

function insideMount(dir, mounts) {
  if (!dir || !path.posix.isAbsolute(dir)) return false;
  const norm = path.posix.normalize(dir);
  return mounts.some((m) => {
    const mp = path.posix.normalize(m).replace(/\/+$/, "");
    return norm === mp || norm.startsWith(`${mp}/`);
  });
}

/** Is a helper configured in one resolved environment? */
export function helperStatus(helper, resolved) {
  const bucket = resolved.env[helper.bucketVar];
  if (bucket !== undefined && bucket !== "") {
    return { configured: true, via: `${helper.bucketVar}=${bucket}`, source: resolved.source[helper.bucketVar] };
  }
  const dir = resolved.env[helper.dirVar];
  if (dir !== undefined && dir !== "" && insideMount(dir, resolved.mounts)) {
    return { configured: true, via: `${helper.dirVar}=${dir} (mounted volume)`, source: resolved.source[helper.dirVar] };
  }
  const why =
    dir !== undefined && dir !== ""
      ? `${helper.dirVar}=${dir} is not inside a mounted volume (${resolved.mounts.join(", ") || "none"})`
      : `neither ${helper.bucketVar} nor ${helper.dirVar} is set`;
  return { configured: false, via: why, source: null };
}

function walkTs(dir, out = []) {
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === "node_modules" || e.name === "__tests__" || e.name === "dist") continue;
      walkTs(p, out);
    } else if (/\.ts$/.test(e.name) && !/\.(test|spec)\.ts$/.test(e.name) && !/\.d\.ts$/.test(e.name)) {
      out.push(p);
    }
  }
  return out;
}

/** On-disk helpers: [{service, file, dirVar, fallback, bucketVar}]. */
export function scanServiceHelpers(root = ROOT) {
  const servicesDir = path.join(root, "services");
  const helpers = [];
  let services = [];
  try {
    services = fs.readdirSync(servicesDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    return helpers;
  }
  for (const service of services.sort()) {
    for (const file of walkTs(path.join(servicesDir, service, "src")).sort()) {
      const text = readListedFile(file);
      if (text === null) continue; // listed, then removed: nothing to scan
      for (const h of findStorageHelpers(text)) {
        helpers.push({ service, file: path.relative(root, file).split(path.sep).join("/"), ...h });
      }
    }
  }
  return helpers;
}

function diskLayers(root, environment, service) {
  return [`${CHART_REL}/values.yaml`, `${CHART_REL}/values-${environment}.yaml`, `${CHART_REL}/values-${environment}-${service}.yaml`]
    .filter((rel) => fs.existsSync(path.join(root, rel)))
    .map((rel) => ({ file: rel, text: fs.readFileSync(path.join(root, rel), "utf8") }));
}

/**
 * Run the gate. Test seams: `helpers` (skip the scan), `layersFor(env, svc)`
 * (skip the values files), `enforced` (bucket variables that can fail).
 */
export function checkStorageFallbackConfig(options = {}) {
  const root = options.root ?? ROOT;
  const helpers = options.helpers ?? scanServiceHelpers(root);
  const layersFor = options.layersFor ?? ((environment, service) => diskLayers(root, environment, service));
  const enforced = new Set(options.enforced ?? ENFORCED_BUCKET_VARS);
  const environments = options.environments ?? ENVIRONMENTS;
  const findings = [];
  const report = [];
  for (const bucketVar of enforced) {
    if (!helpers.some((h) => h.bucketVar === bucketVar)) {
      findings.push(
        finding(
          "services/*/src",
          "STORAGE-HELPER-NOT-FOUND",
          `no storage helper reading ${bucketVar} with a process.cwd() directory fallback was found — the scanner no longer sees the helpers it is meant to hold (update findStorageHelpers, never drop the variable from ENFORCED_BUCKET_VARS to pass).`,
        ),
      );
    }
  }
  for (const h of helpers) {
    for (const environment of environments) {
      const status = helperStatus(h, resolveLayers(layersFor(environment, h.service)));
      const isEnforced = enforced.has(h.bucketVar);
      report.push({ ...h, environment, enforced: isEnforced, ...status });
      if (isEnforced && !status.configured) {
        findings.push(
          finding(
            h.file,
            "STORAGE-FALLBACK-UNCONFIGURED",
            `${h.service} ${environment}: ${status.via}; the helper would write to process.cwd()/${h.fallback} on the read-only root filesystem. Set ${h.bucketVar} in ${CHART_REL}/values-${environment}.yaml (or values-${environment}-${h.service}.yaml).`,
          ),
        );
      }
    }
  }
  return { findings, report };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { findings, report } = checkStorageFallbackConfig();
  for (const r of report) {
    console.log(
      `${r.enforced ? "enforced" : "report  "} ${r.configured ? "configured  " : "UNCONFIGURED"} ${r.environment.padEnd(10)} ${r.service} ${r.file} [${r.bucketVar} | ${r.dirVar}] ${r.via}`,
    );
  }
  if (findings.length > 0) {
    for (const f of findings) console.error(`[${f.severity}] ${f.rule} ${f.file}: ${f.message}`);
    process.exit(1);
  }
  console.log(`check-storage-fallback-config: every enforced helper (${ENFORCED_BUCKET_VARS.join(", ")}) has durable storage in ${ENVIRONMENTS.join(" + ")}`);
}
