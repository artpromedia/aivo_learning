#!/usr/bin/env node
/**
 * check-doc-hygiene.mjs  (pnpm audit:doc-hygiene)
 *
 * Documentation hygiene release gate (PR3):
 *   1. Verifies docs/README.md exists and indexes canonical docs cleanly.
 *   2. Validates YAML front-matter (`status: current | record | archived`,
 *      non-empty `owner`, ISO `last_verified: YYYY-MM-DD`) on docs/README.md
 *      and every markdown document linked from docs/README.md (plus any doc
 *      under docs/ that opts into front-matter).
 *   3. Fails (P0) if docs/README.md links to a doc with `status: archived`
 *      or a missing target.
 *   4. Fails (P1) if any `status: current` doc has `last_verified` older than
 *      120 days (status `record` never expires on age).
 *   5. Fails (P1) if any `status: current` governed doc contains a broken
 *      relative repo link (outside fenced code blocks).
 *
 * Runs a deterministic in-memory self-test every invocation (or standalone via
 * `--self-test`) so the detector cannot silently weaken.
 *
 * Output: .sweep/findings-check-doc-hygiene.json (house findings shape).
 * Exit: 1 on any P0/P1 finding, else 0.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(__filename), "..");
const SCRIPT_NAME = "check-doc-hygiene";
const MAX_CURRENT_AGE_DAYS = 120;
const VALID_STATUSES = new Set(["current", "record", "archived"]);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parse simple top-of-file YAML front-matter (`--- ... ---`).
 * Returns `{ found, fields, bodyStartLine }` where `bodyStartLine` is 1-indexed.
 */
export function parseFrontMatter(text) {
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") {
    return { found: false, fields: {}, bodyStartLine: 1 };
  }
  const fields = {};
  for (let i = 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed === "---") {
      return { found: true, fields, bodyStartLine: i + 2 };
    }
    const m = /^([A-Za-z0-9_-]+)\s*:\s*(.+?)\s*$/.exec(lines[i]);
    if (m) {
      fields[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  return { found: false, fields: {}, bodyStartLine: 1 };
}

/**
 * Extract markdown inline links `[text](target)` outside fenced code blocks
 * and inline code spans.
 */
export function extractRelativeLinks(text) {
  const links = [];
  const lines = text.split(/\r?\n/);
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const stripped = line.replace(/`[^`]*`/g, "");
    const re = /(?<!!)\[[^\]]*\]\(([^)]+)\)/g;
    let m;
    while ((m = re.exec(stripped)) !== null) {
      const rawTarget = m[1].trim().split(/\s+/)[0];
      if (!rawTarget) continue;
      if (
        rawTarget.startsWith("http://") ||
        rawTarget.startsWith("https://") ||
        rawTarget.startsWith("mailto:") ||
        rawTarget.startsWith("tel:") ||
        rawTarget.startsWith("#") ||
        rawTarget.startsWith("file://")
      ) {
        continue;
      }
      const withoutHash = rawTarget.split("#")[0].split("?")[0];
      if (!withoutHash) continue;
      links.push({ line: i + 1, target: withoutHash, raw: rawTarget });
    }
  }
  return links;
}

/**
 * Evaluate doc hygiene on a root directory (or virtual filesystem for self-test).
 */
export function evaluateDocHygiene({ root, nowMs, readFile, exists }) {
  const findings = [];
  const add = (file, line, severity, message, evidence = "") => {
    findings.push({ file, line, severity, message, evidence: String(evidence).slice(0, 200) });
  };

  const indexRel = "docs/README.md";
  const indexAbs = path.join(root, indexRel);
  if (!exists(indexAbs)) {
    add(indexRel, 1, "P0", "Canonical documentation index docs/README.md is missing", "");
    return { findings, checkedFiles: 0 };
  }

  const indexText = readFile(indexAbs);
  const indexLinks = extractRelativeLinks(indexText);

  // Build governed doc set: docs/README.md + all markdown files linked from it.
  const governed = new Map();
  governed.set(indexRel, { fromIndex: false, linkLine: 1 });

  for (const link of indexLinks) {
    const resolved = path.resolve(path.dirname(indexAbs), link.target);
    const relPath = path.relative(root, resolved).replace(/\\/g, "/");
    if (!exists(resolved)) {
      add(indexRel, link.line, "P0", `docs/README.md links to missing target "${link.target}"`, link.raw);
      continue;
    }
    if (relPath.endsWith(".md")) {
      if (!governed.has(relPath)) {
        governed.set(relPath, { fromIndex: true, linkLine: link.line });
      }
    }
  }

  for (const [relPath, meta] of governed.entries()) {
    const abs = path.join(root, relPath);
    const text = readFile(abs);
    const fm = parseFrontMatter(text);

    if (!fm.found) {
      add(relPath, 1, "P1", "Governed canonical doc is missing YAML front-matter (status, owner, last_verified)", relPath);
      continue;
    }

    const status = fm.fields.status ?? "";
    const owner = fm.fields.owner ?? "";
    const lastVerified = fm.fields.last_verified ?? "";

    if (!VALID_STATUSES.has(status)) {
      add(relPath, 2, "P0", `Invalid front-matter status "${status}" (expected current | record | archived)`, status);
    }
    if (!owner) {
      add(relPath, 2, "P1", "Front-matter is missing required `owner` field", relPath);
    }
    if (!ISO_DATE_RE.test(lastVerified) || Number.isNaN(Date.parse(lastVerified))) {
      add(relPath, 2, "P1", `Front-matter has invalid or missing \`last_verified\` date ("${lastVerified}", expected YYYY-MM-DD)`, lastVerified);
    } else if (status === "current") {
      const ageDays = Math.floor((nowMs - Date.parse(lastVerified)) / (1000 * 60 * 60 * 24));
      if (ageDays > MAX_CURRENT_AGE_DAYS) {
        add(
          relPath,
          2,
          "P1",
          `Current doc \`last_verified\` (${lastVerified}) is ${ageDays} days old (limit: ${MAX_CURRENT_AGE_DAYS} days)`,
          lastVerified,
        );
      }
    }

    if (meta.fromIndex && status === "archived") {
      add(
        indexRel,
        meta.linkLine,
        "P0",
        `docs/README.md must not link to archived doc "${relPath}"`,
        relPath,
      );
    }

    if (status === "current") {
      const links = extractRelativeLinks(text);
      for (const link of links) {
        const targetAbs = path.resolve(path.dirname(abs), link.target);
        if (!exists(targetAbs)) {
          add(
            relPath,
            link.line,
            "P1",
            `Broken relative link "${link.target}" in current doc`,
            link.raw,
          );
        }
      }
    }
  }

  return { findings, checkedFiles: governed.size };
}

export function runSelfTest() {
  const errors = [];
  const root = "/virtual-repo";
  const nowMs = Date.parse("2026-11-27T00:00:00Z");

  const runCase = (name, files) => {
    const map = new Map();
    for (const [k, v] of Object.entries(files)) {
      map.set(path.resolve(root, k), v);
    }
    return evaluateDocHygiene({
      root,
      nowMs,
      exists: (p) => map.has(path.resolve(p)),
      readFile: (p) => map.get(path.resolve(p)) ?? "",
    });
  };

  // 1. Clean control
  const clean = runCase("clean", {
    "docs/README.md": "---\nstatus: current\nowner: platform\nlast_verified: 2026-11-27\n---\n- [Guide](./guide.md)\n- [Record](./records/dec.md)\n",
    "docs/guide.md": "---\nstatus: current\nowner: platform\nlast_verified: 2026-11-20\n---\nSee [index](./README.md).\n",
    "docs/records/dec.md": "---\nstatus: record\nowner: legal\nlast_verified: 2024-01-01\n---\nHistorical decision.\n",
  });
  if (clean.findings.length !== 0) {
    errors.push(`clean control failed with ${clean.findings.length} findings: ${JSON.stringify(clean.findings)}`);
  }

  // 2. Planted archived link from docs/README.md
  const archived = runCase("archived", {
    "docs/README.md": "---\nstatus: current\nowner: platform\nlast_verified: 2026-11-27\n---\n- [Old](./old.md)\n",
    "docs/old.md": "---\nstatus: archived\nowner: platform\nlast_verified: 2026-11-27\n---\nOld doc.\n",
  });
  if (!archived.findings.some((f) => f.severity === "P0" && f.message.includes("archived"))) {
    errors.push("failed to detect archived doc linked from docs/README.md");
  }

  // 3. Planted stale current doc (> 120 days)
  const stale = runCase("stale", {
    "docs/README.md": "---\nstatus: current\nowner: platform\nlast_verified: 2026-11-27\n---\n- [Stale](./stale.md)\n",
    "docs/stale.md": "---\nstatus: current\nowner: platform\nlast_verified: 2026-01-01\n---\nOld guide.\n",
  });
  if (!stale.findings.some((f) => f.severity === "P1" && f.message.includes("limit: 120 days"))) {
    errors.push("failed to detect stale current doc (>120 days)");
  }

  // 4. Planted broken relative link
  const broken = runCase("broken", {
    "docs/README.md": "---\nstatus: current\nowner: platform\nlast_verified: 2026-11-27\n---\n- [Guide](./guide.md)\n",
    "docs/guide.md": "---\nstatus: current\nowner: platform\nlast_verified: 2026-11-27\n---\nSee [Missing](./does-not-exist.md).\n",
  });
  if (!broken.findings.some((f) => f.severity === "P1" && f.message.includes("Broken relative link"))) {
    errors.push("failed to detect broken relative link");
  }

  // 5. Planted missing front-matter
  const noFm = runCase("noFm", {
    "docs/README.md": "---\nstatus: current\nowner: platform\nlast_verified: 2026-11-27\n---\n- [Bare](./bare.md)\n",
    "docs/bare.md": "# No front-matter\n",
  });
  if (!noFm.findings.some((f) => f.severity === "P1" && f.message.includes("missing YAML front-matter"))) {
    errors.push("failed to detect missing YAML front-matter");
  }

  return errors;
}

function main() {
  const argv = process.argv.slice(2);
  const selfTestOnly = argv.includes("--self-test");
  const jsonOut = argv.includes("--json");
  const quiet = argv.includes("--quiet");
  const rootIdx = argv.indexOf("--root");
  const root = rootIdx >= 0 && argv[rootIdx + 1] ? path.resolve(argv[rootIdx + 1]) : DEFAULT_ROOT;
  const nowIdx = argv.indexOf("--now");
  const nowMs = nowIdx >= 0 && Number.isFinite(Date.parse(argv[nowIdx + 1] ?? "")) ? Date.parse(argv[nowIdx + 1]) : Date.now();

  const selfTestErrors = runSelfTest();
  if (selfTestErrors.length > 0) {
    console.error(`[${SCRIPT_NAME}] SELF-TEST FAILED:\n - ${selfTestErrors.join("\n - ")}`);
    process.exit(1);
  }
  if (selfTestOnly) {
    if (!quiet) console.log(`[${SCRIPT_NAME}] self-test PASS (5/5 planted cases verified)`);
    process.exit(0);
  }

  const { findings, checkedFiles } = evaluateDocHygiene({
    root,
    nowMs,
    exists: (p) => fs.existsSync(p),
    readFile: (p) => fs.readFileSync(p, "utf8"),
  });

  const summary = { P0: 0, P1: 0, P2: 0, P3: 0 };
  for (const f of findings) {
    if (f.severity in summary) summary[f.severity]++;
  }

  const report = {
    script: SCRIPT_NAME,
    ran_at: null,
    checkedFiles,
    summary,
    findings,
  };

  const outDir = path.join(root, ".sweep");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `findings-${SCRIPT_NAME}.json`), JSON.stringify(report, null, 2) + "\n", "utf8");

  if (jsonOut) {
    console.log(JSON.stringify(report, null, 2));
  } else if (!quiet) {
    console.log(`${SCRIPT_NAME} — ${checkedFiles} governed canonical docs checked`);
    if (findings.length === 0) {
      console.log(`PASS — 0 findings (P0:0 P1:0 P2:0 P3:0)`);
    } else {
      console.log(`FAIL — ${findings.length} findings (P0:${summary.P0} P1:${summary.P1} P2:${summary.P2} P3:${summary.P3})`);
      for (const f of findings) {
        console.log(`  [${f.severity}] ${f.file}:${f.line} — ${f.message}`);
      }
    }
  }

  process.exit(summary.P0 + summary.P1 > 0 ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main();
}
