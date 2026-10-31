#!/usr/bin/env node
/**
 * check-deployable-hold-markers.mjs  (pnpm audit:deployable-hold-markers)
 *
 * DEPLOYABLE HOLD-MARKER REGISTER GATE (P10, 2026-09-23). Every textual HOLD
 * marker that a deployable model-program path commits — an all-zero digest,
 * PLACEHOLDER, <set-me:…>, REPLACE_ME / REPLACE_WITH_… / CHANGEME, TODO /
 * FIXME in a value — must be NAMED in
 * docs/aivo-model-program/deployable-hold-register.json with a disposition
 * (hold | build-input-hold | retired), an owner, the result it blocks, the
 * producer that resolves it, and at least one ENFORCER that refuses to ship
 * it. A marker is never "resolved" by replacing it with a plausible id: the
 * register changes only together with the tree, in both directions.
 *
 * Default lane (CI) — closed finding codes:
 *   UNREGISTERED-HOLD-MARKER  a marker occurrence group (path × marker kind)
 *                             the register does not name (a new unowned hold).
 *   HOLD-REGISTER-STALE       a register entry whose committed count differs
 *                             from the tree (a marker was resolved or added
 *                             without the register moving with it).
 *   HOLD-REGISTER-INVALID     an entry outside the closed vocabulary, a
 *                             duplicate (path × marker), a missing field.
 *   HOLD-UNENFORCED           an entry names no enforcer, an unknown one, one
 *                             whose scope does not cover the path, one whose
 *                             refusal code no longer exists in the tree, or —
 *                             for the pre-apply gate — a documented apply of
 *                             its deploy set that does not run the gate first.
 *   HOLD-APPLY-UNGATED        a runbook / README / script / workflow line that
 *                             applies a deploy-set file (`kubectl apply|create|
 *                             replace -f …`) without that set's gate on the
 *                             line or within APPLY_GATE_WINDOW lines above it
 *                             (P10 review: the balancer runbooks did exactly
 *                             that). Held workloads whose image has no signed
 *                             lane additionally pin a non-pullable
 *                             @sha256:REPLACE_WITH_… marker (enforcer
 *                             non-pullable-image-marker), so they fail closed
 *                             even when applied without the gate.
 *
 * Apply lane: `--deployable <set>` refuses a deploy set while ANY hold marker
 * remains in it, including the kinds only a parser sees (malformed image
 * digests, embedded-JSON markers) and first-party images no signed lane has
 * recorded. Sets: model-serving-base, netpol-conformance,
 * training-campaign-job, runtime-balancer, runtime-balancer-staging. Codes (DEPLOY-SET-HELD):
 * the placeholderPinIssues vocabulary of check-model-serving-manifests.mjs,
 * plus unrecorded-image-digest / ungoverned-first-party-image.
 *
 * SELF-TEST (house pattern): planted cases through the same detectors; the
 * gate fails closed if a planted case is missed or a control is flagged.
 * Output: .sweep/findings-deployable-hold-markers.json. Exit 1 on any finding.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import {
  imagePinIssues,
  placeholderPinIssues,
  recordedImageDigests,
} from "./check-model-serving-manifests.mjs";
import { parseYamlDocuments } from "./check-network-policy-render.mjs";

const __filename = fileURLToPath(import.meta.url);
export const ROOT = path.resolve(path.dirname(__filename), "..", "..");
export const SCRIPT_NAME = "check-deployable-hold-markers";
export const REGISTER = "docs/aivo-model-program/deployable-hold-register.json";
export const REGISTER_KIND = "aivo.deployable-hold-register/1";
const SUPPLY_CHAIN = "infra/k8s/model-serving/supply-chain-record.json";
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-deployable-hold-markers.json");

export const CODES = Object.freeze([
  "UNREGISTERED-HOLD-MARKER",
  "HOLD-REGISTER-STALE",
  "HOLD-REGISTER-INVALID",
  "HOLD-UNENFORCED",
  "HOLD-APPLY-UNGATED",
  "IMAGE-PIN-UNRECORDED",
  "DEPLOY-SET-HELD",
  "SELF-TEST",
]);
/** Deploy-set issues only a parser sees (no textual marker stands for them):
 * they must be named in the register's `setHolds`. Every other issue code is
 * either a textual marker (reconciled per file) or a contradiction. */
export const PARSER_ONLY_ISSUES = Object.freeze(["malformed-image-digest", "ungoverned-first-party-image"]);
export const DISPOSITIONS = Object.freeze(["hold", "build-input-hold", "retired"]);
export const BLOCKS = Object.freeze(["sourceComplete", "realTrainingProven", "servingQualified", "productionAuthorized"]);

/** Marker kinds, matched in VALUES only (comments and prose keys are skipped). */
export const MARKERS = Object.freeze({
  "all-zero-digest": /sha256:0{64}/g,
  placeholder: /PLACEHOLDER/g,
  "set-me": /<set-me:/g,
  replace: /REPLACE_ME|REPLACE_WITH_[A-Z0-9_]+|CHANGEME/g,
  todo: /\bTODO\b|\bFIXME\b/g,
});

/** The deployable MODEL-PROGRAM paths this gate scans (repository-relative
 * files or directories). Other services' manifests, values and Dockerfiles
 * are deliberately out of scope: this register owns the model plane only. */
export const SCAN_ROOTS = Object.freeze([
  "infra/k8s/model-serving",
  "infra/k8s/overlays/model-serving",
  "infra/k8s/training-campaign-job.yaml",
  "infra/runpod/deployments",
  "infra/runpod/fleet.json",
  "infra/runpod/balancer",
  "infra/runpod/serving",
  "infra/runpod/release-targets",
  "infra/helm/aivo-service/values-staging-model-serving-svc.yaml",
  "infra/helm/aivo-service/values-production-model-serving-svc.yaml",
  "docker/Dockerfile.ali-inference",
  "docker/Dockerfile.ali-training",
  "docker/Dockerfile.runtime-proxy",
  "ml/configs",
  "ml/approvals",
]);

/** JSON keys whose subtree is prose, never an executable value. */
const PROSE_KEYS = new Set([
  "$comment",
  "comment",
  "note",
  "notes",
  "description",
  "reason",
  "statusReason",
  "resolvedBy",
  "rationale",
  "method",
]);

/** Deploy sets for `--deployable <set>` (repository-relative files; a
 * trailing "/" means every *.yaml directly inside). */
export const DEPLOY_SETS = Object.freeze({
  "model-serving-base": ["infra/k8s/model-serving/"],
  "netpol-conformance": ["infra/k8s/model-serving/conformance/netpol-conformance-job.yaml"],
  "training-campaign-job": ["infra/k8s/training-campaign-job.yaml"],
  "runtime-balancer": ["infra/runpod/balancer/k8s.yaml", "infra/runpod/balancer/k8s-dual-model.yaml"],
  "runtime-balancer-staging": ["infra/runpod/balancer/k8s-staging-serverless.yaml"],
});

/** Where each deploy set's APPLY instruction lives and the gate command it
 * must name: an apply path that stops naming its pre-apply gate no longer
 * counts as enforced. A null document means "the covered file itself". */
export const DEPLOY_SET_APPLY_DOCS = Object.freeze({
  "model-serving-base": ["infra/k8s/model-serving/kustomization.yaml", "check-model-serving-manifests.mjs --deployable"],
  "netpol-conformance": [
    "infra/k8s/model-serving/conformance/netpol-conformance-job.yaml",
    "check-deployable-hold-markers.mjs --deployable netpol-conformance",
  ],
  "training-campaign-job": [
    "infra/k8s/training-campaign-job.yaml",
    "check-deployable-hold-markers.mjs --deployable training-campaign-job",
  ],
  "runtime-balancer": [null, "check-deployable-hold-markers.mjs --deployable runtime-balancer"],
  "runtime-balancer-staging": [null, "check-deployable-hold-markers.mjs --deployable runtime-balancer-staging"],
});

/** The deploy set a repository-relative path belongs to (first match). */
export function deploySetOf(rel) {
  return Object.keys(DEPLOY_SETS).find((set) => DEPLOY_SETS[set].some((f) => inSetEntry(f, rel))) ?? null;
}

/** Where operators READ apply instructions (runbooks, READMEs, manifests'
 * own headers, scripts, workflows, the run package generator). Every
 * `kubectl apply|create|replace -f <deploy-set file>` found there must be
 * preceded — on its line or within APPLY_GATE_WINDOW lines above — by that
 * set's pre-apply gate; otherwise an operator following the doc ships the
 * held set unrefused (P10 review: infra/runpod/README.md and
 * DUAL_MODEL_ROUTING_RUNBOOK.md applied the balancer with no gate). */
export const APPLY_DOC_ROOTS = Object.freeze([
  "README.md",
  "docs",
  "infra",
  "ops",
  "scripts",
  ".github/workflows",
  "ml/scripts",
  "ml/src/aivo_ml/qualification_run_package.py",
]);
/** Generated or historical evidence records and test fixtures are not
 * instructions (and signed records are never edited). */
const APPLY_DOC_EXCLUDE = [
  /^docs\/aivo-model-program\/evidence\//,
  /(^|\/)(node_modules|__tests__|tests?|fixtures|\.venv|dist|build)\//,
  /^scripts\/ci\/check-deployable-hold-markers\.mjs$/,
];
const APPLY_DOC_EXT = /\.(md|sh|ya?ml|py|mjs|js|txt)$/;
export const APPLY_GATE_WINDOW = 8;
const APPLY_RE = /kubectl\b[^\n]*?\b(?:apply|create|replace)\b[^\n]*?(?:\s-f|\s--filename)[=\s]+["'`]?([^\s"'`|;&)]+)/g;

/** `[{rel, line, set, target}]` apply commands of a deploy-set file that do
 * not name the set's gate first. `files` = `{rel: text}`. Pure. */
export function ungatedApplies(files) {
  const out = [];
  for (const [rel, text] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    const lines = text.split("\n");
    lines.forEach((line, index) => {
      for (const match of line.matchAll(APPLY_RE)) {
        const target = match[1].replace(/^\.\//, "");
        const set = deploySetOf(target);
        if (set === null) continue;
        const needle = DEPLOY_SET_APPLY_DOCS[set][1];
        const window = lines.slice(Math.max(0, index - APPLY_GATE_WINDOW), index + 1).join("\n");
        if (!window.includes(needle)) out.push({ rel, line: index + 1, set, target });
      }
    });
  }
  return out;
}

const FIRST_PARTY_IMAGE_RE = /^ghcr\.io\/artpromedia\//;

/** Held manifests whose first-party image has no signed lane yet: the image
 * VALUE is a non-pullable marker until the lane records a digest (then the
 * register entry leaves with the resolution). */
export const NON_PULLABLE_IMAGE_PINS = Object.freeze({
  "infra/k8s/training-campaign-job.yaml": [
    "image: ghcr.io/artpromedia/aivo-ml-runner@sha256:REPLACE_WITH_SIGNED_RUNNER_IMAGE_DIGEST",
  ],
  "infra/runpod/balancer/k8s.yaml": [
    "image: ghcr.io/artpromedia/aivo-runtime-balancer@sha256:REPLACE_WITH_SIGNED_BALANCER_IMAGE_DIGEST",
  ],
  "infra/runpod/balancer/k8s-dual-model.yaml": [
    "image: ghcr.io/artpromedia/aivo-runtime-balancer@sha256:REPLACE_WITH_SIGNED_BALANCER_IMAGE_DIGEST",
  ],
});

/**
 * The CLOSED enforcer table. The register references ids only, so a data
 * edit cannot invent an enforcer: each one names the paths it covers and the
 * refusal code that must still exist in the tree for it to count.
 */
export const ENFORCERS = Object.freeze({
  "model-serving-manifests-deployable": {
    command: "node scripts/ci/check-model-serving-manifests.mjs --deployable",
    covers: (p) => /^infra\/k8s\/model-serving\/[^/]+\.yaml$/.test(p),
    proofs: [
      ["scripts/ci/check-model-serving-manifests.mjs", "BINDING-PLACEHOLDER-HELD"],
      ["infra/k8s/model-serving/kustomization.yaml", "check-model-serving-manifests.mjs --deployable"],
    ],
  },
  "startup-gate-binding-pins": {
    command: "ml/runtime/startup_validation.py step 0 (binding_pins_resolved) withholds Pod readiness",
    covers: (p) => /^infra\/k8s\/model-serving\/[^/]+\.yaml$/.test(p),
    proofs: [["ml/runtime/startup_validation.py", "binding_pins_resolved"]],
  },
  "hold-register-deployable": {
    command: "node scripts/ci/check-deployable-hold-markers.mjs --deployable <set>",
    covers: (p) => deploySetOf(p) !== null,
    // The set's apply instruction must name this gate.
    proofs: (p) => {
      const set = deploySetOf(p);
      if (set === null) return [];
      const [doc, needle] = DEPLOY_SET_APPLY_DOCS[set];
      return [[doc ?? p, needle]];
    },
  },
  // A held workload whose ONLY image is a non-hex @sha256:REPLACE_WITH_…
  // marker cannot start even when applied without the gate: the kubelet
  // refuses the reference (InvalidImageName) and a rolling update never
  // replaces a Ready pod with it. The proof is the image VALUE itself.
  "non-pullable-image-marker": {
    command: "the held workload's image is a non-hex @sha256:REPLACE_WITH_… marker the kubelet refuses (InvalidImageName)",
    covers: (p) => Object.hasOwn(NON_PULLABLE_IMAGE_PINS, p),
    proofs: (p) => (NON_PULLABLE_IMAGE_PINS[p] ?? []).map((needle) => [p, needle]),
  },
  "runpod-legacy-provision-retired": {
    command: "node infra/runpod/provision.mjs apply (refused without the retirement acknowledgement; <set-me:…> refused)",
    covers: (p) => p === "infra/runpod/fleet.json",
    proofs: [
      ["infra/runpod/provision.mjs", "I-UNDERSTAND-THIS-LANE-IS-RETIRED"],
      ["infra/runpod/provision.mjs", "<set-me:"],
    ],
  },
  "image-lane-refuses-placeholder-base": {
    command: "the signed image lanes refuse a placeholder base digest before building",
    covers: (p) => p === "docker/Dockerfile.ali-inference" || p === "docker/Dockerfile.runtime-proxy",
    proofs: [
      [".github/workflows/model-serving-image-supply-chain.yml", 'reason="placeholder base digest"'],
      [".github/workflows/model-runtime-proxy-supply-chain.yml", 'reason="placeholder base digest"'],
    ],
  },
});

function inSetEntry(entry, rel) {
  if (entry.endsWith("/")) {
    return rel.startsWith(entry) && !rel.slice(entry.length).includes("/") && rel.endsWith(".yaml");
  }
  return rel === entry;
}

// ---------------------------------------------------------------------------
// Pure detectors.
// ---------------------------------------------------------------------------

function countMarkers(text, add) {
  for (const [kind, re] of Object.entries(MARKERS)) {
    const hits = text.match(re);
    if (hits) add(kind, hits.length);
  }
}

function jsonWalk(value, add) {
  if (typeof value === "string") countMarkers(value, add);
  else if (Array.isArray(value)) value.forEach((v) => jsonWalk(v, add));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) if (!PROSE_KEYS.has(k)) jsonWalk(v, add);
  }
}

/** Marker counts in ONE file's values: `{kind: count}`. YAML / Dockerfile
 * comment lines and trailing ` # …` comments are skipped; JSON prose keys
 * are skipped. A JSON file that does not parse is scanned as text. Pure. */
export function markersInFile(rel, text) {
  const counts = {};
  const add = (kind, n) => {
    counts[kind] = (counts[kind] ?? 0) + n;
  };
  if (rel.endsWith(".json")) {
    let doc;
    try {
      doc = JSON.parse(text);
    } catch {
      countMarkers(text, add);
      return counts;
    }
    jsonWalk(doc, add);
    return counts;
  }
  for (const raw of text.split("\n")) {
    if (/^\s*#/.test(raw)) continue;
    countMarkers(raw.replace(/\s#\s.*$/, ""), add);
  }
  return counts;
}

/** Is this repository-relative path one the gate scans? */
export function isScannedFile(rel) {
  if (/(^|\/)(tests?|__tests__|fixtures)\//.test(rel)) return false;
  const name = path.posix.basename(rel);
  return /\.(ya?ml|json)$/.test(rel) || /^Dockerfile(\.|$)/.test(name);
}

/** Occurrence groups `{path, marker, count}` over `{rel: text}`. Pure. */
export function occurrences(files) {
  const out = [];
  for (const [rel, text] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    for (const [marker, count] of Object.entries(markersInFile(rel, text))) out.push({ path: rel, marker, count });
  }
  return out;
}

const finding = (code, message, evidence) => {
  if (!CODES.includes(code)) throw new Error(`unknown code ${code}`);
  return { code, message, evidence };
};

/** Register ⇄ tree reconciliation. `ctx.readFile(rel)` returns text|null. Pure
 * over its inputs. */
export function reconcileRegister(register, found, ctx) {
  const findings = [];
  if (!register || register.kind !== REGISTER_KIND || !Array.isArray(register.entries)) {
    return [finding("HOLD-REGISTER-INVALID", `register is not a ${REGISTER_KIND} document with entries[]`, REGISTER)];
  }
  const byKey = new Map();
  for (const entry of register.entries) {
    const key = `${entry?.path}|${entry?.marker}`;
    const problems = [];
    if (typeof entry?.id !== "string" || !entry.id) problems.push("id");
    if (typeof entry?.path !== "string" || !entry.path) problems.push("path");
    if (!Object.hasOwn(MARKERS, entry?.marker)) problems.push(`marker:${entry?.marker}`);
    if (!Number.isInteger(entry?.count) || entry.count < 1) problems.push("count");
    if (!DISPOSITIONS.includes(entry?.disposition)) problems.push(`disposition:${entry?.disposition}`);
    if (typeof entry?.owner !== "string" || !entry.owner.trim()) problems.push("owner");
    if (typeof entry?.resolution !== "string" || !entry.resolution.trim()) problems.push("resolution");
    if (!Array.isArray(entry?.blocks) || entry.blocks.some((b) => !BLOCKS.includes(b))) problems.push("blocks");
    // A deployable HOLD always blocks a named result; a retired lane or a
    // build-time input default (the lane supplies the reviewed value) may not.
    if (entry?.disposition === "hold" && Array.isArray(entry?.blocks) && entry.blocks.length === 0) {
      problems.push("blocks:empty-for-a-hold");
    }
    if (problems.length) {
      findings.push(
        finding("HOLD-REGISTER-INVALID", `${entry?.id ?? "?"}: invalid field(s) ${problems.join(", ")}`, key),
      );
      continue;
    }
    if (byKey.has(key)) {
      findings.push(finding("HOLD-REGISTER-INVALID", `${entry.id}: duplicate of ${byKey.get(key).id}`, key));
      continue;
    }
    byKey.set(key, entry);
    const enforcers = Array.isArray(entry.enforcedBy) ? entry.enforcedBy : [];
    if (enforcers.length === 0) {
      findings.push(finding("HOLD-UNENFORCED", `${entry.id}: names no enforcer — nothing refuses to ship it`, key));
    }
    for (const id of enforcers) {
      const enforcer = ENFORCERS[id];
      if (!enforcer) {
        findings.push(finding("HOLD-UNENFORCED", `${entry.id}: unknown enforcer ${id}`, key));
        continue;
      }
      if (!enforcer.covers(entry.path)) {
        findings.push(finding("HOLD-UNENFORCED", `${entry.id}: enforcer ${id} does not cover ${entry.path}`, key));
      }
      const proofs = typeof enforcer.proofs === "function" ? enforcer.proofs(entry.path) : enforcer.proofs;
      if (proofs.length === 0) {
        findings.push(finding("HOLD-UNENFORCED", `${entry.id}: enforcer ${id} has no proof for ${entry.path}`, key));
      }
      for (const [proofPath, needle] of proofs) {
        const text = ctx.readFile(proofPath);
        if (text == null || !text.includes(needle)) {
          findings.push(
            finding(
              "HOLD-UNENFORCED",
              `${entry.id}: enforcer ${id} lost its refusal (${proofPath} no longer contains ${JSON.stringify(needle)})`,
              key,
            ),
          );
        }
      }
      // The pre-apply gate enforces only where EVERY documented apply of the
      // set runs it first; one ungated runbook line is an unrefused path.
      if (id === "hold-register-deployable") {
        const set = deploySetOf(entry.path);
        for (const u of (ctx.ungatedApplies ?? []).filter((a) => a.set === set)) {
          findings.push(
            finding(
              "HOLD-UNENFORCED",
              `${entry.id}: ${u.rel}:${u.line} applies ${u.target} without ${DEPLOY_SET_APPLY_DOCS[set][1]} — the gate does not guard that path`,
              key,
            ),
          );
        }
      }
    }
  }
  const seen = new Set();
  for (const occ of found) {
    const key = `${occ.path}|${occ.marker}`;
    seen.add(key);
    const entry = byKey.get(key);
    if (!entry) {
      findings.push(
        finding(
          "UNREGISTERED-HOLD-MARKER",
          `${occ.count} ${occ.marker} marker(s) in ${occ.path} are not in the hold register (resolve them from a recorded artifact, retire the path, or register an enforced HOLD)`,
          key,
        ),
      );
    } else if (entry.count !== occ.count) {
      findings.push(
        finding(
          "HOLD-REGISTER-STALE",
          `${entry.id}: register says ${entry.count} ${occ.marker} marker(s) in ${occ.path}, the tree has ${occ.count}`,
          key,
        ),
      );
    }
  }
  for (const [key, entry] of byKey) {
    if (!seen.has(key)) {
      findings.push(
        finding(
          "HOLD-REGISTER-STALE",
          `${entry.id}: register names ${entry.count} ${entry.marker} marker(s) in ${entry.path}, the tree has none — record the resolution (and its artifact) by removing the entry`,
          key,
        ),
      );
    }
  }
  return findings;
}

/** Apply-lane issues for parsed documents of one deploy set. Pure. */
export function deploySetIssues(docs, recorded) {
  const issues = [...placeholderPinIssues(docs), ...imagePinIssues(docs, recorded)];
  for (const doc of docs) {
    if (!doc || typeof doc !== "object" || doc.kind === "ConfigMap") continue;
    const name = String(doc.metadata?.name ?? "?");
    const containers = [];
    const walk = (node) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) return node.forEach(walk);
      for (const key of ["containers", "initContainers"]) {
        if (Array.isArray(node[key])) containers.push(...node[key]);
      }
      Object.values(node).forEach(walk);
    };
    walk(doc);
    for (const container of containers) {
      const image = String(container?.image ?? "");
      const repository = image.split("@")[0].replace(/:[^/:]+$/, "");
      if (FIRST_PARTY_IMAGE_RE.test(repository) && !recorded.has(repository)) {
        issues.push(`ungoverned-first-party-image:${name}:${String(container?.name ?? "?")}`);
      }
    }
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Tree readers.
// ---------------------------------------------------------------------------

export function readRel(rel, root = ROOT) {
  try {
    return fs.readFileSync(path.join(root, rel), "utf8");
  } catch {
    return null;
  }
}

export function scannedFiles(root = ROOT) {
  const out = {};
  const visit = (rel) => {
    const abs = path.join(root, rel);
    let stat;
    try {
      stat = fs.statSync(abs);
    } catch {
      return;
    }
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(abs).sort()) visit(path.posix.join(rel, name));
    } else if (isScannedFile(rel)) {
      out[rel] = fs.readFileSync(abs, "utf8");
    }
  };
  for (const scanRoot of SCAN_ROOTS) visit(scanRoot);
  return out;
}

export function deploySetFiles(set, root = ROOT) {
  const files = [];
  for (const entry of DEPLOY_SETS[set] ?? []) {
    if (entry.endsWith("/")) {
      const dir = path.join(root, entry);
      for (const name of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) {
        if (name.endsWith(".yaml")) files.push(entry + name);
      }
    } else files.push(entry);
  }
  return files;
}

/** A Job's generateName stands in for its name in issue codes. */
function withName(doc) {
  const meta = doc?.metadata;
  if (meta && !meta.name && typeof meta.generateName === "string") {
    return { ...doc, metadata: { ...meta, name: meta.generateName.replace(/-$/, "") } };
  }
  return doc;
}

/** `{issues: [{rel, issue}], errors: finding[]}` for one deploy set. */
export function deploySetIssueList(set, root = ROOT) {
  if (!Object.hasOwn(DEPLOY_SETS, set)) {
    return {
      issues: [],
      errors: [
        finding("DEPLOY-SET-HELD", `unknown deploy set ${set} (known: ${Object.keys(DEPLOY_SETS).join(", ")})`, String(set)),
      ],
    };
  }
  let recorded;
  try {
    recorded = recordedImageDigests(JSON.parse(readRel(SUPPLY_CHAIN, root) ?? "null"));
  } catch {
    return {
      issues: [],
      errors: [finding("DEPLOY-SET-HELD", `${SUPPLY_CHAIN} unreadable — image pins cannot be proven`, set)],
    };
  }
  const issues = [];
  const errors = [];
  for (const rel of deploySetFiles(set, root)) {
    const text = readRel(rel, root);
    if (text == null) {
      errors.push(finding("DEPLOY-SET-HELD", `${rel} missing — the set cannot be proven`, rel));
      continue;
    }
    let docs;
    try {
      docs = parseYamlDocuments(text)
        .filter((d) => d?.kind !== "Kustomization")
        .map(withName);
    } catch (err) {
      errors.push(
        finding("DEPLOY-SET-HELD", `${rel} outside the provable YAML subset: ${String(err.message).slice(0, 100)}`, rel),
      );
      continue;
    }
    for (const issue of deploySetIssues(docs, recorded)) issues.push({ rel, issue });
  }
  return { issues, errors };
}

/** Apply lane: every issue in the set refuses the apply. */
export function evaluateDeploySet(set, root = ROOT) {
  const { issues, errors } = deploySetIssueList(set, root);
  return [...errors, ...issues.map(({ rel, issue }) => finding("DEPLOY-SET-HELD", `${set}: ${issue}`, rel))];
}

/** Default lane over the deploy sets: parser-only holds must be named in
 * `register.setHolds` (and every named one must still occur); a digest no
 * signed lane recorded is a contradiction, never a hold. Pure. */
export function reconcileSetHolds(register, issuesBySet) {
  const findings = [];
  const setHolds = Array.isArray(register?.setHolds) ? register.setHolds : [];
  const named = new Map();
  for (const hold of setHolds) {
    const problems = [];
    if (typeof hold?.id !== "string" || !hold.id) problems.push("id");
    if (!Object.hasOwn(DEPLOY_SETS, hold?.set)) problems.push(`set:${hold?.set}`);
    if (!Array.isArray(hold?.issues) || hold.issues.length === 0) problems.push("issues");
    else if (hold.issues.some((i) => !PARSER_ONLY_ISSUES.includes(String(i).split(":")[0]))) {
      problems.push("issues:not-parser-only");
    }
    if (hold?.disposition !== "hold") problems.push(`disposition:${hold?.disposition}`);
    if (typeof hold?.owner !== "string" || !hold.owner.trim()) problems.push("owner");
    if (typeof hold?.resolution !== "string" || !hold.resolution.trim()) problems.push("resolution");
    if (!Array.isArray(hold?.blocks) || hold.blocks.length === 0 || hold.blocks.some((b) => !BLOCKS.includes(b))) {
      problems.push("blocks");
    }
    if (problems.length) {
      findings.push(
        finding("HOLD-REGISTER-INVALID", `${hold?.id ?? "?"}: invalid set hold field(s) ${problems.join(", ")}`, String(hold?.set)),
      );
      continue;
    }
    for (const issue of hold.issues) named.set(`${hold.set}|${issue}`, hold.id);
  }
  const seen = new Set();
  for (const [set, issues] of Object.entries(issuesBySet)) {
    for (const { rel, issue } of issues) {
      const code = issue.split(":")[0];
      if (code === "unrecorded-image-digest") {
        findings.push(finding("IMAGE-PIN-UNRECORDED", `${set}: ${issue} — pin the digest the supply-chain record names`, rel));
        continue;
      }
      if (!PARSER_ONLY_ISSUES.includes(code)) continue; // textual markers: reconciled per file
      const key = `${set}|${issue}`;
      seen.add(key);
      if (!named.has(key)) {
        findings.push(finding("UNREGISTERED-HOLD-MARKER", `${set}: ${issue} is not named in the register's setHolds`, rel));
      }
    }
  }
  for (const [key, id] of named) {
    if (!seen.has(key)) {
      findings.push(
        finding("HOLD-REGISTER-STALE", `${id}: set hold ${key.replace("|", ": ")} no longer occurs — remove it with the resolution`, key),
      );
    }
  }
  return findings;
}

/** `{rel: text}` of every instruction-bearing file under APPLY_DOC_ROOTS. */
export function applyDocFiles(root = ROOT) {
  const out = {};
  const visit = (rel) => {
    if (APPLY_DOC_EXCLUDE.some((re) => re.test(rel))) return;
    const abs = path.join(root, rel);
    let stat;
    try {
      stat = fs.statSync(abs);
    } catch {
      return;
    }
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(abs).sort()) visit(path.posix.join(rel, name));
    } else if (APPLY_DOC_EXT.test(rel) && stat.size < 4 * 1024 * 1024) {
      const text = fs.readFileSync(abs, "utf8");
      if (text.includes("kubectl")) out[rel] = text;
    }
  };
  for (const docRoot of APPLY_DOC_ROOTS) visit(docRoot);
  return out;
}

/** Default-lane findings for apply instructions that skip their gate. Pure. */
export function ungatedApplyFindings(ungated) {
  return ungated.map((u) =>
    finding(
      "HOLD-APPLY-UNGATED",
      `${u.rel}:${u.line} applies ${u.target} (deploy set ${u.set}) without running ${DEPLOY_SET_APPLY_DOCS[u.set][1]} first — put the gate on that line or within ${APPLY_GATE_WINDOW} lines above it`,
      `${u.rel}:${u.line}`,
    ),
  );
}

export function evaluateTree(root = ROOT) {
  const text = readRel(REGISTER, root);
  let register = null;
  try {
    register = JSON.parse(text ?? "null");
  } catch {
    register = null;
  }
  const ungated = ungatedApplies(applyDocFiles(root));
  const findings = reconcileRegister(register, occurrences(scannedFiles(root)), {
    readFile: (rel) => readRel(rel, root),
    ungatedApplies: ungated,
  });
  findings.push(...ungatedApplyFindings(ungated));
  const issuesBySet = {};
  for (const set of Object.keys(DEPLOY_SETS)) {
    const { issues, errors } = deploySetIssueList(set, root);
    findings.push(...errors);
    issuesBySet[set] = issues;
  }
  findings.push(...reconcileSetHolds(register, issuesBySet));
  return findings;
}

// ---------------------------------------------------------------------------
// Self-test (mutation-proof).
// ---------------------------------------------------------------------------

export function runSelfTest() {
  const problems = [];
  const detail = [];
  const expect = (name, findings, want) => {
    const codes = new Set(findings.map((f) => f.code));
    if (want === null) {
      if (findings.length) problems.push(`${name}: control flagged (${[...codes].join(",")})`);
      else detail.push(`ok  ${name}: control clean`);
    } else if (!codes.has(want)) {
      problems.push(`${name}: expected ${want}, got ${[...codes].join(",") || "none"}`);
    } else detail.push(`ok  ${name}: ${want} detected`);
  };
  const zero = "sha256:" + "0".repeat(64);
  const files = {
    "infra/k8s/model-serving/x.yaml": `# a comment with PLACEHOLDER is prose\nkind: ConfigMap\ndata:\n  deploymentId: "dep-x-PLACEHOLDER-shadow"\n  imageDigest: "${zero}"  # trailing PLACEHOLDER prose\n`,
    "infra/runpod/fleet.json": JSON.stringify({ notes: ["<set-me:…> prose"], pods: [{ imageName: "<set-me:image>" }] }),
  };
  const found = occurrences(files);
  const base = {
    kind: REGISTER_KIND,
    entries: [
      { id: "T1", path: "infra/k8s/model-serving/x.yaml", marker: "placeholder", count: 1, disposition: "hold", owner: "o", resolution: "r", blocks: ["servingQualified"], enforcedBy: ["model-serving-manifests-deployable"] },
      { id: "T2", path: "infra/k8s/model-serving/x.yaml", marker: "all-zero-digest", count: 1, disposition: "hold", owner: "o", resolution: "r", blocks: ["servingQualified"], enforcedBy: ["model-serving-manifests-deployable"] },
      { id: "T3", path: "infra/runpod/fleet.json", marker: "set-me", count: 1, disposition: "retired", owner: "o", resolution: "r", blocks: [], enforcedBy: ["runpod-legacy-provision-retired"] },
    ],
  };
  const proofs = {
    "scripts/ci/check-model-serving-manifests.mjs": "BINDING-PLACEHOLDER-HELD",
    "infra/k8s/model-serving/kustomization.yaml": "node scripts/ci/check-model-serving-manifests.mjs --deployable",
    "infra/runpod/provision.mjs": 'I-UNDERSTAND-THIS-LANE-IS-RETIRED "<set-me:"',
  };
  const ctx = { readFile: (rel) => proofs[rel] ?? null };
  const clone = (v) => JSON.parse(JSON.stringify(v));
  expect("control", reconcileRegister(base, found, ctx), null);
  expect("unregistered", reconcileRegister({ ...base, entries: base.entries.slice(1) }, found, ctx), "UNREGISTERED-HOLD-MARKER");
  const stale = clone(base);
  stale.entries[1].count = 2;
  expect("stale-count", reconcileRegister(stale, found, ctx), "HOLD-REGISTER-STALE");
  expect(
    "stale-resolved",
    reconcileRegister(base, found.filter((o) => o.marker !== "all-zero-digest"), ctx),
    "HOLD-REGISTER-STALE",
  );
  const invalid = clone(base);
  invalid.entries[0].disposition = "fine";
  expect("invalid-disposition", reconcileRegister(invalid, found, ctx), "HOLD-REGISTER-INVALID");
  const dup = clone(base);
  dup.entries.push({ ...dup.entries[0], id: "T9" });
  expect("duplicate", reconcileRegister(dup, found, ctx), "HOLD-REGISTER-INVALID");
  const unenforced = clone(base);
  unenforced.entries[0].enforcedBy = [];
  expect("no-enforcer", reconcileRegister(unenforced, found, ctx), "HOLD-UNENFORCED");
  const wrongScope = clone(base);
  wrongScope.entries[2].enforcedBy = ["model-serving-manifests-deployable"];
  expect("enforcer-wrong-scope", reconcileRegister(wrongScope, found, ctx), "HOLD-UNENFORCED");
  expect(
    "enforcer-lost-refusal",
    reconcileRegister(base, found, { readFile: (rel) => (rel === "infra/runpod/provision.mjs" ? "apply()" : ctx.readFile(rel)) }),
    "HOLD-UNENFORCED",
  );
  const realDigest = "sha256:" + "d".repeat(64);
  const recorded = new Map([["ghcr.io/artpromedia/aivo-ali-inference", realDigest]]);
  const job = (image) => [{ kind: "Job", metadata: { name: "j" }, spec: { template: { spec: { containers: [{ name: "c", image }] } } } }];
  const asFindings = (issues) => issues.map((i) => finding("DEPLOY-SET-HELD", i, "self-test"));
  expect("deploy-set-control", asFindings(deploySetIssues(job(`ghcr.io/artpromedia/aivo-ali-inference@${realDigest}`), recorded)), null);
  expect(
    "deploy-set-malformed-digest",
    asFindings(deploySetIssues(job("ghcr.io/artpromedia/aivo-ml-runner@sha256:REPLACE_WITH_SIGNED_RUNNER_IMAGE_DIGEST"), recorded)),
    "DEPLOY-SET-HELD",
  );
  expect(
    "deploy-set-ungoverned-first-party",
    asFindings(deploySetIssues(job(`ghcr.io/artpromedia/aivo-runtime-balancer:2026-09-04@sha256:${"a".repeat(64)}`), recorded)),
    "DEPLOY-SET-HELD",
  );
  expect(
    "deploy-set-configmap-set-me",
    asFindings(deploySetIssues([{ kind: "ConfigMap", metadata: { name: "id" }, data: { AIVO_BALANCER_EXPECTED_STAGE: "<set-me:stage>" } }], recorded)),
    "DEPLOY-SET-HELD",
  );
  // Set holds: parser-only issues must be named; unrecorded digests never can be.
  const setRegister = {
    setHolds: [
      { id: "S1", set: "runtime-balancer", issues: ["ungoverned-first-party-image:b:balancer"], disposition: "hold", owner: "o", resolution: "r", blocks: ["servingQualified"] },
    ],
  };
  const balancerIssues = { "runtime-balancer": [{ rel: "k.yaml", issue: "ungoverned-first-party-image:b:balancer" }] };
  expect("set-holds-control", reconcileSetHolds(setRegister, balancerIssues), null);
  expect("set-holds-unnamed", reconcileSetHolds({ setHolds: [] }, balancerIssues), "UNREGISTERED-HOLD-MARKER");
  expect("set-holds-stale", reconcileSetHolds(setRegister, { "runtime-balancer": [] }), "HOLD-REGISTER-STALE");
  expect(
    "set-holds-unrecorded-digest-is-never-a-hold",
    reconcileSetHolds(setRegister, {
      "runtime-balancer": [...balancerIssues["runtime-balancer"], { rel: "k.yaml", issue: "unrecorded-image-digest:b:proxy" }],
    }),
    "IMAGE-PIN-UNRECORDED",
  );
  const textualAsSetHold = clone(setRegister);
  textualAsSetHold.setHolds[0].issues = ["placeholder-deployment-id:b"];
  expect("set-holds-textual-code-refused", reconcileSetHolds(textualAsSetHold, { "runtime-balancer": [] }), "HOLD-REGISTER-INVALID");
  // Apply instructions: every documented apply of a deploy set runs its gate first.
  const gate = "node scripts/ci/check-deployable-hold-markers.mjs --deployable runtime-balancer";
  const apply = "kubectl apply -f infra/runpod/balancer/k8s.yaml";
  expect("apply-ungated", ungatedApplyFindings(ungatedApplies({ "docs/r.md": `\`\`\`bash\n${apply}\n\`\`\`\n` })), "HOLD-APPLY-UNGATED");
  expect("apply-gated-control", ungatedApplyFindings(ungatedApplies({ "docs/r.md": `${gate}\n${apply}\n` })), null);
  expect(
    "apply-gated-inline-control",
    ungatedApplyFindings(ungatedApplies({ "docs/r.md": `run \`${gate} && ${apply}\`` })),
    null,
  );
  expect(
    "apply-another-sets-gate",
    ungatedApplyFindings(ungatedApplies({ "docs/r.md": `${gate.replace("runtime-balancer", "netpol-conformance")}\n${apply}\n` })),
    "HOLD-APPLY-UNGATED",
  );
  expect(
    "apply-gate-too-far-above",
    ungatedApplyFindings(ungatedApplies({ "docs/r.md": `${gate}\n${"x\n".repeat(APPLY_GATE_WINDOW + 1)}${apply}\n` })),
    "HOLD-APPLY-UNGATED",
  );
  const balancerRegister = {
    kind: REGISTER_KIND,
    entries: [
      { id: "T4", path: "infra/runpod/balancer/k8s.yaml", marker: "set-me", count: 1, disposition: "hold", owner: "o", resolution: "r", blocks: ["servingQualified"], enforcedBy: ["hold-register-deployable", "non-pullable-image-marker"] },
    ],
  };
  const balancerFound = [{ path: "infra/runpod/balancer/k8s.yaml", marker: "set-me", count: 1 }];
  const balancerText = `# ${gate}\n#   ${apply}\n          ${NON_PULLABLE_IMAGE_PINS["infra/runpod/balancer/k8s.yaml"][0]}\n`;
  const balancerCtx = (text, ungated = []) => ({
    readFile: (rel) => (rel === "infra/runpod/balancer/k8s.yaml" ? text : null),
    ungatedApplies: ungated,
  });
  expect("balancer-control", reconcileRegister(balancerRegister, balancerFound, balancerCtx(balancerText)), null);
  expect(
    "balancer-gate-bypassed-by-a-runbook",
    reconcileRegister(balancerRegister, balancerFound, balancerCtx(balancerText, [{ rel: "docs/r.md", line: 2, set: "runtime-balancer", target: "infra/runpod/balancer/k8s.yaml" }])),
    "HOLD-UNENFORCED",
  );
  expect(
    "balancer-image-pullable-again",
    reconcileRegister(
      balancerRegister,
      balancerFound,
      balancerCtx(balancerText.replace(/@sha256:REPLACE_WITH_[A-Z_]+/, `:2026-09-04@sha256:${"a".repeat(64)}`)),
    ),
    "HOLD-UNENFORCED",
  );
  return { ok: problems.length === 0, problems, detail };
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------

function writeFindings(findings) {
  const doc = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: findings.map((f) => ({ severity: "P0", ...f })).sort((a, b) => (a.code + a.evidence).localeCompare(b.code + b.evidence)),
    summary: { total: findings.length },
  };
  fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(doc, null, 2) + "\n", "utf8");
  return doc;
}

function main() {
  const args = process.argv.slice(2);
  const self = runSelfTest();
  if (args.includes("--self-test")) {
    for (const line of self.detail) console.log(`[self-test] ${line}`);
    for (const p of self.problems) console.error(`[self-test] FAIL ${p}`);
    console.log(self.ok ? "self-test PASS" : `self-test FAIL: ${self.problems.length}`);
    process.exit(self.ok ? 0 : 1);
  }
  const findings = self.ok
    ? []
    : self.problems.map((p) => finding("SELF-TEST", `detector broken, gate fails closed: ${p}`, "--self-test"));
  const setIndex = args.indexOf("--deployable");
  let lane = "register";
  if (setIndex >= 0) {
    const set = args[setIndex + 1];
    lane = `deployable:${set}`;
    findings.push(...evaluateDeploySet(set));
  } else {
    findings.push(...evaluateTree());
  }
  const doc = writeFindings(findings);
  if (args.includes("--json")) {
    process.stdout.write(JSON.stringify(doc, null, 2) + "\n");
  } else {
    let entries = [];
    try {
      const register = JSON.parse(readRel(REGISTER) ?? "{}");
      entries = Array.isArray(register.entries) ? register.entries : [];
    } catch {
      entries = [];
    }
    const tally = Object.fromEntries(
      DISPOSITIONS.map((d) => [d, entries.filter((e) => e.disposition === d).reduce((n, e) => n + (e.count ?? 0), 0)]),
    );
    console.log(
      `${SCRIPT_NAME} — self-test ${self.ok ? "passed" : "FAILED"}; lane=${lane}; register entries=${entries.length}; markers ${DISPOSITIONS.map((d) => `${d}=${tally[d]}`).join(" ")}`,
    );
    for (const f of doc.findings) console.log(`[${f.severity}] ${f.code}: ${f.message}`);
    console.log(`${doc.findings.length === 0 ? "PASS" : "FAIL"}: total=${doc.summary.total}`);
  }
  process.exit(doc.findings.length > 0 ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main();
}
