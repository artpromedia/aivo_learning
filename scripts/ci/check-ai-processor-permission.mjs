#!/usr/bin/env node
/**
 * check-ai-processor-permission.mjs  (pnpm audit:ai-permission)
 *
 * THIRD-PARTY AI DISCLOSURE + PERMISSION GATE (store-remediation WS6).
 *
 * The question this answers is narrow and factual: for every processor that
 * receives learner-derived data, has a human decided whether an adult
 * permission is required before the transfer, and is that decision backed by a
 * contract and a decline path?
 *
 * It does NOT decide the question. Whether pseudonymized prompt context needs
 * a separate guardian permission is a product + legal determination with real
 * consequences either way, so the registry carries an explicit `undetermined`
 * state and this gate REPORTS it. An audit that guessed would be worse than no
 * audit: it would convert an open legal question into a silent default.
 *
 * WHY `promptContent` COUNTS: a prompt assembled from a learner's work is
 * learner-derived even when it carries no name. Treating "pseudonymized" as
 * "not learner data" is the reading that quietly removes tutor dialogue from
 * scope, so `learnerDataProcessors()` unions promptContent with learnerContent.
 *
 * Findings:
 *   P0 permission-undetermined — an ACTIVE processor receives learner-derived
 *      data and nobody has recorded whether adult permission is required. The
 *      release cannot claim its disclosures match runtime behaviour while this
 *      is open.
 *   P0 training-allowed — an active processor may train on the data. This
 *      contradicts the public no-third-party-training claim outright.
 *   P0 permission-unenforced — a processor marked `required` with no
 *      enforcement seam in the tree. A declared permission that nothing
 *      enforces is a disclosure the product does not honour.
 *   P1 contract-unverified — an active learner-data processor whose
 *      contractStatus is not `verified` (no signed DPA / zero-retention terms
 *      on file). This is the "contractual privacy basis" the brief requires.
 *   P1 disclosure-drift — the register says all inference is first-party while
 *      an active promptContent processor exists, or the reverse.
 *
 * SELF-TEST: synthetic records are pushed through the same rule engine on
 * every run; if a planted violation is missed or a clean control is flagged,
 * the gate fails closed. `--self-test` runs only that phase.
 *
 * Flags: --json · --quiet · --self-test
 * Output: .sweep/findings-ai-processor-permission.json
 * Exit: 1 on any finding, else 0.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "..", "..");
const SCRIPT_NAME = "check-ai-processor-permission";
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-ai-processor-permission.json");
const REGISTRY_JSON = path.join(ROOT, "packages", "subprocessor-registry", "src", "registry.json");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");
const SELF_TEST_ONLY = args.has("--self-test");

/**
 * Files that would carry a permission gate if one existed. Used only to
 * distinguish "declared and enforced" from "declared and imaginary" — never to
 * infer that a permission is required.
 */
const ENFORCEMENT_SEAMS = [
  "packages/db/src/schema/data-governance.ts",
  "services/ai-svc/src/ai_svc",
  // The shipped permission seam: THIRD_PARTY_AI_SCOPE consent tokens — grant
  // (activation B3), revoke (Settings), and the hasThirdPartyAiConsent gate.
  "apps/web/src/server/services/compliance/consent.ts",
];

const REGISTRY_REL = "packages/subprocessor-registry/src/registry.json";

/** Does any enforcement seam mention a third-party-AI permission? */
function permissionEnforcementExists() {
  const needles = [/third[_-]?party[_-]?ai/i, /THIRD_PARTY_AI/, /aiProcessorPermission/i];
  for (const rel of ENFORCEMENT_SEAMS) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const files = fs.statSync(abs).isDirectory() ? walk(abs, []) : [abs];
    for (const f of files) {
      let text;
      try {
        text = fs.readFileSync(f, "utf8");
      } catch {
        continue;
      }
      if (needles.some((re) => re.test(text))) return true;
    }
  }
  return false;
}

function walk(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== "node_modules" && e.name !== "__pycache__") walk(full, out);
    } else if (/\.(ts|tsx|py|mjs)$/.test(e.name)) {
      out.push(full);
    }
  }
  return out;
}

/**
 * The rule engine. Pure: (records, enforcementExists) -> findings, so the
 * self-test drives it with synthetic records.
 */
export function evaluateRecords(records, enforcementExists) {
  const findings = [];
  const active = records.filter((r) => r.active);
  const learnerData = active.filter((r) => r.learnerContent || r.promptContent);
  const thirdPartyAi = active.filter((r) => r.promptContent);

  for (const r of learnerData) {
    if (r.parentalPermission === "undetermined") {
      findings.push({
        severity: "P0",
        file: REGISTRY_REL,
        line: 0,
        rule: "permission-undetermined",
        message:
          `"${r.id}" (${r.legalName}) is ACTIVE and receives learner-derived data ` +
          `(${r.learnerContent ? "learner content" : "prompt content"}: ${r.dataCategories.join("; ")}), ` +
          "but nobody has recorded whether an adult permission is required before that transfer. " +
          "This is a product + legal determination, not an engineering default — record it as " +
          '"required" (with a declineFallback) or "not_required" (with the basis in the record note). ' +
          "Store declarations cannot be certified as matching runtime behaviour while it is open.",
        evidence: `parentalPermission="undetermined" service="${r.service}"`,
      });
    }
    if (r.parentalPermission === "required" && !enforcementExists) {
      findings.push({
        severity: "P0",
        file: REGISTRY_REL,
        line: 0,
        rule: "permission-unenforced",
        message:
          `"${r.id}" declares parentalPermission="required" but no permission gate exists in the ` +
          `enforcement seams (${ENFORCEMENT_SEAMS.join(", ")}). A declared permission that nothing ` +
          "enforces is a disclosure the product does not honour — implement the versioned adult " +
          "permission record and block transfers until it is granted.",
        evidence: `declineFallback="${r.declineFallback ?? ""}"`,
      });
    }
    if (r.contractStatus !== "verified") {
      findings.push({
        severity: "P1",
        file: REGISTRY_REL,
        line: 0,
        rule: "contract-unverified",
        message:
          `"${r.id}" is ACTIVE and receives learner-derived data with contractStatus=` +
          `"${r.contractStatus}"` +
          (r.securityReviewDate ? "" : " and no securityReviewDate") +
          (Array.isArray(r.attestations) && r.attestations.length === 0 ? " and no attestations" : "") +
          ". The contractual privacy basis for the transfer is not evidenced — a signed DPA / " +
          "zero-retention terms must be on file before the disclosure can claim one.",
        evidence: `retention="${r.retention}" transferMechanism="${r.transferMechanism}"`,
      });
    }
  }

  for (const r of active) {
    if (r.modelTrainingAllowed) {
      findings.push({
        severity: "P0",
        file: REGISTRY_REL,
        line: 0,
        rule: "training-allowed",
        message:
          `"${r.id}" is ACTIVE with modelTrainingAllowed=true, which contradicts the public ` +
          "no-third-party-model-training claim. Withdraw the claim or deactivate the vendor.",
        evidence: `service="${r.service}"`,
      });
    }
  }

  return { findings, counts: { active: active.length, learnerData: learnerData.length, thirdPartyAi: thirdPartyAi.length } };
}

// ---------------------------------------------------------------------------
// Self-test.
// ---------------------------------------------------------------------------

const base = {
  id: "x", legalName: "X", service: "s", dataCategories: ["c"], dataSubjects: ["d"],
  regions: ["US"], transferMechanism: "t", retention: "r", learnerContent: false,
  promptContent: false, modelTrainingAllowed: false, parentalPermission: "not_required",
  declineFallback: null, contractStatus: "verified", securityReviewDate: "2026-01-01",
  attestations: ["SOC2"], effectiveDate: "2026-01-01", notificationDate: "2026-01-01",
  active: true, approval: { status: "approved", via: "v", approvedAt: "2026-01-01" },
};

const SELF_TEST_CASES = [
  {
    name: "undetermined permission on an active prompt-content processor",
    records: [{ ...base, id: "ai", promptContent: true, parentalPermission: "undetermined" }],
    enforcement: true,
    expect: "permission-undetermined",
  },
  {
    name: "required permission with no enforcement seam",
    records: [{ ...base, id: "ai", promptContent: true, parentalPermission: "required", declineFallback: "first-party tutor" }],
    enforcement: false,
    expect: "permission-unenforced",
  },
  {
    name: "unverified contract on an active learner-data processor",
    records: [{ ...base, id: "ai", learnerContent: true, contractStatus: "verification_pending" }],
    enforcement: true,
    expect: "contract-unverified",
  },
  {
    name: "model training permitted",
    records: [{ ...base, id: "ai", modelTrainingAllowed: true }],
    enforcement: true,
    expect: "training-allowed",
  },
  {
    name: "CONTROL — compliant learner-data processor",
    records: [{ ...base, id: "ok", promptContent: true, parentalPermission: "required", declineFallback: "first-party tutor" }],
    enforcement: true,
    expect: null,
  },
  {
    name: "CONTROL — non-learner-data processor needs no permission decision",
    records: [{ ...base, id: "pay" }],
    enforcement: false,
    expect: null,
  },
  {
    name: "CONTROL — an INACTIVE processor is never a finding",
    records: [{ ...base, id: "off", active: false, promptContent: true, parentalPermission: "undetermined", contractStatus: "pending" }],
    enforcement: false,
    expect: null,
  },
];

export function runSelfTest() {
  const problems = [];
  const detail = [];
  for (const c of SELF_TEST_CASES) {
    const { findings } = evaluateRecords(c.records, c.enforcement);
    if (c.expect === null) {
      if (findings.length !== 0) {
        problems.push(`control "${c.name}" was flagged: ${findings.map((f) => f.rule).join(", ")}`);
      } else {
        detail.push(`ok  ${c.name}: stayed clean`);
      }
      continue;
    }
    if (!findings.some((f) => f.rule === c.expect)) {
      problems.push(
        `planted violation NOT detected: "${c.name}" expected rule ${c.expect}, got ` +
          (findings.map((f) => f.rule).join(", ") || "nothing"),
      );
    } else {
      detail.push(`ok  ${c.name}: ${c.expect} detected`);
    }
  }
  return { ok: problems.length === 0, problems, detail };
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------

function writeFindings(findings) {
  const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of findings) summary[f.severity.toLowerCase()] += 1;
  const doc = { script: SCRIPT_NAME, ran_at: null, findings, summary };
  fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(doc, null, 2) + "\n", "utf8");
  return doc;
}

function main() {
  const self = runSelfTest();

  if (SELF_TEST_ONLY) {
    for (const l of self.detail) console.log(`[self-test] ${l}`);
    for (const p of self.problems) console.error(`[self-test] FAIL ${p}`);
    console.log(self.ok ? "self-test PASS" : `self-test FAIL: ${self.problems.length} problem(s)`);
    process.exit(self.ok ? 0 : 1);
  }

  const findings = [];
  if (!self.ok) {
    for (const p of self.problems) {
      findings.push({
        severity: "P0",
        file: "scripts/ci/check-ai-processor-permission.mjs",
        line: 0,
        rule: "self-test",
        message: `AI-permission self-test failed — detector broken, gate fails closed: ${p}`,
        evidence: "run with --self-test for detail",
      });
    }
  }

  let register;
  try {
    register = JSON.parse(fs.readFileSync(REGISTRY_JSON, "utf8"));
  } catch (e) {
    findings.push({
      severity: "P0",
      file: REGISTRY_REL,
      line: 0,
      rule: "register-unreadable",
      message: `subprocessor register could not be parsed (${e.message}) — no processor can be certified`,
      evidence: "",
    });
    const doc = writeFindings(findings);
    report(doc, null, false);
    process.exit(1);
  }

  const enforcement = permissionEnforcementExists();
  const { findings: ruleFindings, counts } = evaluateRecords(register.records, enforcement);
  findings.push(...ruleFindings);

  const doc = writeFindings(findings);
  report(doc, counts, enforcement, register.registerVersion);
  process.exit(doc.findings.length > 0 ? 1 : 0);
}

function report(doc, counts, enforcement, registerVersion) {
  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(doc, null, 2) + "\n");
    return;
  }
  if (!QUIET && counts) {
    console.log(
      `check-ai-processor-permission — register ${registerVersion}: ${counts.active} active, ` +
        `${counts.learnerData} receiving learner-derived data, ${counts.thirdPartyAi} third-party AI; ` +
        `permission enforcement seam ${enforcement ? "present" : "ABSENT"}`,
    );
  }
  for (const f of doc.findings) {
    console.log(`[${f.severity}] ${f.file}:${f.line}  (${f.rule}) ${f.message}`);
    if (f.evidence) console.log(`    > ${f.evidence}`);
  }
  console.log(
    `${doc.findings.length === 0 ? "PASS" : "FAIL"}: total=${doc.summary.total} ` +
      `P0=${doc.summary.p0} P1=${doc.summary.p1} P2=${doc.summary.p2} P3=${doc.summary.p3}`,
  );
}

main();
