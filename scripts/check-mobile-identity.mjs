#!/usr/bin/env node
/**
 * check-mobile-identity.mjs  (gate key: mobile:identity-fail-closed)
 *
 * RS-P1-04 regression gate. A routed mobile screen must derive identity from
 * the authenticated session and FAIL CLOSED — it may never substitute a role
 * string, a persona literal, a synthetic tenant, or an empty identifier for a
 * missing `currentUser` / user id / tenant id, then issue preference, billing,
 * invoice, report, or team calls under that fabricated identity.
 *
 * Flags (P0), per apps/mobile/src/screens/*.tsx and shared components:
 *   • `?? role`                              — role string used as an identity
 *   • `?? "family" | "parent" | "teacher"    — synthetic tenant / persona id
 *        | "therapist" | "caregiver"
 *        | "learner" | "liam" | "sarah" | "maya"`
 *   • `<idVar> = currentUser?.<x> ?? ""`     — empty-string identity fallback
 *        where idVar ∈ {userId,tenantId,parentId,learnerId,caregiverId,guardianId}
 *
 * The blessed patterns are `useSessionUserId()` (throws when unauthenticated),
 * `useSessionTenantId()` (throws outside a tenant session), or
 * `currentUser?.tenantId ?? null` with the tenant-scoped read gated on its
 * presence.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readListedDir, readListedFile, statListed } from "./ci/listed-files.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-mobile-identity";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

const SCAN_DIRS = ["apps/mobile/src/screens", "apps/mobile/src/components"];

const PERSONA_LITERALS = ["family", "parent", "teacher", "therapist", "caregiver", "learner", "liam", "sarah", "maya"];
const ID_VARS = ["userId", "tenantId", "parentId", "learnerId", "caregiverId", "guardianId"];

const findings = [];
function push(severity, file, line, message, evidence) {
  findings.push({ severity, file, line, message, evidence: evidence || "" });
}

function walk(dir, out = []) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return out;
  for (const name of readListedDir(abs)) {
    const rel = `${dir}/${name}`;
    const st = statListed(path.join(ROOT, rel));
    if (!st) continue; // listed, then removed
    if (st.isDirectory()) walk(rel, out);
    else if (/\.(tsx|ts)$/.test(name) && !rel.includes("__tests__")) out.push(rel);
  }
  return out;
}

function run() {
  const files = SCAN_DIRS.flatMap((d) => walk(d));
  const personaAlt = PERSONA_LITERALS.join("|");
  // `<expr> ?? role` where the falling-back expression is an IDENTITY (id,
  // sub, userId…) — a role string is never a user id. A ROLE-to-role
  // fallback (`assessRole ?? role`, `activeRole ?? role`) is legitimate
  // role resolution, not an identity bug, so a left operand that is itself
  // *Role-named is excluded (checked via the captured prefix — a naive
  // lookbehind is defeated by the whitespace before `??`).
  const roleRe = /(?:(\S+)\s*)?\?\?\s*role\b/;
  const personaRe = new RegExp(`\\?\\?\\s*"(?:${personaAlt})"`);
  const idVarAlt = ID_VARS.join("|");
  const emptyIdRe = new RegExp(`\\b(?:${idVarAlt})\\s*=\\s*currentUser\\?\\.[A-Za-z]+\\s*\\?\\?\\s*""`);

  for (const file of files) {
    const src = readListedFile(path.join(ROOT, file));
    if (src === null) continue; // listed, then removed: nothing to scan
    const lines = src.split("\n");
    lines.forEach((ln, i) => {
      // Ignore comments.
      const code = ln.replace(/\/\/.*$/, "");
      const roleHit = code.match(roleRe);
      if (roleHit && !(roleHit[1] && /[Rr]ole$/.test(roleHit[1]))) {
        push("P0", file, i + 1, "identity falls back to the role string (`?? role`) — use useSessionUserId(); a role is not a user id", ln.trim());
      }
      const persona = code.match(personaRe);
      if (persona) {
        push("P0", file, i + 1, `identity falls back to a persona/tenant literal (${persona[0]}) — fail closed with useSessionUserId()/useSessionTenantId() or gate on a real value`, ln.trim());
      }
      if (emptyIdRe.test(code)) {
        push("P0", file, i + 1, "identity falls back to an empty string — an empty id must not be issued to backend calls; use the session hooks or gate the read", ln.trim());
      }
    });
  }

  const seen = new Set();
  const deduped = [];
  for (const f of findings) {
    const k = `${f.file}:${f.line}:${f.message}`;
    if (seen.has(k)) continue;
    seen.add(k);
    deduped.push(f);
  }
  const summary = { total: deduped.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of deduped) summary[f.severity.toLowerCase()]++;

  const report = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: deduped.sort((a, b) => (a.file !== b.file ? a.file.localeCompare(b.file) : a.line - b.line)),
    summary,
  };
  try { fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true }); } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) console.log(`check-mobile-identity — ${files.length} mobile screen/component files scanned`);
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const fail = summary.p0 + summary.p1 > 0;
    console.log(`${fail ? "FAIL" : "PASS"}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`);
  }
  process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
}

run();
