#!/usr/bin/env node
/**
 * check-image-evidence-policy.mjs  (pnpm audit:image-evidence)
 *
 * The ADOPTED image-evidence policy (C10), enforced at release time and
 * reported in the default lane. The policy itself lives in the record it
 * governs — infra/k8s/model-serving/supply-chain-record.json `evidencePolicy`
 * ({maxScanAgeDaysForRelease, failOn, highRequiresDisposition,
 * requireSignature, requireProvenance, requireSbom}) — so a reader of the
 * record sees the bar the images are held to, and this gate refuses to run
 * without it.
 *
 * Two lanes:
 *   default    structural problems FAIL (exit 1); release-class problems are
 *              reported as HOLD (exit 0) — the committed inference HOLD is a
 *              deliberate, honest state and must not redden every audit run.
 *   --release  every release-class problem is P0 and FAILS. This is the lane
 *              the release-target compiler / operator apply path runs.
 *
 * Structural (always FAIL):
 *   EVIDENCE-POLICY-MISSING    the record carries no valid evidencePolicy.
 *   RECORD-SHAPE               a per-image record is malformed (digest, review
 *                              digest mismatch, counts not integers…).
 *   TEMPLATE-DIGEST-MISMATCH   a RunPod deployment template pins a digest other
 *                              than the record's for that repository.
 *   DISPOSITION-INVALID        a dispositions[] entry claims `accepted` /
 *                              `fixed` without authority+decidedAt+evidenceRef
 *                              +findingIds (accepted) or fixedImageDigest+
 *                              findingIds (fixed), or has an unknown status.
 *   DISPOSITION-DIGEST-MISMATCH a disposition keyed to a DIFFERENT image
 *                              digest — dispositions never transfer between
 *                              images (the training image never inherits the
 *                              inference HOLD, and vice versa).
 *   EVIDENCE-SHAPE             an --evidence document is not a well-formed
 *                              aivo.image-evidence/1.
 *   EVIDENCE-UNKNOWN-IMAGE     an --evidence document names an image the
 *                              record does not track.
 *   EVIDENCE-SOURCE-MISMATCH   the evidence claims the record's exact digest
 *                              but a different sourceCommit.
 *
 * Release-class (HOLD by default, P0 with --release):
 *   SCAN-STALE                 vulnerability DB built more than
 *                              maxScanAgeDaysForRelease days before now.
 *   SCAN-COUNTS-UNKNOWN        no recorded severity counts for the image.
 *   VULN-CRITICAL              any Critical finding (failOn).
 *   VULN-HIGH-UNDISPOSITIONED  High findings not covered by a valid `fixed` or
 *                              `accepted` disposition for THIS digest; the
 *                              message names what blocks (count, inventory
 *                              location, open entries by package/owner).
 *   SIGNATURE-MISSING / PROVENANCE-MISSING / SBOM-MISSING / SCAN-MISSING
 *   SECURITY-REVIEW-HOLD       the record's securityReview.status is HOLD.
 *   EVIDENCE-DIGEST-MISMATCH   an --evidence document's imageDigest differs
 *                              from what the deployment templates pin for
 *                              that repository (stale or wrong evidence).
 *
 * `emit` writes the standard evidence document the three signed image lanes
 * upload (artifact image-evidence-<lane>) and the release-target compiler
 * consumes (--image-evidence FILE) instead of manual digest copying:
 *   node scripts/ci/check-image-evidence-policy.mjs emit --lane inference \
 *     --image ghcr.io/… --image-digest sha256:… --source-commit <40hex> \
 *     --base-image vllm/vllm-openai --base-tag v0.29.0 --base-digest sha256:… \
 *     --platform linux/amd64 --dockerfile docker/Dockerfile.ali-inference \
 *     --sbom FILE --syft-version 1.51.1 --cataloger-selection "-binary,-model" \
 *     --scan FILE --provenance FILE --floor FILE \
 *     --signature-identity https://github.com/<repo>/ --oidc-issuer https://token.actions.githubusercontent.com \
 *     --workflow-run URL --out FILE
 * It binds scan scope (cataloger exclusions, SBOM format, platform), source
 * SHA, base digest and the runtime versions measured INSIDE the image, hashes
 * the SBOM/scan/provenance files, and refuses to invent anything it cannot
 * read (no DB build time in the grype output → refuse).
 *
 * SELF-TEST (mutation-proof, house pattern): planted stale scan, missing
 * signature, undispositioned High, mismatched digest, critical, invalid /
 * cross-image disposition, and a clean control that must stay clean; plus an
 * emit → validate round trip. Runs first in every lane; a broken detector
 * fails the gate closed.
 *
 * Output: .sweep/findings-image-evidence-policy.json (house shape).
 * Exit: 1 on any failing finding, else 0.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const SCRIPT_NAME = "check-image-evidence-policy";
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-image-evidence-policy.json");
export const RECORD_FILE = path.join(ROOT, "infra", "k8s", "model-serving", "supply-chain-record.json");
export const TEMPLATE_DIR = path.join(ROOT, "infra", "runpod", "deployments", "dual-model");

export const EVIDENCE_KIND = "aivo.image-evidence/1";
export const PLACEHOLDER_DIGEST = "sha256:" + "0".repeat(64);
export const SEVERITIES = Object.freeze(["critical", "high", "medium", "low", "negligible"]);
export const DISPOSITION_STATUSES = Object.freeze(["open", "fixed", "accepted"]);
export const POLICY_FIELDS = Object.freeze([
  "maxScanAgeDaysForRelease",
  "failOn",
  "highRequiresDisposition",
  "requireSignature",
  "requireProvenance",
  "requireSbom",
]);
/** record key → image role; the evidence `lane` uses the same names. */
export const RECORD_IMAGES = Object.freeze({
  image: "inference",
  trainingImage: "training",
  runtimeProxyImage: "runtime-proxy",
  runtimeBalancerImage: "runtime-balancer",
  videoImage: "video",
});
const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
const SHA1_RE = /^[0-9a-f]{40}$/;
const RFC3339_RE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/;
const RELEASE_CLASS = new Set([
  "SCAN-STALE",
  "SCAN-COUNTS-UNKNOWN",
  "VULN-CRITICAL",
  "VULN-HIGH-UNDISPOSITIONED",
  "SIGNATURE-MISSING",
  "PROVENANCE-MISSING",
  "SBOM-MISSING",
  "SCAN-MISSING",
  "SECURITY-REVIEW-HOLD",
  "EVIDENCE-DIGEST-MISMATCH",
]);

// ── Small helpers ──────────────────────────────────────────────────

export function parseInstant(value) {
  if (typeof value !== "string" || !RFC3339_RE.test(value)) return NaN;
  return Date.parse(value.includes("T") ? value : `${value}T00:00:00Z`);
}

export function ageDays(instant, now) {
  const a = parseInstant(instant);
  const b = typeof now === "number" ? now : parseInstant(now);
  if (Number.isNaN(a) || Number.isNaN(b)) return NaN;
  return (b - a) / 86_400_000;
}

const isDigest = (v) => typeof v === "string" && DIGEST_RE.test(v) && v !== PLACEHOLDER_DIGEST;
const isNonNegInt = (v) => Number.isInteger(v) && v >= 0;
const sha256File = (file) => "sha256:" + crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

function finding(code, image, message, evidence, release) {
  return {
    code,
    severity: RELEASE_CLASS.has(code) ? (release ? "P0" : "HOLD") : "P0",
    failing: RELEASE_CLASS.has(code) ? Boolean(release) : true,
    image,
    message,
    evidence: evidence ?? null,
  };
}

// ── Policy ─────────────────────────────────────────────────────────

export function readPolicy(record) {
  const issues = [];
  const policy = record?.evidencePolicy;
  if (!policy || typeof policy !== "object") return { policy: null, issues: ["evidencePolicy missing"] };
  for (const key of POLICY_FIELDS) if (!(key in policy)) issues.push(`evidencePolicy.${key} missing`);
  if (!(Number.isInteger(policy.maxScanAgeDaysForRelease) && policy.maxScanAgeDaysForRelease > 0)) {
    issues.push("evidencePolicy.maxScanAgeDaysForRelease must be a positive integer");
  }
  if (!Array.isArray(policy.failOn) || !policy.failOn.every((s) => SEVERITIES.includes(s)) || !policy.failOn.includes("critical")) {
    issues.push("evidencePolicy.failOn must be a severity list that includes critical");
  }
  for (const key of ["highRequiresDisposition", "requireSignature", "requireProvenance", "requireSbom"]) {
    if (policy[key] !== true) issues.push(`evidencePolicy.${key} must be true (the adopted policy)`);
  }
  return { policy: issues.length ? null : policy, issues };
}

// ── Dispositions (keyed by image digest; never transferable) ──────

export function dispositionIssues(review, imageDigest) {
  const out = { structural: [], covered: 0, open: [], accepted: [], fixed: [] };
  const entries = Array.isArray(review?.dispositions) ? review.dispositions : [];
  entries.forEach((entry, i) => {
    const where = `dispositions[${i}]`;
    if (!entry || typeof entry !== "object" || !DISPOSITION_STATUSES.includes(entry.status)) {
      out.structural.push({ code: "DISPOSITION-INVALID", message: `${where}: status must be one of ${DISPOSITION_STATUSES.join("/")}` });
      return;
    }
    if (entry.imageDigest !== imageDigest) {
      out.structural.push({
        code: "DISPOSITION-DIGEST-MISMATCH",
        message: `${where}: keyed to ${String(entry.imageDigest).slice(0, 19)}… but this image is ${imageDigest.slice(0, 19)}… — a disposition never transfers between images`,
      });
      return;
    }
    const ids = Array.isArray(entry.findingIds) ? entry.findingIds.filter((x) => typeof x === "string" && x.trim()) : [];
    if (entry.status === "accepted") {
      const missing = ["authority", "decidedAt", "evidenceRef"].filter((k) => !(typeof entry[k] === "string" && entry[k].trim()));
      if (entry.decidedAt && Number.isNaN(parseInstant(entry.decidedAt))) missing.push("decidedAt(RFC3339)");
      if (ids.length === 0) missing.push("findingIds");
      if (missing.length) {
        out.structural.push({ code: "DISPOSITION-INVALID", message: `${where}: accepted without ${missing.join(", ")} — an acceptance without authority and evidence is a suppression` });
        return;
      }
      out.accepted.push(entry);
      out.covered += ids.length;
    } else if (entry.status === "fixed") {
      const missing = [];
      if (!isDigest(entry.fixedImageDigest) || entry.fixedImageDigest === imageDigest) missing.push("fixedImageDigest (a different, real digest)");
      if (ids.length === 0) missing.push("findingIds");
      if (missing.length) {
        out.structural.push({ code: "DISPOSITION-INVALID", message: `${where}: fixed without ${missing.join(", ")}` });
        return;
      }
      out.fixed.push(entry);
      out.covered += ids.length;
    } else {
      out.open.push(entry); // informational: never covers anything
    }
  });
  return out;
}

// ── Evidence documents (aivo.image-evidence/1) ─────────────────────

export function validateEvidence(doc) {
  const issues = [];
  if (!doc || typeof doc !== "object") return ["not-an-object"];
  if (doc.kind !== EVIDENCE_KIND) issues.push(`kind:${String(doc.kind)}!=${EVIDENCE_KIND}`);
  if (!Object.values(RECORD_IMAGES).includes(doc.lane)) issues.push("lane:unknown");
  if (typeof doc.image !== "string" || !/^[a-z0-9.-]+(?::\d+)?\/[a-z0-9._/-]+$/.test(doc.image)) issues.push("image:repository-only (no tag, no digest)");
  if (!isDigest(doc.imageDigest)) issues.push("imageDigest:not-sha256-or-placeholder");
  if (typeof doc.sourceCommit !== "string" || !SHA1_RE.test(doc.sourceCommit)) issues.push("sourceCommit:not-40hex");
  if (!doc.baseImage || typeof doc.baseImage.ref !== "string" || !isDigest(doc.baseImage.digest)) issues.push("baseImage:{ref,digest} required");
  if (typeof doc.platform !== "string" || !/^[a-z0-9]+\/[a-z0-9]+$/.test(doc.platform)) issues.push("platform:os/arch required");
  if (typeof doc.dockerfile !== "string" || !(doc.dockerfile.startsWith("docker/")
    || (doc.lane === "runtime-balancer" && doc.dockerfile === "infra/runpod/balancer/Dockerfile"))) issues.push("dockerfile:required");
  const sbom = doc.sbom;
  if (!sbom || !isDigest(sbom.digest) || typeof sbom.format !== "string" || typeof sbom.tool !== "string" || typeof sbom.version !== "string" || !Array.isArray(sbom.catalogerExclusions)) {
    issues.push("sbom:{digest,format,tool,version,catalogerExclusions[]} required");
  }
  const scan = doc.scan;
  if (!scan || typeof scan !== "object") {
    issues.push("scan:required");
  } else {
    if (!isDigest(scan.digest)) issues.push("scan.digest:not-sha256");
    if (typeof scan.tool !== "string" || typeof scan.version !== "string") issues.push("scan.tool/version:required");
    if (Number.isNaN(parseInstant(scan.dbBuilt))) issues.push("scan.dbBuilt:not-RFC3339");
    if (!scan.counts || !SEVERITIES.every((s) => isNonNegInt(scan.counts[s]))) issues.push("scan.counts:{critical,high,medium,low,negligible} ints required");
    if (scan.ignored !== undefined && !isNonNegInt(scan.ignored)) issues.push("scan.ignored:not-an-int");
  }
  if (!doc.provenance || !isDigest(doc.provenance.digest) || typeof doc.provenance.type !== "string") issues.push("provenance:{digest,type} required");
  const sig = doc.signature;
  if (!sig || sig.tool !== "cosign" || typeof sig.identity !== "string" || !sig.identity.trim() || sig.verifiedInRun !== true) {
    issues.push("signature:{tool:cosign,identity,verifiedInRun:true} required");
  }
  if (Number.isNaN(parseInstant(doc.builtAt)) || !String(doc.builtAt).includes("T")) issues.push("builtAt:not-RFC3339");
  if (!doc.runtimeVersions || typeof doc.runtimeVersions !== "object" || Object.keys(doc.runtimeVersions).length === 0 || !Object.values(doc.runtimeVersions).every((v) => typeof v === "string" && v)) {
    issues.push("runtimeVersions:non-empty string map required");
  }
  return issues;
}

/** Runtime versions measured INSIDE the image, from the lane's floor/contract record. */
export function runtimeVersionsFromFloor(floor) {
  const out = {};
  for (const key of ["python", "torch", "vllm", "transformers", "safetensors", "numpy"]) {
    if (typeof floor?.[key] === "string" && floor[key]) out[key] = floor[key];
  }
  for (const [k, v] of Object.entries(floor?.installed ?? {})) if (typeof v === "string" && v) out[k] = v;
  return out;
}

export function catalogerExclusionsFromSelection(selection) {
  return String(selection ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.startsWith("-"))
    .map((s) => s.slice(1));
}

/** grype JSON → scanner configuration and observations; refuses to invent. */
export function summarizeGrype(scanJson) {
  const d = scanJson?.descriptor ?? {};
  const dbBuilt = d.db?.built ?? d.db?.status?.built ?? null;
  if (typeof dbBuilt !== "string" || Number.isNaN(parseInstant(dbBuilt))) {
    throw new Error("scan-db-built-unknown: grype output carries no descriptor.db.built — refusing to invent scan freshness");
  }
  const failOn = d.configuration?.["fail-on-severity"];
  if (!SEVERITIES.includes(failOn)) {
    throw new Error("scan-fail-on-unknown: grype output carries no recognized descriptor.configuration.fail-on-severity");
  }
  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  let unknown = 0;
  for (const m of scanJson.matches ?? []) {
    const sev = String(m?.vulnerability?.severity ?? "").toLowerCase();
    if (sev in counts) counts[sev] += 1;
    else unknown += 1;
  }
  return {
    tool: typeof d.name === "string" ? d.name : "grype",
    version: typeof d.version === "string" ? d.version : null,
    dbBuilt,
    failOn,
    at: typeof d.timestamp === "string" ? d.timestamp : null,
    counts,
    unknownSeverity: unknown,
    ignored: Array.isArray(scanJson.ignoredMatches) ? scanJson.ignoredMatches.length : 0,
  };
}

export function emitEvidence(opts) {
  const required = ["lane", "image", "imageDigest", "sourceCommit", "baseImage", "baseDigest", "platform", "dockerfile", "sbom", "scan", "provenance", "floor", "signatureIdentity", "oidcIssuer"];
  const missing = required.filter((k) => !opts[k]);
  if (missing.length) throw new Error(`emit: missing ${missing.join(", ")}`);
  const scanJson = JSON.parse(fs.readFileSync(opts.scan, "utf8"));
  const floor = JSON.parse(fs.readFileSync(opts.floor, "utf8"));
  const scan = summarizeGrype(scanJson);
  if (!scan.version && !opts.grypeVersion) throw new Error("emit: grype version unknown (descriptor.version absent and --grype-version not given)");
  const sbomJson = JSON.parse(fs.readFileSync(opts.sbom, "utf8"));
  const doc = {
    kind: EVIDENCE_KIND,
    lane: opts.lane,
    image: opts.image,
    imageDigest: opts.imageDigest,
    sourceCommit: opts.sourceCommit,
    baseImage: { ref: opts.baseImage, tag: opts.baseTag || null, digest: opts.baseDigest },
    platform: opts.platform,
    dockerfile: opts.dockerfile,
    sbom: {
      digest: sha256File(opts.sbom),
      format: sbomJson.bomFormat === "CycloneDX" ? "cyclonedx-json" : String(sbomJson.bomFormat ?? "unknown"),
      tool: "syft",
      version: opts.syftVersion ?? String(sbomJson?.metadata?.tools?.components?.[0]?.version ?? sbomJson?.metadata?.tools?.[0]?.version ?? "unknown"),
      components: Array.isArray(sbomJson.components) ? sbomJson.components.length : null,
      catalogerExclusions: catalogerExclusionsFromSelection(opts.catalogerSelection),
    },
    scanScope: {
      note: "the vulnerability result covers the SBOM produced under these cataloger exclusions on this platform — nothing else",
      platform: opts.platform,
      catalogerExclusions: catalogerExclusionsFromSelection(opts.catalogerSelection),
    },
    scan: {
      tool: scan.tool,
      version: scan.version ?? opts.grypeVersion,
      digest: sha256File(opts.scan),
      dbBuilt: scan.dbBuilt,
      at: scan.at,
      failOn: scan.failOn,
      counts: scan.counts,
      unknownSeverity: scan.unknownSeverity,
      ignored: scan.ignored,
    },
    provenance: { type: "slsaprovenance (cosign attest)", digest: sha256File(opts.provenance) },
    signature: {
      tool: "cosign",
      mode: "keyless",
      identity: opts.signatureIdentity,
      oidcIssuer: opts.oidcIssuer,
      verifiedInRun: true,
    },
    builtAt: opts.builtAt ?? new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    workflowRun: opts.workflowRun ?? null,
    runtimeVersions: runtimeVersionsFromFloor(floor),
    floorRecordDigest: sha256File(opts.floor),
    floorStatus: typeof floor.status === "string" ? floor.status : null,
  };
  const issues = validateEvidence(doc);
  if (issues.length) throw new Error(`emit: produced an invalid document: ${issues.join("; ")}`);
  return doc;
}

// ── Record evaluation ──────────────────────────────────────────────

function recordImages(record) {
  return Object.entries(RECORD_IMAGES)
    .filter(([key]) => record?.[key] && typeof record[key] === "object")
    .map(([key, lane]) => ({ key, lane, image: record[key] }));
}

function attestationFindings(name, att, policy, release) {
  const out = [];
  if (policy.requireSbom && !isDigest(att?.sbom?.digest)) out.push(finding("SBOM-MISSING", name, "no SBOM digest recorded for this image", "attestations.sbom.digest", release));
  if (!isDigest(att?.vulnerabilityScan?.digest)) out.push(finding("SCAN-MISSING", name, "no vulnerability-scan digest recorded for this image", "attestations.vulnerabilityScan.digest", release));
  const prov = att?.provenance?.digest ?? att?.provenance?.predicateDigest;
  if (policy.requireProvenance && !isDigest(prov)) out.push(finding("PROVENANCE-MISSING", name, "no provenance attestation digest recorded", "attestations.provenance", release));
  if (policy.requireSignature && !(typeof att?.signature?.identity === "string" && att.signature.identity.trim())) {
    out.push(finding("SIGNATURE-MISSING", name, "no verified signature identity recorded", "attestations.signature.identity", release));
  }
  return out;
}

function vulnerabilityFindings(name, digest, counts, dbBuilt, review, policy, now, release) {
  const out = [];
  if (!counts || !SEVERITIES.every((s) => isNonNegInt(counts[s]))) {
    out.push(finding("SCAN-COUNTS-UNKNOWN", name, "no recorded per-severity counts for this image — nothing can be released on an uncounted scan", "securityReview.observed", release));
    return out;
  }
  const age = ageDays(dbBuilt, now);
  if (Number.isNaN(age)) {
    out.push(finding("SCAN-STALE", name, "scan freshness unknown (no RFC3339 databaseBuilt/dbBuilt)", String(dbBuilt), release));
  } else if (age > policy.maxScanAgeDaysForRelease) {
    out.push(finding("SCAN-STALE", name, `vulnerability DB built ${age.toFixed(1)} days ago; the adopted maximum for release is ${policy.maxScanAgeDaysForRelease} — rescan the exact digest with current tooling`, dbBuilt, release));
  }
  for (const sev of policy.failOn) {
    if (counts[sev] > 0) out.push(finding(sev === "critical" ? "VULN-CRITICAL" : `VULN-${sev.toUpperCase()}`, name, `${counts[sev]} ${sev} finding(s); failOn includes ${sev}`, `counts.${sev}=${counts[sev]}`, release));
  }
  if (policy.highRequiresDisposition && counts.high > 0) {
    const d = dispositionIssues(review, digest);
    const uncovered = counts.high - d.covered;
    if (uncovered > 0) {
      const inventory = review?.findingsInventory ?? review?.evidenceLocation ?? "not recorded";
      const open = d.open.map((e) => `${e.package ?? "?"} (owner: ${e.owner ?? "unassigned"})`).join(", ");
      out.push(finding(
        "VULN-HIGH-UNDISPOSITIONED",
        name,
        `${uncovered} of ${counts.high} High finding(s) have no fixed/accepted disposition for ${digest.slice(0, 19)}…; finding ids: ${inventory}; open entries: ${open || "none"}`,
        `covered=${d.covered} (accepted ${d.accepted.length}, fixed ${d.fixed.length})`,
        release,
      ));
    }
  }
  return out;
}

export function evaluateRecord(record, policy, { now, release = false } = {}) {
  const findings = [];
  const nowMs = typeof now === "number" ? now : parseInstant(now ?? new Date().toISOString());
  for (const { key, image } of recordImages(record)) {
    const name = `${key} (${image.name ?? "?"})`;
    const digest = image.imageDigest;
    if (!isDigest(digest)) {
      findings.push(finding("RECORD-SHAPE", name, "imageDigest is null, placeholder or malformed", String(digest), release));
      continue;
    }
    findings.push(...attestationFindings(name, image.attestations, policy, release));
    const review = image.securityReview;
    if (review && review.imageDigest && review.imageDigest !== digest) {
      findings.push(finding("RECORD-SHAPE", name, "securityReview.imageDigest differs from imageDigest — the review does not describe this image", review.imageDigest, release));
      continue;
    }
    const counts = review?.observed ?? image.attestations?.vulnerabilityScan?.observed ?? null;
    const dbBuilt = review?.databaseBuilt ?? image.buildTimestamp ?? null;
    for (const s of dispositionIssues(review, digest).structural) findings.push(finding(s.code, name, s.message, "securityReview.dispositions", release));
    findings.push(...vulnerabilityFindings(name, digest, counts, dbBuilt, review, policy, nowMs, release));
    if (review?.status === "HOLD") findings.push(finding("SECURITY-REVIEW-HOLD", name, `securityReview.status is HOLD (${review.reviewedAt ?? "undated"}) — unresolved recorded hold`, review.note ? review.note.slice(0, 160) : null, release));
  }
  return findings;
}

export function evaluateTemplates(record, templates, { release = false } = {}) {
  const findings = [];
  const byRepo = new Map(recordImages(record).map(({ image, key }) => [image.name, { key, digest: image.imageDigest }]));
  for (const t of templates) {
    const known = byRepo.get(t.imageRepository);
    if (!known) continue; // benchmark / other repositories are outside this record
    if (t.imageDigest === null) continue; // an honest, unpinned template is another gate's business
    if (t.imageDigest !== known.digest) {
      findings.push(finding("TEMPLATE-DIGEST-MISMATCH", `${known.key} (${t.imageRepository})`, `${t.name ?? t.file}: pins ${String(t.imageDigest).slice(0, 19)}… but the record says ${String(known.digest).slice(0, 19)}…`, t.file ?? null, release));
    }
  }
  return findings;
}

export function evaluateEvidence(doc, record, templates, policy, { now, release = false, source = "evidence" } = {}) {
  const findings = [];
  const nowMs = typeof now === "number" ? now : parseInstant(now ?? new Date().toISOString());
  const shape = validateEvidence(doc);
  if (shape.length) {
    findings.push(finding("EVIDENCE-SHAPE", source, `not a well-formed ${EVIDENCE_KIND}: ${shape.join("; ")}`, null, release));
    return findings;
  }
  const name = `${source} (${doc.image})`;
  const entry = recordImages(record).find(({ image }) => image.name === doc.image);
  if (!entry) {
    findings.push(finding("EVIDENCE-UNKNOWN-IMAGE", name, "the supply-chain record tracks no image with this repository", doc.image, release));
    return findings;
  }
  if (entry.lane !== doc.lane) findings.push(finding("EVIDENCE-SHAPE", name, `lane ${doc.lane} does not match the record's ${entry.lane} image`, null, release));
  if (doc.imageDigest === entry.image.imageDigest && doc.sourceCommit !== entry.image.sourceCommit) {
    findings.push(finding("EVIDENCE-SOURCE-MISMATCH", name, `claims the record's exact digest but sourceCommit ${doc.sourceCommit.slice(0, 12)} ≠ recorded ${String(entry.image.sourceCommit).slice(0, 12)}`, doc.imageDigest, release));
  }
  const pinned = templates.filter((t) => t.imageRepository === doc.image && t.imageDigest !== null);
  const mismatched = pinned.filter((t) => t.imageDigest !== doc.imageDigest);
  if (mismatched.length) {
    findings.push(finding("EVIDENCE-DIGEST-MISMATCH", name, `${mismatched.length} deployment template(s) pin a different digest than this evidence (${doc.imageDigest.slice(0, 19)}…): ${mismatched.map((t) => t.name ?? t.file).join(", ")} — wrong or stale evidence for what would deploy`, null, release));
  }
  // Dispositions live in the record and are keyed by digest: only a review of
  // THIS digest can cover this evidence's findings.
  const review = entry.image.securityReview?.imageDigest === doc.imageDigest ? entry.image.securityReview : null;
  findings.push(...vulnerabilityFindings(name, doc.imageDigest, doc.scan.counts, doc.scan.dbBuilt, review, policy, nowMs, release));
  return findings;
}

export function loadTemplates(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const doc = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      return { file: path.relative(ROOT, path.join(dir, f)), name: doc.name, workload: doc.workload, imageRepository: doc.imageRepository, imageDigest: doc.imageDigest ?? null };
    });
}

export function evaluateAll({ record, templates, evidenceDocs = [], now, release = false }) {
  const { policy, issues } = readPolicy(record);
  if (!policy) {
    return [finding("EVIDENCE-POLICY-MISSING", "record", `supply-chain-record.json must declare the adopted evidencePolicy: ${issues.join("; ")}`, POLICY_FIELDS.join(", "), release)];
  }
  const findings = [...evaluateRecord(record, policy, { now, release }), ...evaluateTemplates(record, templates, { release })];
  for (const { doc, source } of evidenceDocs) findings.push(...evaluateEvidence(doc, record, templates, policy, { now, release, source }));
  return findings;
}

// ── Self-test ──────────────────────────────────────────────────────

const H = (c) => "sha256:" + c.repeat(64);

export function syntheticRecord({ high = 0, critical = 0, dbBuilt = "2026-09-20T06:00:00Z", status = "PASS", dispositions = [], signature = true } = {}) {
  const mk = (name, digest, commit, review) => ({
    name,
    dockerfile: "docker/Dockerfile.x",
    sourceCommit: commit,
    imageDigest: digest,
    buildTimestamp: "2026-09-20",
    attestations: {
      sbom: { required: true, digest: H("1") },
      vulnerabilityScan: { required: true, digest: H("2") },
      provenance: { required: true, digest: H("3") },
      signature: { required: true, tool: "cosign", identity: signature ? "keyless (Fulcio) — verified in-run" : null },
    },
    securityReview: review,
  });
  const review = (digest, h, c, st, disp) => ({
    status: st,
    reviewedAt: "2026-09-20",
    imageDigest: digest,
    databaseBuilt: dbBuilt,
    observed: { critical: c, high: h, medium: 3, low: 1, negligible: 0 },
    findingsInventory: "self-test inventory",
    dispositions: disp,
  });
  return {
    recordVersion: 2,
    evidencePolicy: { maxScanAgeDaysForRelease: 14, failOn: ["critical"], highRequiresDisposition: true, requireSignature: true, requireProvenance: true, requireSbom: true },
    image: mk("ghcr.io/example/inference", H("a"), "a".repeat(40), review(H("a"), high, critical, status, dispositions)),
    trainingImage: mk("ghcr.io/example/training", H("b"), "b".repeat(40), review(H("b"), 0, 0, "PASS", [])),
  };
}

export function syntheticTemplates(record) {
  return [
    { file: "t/inference-a.json", name: "inference-a", workload: "inference", imageRepository: record.image.name, imageDigest: record.image.imageDigest },
    { file: "t/inference-b.json", name: "inference-b", workload: "inference", imageRepository: record.image.name, imageDigest: record.image.imageDigest },
    { file: "t/training.json", name: "training", workload: "training", imageRepository: record.trainingImage.name, imageDigest: record.trainingImage.imageDigest },
  ];
}

export function syntheticEvidence(record, overrides = {}) {
  const img = record.image;
  return {
    kind: EVIDENCE_KIND,
    lane: "inference",
    image: img.name,
    imageDigest: img.imageDigest,
    sourceCommit: img.sourceCommit,
    baseImage: { ref: "vllm/vllm-openai", tag: "v0.29.0", digest: H("c") },
    platform: "linux/amd64",
    dockerfile: "docker/Dockerfile.x",
    sbom: { digest: H("1"), format: "cyclonedx-json", tool: "syft", version: "1.51.1", catalogerExclusions: ["binary", "model"] },
    scan: { tool: "grype", version: "0.118.0", digest: H("2"), dbBuilt: img.securityReview.databaseBuilt, counts: { ...img.securityReview.observed }, ignored: 0 },
    provenance: { type: "slsaprovenance (cosign attest)", digest: H("3") },
    signature: { tool: "cosign", mode: "keyless", identity: "https://github.com/example/repo/", oidcIssuer: "https://token.actions.githubusercontent.com", verifiedInRun: true },
    builtAt: "2026-09-20T07:00:00Z",
    runtimeVersions: { vllm: "0.29.0", torch: "2.13.0+cu130" },
    ...overrides,
  };
}

export function runSelfTest({ now = "2026-09-22T00:00:00Z" } = {}) {
  const problems = [];
  const detail = [];
  const codesOf = (fs_) => fs_.map((f) => f.code).sort();
  const expect = (label, findings, want, { image } = {}) => {
    const got = codesOf(image ? findings.filter((f) => f.image.startsWith(image)) : findings);
    const ok = JSON.stringify(got) === JSON.stringify([...want].sort());
    detail.push(`${ok ? "ok  " : "MISS"} ${label}: ${got.join(",") || "(clean)"}`);
    if (!ok) problems.push(`${label}: expected [${[...want].sort()}] got [${got}]`);
  };
  try {
    const clean = syntheticRecord();
    const templates = syntheticTemplates(clean);
    const ev = (r, o) => [{ doc: syntheticEvidence(r, o), source: "evidence" }];
    expect("clean control (release, record + templates + evidence)", evaluateAll({ record: clean, templates, evidenceDocs: ev(clean), now, release: true }), []);
    expect("stale scan (release)", evaluateAll({ record: syntheticRecord({ dbBuilt: "2026-09-01T00:00:00Z" }), templates, now, release: true }), ["SCAN-STALE"], { image: "image" });
    const stale = evaluateAll({ record: syntheticRecord({ dbBuilt: "2026-09-01T00:00:00Z" }), templates, now, release: false });
    if (stale.some((f) => f.failing)) problems.push("default lane must not FAIL on a release-class HOLD");
    else detail.push("ok   stale scan is HOLD, non-failing, in the default lane");
    expect("missing signature (release)", evaluateAll({ record: syntheticRecord({ signature: false }), templates, now, release: true }), ["SIGNATURE-MISSING", "SIGNATURE-MISSING"]);
    expect("undispositioned High (release)", evaluateAll({ record: syntheticRecord({ high: 2, status: "HOLD" }), templates, now, release: true }), ["VULN-HIGH-UNDISPOSITIONED", "SECURITY-REVIEW-HOLD"], { image: "image" });
    const openOnly = [{ status: "open", imageDigest: H("a"), package: "cryptography", owner: "security", requiredAction: "bump" }];
    expect("open entries never cover a High (release)", evaluateAll({ record: syntheticRecord({ high: 2, dispositions: openOnly }), templates, now, release: true }), ["VULN-HIGH-UNDISPOSITIONED"], { image: "image" });
    const hollow = [{ status: "accepted", imageDigest: H("a"), findingIds: ["CVE-1", "CVE-2"] }];
    expect("hollow acceptance is structural (default lane)", evaluateAll({ record: syntheticRecord({ high: 2, dispositions: hollow }), templates, now, release: false }).filter((f) => f.failing), ["DISPOSITION-INVALID"]);
    const accepted = [{ status: "accepted", imageDigest: H("a"), findingIds: ["CVE-1", "CVE-2"], authority: "security reviewer", decidedAt: "2026-09-21T00:00:00Z", evidenceRef: "docs/x.md" }];
    expect("evidence-backed acceptance by the authority clears (release)", evaluateAll({ record: syntheticRecord({ high: 2, dispositions: accepted }), templates, now, release: true }), []);
    const fixed = [{ status: "fixed", imageDigest: H("a"), findingIds: ["CVE-1"], fixedImageDigest: H("f") }];
    expect("partial fix still blocks the remainder (release)", evaluateAll({ record: syntheticRecord({ high: 2, dispositions: fixed }), templates, now, release: true }), ["VULN-HIGH-UNDISPOSITIONED"], { image: "image" });
    expect("critical (release)", evaluateAll({ record: syntheticRecord({ critical: 1 }), templates, now, release: true }), ["VULN-CRITICAL"], { image: "image" });
    // Separation by digest: the training image must not inherit the inference HOLD…
    const held = syntheticRecord({ high: 9, status: "HOLD" });
    expect("training image does not inherit the inference HOLD (release)", evaluateAll({ record: held, templates: syntheticTemplates(held), now, release: true }), [], { image: "trainingImage" });
    // …and a disposition keyed to the inference digest under training is refused.
    const crossed = syntheticRecord();
    crossed.trainingImage.securityReview.dispositions = [{ status: "accepted", imageDigest: H("a"), findingIds: ["CVE-9"], authority: "x", decidedAt: "2026-09-21", evidenceRef: "y" }];
    expect("cross-image disposition is refused (default lane)", evaluateAll({ record: crossed, templates, now, release: false }).filter((f) => f.failing), ["DISPOSITION-DIGEST-MISMATCH"]);
    // Evidence checks.
    expect("mismatched evidence digest (release)", evaluateAll({ record: clean, templates, evidenceDocs: ev(clean, { imageDigest: H("e") }), now, release: true }), ["EVIDENCE-DIGEST-MISMATCH"]);
    expect("evidence with a different sourceCommit for the same digest (default lane)", evaluateAll({ record: clean, templates, evidenceDocs: ev(clean, { sourceCommit: "d".repeat(40) }), now, release: false }).filter((f) => f.failing), ["EVIDENCE-SOURCE-MISMATCH"]);
    expect("stale evidence scan (release)", evaluateAll({ record: clean, templates, evidenceDocs: ev(clean, { scan: { ...syntheticEvidence(clean).scan, dbBuilt: "2026-08-01T00:00:00Z" } }), now, release: true }), ["SCAN-STALE"]);
    expect("evidence missing its signature (default lane)", evaluateAll({ record: clean, templates, evidenceDocs: ev(clean, { signature: null }), now, release: false }).filter((f) => f.failing), ["EVIDENCE-SHAPE"]);
    expect("evidence for an unknown image (default lane)", evaluateAll({ record: clean, templates, evidenceDocs: ev(clean, { image: "ghcr.io/example/other" }), now, release: false }).filter((f) => f.failing), ["EVIDENCE-UNKNOWN-IMAGE"]);
    expect("evidence High keyed to the record's disposition for THAT digest (release)", evaluateAll({ record: syntheticRecord({ high: 2, dispositions: accepted }), templates, evidenceDocs: ev(syntheticRecord({ high: 2 })), now, release: true }), []);
    expect("template pinning a foreign digest (default lane)", evaluateAll({ record: clean, templates: [{ ...templates[0], imageDigest: H("9") }], now, release: false }).filter((f) => f.failing), ["TEMPLATE-DIGEST-MISMATCH"]);
    expect("record without the adopted policy (default lane)", evaluateAll({ record: { ...clean, evidencePolicy: undefined }, templates, now, release: false }), ["EVIDENCE-POLICY-MISSING"]);
    // emit → validate round trip on synthetic files.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "image-evidence-"));
    try {
      const w = (n, o) => { const p = path.join(dir, n); fs.writeFileSync(p, JSON.stringify(o)); return p; };
      const doc = emitEvidence({
        lane: "inference", image: "ghcr.io/example/inference", imageDigest: H("a"), sourceCommit: "a".repeat(40),
        baseImage: "vllm/vllm-openai", baseTag: "v0.29.0", baseDigest: H("c"), platform: "linux/amd64", dockerfile: "docker/Dockerfile.x",
        sbom: w("sbom.json", { bomFormat: "CycloneDX", components: [{}, {}] }), syftVersion: "1.51.1", catalogerSelection: "-binary,-model",
        scan: w("scan.json", { descriptor: { name: "grype", version: "0.118.0", configuration: { "fail-on-severity": "high" }, timestamp: "2026-09-20T06:30:00Z", db: { built: "2026-09-20T06:00:00Z" } }, matches: [{ vulnerability: { severity: "High" } }, { vulnerability: { severity: "Low" } }], ignoredMatches: [{}] }),
        provenance: w("prov.json", { buildType: "x" }), floor: w("floor.json", { status: "PASS", vllm: "0.29.0", torch: "2.13.0+cu130", installed: { peft: "0.20.0" } }),
        signatureIdentity: "https://github.com/example/repo/", oidcIssuer: "https://token.actions.githubusercontent.com", builtAt: "2026-09-20T07:00:00Z",
      });
      const okDoc = validateEvidence(doc).length === 0 && doc.scan.failOn === "high" && doc.scan.counts.high === 1 && doc.scan.counts.low === 1 && doc.scan.ignored === 1 && doc.runtimeVersions.peft === "0.20.0" && doc.sbom.catalogerExclusions.join() === "binary,model" && doc.sbom.digest === sha256File(path.join(dir, "sbom.json"));
      detail.push(`${okDoc ? "ok  " : "MISS"} emit → validate round trip`);
      if (!okDoc) problems.push("emit round trip produced an unexpected document");
      let refused = false;
      try { emitEvidence({ lane: "inference", image: "ghcr.io/example/inference", imageDigest: H("a"), sourceCommit: "a".repeat(40), baseImage: "x", baseDigest: H("c"), platform: "linux/amd64", dockerfile: "docker/Dockerfile.x", sbom: path.join(dir, "sbom.json"), scan: w("nodb.json", { descriptor: { name: "grype" }, matches: [] }), provenance: path.join(dir, "prov.json"), floor: path.join(dir, "floor.json"), signatureIdentity: "i", oidcIssuer: "o" }); } catch (e) { refused = /scan-db-built-unknown/.test(String(e.message)); }
      detail.push(`${refused ? "ok  " : "MISS"} emit refuses to invent scan freshness`);
      if (!refused) problems.push("emit must refuse a grype output without descriptor.db.built");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  } catch (e) {
    problems.push(`self-test crashed: ${e?.stack || e}`);
  }
  return { ok: problems.length === 0, problems, detail };
}

// ── CLI ────────────────────────────────────────────────────────────

function writeFindings(findings, lane) {
  const doc = {
    script: SCRIPT_NAME,
    generatedAt: new Date().toISOString(),
    lane,
    summary: {
      total: findings.length,
      failing: findings.filter((f) => f.failing).length,
      byCode: findings.reduce((acc, f) => ((acc[f.code] = (acc[f.code] ?? 0) + 1), acc), {}),
    },
    findings,
  };
  try {
    fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
    fs.writeFileSync(FINDINGS_FILE, JSON.stringify(doc, null, 2) + "\n");
  } catch {
    /* a read-only checkout still gets the console report */
  }
  return doc;
}

function parseFlags(argv) {
  const flags = { evidence: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--evidence") flags.evidence.push(argv[++i]);
    else if (a === "--record") flags.record = argv[++i];
    else if (a === "--templates") flags.templates = argv[++i];
    else if (a === "--now") flags.now = argv[++i];
    else flags[a.replace(/^--/, "")] = true;
  }
  return flags;
}

function emitMain(argv) {
  const opts = {};
  const map = {
    "--lane": "lane", "--image": "image", "--image-digest": "imageDigest", "--source-commit": "sourceCommit",
    "--base-image": "baseImage", "--base-tag": "baseTag", "--base-digest": "baseDigest", "--platform": "platform",
    "--dockerfile": "dockerfile", "--sbom": "sbom", "--syft-version": "syftVersion", "--cataloger-selection": "catalogerSelection",
    "--scan": "scan", "--grype-version": "grypeVersion", "--provenance": "provenance", "--floor": "floor",
    "--signature-identity": "signatureIdentity", "--oidc-issuer": "oidcIssuer", "--workflow-run": "workflowRun",
    "--built-at": "builtAt", "--out": "out",
  };
  for (let i = 0; i < argv.length; i += 2) {
    const key = map[argv[i]];
    if (!key) { console.error(`emit: unknown argument ${argv[i]}`); return 2; }
    opts[key] = argv[i + 1];
  }
  try {
    const doc = emitEvidence(opts);
    const text = JSON.stringify(doc, null, 2) + "\n";
    if (opts.out) fs.writeFileSync(opts.out, text);
    process.stdout.write(text);
    return 0;
  } catch (e) {
    console.error(`emit: ${e.message}`);
    return 1;
  }
}

export function main(argv = process.argv.slice(2)) {
  if (argv[0] === "emit") return emitMain(argv.slice(1));
  const flags = parseFlags(argv);
  const self = runSelfTest();
  if (flags["self-test"]) {
    for (const line of self.detail) console.log(`[self-test] ${line}`);
    for (const p of self.problems) console.error(`[self-test] FAIL ${p}`);
    console.log(self.ok ? "self-test PASS" : `self-test FAIL: ${self.problems.length} problem(s)`);
    return self.ok ? 0 : 1;
  }
  const release = Boolean(flags.release);
  const findings = [];
  if (!self.ok) {
    for (const p of self.problems) findings.push({ code: "SELF-TEST", severity: "P0", failing: true, image: "gate", message: `image-evidence self-test failed — detector broken, gate fails closed: ${p}`, evidence: `run \`node scripts/ci/${SCRIPT_NAME}.mjs --self-test\`` });
  }
  const recordPath = flags.record ? path.resolve(flags.record) : RECORD_FILE;
  let record;
  try {
    record = JSON.parse(fs.readFileSync(recordPath, "utf8"));
  } catch (e) {
    findings.push({ code: "RECORD-SHAPE", severity: "P0", failing: true, image: "record", message: `cannot read ${path.relative(ROOT, recordPath)}: ${e.message}`, evidence: null });
  }
  const templates = loadTemplates(flags.templates ? path.resolve(flags.templates) : TEMPLATE_DIR);
  const evidenceDocs = [];
  for (const file of flags.evidence) {
    try {
      evidenceDocs.push({ doc: JSON.parse(fs.readFileSync(file, "utf8")), source: path.basename(file) });
    } catch (e) {
      findings.push({ code: "EVIDENCE-SHAPE", severity: "P0", failing: true, image: file, message: `cannot read evidence: ${e.message}`, evidence: null });
    }
  }
  if (record) findings.push(...evaluateAll({ record, templates, evidenceDocs, now: flags.now, release }));
  const doc = writeFindings(findings, release ? "release" : "default");
  const failing = findings.filter((f) => f.failing).length;
  if (flags.json) {
    process.stdout.write(JSON.stringify(doc, null, 2) + "\n");
  } else if (!flags.quiet) {
    console.log(`${SCRIPT_NAME} — self-test ${self.ok ? "passed" : "FAILED"}; lane=${release ? "release" : "default"}; templates=${templates.length}; evidence=${evidenceDocs.length}`);
    for (const f of doc.findings) {
      console.log(`[${f.severity}] ${f.code} ${f.image}: ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    console.log(`${failing === 0 ? "PASS" : "FAIL"}: total=${doc.summary.total} failing=${failing}${release ? "" : " (HOLD findings fail only with --release)"}`);
  }
  return failing > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exit(main());
}
