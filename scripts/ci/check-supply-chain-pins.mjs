#!/usr/bin/env node
/**
 * check-supply-chain-pins.mjs  (pnpm ci:supply-chain-pins)
 *
 * SEC-3 supply-chain gate. Fails when:
 *
 *   ACTION-NOT-SHA        a workflow or composite action uses a remote action
 *                         or reusable workflow by tag/branch instead of a full
 *                         40-hex commit SHA. Deploy and release workflows
 *                         (DEPLOY_RELEASE_WORKFLOWS) have no exceptions; the
 *                         rest of .github/ may only use the reasoned
 *                         ACTION_EXCEPTIONS below.
 *   ACTION-NO-VERSION     a SHA-pinned `uses:` line has no trailing
 *                         `# vX.Y.Z` comment naming the release it is
 *                         (reviewers and Renovate read it).
 *   FROM-NO-DIGEST        a Dockerfile FROM (after ARG default substitution)
 *                         does not carry `@sha256:<64 hex>`.
 *   FROM-ARG-NO-DEFAULT   a FROM comes from a build arg without a default,
 *                         outside the reasoned FROM_ARG_EXCEPTIONS.
 *   VLLM-LATEST           a vLLM image is referenced as `latest`, or with no
 *                         version (Dockerfiles, ARG defaults, infra manifests).
 *   PY-LOCK-*             a python-service image (ci/components.json kind
 *                         python-service) lacks a hash-pinned
 *                         requirements.lock.txt that covers its
 *                         requirements.txt, or docker/Dockerfile.python-service
 *                         does not install that lock with --require-hashes.
 *
 * Self-test: scripts/ci/__tests__/check-supply-chain-pins.test.mjs.
 * Flags: --root <dir> | --json
 * Exit: 1 on any finding, else 0.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** Deploy and release workflows: every remote `uses:` must be SHA-pinned, no exceptions. */
export const DEPLOY_RELEASE_WORKFLOWS = [
  "deploy-production.yml",
  "deploy-staging.yml",
  "reusable-deploy.yml",
  "reusable-helm-deploy.yml",
  "reusable-docker-build.yml",
  "mobile-release.yml",
  "sbom-sign.yml",
  "build-artifacts.yml",
  "production-certificate.yml",
  "rollback.yml",
];

/**
 * Tag/branch refs tolerated OUTSIDE the deploy and release workflows, each
 * with the reason. Keyed by workflow file and action.
 */
export const ACTION_EXCEPTIONS = [
  {
    file: ".github/workflows/security.yml",
    action: "actions/dependency-review-action",
    reason:
      "upstream publishes v4 as a branch, not a tag, so there is no release SHA to pin to; the step is owned by the dependency-review change and is tracked for pinning there",
  },
];

/** FROM lines fed by a build arg with no default, each with the reason. */
export const FROM_ARG_EXCEPTIONS = [
  {
    file: "infra/runpod/balancer/Dockerfile",
    arg: "BALANCER_BASE_IMAGE",
    reason:
      "no default on purpose: a build without the arg fails, and the only build lane (model-runtime-balancer-supply-chain.yml) passes python@sha256:<reviewed digest>",
  },
];

const SHA40 = /^[0-9a-f]{40}$/;
const DIGEST = /@sha256:[0-9a-f]{64}$/;
const USES = /^\s*(?:-\s+)?uses:\s+(["']?)([^\s"'#]+)\1(?:\s+#\s*(.*))?\s*$/;
const VERSION_COMMENT = /^v?\d+(?:\.\d+){0,2}\b/;

function finding(rule, file, line, message) {
  return { rule, file, line, message };
}

// ---------------------------------------------------------------------------
// GitHub Actions
// ---------------------------------------------------------------------------

/**
 * Check one workflow / composite action text. `strict` = deploy/release:
 * no exceptions apply.
 */
export function checkWorkflowText(text, file, { strict = false, exceptions = ACTION_EXCEPTIONS } = {}) {
  const out = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(USES);
    if (!m) continue;
    const target = m[2];
    const comment = (m[3] ?? "").trim();
    if (target.startsWith("./") || target.startsWith("docker://")) continue;
    const at = target.lastIndexOf("@");
    if (at < 0) {
      out.push(finding("ACTION-NOT-SHA", file, i + 1, `${target} has no ref at all`));
      continue;
    }
    const action = target.slice(0, at);
    const ref = target.slice(at + 1);
    const ownerRepo = action.split("/").slice(0, 2).join("/");
    if (!SHA40.test(ref)) {
      const excepted =
        !strict && exceptions.some((e) => e.file === file && (e.action === action || e.action === ownerRepo));
      if (!excepted) {
        out.push(
          finding(
            "ACTION-NOT-SHA",
            file,
            i + 1,
            `${action}@${ref} is pinned by tag/branch; pin the full commit SHA with a "# vX.Y.Z" comment`,
          ),
        );
      }
      continue;
    }
    if (!VERSION_COMMENT.test(comment)) {
      out.push(finding("ACTION-NO-VERSION", file, i + 1, `${action}@${ref} has no "# vX.Y.Z" version comment`));
    }
  }
  return out;
}

function listWorkflowFiles(root) {
  const files = [];
  const wf = path.join(root, ".github", "workflows");
  if (fs.existsSync(wf)) {
    for (const f of fs.readdirSync(wf).sort()) if (/\.ya?ml$/.test(f)) files.push(`.github/workflows/${f}`);
  }
  const actions = path.join(root, ".github", "actions");
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) walk(abs);
      else if (/^action\.ya?ml$/.test(e.name)) files.push(path.relative(root, abs).split(path.sep).join("/"));
    }
  };
  if (fs.existsSync(actions)) walk(actions);
  return files;
}

export function checkWorkflows(root) {
  const out = [];
  const files = listWorkflowFiles(root);
  for (const name of DEPLOY_RELEASE_WORKFLOWS) {
    if (!files.includes(`.github/workflows/${name}`)) {
      out.push(finding("ACTION-NOT-SHA", `.github/workflows/${name}`, 0, "deploy/release workflow listed in the gate is missing"));
    }
  }
  for (const file of files) {
    const strict = DEPLOY_RELEASE_WORKFLOWS.includes(path.posix.basename(file)) && file.startsWith(".github/workflows/");
    out.push(...checkWorkflowText(fs.readFileSync(path.join(root, file), "utf8"), file, { strict }));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Dockerfiles
// ---------------------------------------------------------------------------

/** Join backslash continuations and drop comments, keeping 1-based line numbers. */
function instructions(text) {
  const out = [];
  const lines = text.split("\n");
  let buf = "";
  let start = 0;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!buf && /^\s*#/.test(raw)) continue;
    if (!buf) start = i + 1;
    const trimmed = raw.replace(/\s+$/, "");
    if (trimmed.endsWith("\\")) {
      buf += trimmed.slice(0, -1) + " ";
      continue;
    }
    buf += trimmed;
    if (buf.trim()) out.push({ line: start, text: buf.trim() });
    buf = "";
  }
  if (buf.trim()) out.push({ line: start, text: buf.trim() });
  return out;
}

function substitute(value, args) {
  return value.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)/g, (_m, a, b) => {
    const name = a ?? b;
    return args.has(name) && args.get(name) !== undefined ? args.get(name) : `\${${name}}`;
  });
}

function isVllmRef(ref) {
  return /(^|\/)vllm\/vllm-openai(?=[:@]|$)/i.test(ref) || /(^|\/)vllm-openai(?=[:@]|$)/i.test(ref);
}

/** A vLLM ref is acceptable only with an explicit, non-latest version tag or a digest. */
function vllmProblem(ref) {
  if (!isVllmRef(ref)) return null;
  const noDigest = ref.replace(/@sha256:[0-9a-f]{64}$/, "");
  const tag = /:([^/:]+)$/.exec(noDigest)?.[1];
  if (tag && /^latest(-|$)/i.test(tag)) return `vLLM image ${ref} uses "latest"`;
  if (!tag && !DIGEST.test(ref)) return `vLLM image ${ref} has neither a version tag nor a digest`;
  return null;
}

export function checkDockerfileText(text, file, { argExceptions = FROM_ARG_EXCEPTIONS } = {}) {
  const out = [];
  const args = new Map();
  const stages = new Set();
  for (const { line, text: ins } of instructions(text)) {
    const kw = ins.split(/\s+/, 1)[0].toUpperCase();
    const rest = ins.slice(kw.length).trim();
    if (kw === "ARG") {
      for (const decl of rest.split(/\s+/)) {
        const eq = decl.indexOf("=");
        const name = eq < 0 ? decl : decl.slice(0, eq);
        const value = eq < 0 ? undefined : decl.slice(eq + 1).replace(/^["']|["']$/g, "");
        if (!args.has(name) || value !== undefined) args.set(name, value);
        if (/vllm/i.test(name) && value !== undefined && /^latest$/i.test(value)) {
          out.push(finding("VLLM-LATEST", file, line, `ARG ${name}=latest`));
        }
        if (value !== undefined) {
          const p = vllmProblem(value);
          if (p) out.push(finding("VLLM-LATEST", file, line, p));
        }
      }
      continue;
    }
    if (kw !== "FROM") continue;
    const words = rest.split(/\s+/).filter((w) => !w.startsWith("--"));
    const rawImage = words[0] ?? "";
    const alias = words.length >= 3 && words[1].toUpperCase() === "AS" ? words[2].toLowerCase() : null;
    const image = substitute(rawImage, args);
    if (alias) stages.add(alias);
    if (image.toLowerCase() === "scratch" || stages.has(image.toLowerCase()) && image.toLowerCase() !== alias) {
      continue;
    }
    const unresolved = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/.exec(image);
    if (unresolved) {
      const arg = unresolved[1];
      const excepted = argExceptions.some((e) => e.file === file && e.arg === arg);
      if (!excepted) {
        out.push(finding("FROM-ARG-NO-DEFAULT", file, line, `FROM ${rawImage}: build arg ${arg} has no default digest-pinned value`));
      }
      continue;
    }
    const vp = vllmProblem(image);
    if (vp) out.push(finding("VLLM-LATEST", file, line, vp));
    if (!DIGEST.test(image)) {
      out.push(finding("FROM-NO-DIGEST", file, line, `FROM ${image} is not pinned by digest (use image:tag@sha256:<digest>)`));
    }
  }
  return out;
}

const SKIP_DIRS = new Set(["node_modules", ".git", ".claude", "dist", ".next", ".turbo", "coverage", "__pycache__", ".venv", "venv"]);

function walkFiles(root, rel, accept, out) {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) return out;
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const childRel = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) walkFiles(root, childRel, accept, out);
    else if (accept(e.name, childRel)) out.push(childRel);
  }
  return out;
}

export function isDockerfileName(name) {
  return name === "Dockerfile" || /^Dockerfile\.[A-Za-z0-9_.-]+$/.test(name) || /\.Dockerfile$/.test(name);
}

export function checkDockerfiles(root) {
  const out = [];
  const files = walkFiles(root, "", (name, rel) => isDockerfileName(name) && !rel.startsWith(".github/"), []);
  for (const file of files.sort()) out.push(...checkDockerfileText(fs.readFileSync(path.join(root, file), "utf8"), file));
  return out;
}

/** vLLM `latest` in infra/deploy manifests (k8s, helm, compose, fleet json). */
export function checkManifestText(text, file) {
  const out = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    for (const m of lines[i].matchAll(/(?:[a-z0-9.-]+\/)?vllm\/vllm-openai(?::[A-Za-z0-9._-]+)?(?:@sha256:[0-9a-f]{64})?/gi)) {
      const ref = m[0];
      if (/:latest(?:-|\b)/i.test(ref)) out.push(finding("VLLM-LATEST", file, i + 1, `vLLM image ${ref} uses "latest"`));
    }
  }
  return out;
}

export function checkManifests(root) {
  const out = [];
  const files = [];
  for (const dir of ["infra", "docker", "ops"]) {
    walkFiles(root, dir, (name) => /\.(ya?ml|json)$/.test(name), files);
  }
  for (const file of files.sort()) out.push(...checkManifestText(fs.readFileSync(path.join(root, file), "utf8"), file));
  return out;
}

// ---------------------------------------------------------------------------
// Python lock files
// ---------------------------------------------------------------------------

const normalise = (name) => name.toLowerCase().replace(/[-_.]+/g, "-");

/** Top-level requirement names (and exact `==` pins) of a requirements.txt. Local paths are skipped. */
export function topLevelRequirements(text) {
  const reqs = [];
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\s+#.*$/, "").trim();
    if (!line || line.startsWith("#") || line.startsWith("-") || /^\.{1,2}\//.test(line)) continue;
    const m = /^([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]*\])?\s*(.*)$/.exec(line);
    if (!m) continue;
    const exact = /^==\s*([^\s,;]+)$/.exec(m[2].split(";")[0].trim())?.[1];
    reqs.push({ name: normalise(m[1]), exact });
  }
  return reqs;
}

/** Parse a hash-pinned lock: name -> [{version, hashes}] (several entries when markers split). */
export function parseLock(text) {
  const entries = new Map();
  const problems = [];
  const blocks = text.split("\n").reduce((acc, raw) => {
    if (/^\S/.test(raw) && !raw.startsWith("#")) acc.push(raw);
    else if (acc.length && /^\s+--hash=/.test(raw)) acc[acc.length - 1] += `\n${raw}`;
    return acc;
  }, []);
  for (const block of blocks) {
    const head = block.split("\n")[0].replace(/\\$/, "").trim();
    const m = /^([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]*\])?==([^\s;\\]+)/.exec(head);
    if (!m) {
      problems.push(`not an exact "name==version" pin: ${head}`);
      continue;
    }
    const hashes = [...block.matchAll(/--hash=sha256:([0-9a-f]{64})/g)].map((h) => h[1]);
    if (!hashes.length) problems.push(`${m[1]}==${m[2]} has no --hash=sha256 entry`);
    const name = normalise(m[1]);
    if (!entries.has(name)) entries.set(name, []);
    entries.get(name).push({ version: m[2], hashes });
  }
  return { entries, problems };
}

export function checkPythonLock(requirementsText, lockText, file) {
  const out = [];
  if (lockText === null) {
    out.push(finding("PY-LOCK-MISSING", file, 0, "hash-pinned requirements.lock.txt is missing"));
    return out;
  }
  const { entries, problems } = parseLock(lockText);
  for (const p of problems) out.push(finding("PY-LOCK-UNHASHED", file, 0, p));
  if (!entries.size) out.push(finding("PY-LOCK-UNHASHED", file, 0, "lock pins nothing"));
  for (const req of topLevelRequirements(requirementsText)) {
    const pinned = entries.get(req.name);
    if (!pinned) {
      out.push(finding("PY-LOCK-STALE", file, 0, `${req.name} is in requirements.txt but not in the lock; regenerate it`));
    } else if (req.exact && !pinned.some((p) => p.version === req.exact)) {
      out.push(
        finding("PY-LOCK-STALE", file, 0, `${req.name}==${req.exact} in requirements.txt, lock has ${pinned.map((p) => p.version).join(", ")}`),
      );
    }
  }
  return out;
}

export function checkPythonDockerfile(text, file) {
  const ok = instructions(text).some(
    ({ text: ins }) => /^RUN\s/i.test(ins) && /pip install\b[^&|;]*--require-hashes[^&|;]*-r\s+requirements\.lock\.txt/.test(ins),
  );
  return ok ? [] : [finding("PY-LOCK-NOT-ENFORCED", file, 0, "does not `pip install --require-hashes -r requirements.lock.txt`")];
}

export function checkPython(root) {
  const out = [];
  const componentsPath = path.join(root, "ci", "components.json");
  if (!fs.existsSync(componentsPath)) return out;
  const { components = [] } = JSON.parse(fs.readFileSync(componentsPath, "utf8"));
  const python = components.filter((c) => c.kind === "python-service");
  const dockerfiles = new Set(python.map((c) => c.dockerfile).filter(Boolean));
  for (const df of dockerfiles) {
    const abs = path.join(root, df);
    if (fs.existsSync(abs)) out.push(...checkPythonDockerfile(fs.readFileSync(abs, "utf8"), df));
  }
  for (const c of python) {
    const dir = `services/${c.name}`;
    const reqPath = path.join(root, dir, "requirements.txt");
    if (!fs.existsSync(reqPath)) continue;
    const lockPath = path.join(root, dir, "requirements.lock.txt");
    const lock = fs.existsSync(lockPath) ? fs.readFileSync(lockPath, "utf8") : null;
    out.push(...checkPythonLock(fs.readFileSync(reqPath, "utf8"), lock, `${dir}/requirements.lock.txt`));
  }
  return out;
}

// ---------------------------------------------------------------------------

export function scanRepo(root = DEFAULT_ROOT) {
  return [...checkWorkflows(root), ...checkDockerfiles(root), ...checkManifests(root), ...checkPython(root)];
}

function main() {
  const argv = process.argv.slice(2);
  const rootIdx = argv.indexOf("--root");
  const root = rootIdx >= 0 && argv[rootIdx + 1] ? path.resolve(argv[rootIdx + 1]) : DEFAULT_ROOT;
  const findings = scanRepo(root);
  if (argv.includes("--json")) {
    process.stdout.write(`${JSON.stringify({ findings }, null, 2)}\n`);
  } else {
    for (const f of findings) console.error(`  [${f.rule}] ${f.file}${f.line ? `:${f.line}` : ""} — ${f.message}`);
    console.log(findings.length ? `FAIL: ${findings.length} supply-chain pin finding(s)` : "PASS: actions SHA-pinned, base images digest-pinned, python locks hash-pinned");
  }
  process.exitCode = findings.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
