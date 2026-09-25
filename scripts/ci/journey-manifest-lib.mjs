// =============================================================================
// journey-manifest-lib.mjs — shared core for the executable journey contract
// (AIVO-DR-0021-C · Prompt 4/5 tooling layer).
// -----------------------------------------------------------------------------
// Used by:
//   scripts/ci/check-journey-manifest.mjs   (CI validator, exit-1 gate)
//   scripts/ci/e2e-closure.mjs              (same-SHA closure aggregator)
//   scripts/__tests__/check-journey-manifest.test.mjs
//
// Design constraints:
//   - DEPENDENCY-FREE. Neither `yaml` nor `js-yaml` is importable from the
//     repo root (verified: ERR_MODULE_NOT_FOUND), so the canonical manifest
//     format is a DISCIPLINED YAML SUBSET parsed by `parseYamlLite` below.
//     e2e/journeys/journey-manifest.yaml is the ONE canonical file — there is
//     no JSON mirror to drift from it.
//   - The YAML subset (enforced by construction — the parser throws on
//     anything else): 2-space block indentation; block mappings; block
//     sequences whose items are indented deeper than their parent key; flow
//     sequences `[a, b]` of plain/quoted scalars; scalars (plain, single- or
//     double-quoted, null/~, true/false, numbers); full-line `#` comments.
//     NO anchors, aliases, multi-line strings, trailing comments, or tabs.
// =============================================================================

import fs from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------------------
// YAML subset parser
// ---------------------------------------------------------------------------

export function parseYamlLite(text) {
  const lines = [];
  for (const rawLine of String(text).split(/\r?\n/)) {
    if (/^\s*$/.test(rawLine) || /^\s*#/.test(rawLine)) continue;
    if (/\t/.test(rawLine)) {
      throw new Error(`yaml-lite: tabs are not allowed: ${JSON.stringify(rawLine)}`);
    }
    lines.push({
      indent: rawLine.length - rawLine.trimStart().length,
      text: rawLine.trim(),
    });
  }

  let pos = 0;

  function parseScalar(s) {
    if (s === "" || s === "null" || s === "~") return null;
    if (s === "true") return true;
    if (s === "false") return false;
    if (/^-?\d+$/.test(s)) return Number(s);
    if (/^-?\d+\.\d+$/.test(s)) return Number(s);
    if (s.startsWith('"')) {
      if (!s.endsWith('"') || s.length < 2) throw new Error(`yaml-lite: unterminated string: ${s}`);
      return JSON.parse(s);
    }
    if (s.startsWith("'")) {
      if (!s.endsWith("'") || s.length < 2) throw new Error(`yaml-lite: unterminated string: ${s}`);
      return s.slice(1, -1).replace(/''/g, "'");
    }
    if (s.startsWith("[")) {
      if (!s.endsWith("]")) throw new Error(`yaml-lite: unterminated flow sequence: ${s}`);
      const inner = s.slice(1, -1).trim();
      if (inner === "") return [];
      return inner.split(",").map((part) => parseScalar(part.trim()));
    }
    if (s.startsWith("{")) throw new Error(`yaml-lite: flow mappings are not supported: ${s}`);
    return s; // plain string
  }

  function parseNode(minIndent) {
    if (pos >= lines.length || lines[pos].indent < minIndent) return null;
    const indent = lines[pos].indent;
    if (lines[pos].text === "-" || lines[pos].text.startsWith("- ")) return parseSeq(indent);
    return parseMap(indent);
  }

  function parseMap(indent) {
    const obj = {};
    while (
      pos < lines.length &&
      lines[pos].indent === indent &&
      lines[pos].text !== "-" &&
      !lines[pos].text.startsWith("- ")
    ) {
      const { text } = lines[pos];
      const m = text.match(/^([^:]+):(.*)$/);
      if (!m) throw new Error(`yaml-lite: cannot parse mapping line: ${text}`);
      const key = m[1].trim();
      const rest = m[2].trim();
      pos += 1;
      if (rest === "") {
        if (pos < lines.length && lines[pos].indent > indent) {
          obj[key] = parseNode(indent + 1);
        } else {
          obj[key] = null;
        }
      } else {
        obj[key] = parseScalar(rest);
      }
    }
    return obj;
  }

  function parseSeq(indent) {
    const arr = [];
    while (
      pos < lines.length &&
      lines[pos].indent === indent &&
      (lines[pos].text === "-" || lines[pos].text.startsWith("- "))
    ) {
      const rest = lines[pos].text === "-" ? "" : lines[pos].text.slice(2).trim();
      if (rest === "") {
        pos += 1;
        arr.push(pos < lines.length && lines[pos].indent > indent ? parseNode(indent + 1) : null);
      } else if (/^[^:\s[\]{}"'#][^:]*:(\s|$)/.test(rest) || /^"[^"]*":(\s|$)/.test(rest)) {
        // "- key: value" — a sequence item that is a mapping. Re-frame the
        // remainder as the mapping's first line, two columns deeper (the
        // column at which its sibling keys sit), and parse the whole mapping.
        lines[pos] = { indent: indent + 2, text: rest };
        arr.push(parseMap(indent + 2));
      } else {
        pos += 1;
        arr.push(parseScalar(rest));
      }
    }
    return arr;
  }

  const doc = parseNode(0);
  if (pos < lines.length) {
    throw new Error(
      `yaml-lite: unconsumed input starting at: ${lines[pos].text} (indent ${lines[pos].indent})`,
    );
  }
  return doc;
}

// ---------------------------------------------------------------------------
// Fixture-alias vocabulary — extracted from the FROZEN contract file
// e2e/fixtures/schema.ts (read-only for this layer, never re-declared here).
// ---------------------------------------------------------------------------

export function extractFixtureAliases(schemaTsText) {
  const m = String(schemaTsText).match(
    /export const FIXTURE_ALIASES\s*=\s*\[([\s\S]*?)\]\s*as const/,
  );
  if (!m) throw new Error("e2e/fixtures/schema.ts: FIXTURE_ALIASES block not found");
  const aliases = [...m[1].matchAll(/"([^"]+)"/g)].map((g) => g[1]);
  if (aliases.length === 0) throw new Error("e2e/fixtures/schema.ts: FIXTURE_ALIASES is empty");
  return aliases;
}

export function loadFixtureAliases(repoRoot) {
  const p = path.join(repoRoot, "e2e", "fixtures", "schema.ts");
  return extractFixtureAliases(fs.readFileSync(p, "utf8"));
}

/** Read `revision:` from e2e/fixtures/required-state.yaml (targeted, not a full parse). */
export function readRequiredStateRevision(repoRoot) {
  const p = path.join(repoRoot, "e2e", "fixtures", "required-state.yaml");
  const m = fs.readFileSync(p, "utf8").match(/^revision:\s*(\S+)\s*$/m);
  if (!m) throw new Error(`${p}: no top-level revision: line`);
  return m[1];
}

// ---------------------------------------------------------------------------
// Manifest loading + validation
// ---------------------------------------------------------------------------

export const MANIFEST_RELPATH = path.join("e2e", "journeys", "journey-manifest.yaml");

export const PLATFORM_EVIDENCE_KEY = {
  web: "webPlaywrightSpec",
  android: "androidMaestroFlow",
  ios: "iosMaestroFlow",
};

export const EXPECTED_STATE_KEYS = [
  "success",
  "empty",
  "wrongRole",
  "forbidden",
  "notFound",
  "offlineOrServerError",
];

/** Debt reasons with these prefixes are environment-bound (disclosable on P0). */
export const ENVIRONMENT_BOUND_DEBT_PREFIXES = ["device-lab:", "provider:"];

/** Roles that must have at least one journey even if the manifest forgets to list them. */
export const REQUIRED_ROLE_FLOOR = ["parent", "learner", "teacher", "therapist", "caregiver"];

/** Android flows whose tags intersect this set run in the PR-blocking subset. */
export const ANDROID_PR_BLOCKING_TAGS = ["deeplink", "login", "clerk"];

export function loadManifest(manifestPath) {
  return parseYamlLite(fs.readFileSync(manifestPath, "utf8"));
}

function isDebtObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v) && "debt" in v;
}

/** Extract the `tags:` list from a Maestro flow file (block or flow sequence). */
export function readMaestroFlowTags(flowText) {
  const text = String(flowText);
  const flow = text.match(/^tags:\s*\[([^\]]*)\]\s*$/m);
  if (flow) return flow[1].split(",").map((t) => t.trim()).filter(Boolean);
  const block = text.match(/^tags:\s*\n((?:[ \t]+-[^\n]*\n?)+)/m);
  if (!block) return [];
  return [...block[1].matchAll(/-\s*([^\s#]+)/g)].map((g) => g[1]);
}

/**
 * Validate a parsed journey manifest against the repo. Pure of process.exit —
 * returns { errors, notices, debts } so both the CLI and the tests can use it.
 *
 * options: { manifest, repoRoot, aliases, today? (ISO yyyy-mm-dd) }
 */
export function validateManifest({ manifest, repoRoot, aliases, today }) {
  const errors = [];
  const notices = [];
  const debts = [];
  const todayIso = today ?? new Date().toISOString().slice(0, 10);
  const aliasSet = new Set(aliases);

  if (!manifest || typeof manifest !== "object") {
    return { errors: [{ code: "manifest-unreadable", message: "manifest did not parse to an object" }], notices, debts };
  }
  if (manifest.manifestVersion !== 1) {
    errors.push({ code: "manifest-version", message: `manifestVersion must be 1, got ${manifest.manifestVersion}` });
  }
  if (typeof manifest.revision !== "string" || !/^r\d{4}-\d{2}-\d{2}\.\d+$/.test(manifest.revision)) {
    errors.push({ code: "manifest-revision", message: `revision must look like r2026-08-20.1, got ${manifest.revision}` });
  }
  // The fixture contract the manifest binds itself to must be the one this
  // checkout actually declares. A manifest pinned to an older revision lets
  // new evidence inherit a fixture identity nothing in the tree provides —
  // the adoption gate (scripts/e2e/adopt-fixture-manifest.mts) and the
  // closure aggregator both key on required-state.yaml, so this is the third
  // place the same equality is enforced, at authoring time.
  if (typeof manifest.fixtureRevision !== "string" || !/^r\d{4}-\d{2}-\d{2}\.\d+$/.test(manifest.fixtureRevision)) {
    errors.push({
      code: "manifest-fixture-revision",
      message: `fixtureRevision must look like r2026-08-20.1, got ${manifest.fixtureRevision}`,
    });
  } else {
    let requiredStateRevision;
    try {
      requiredStateRevision = readRequiredStateRevision(repoRoot);
    } catch (err) {
      errors.push({
        code: "required-state-unreadable",
        message: `cannot read e2e/fixtures/required-state.yaml revision: ${err.message}`,
      });
    }
    if (requiredStateRevision && requiredStateRevision !== manifest.fixtureRevision) {
      errors.push({
        code: "fixture-revision-mismatch",
        message:
          `fixtureRevision ${manifest.fixtureRevision} ≠ e2e/fixtures/required-state.yaml revision ` +
          `${requiredStateRevision} — required state is the authority; bump the manifest, never the contract`,
      });
    }
  }
  const journeys = Array.isArray(manifest.journeys) ? manifest.journeys : [];
  if (journeys.length === 0) {
    errors.push({ code: "no-journeys", message: "manifest declares zero journeys" });
  }

  const seenIds = new Set();
  for (const j of journeys) {
    const id = typeof j?.id === "string" ? j.id : "<missing id>";
    const where = `journey ${id}`;

    if (typeof j?.id !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(j.id)) {
      errors.push({ code: "bad-id", message: `${where}: id must be kebab-case` });
    }
    if (seenIds.has(id)) {
      errors.push({ code: "duplicate-id", message: `duplicate journey id ${id}` });
    }
    seenIds.add(id);

    for (const field of ["role", "feature", "entrySource", "backCancelBehavior", "webRoute"]) {
      if (typeof j?.[field] !== "string" || j[field].length === 0) {
        errors.push({ code: "missing-field", message: `${where}: ${field} must be a non-empty string` });
      }
    }
    if (!["P0", "P1", "P2"].includes(j?.criticality)) {
      errors.push({ code: "bad-criticality", message: `${where}: criticality must be P0|P1|P2, got ${j?.criticality}` });
    }
    if (!(j?.requiredEntitlement === null || typeof j?.requiredEntitlement === "string")) {
      errors.push({ code: "bad-entitlement", message: `${where}: requiredEntitlement must be a string or null` });
    }
    if (j?.mobileScreen === null || j?.mobileScreen === undefined) {
      if (typeof j?.approvedSurfaceDifference !== "string" || j.approvedSurfaceDifference.length === 0) {
        errors.push({
          code: "surface-difference-unapproved",
          message: `${where}: mobileScreen is null without an approvedSurfaceDifference reason`,
        });
      }
    }
    if (!Array.isArray(j?.requiredPlatforms) || j.requiredPlatforms.length === 0) {
      errors.push({ code: "bad-platforms", message: `${where}: requiredPlatforms must be a non-empty list` });
    } else {
      for (const p of j.requiredPlatforms) {
        if (!["web", "android", "ios"].includes(p)) {
          errors.push({ code: "bad-platforms", message: `${where}: unknown platform ${p}` });
        }
      }
    }
    if (!Array.isArray(j?.fixtureAliases)) {
      errors.push({ code: "bad-aliases", message: `${where}: fixtureAliases must be a list` });
    } else {
      for (const a of j.fixtureAliases) {
        if (!aliasSet.has(a)) {
          errors.push({ code: "unknown-fixture-alias", message: `${where}: unknown fixture alias ${a} (not in e2e/fixtures/schema.ts FIXTURE_ALIASES)` });
        }
      }
    }
    for (const listField of ["backendReads", "backendWrites", "requiredTestIds"]) {
      if (!Array.isArray(j?.[listField])) {
        errors.push({ code: "missing-field", message: `${where}: ${listField} must be a list (may be empty)` });
      }
    }
    if (!(j?.requiredAuditEvent === null || typeof j?.requiredAuditEvent === "string")) {
      errors.push({ code: "bad-audit-event", message: `${where}: requiredAuditEvent must be a string or null` });
    }
    const states = j?.expectedStates;
    if (!states || typeof states !== "object") {
      errors.push({ code: "missing-states", message: `${where}: expectedStates block is missing` });
    } else {
      for (const k of EXPECTED_STATE_KEYS) {
        if (typeof states[k] !== "string" || states[k].length === 0) {
          errors.push({ code: "missing-states", message: `${where}: expectedStates.${k} must be a non-empty string` });
        }
      }
    }

    // ── evidence ──────────────────────────────────────────────────────────
    const evidence = j?.evidence && typeof j.evidence === "object" ? j.evidence : {};
    if (!j?.evidence || typeof j.evidence !== "object") {
      errors.push({ code: "missing-evidence", message: `${where}: evidence block is missing` });
    }

    for (const [key, value] of Object.entries(evidence)) {
      if (!Object.values(PLATFORM_EVIDENCE_KEY).includes(key)) {
        errors.push({ code: "bad-evidence-key", message: `${where}: unknown evidence key ${key}` });
        continue;
      }
      if (value === null) continue; // legality of null is judged per required platform below
      if (typeof value === "string") {
        const abs = path.join(repoRoot, value);
        if (!fs.existsSync(abs)) {
          errors.push({ code: "evidence-missing-on-disk", message: `${where}: evidence.${key} path does not exist on disk: ${value}` });
        }
      } else if (isDebtObject(value)) {
        const debt = value;
        if (typeof debt.debt !== "string" || debt.debt.length === 0) {
          errors.push({ code: "bad-debt", message: `${where}: evidence.${key} debt reason must be a non-empty string` });
        }
        if (typeof debt.owner !== "string" || debt.owner.length === 0) {
          errors.push({ code: "bad-debt", message: `${where}: evidence.${key} debt has no owner` });
        }
        if (typeof debt.expires !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(debt.expires)) {
          errors.push({ code: "bad-debt", message: `${where}: evidence.${key} debt.expires must be yyyy-mm-dd` });
        } else {
          if (debt.expires < todayIso) {
            errors.push({ code: "debt-expired", message: `${where}: evidence.${key} debt expired ${debt.expires} (today ${todayIso}): ${debt.debt}` });
          }
          debts.push({
            journeyId: id,
            criticality: j?.criticality,
            evidenceKey: key,
            platform: Object.entries(PLATFORM_EVIDENCE_KEY).find(([, v]) => v === key)?.[0],
            reason: debt.debt,
            owner: debt.owner,
            expires: debt.expires,
          });
        }
      } else {
        errors.push({ code: "bad-evidence", message: `${where}: evidence.${key} must be a repo-relative path or a {debt, expires, owner} object` });
      }
    }

    // ── per-required-platform evidence-or-debt ────────────────────────────
    for (const platform of Array.isArray(j?.requiredPlatforms) ? j.requiredPlatforms : []) {
      const key = PLATFORM_EVIDENCE_KEY[platform];
      if (!key) continue;
      const value = evidence[key];
      if (value === undefined || value === null) {
        errors.push({
          code: "platform-unproven",
          message: `${where}: required platform ${platform} has neither an evidence file nor a debt object (evidence.${key})`,
        });
        continue;
      }
      if (isDebtObject(value) && j?.criticality === "P0") {
        const envBound = ENVIRONMENT_BOUND_DEBT_PREFIXES.some((p) => String(value.debt ?? "").startsWith(p));
        if (!envBound) {
          errors.push({
            code: "p0-product-debt",
            message: `${where}: criticality P0 with product debt on required platform ${platform} — only "device-lab:"/"provider:" (environment-bound) debt is disclosable at P0: ${value.debt}`,
          });
        }
      }
    }

    // ── android flow tag cross-check ──────────────────────────────────────
    const androidEvidence = evidence[PLATFORM_EVIDENCE_KEY.android];
    if (typeof androidEvidence === "string") {
      const abs = path.join(repoRoot, androidEvidence);
      if (fs.existsSync(abs)) {
        const tags = readMaestroFlowTags(fs.readFileSync(abs, "utf8"));
        const prBlocking = tags.some((t) => ANDROID_PR_BLOCKING_TAGS.includes(t));
        if (!prBlocking) {
          // Presence IS membership in the nightly full set (`maestro test .maestro`
          // with no include filter runs every flow) — so an existing file is the
          // check. Surface the cadence honestly for P0 journeys.
          notices.push(
            `${where}: android flow ${androidEvidence} has no ${ANDROID_PR_BLOCKING_TAGS.join("|")} tag ` +
              `(tags: ${tags.join(",") || "none"}) — executed by the NIGHTLY full set only, not the PR-blocking subset`,
          );
        }
      }
    }
  }

  // ── zero-journeys-for-a-required-role ────────────────────────────────────
  const declaredRequiredRoles = Array.isArray(manifest.requiredRoles) ? manifest.requiredRoles : [];
  const requiredRoles = [...new Set([...REQUIRED_ROLE_FLOOR, ...declaredRequiredRoles])];
  const rolesCovered = new Set(journeys.map((j) => j?.role).filter(Boolean));
  for (const role of requiredRoles) {
    if (!rolesCovered.has(role)) {
      errors.push({ code: "role-uncovered", message: `zero journeys for required role ${role}` });
    }
  }

  return { errors, notices, debts };
}

/** Collect the (unexpired-or-not) debt entries from a parsed manifest without full validation. */
export function collectDebts(manifest) {
  const debts = [];
  for (const j of Array.isArray(manifest?.journeys) ? manifest.journeys : []) {
    for (const [key, value] of Object.entries(j?.evidence ?? {})) {
      if (isDebtObject(value)) {
        debts.push({
          journeyId: j?.id,
          criticality: j?.criticality,
          evidenceKey: key,
          platform: Object.entries(PLATFORM_EVIDENCE_KEY).find(([, v]) => v === key)?.[0],
          reason: value.debt,
          owner: value.owner,
          expires: value.expires,
        });
      }
    }
  }
  return debts;
}
