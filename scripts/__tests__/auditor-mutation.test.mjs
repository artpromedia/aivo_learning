/**
 * Mutation tests for the readiness auditors.
 *
 * These prove the auditors actually FAIL when a known-current violation is
 * reintroduced — so the allowlist trims done in this sweep can't silently rot
 * into "the check passes because it stopped looking". Each test plants a probe
 * file that reproduces a real defect class, runs the relevant auditor, asserts
 * it reports the probe as a P0/P1 (non-zero exit), then removes the probe.
 *
 *   1. process-local Map store reintroduced into a production route
 *      (the tutor-svc EF Map / family-svc whats-working Map pattern)
 *   2. a dev-only in-memory DB (PGlite/:memory:) dropped into production
 *   3. a 501 "Not Implemented" stub route
 *   4. a demo/fixture import into a production surface (check-prod-no-demo)
 *   5. learner-safety red-team classes (check-learner-safety): a level-1
 *      functioningLevel fallback, retired hiddenSupportItems filtering, and
 *      banned learner vocabulary in learner.* catalog values (via the
 *      AIVO_LEARNER_SAFETY_CATALOG override, so the real catalog is never
 *      edited by a test)
 *
 * NO PROBE IS EVER WRITTEN INTO THE REAL WORKING TREE. `node --test` runs the
 * test files in parallel processes, and the probes used to land in real
 * source directories (services/tutor-svc/src/routes, apps/web/src/lib, ...)
 * that every other scanner walks. A scanner running beside this file could
 * report a finding for a probe that is not part of the repository, or list
 * the probe and crash with ENOENT when it was removed before the read
 * (check-mastery-write-authority.mjs did exactly that).
 *
 * Same pattern as route-intent-contract-audit.test.mjs: each auditor gets a
 * temporary copy of the slice of the repository its probes land in (SLICES),
 * the probe is planted in that copy, and the auditor is pointed at the copy
 * with --repo. The findings file the run writes lands in the copy's .sweep/
 * too, so a mutation run no longer overwrites the real tree's evidence.
 *
 * The two "baseline" tests at the end still run on the real tree. They only
 * read it, so they have nothing to race with.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

// ---------------------------------------------------------------------------
// The slice each auditor reads for these tests: the real directories the
// probes are planted beside, plus any input the auditor cannot run without.
// Real code, so a probe is judged in the company it would keep, and the
// pristine-copy baseline below proves the copy is clean before a probe goes
// in. Keep each slice small; an auditor scans only what is under its copy.
// ---------------------------------------------------------------------------
const SLICES = {
  "check-persistence-stubs.mjs": ["services/tutor-svc/src"],
  "check-prod-no-demo.mjs": ["apps/web/src/app/api"],
  "check-source-hygiene.mjs": [
    "apps/platform-admin/src/lib",
    "apps/web/src/lib",
    "apps/help-center/src/lib",
  ],
  "check-learner-safety.mjs": [
    "apps/web/src/components/learner",
    // Checks 3 and 4 report "catalog unreadable" (P1) without the EN catalog.
    "apps/web/messages/en.json",
  ],
};

const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), "auditor-mutation-"));
after(() => {
  try {
    fs.rmSync(SCRATCH, { recursive: true, force: true });
  } catch {
    /* best effort */
  }
});

// A TMPDIR that resolves inside a scanned source root would put the probes
// right back in front of the other scanners.
for (const top of ["apps", "services", "packages", "scripts"]) {
  assert.ok(
    !SCRATCH.startsWith(path.join(ROOT, top) + path.sep),
    `scratch tree ${SCRATCH} is inside the real ${top}/ — set TMPDIR outside the checkout`,
  );
}

/** The scratch root an auditor is pointed at. */
function scratchRoot(script) {
  assert.ok(SLICES[script], `no slice declared for ${script}`);
  return path.join(SCRATCH, script.replace(/\.mjs$/, ""));
}

for (const [script, slice] of Object.entries(SLICES)) {
  for (const rel of slice) {
    const dst = path.join(scratchRoot(script), rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.cpSync(path.join(ROOT, rel), dst, { recursive: true });
  }
}

/** Run an auditor; return { code, stdout }. Never throws on non-zero exit.
 * `repo` points it at a scratch root (--repo); without it the auditor reads
 * the real tree. `env` merges over process.env for auditors with env-driven
 * overrides (e.g. check-learner-safety's AIVO_LEARNER_SAFETY_CATALOG). */
function runAuditor(script, { repo = null, env = null } = {}) {
  const args = [path.join(ROOT, "scripts", script)];
  if (repo) args.push("--repo", repo);
  try {
    const stdout = execFileSync("node", args, {
      cwd: ROOT,
      encoding: "utf8",
      env: env ? { ...process.env, ...env } : process.env,
      // Capture stderr (a usage error prints there) without echoing it into
      // the test output.
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { code: 0, stdout };
  } catch (err) {
    return { code: err.status ?? 1, stdout: `${err.stdout ?? ""}${err.stderr ?? ""}` };
  }
}

/** Plant a probe in the auditor's scratch copy, run the auditor against that
 * copy, then always remove the probe. Returns { code, stdout }. */
function withProbe(script, relPath, contents, env = null) {
  const repo = scratchRoot(script);
  const abs = path.join(repo, relPath);
  assert.ok(!fs.existsSync(abs), `probe path ${relPath} already exists in the copied slice`);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, contents, "utf8");
  try {
    return runAuditor(script, { repo, env });
  } finally {
    fs.rmSync(abs, { force: true });
  }
}

/**
 * The auditor exited 1 AND a P0/P1 finding names the probe. The exit code
 * alone is not enough: a crashed auditor exits 1 too, and against a copy the
 * usual reason for a crash would be the copy, not the defect.
 */
function assertProbeFlagged({ code, stdout }, relPath, message) {
  assert.equal(code, 1, `${message}\n${stdout}`);
  const named = stdout.split("\n").some((line) => /^\[P[01]\] /.test(line) && line.includes(relPath));
  assert.ok(named, `${message} — no P0/P1 finding names ${relPath}:\n${stdout}`);
}

const PROBE = "__mutation_probe__.ts";

// ---------------------------------------------------------------------------
// Baseline: every pristine copy passes, so each failure below is caused by
// the planted probe and nothing else.
// ---------------------------------------------------------------------------
for (const script of Object.keys(SLICES)) {
  test(`baseline: ${script} PASSES on its pristine copy`, () => {
    const { code, stdout } = runAuditor(script, { repo: scratchRoot(script) });
    assert.equal(code, 0, `expected exit 0 on the pristine copy, got ${code}:\n${stdout}`);
    assert.match(stdout, /\bPASS:/);
  });
}

test("persistence-stubs FAILS when a process-local Map store is reintroduced", () => {
  const rel = `services/tutor-svc/src/routes/${PROBE}`;
  const code = `
import { FastifyInstance } from "fastify";
// Reintroduce the exact EF Map limiter this sweep removed.
const buckets = new Map<string, { count: number; resetAt: number }>();
export function registerProbe(app: FastifyInstance) {
  app.post("/api/probe", async (req: any, reply: any) => {
    const b = buckets.get(req.auth.sub);
    if (!b) { buckets.set(req.auth.sub, { count: 1, resetAt: Date.now() + 60000 }); }
    else { b.count += 1; }
    return reply.send({ ok: true });
  });
}
`;
  assertProbeFlagged(
    withProbe("check-persistence-stubs.mjs", rel, code),
    rel,
    "auditor must exit non-zero when a Map store returns",
  );
});

test("persistence-stubs FAILS on an in-memory PGlite DB in production scope", () => {
  const rel = `services/tutor-svc/src/lib/${PROBE}`;
  const code = `
import { PGlite } from "@electric-sql/pglite";
// A dev-only in-memory DB smuggled into a production lib.
export const probeDb = new PGlite();
export async function readProbe() {
  return probeDb.query("select 1");
}
`;
  assertProbeFlagged(
    withProbe("check-persistence-stubs.mjs", rel, code),
    rel,
    "auditor must flag an in-memory DB backing in production",
  );
});

test("persistence-stubs FAILS on a 501 Not-Implemented stub route", () => {
  const rel = `services/tutor-svc/src/routes/${PROBE}`;
  const code = `
import { FastifyInstance } from "fastify";
export function registerProbe(app: FastifyInstance) {
  app.get("/api/probe", async (_req: any, reply: any) => {
    return reply.code(501).send({ error: "Not Implemented" });
  });
}
`;
  assertProbeFlagged(
    withProbe("check-persistence-stubs.mjs", rel, code),
    rel,
    "auditor must flag a 501 stub route",
  );
});

test("prod-no-demo FAILS when a hardcoded demo identity ships in production", () => {
  // Fabricated demo identity in a production surface is a P1 class — the same
  // defect this sweep removed from the platform-admin shell.
  const rel = `apps/web/src/app/api/${PROBE}`;
  const code = `
export async function GET() {
  const seededUser = { name: "John Doe", email: "demo@aivolearning.com" };
  return Response.json({ user: seededUser });
}
`;
  assertProbeFlagged(
    withProbe("check-prod-no-demo.mjs", rel, code),
    rel,
    "auditor must flag a hardcoded demo identity in a production route",
  );
});

test("source-hygiene FAILS when truncated source is stored in a .txt under src/", () => {
  // The check1.txt class: TypeScript fragments saved as .txt production residue.
  const rel = "apps/platform-admin/src/lib/__mutation_probe__.txt";
  const code = `export const SYNC_STAGES = ["check", "fetch"] as const;\nexport f`;
  assertProbeFlagged(
    withProbe("check-source-hygiene.mjs", rel, code),
    rel,
    "auditor must flag code stored in a .txt under a src/ tree",
  );
});

test("source-hygiene FAILS on unresolved merge-conflict markers in source", () => {
  const rel = `apps/web/src/lib/${PROBE}`;
  const code = `<<<<<<< HEAD\nexport const a = 1;\n=======\nexport const a = 2;\n>>>>>>> other\n`;
  assertProbeFlagged(
    withProbe("check-source-hygiene.mjs", rel, code),
    rel,
    "auditor must flag conflict markers in production source",
  );
});

test("source-hygiene FAILS on editor backup residue under a production root", () => {
  const rel = "apps/help-center/src/lib/support.ts.orig";
  assertProbeFlagged(
    withProbe("check-source-hygiene.mjs", rel, "export const stale = true;\n"),
    rel,
    "auditor must flag .orig backup files",
  );
});

// ---------------------------------------------------------------------------
// check-learner-safety (gate learner:safety): the red-team defect classes the
// learner experience redesign removed must be structurally unable to return.
// Required mutation test 1 (level-1 fallback reintroduced) lives here.
// ---------------------------------------------------------------------------

test("learner-safety FAILS when a level-1 functioningLevel fallback returns", () => {
  // Red-team class: a failed or loading learner read silently rendered the
  // least-supported presentation instead of resolving to safe_unknown.
  const rel = `apps/web/src/components/learner/${PROBE}`;
  const code = `
type LearnerRead = { status: string; data?: { functioningLevel?: 1 | 2 | 3 | 4 | 5 } | null };
export function probeSupportLevel(read: LearnerRead): number {
  return read.data?.functioningLevel ?? 1;
}
`;
  const result = withProbe("check-learner-safety.mjs", rel, code);
  assertProbeFlagged(result, rel, "auditor must exit non-zero when a `?? 1` level fallback returns");
  assert.ok(
    result.stdout.includes("level-1 fallback reintroduced"),
    `auditor must NAME the probe file in a level-1 fallback finding:\n${result.stdout}`,
  );
});

test("learner-safety FAILS when hiddenSupportItems filtering is reintroduced", () => {
  // Red-team class: support-tray items were filtered away per level. The
  // identifier is retired; representation changes, nothing is ever removed.
  const rel = `apps/web/src/components/learner/lesson-shell/${PROBE}`;
  const code = `
import { SUPPORT_FLOOR } from "@aivo/learner-ui/presentation";
export const probePresentation = {
  hiddenSupportItems: new Set<string>(["scratchpad", "aac_input"]),
};
export const probeVisible = SUPPORT_FLOOR.filter((id) => id !== "aac_input");
`;
  const result = withProbe("check-learner-safety.mjs", rel, code);
  assertProbeFlagged(result, rel, "auditor must exit non-zero when support filtering returns");
  assert.ok(
    result.stdout.includes("hiddenSupportItems") && result.stdout.includes("support floor filtered"),
    `auditor must NAME the probe file for both filtering patterns:\n${result.stdout}`,
  );
});

test("learner-safety FAILS on banned vocabulary in a learner.* catalog value", () => {
  // Red-team class: clinical/pressure language on learner surfaces. The probe
  // catalog sits in the scratch copy and is passed via
  // AIVO_LEARNER_SAFETY_CATALOG (a relative path resolves against the audited
  // root), so the REAL en.json is never touched by a test.
  const rel = "__mutation_probe_catalog__.json";
  const catalog = JSON.stringify(
    { learner: { home: { probeBanner: "You are on level 3 today" } } },
    null,
    2,
  );
  const result = withProbe("check-learner-safety.mjs", rel, catalog, {
    AIVO_LEARNER_SAFETY_CATALOG: rel,
  });
  assertProbeFlagged(result, rel, "auditor must exit non-zero on banned learner vocabulary");
  assert.ok(
    result.stdout.includes("learner.home.probeBanner") &&
      result.stdout.includes("banned learner vocabulary"),
    `auditor must report the flat learner.* key that carries it:\n${result.stdout}`,
  );
});

test("--repo is strict: a missing directory is a usage error, never a silent PASS", () => {
  // An auditor that scanned a directory that is not there would find nothing
  // and pass, and every mutation test above would then be vacuous.
  for (const script of Object.keys(SLICES)) {
    const missing = runAuditor(script, { repo: path.join(SCRATCH, "no-such-tree") });
    assert.equal(missing.code, 2, `${script} must exit 2 for a --repo that does not exist:\n${missing.stdout}`);
    assert.match(missing.stdout, /--repo .*not a directory/);
  }
});

test("baseline: the auditors PASS on the real tree (no probes present)", () => {
  // Sanity check the harness itself — with no probe planted the gate is green,
  // so a failing mutation test above is caused by the probe, not a dirty tree.
  assert.equal(runAuditor("check-persistence-stubs.mjs").code, 0);
  assert.equal(runAuditor("check-source-hygiene.mjs").code, 0);
});

test("baseline: learner-safety PASSES on the untouched repo", () => {
  // The clean-tree contract for the learner:safety gate: with no probe
  // planted, zero findings at every severity. If this fails the tree carries
  // a REAL regression of a red-team defect class; fix the tree, never the
  // auditor.
  const { code, stdout } = runAuditor("check-learner-safety.mjs");
  assert.equal(code, 0, `learner-safety must pass on the untouched repo:\n${stdout}`);
});
