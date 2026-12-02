/**
 * Mutation tests for the readiness auditors.
 *
 * These prove the auditors actually FAIL when a known-current violation is
 * reintroduced, so an allowlist trim cannot silently rot into "the check
 * passes because it stopped looking". Each test plants a probe file that
 * reproduces a real defect class, runs the relevant auditor, and asserts that
 * it exits non-zero and names the probe.
 *
 *   1. process-local Map store reintroduced into a production route
 *      (the tutor-svc EF Map / family-svc whats-working Map pattern)
 *   2. a dev-only in-memory DB (PGlite/:memory:) dropped into production
 *   3. a 501 "Not Implemented" stub route
 *   4. a demo/fixture import into a production surface (check-prod-no-demo)
 *   5. learner-safety red-team classes (check-learner-safety): a level-1
 *      functioningLevel fallback, retired hiddenSupportItems filtering, and
 *      banned learner vocabulary in learner.* catalog values (via the
 *      AIVO_LEARNER_SAFETY_CATALOG override)
 *
 * WHERE THE PROBES LIVE. Each probe is written into a scratch directory at
 * the path it would have in the repository, and the auditor is pointed at
 * that directory with `--root` (scripts/audit-root.mjs). Nothing is written
 * into the real source tree. The probes used to be planted in the real tree
 * and removed in a `finally`, which had three costs: every test and auditor
 * running at the same moment could see them, a killed run left them behind,
 * and each probe run overwrote the real .sweep/ findings file with the
 * probe's findings.
 *
 * A scratch tree holds the probe and nothing else, so two things keep the
 * proof honest: the auditor must NAME the probe (a failure for some other
 * reason does not count), and the same auditor must pass on a scratch tree
 * that has no probe (the controls below).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * Run an auditor; return { code, stdout }. Never throws on non-zero exit.
 * `root` points it at a scratch tree; without it the auditor scans this
 * checkout. `env` merges over process.env for auditors with env-driven
 * overrides (check-learner-safety's AIVO_LEARNER_SAFETY_CATALOG).
 */
function runAuditor(script, { root = null, env = null } = {}) {
  try {
    const stdout = execFileSync("node", [path.join(ROOT, "scripts", script), ...(root ? ["--root", root] : [])], {
      cwd: ROOT,
      encoding: "utf8",
      env: env ? { ...process.env, ...env } : process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { code: 0, stdout };
  } catch (err) {
    return { code: err.status ?? 1, stdout: `${err.stdout ?? ""}${err.stderr ?? ""}` };
  }
}

/** Build a scratch tree from { relativePath: contents }, run `fn(dir)`, then remove it. */
function withScratchTree(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aivo-auditor-mutation-"));
  try {
    for (const [rel, contents] of Object.entries(files)) {
      const abs = path.join(dir, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, contents, "utf8");
    }
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Plant one probe at `rel` in a scratch tree and run the auditor on it.
 * `flagged` is true only when the auditor exits non-zero AND its output
 * names the probe.
 */
function auditProbe(script, rel, contents, { seed = {}, env = null } = {}) {
  return withScratchTree({ ...seed, [rel]: contents }, (root) => {
    const { code, stdout } = runAuditor(script, { root, env });
    return { code, stdout, flagged: code !== 0 && stdout.includes(rel) };
  });
}

/** check-learner-safety reads the learner copy catalog; a scratch tree carries the real one. */
const CATALOG_REL = "apps/web/messages/en.json";
const learnerSafetySeed = () => ({ [CATALOG_REL]: fs.readFileSync(path.join(ROOT, CATALOG_REL), "utf8") });

const PROBE = "__mutation_probe__.ts";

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
  const { flagged, stdout } = auditProbe("check-persistence-stubs.mjs", rel, code);
  assert.equal(flagged, true, `auditor must exit non-zero and name the probe when a Map store returns:\n${stdout}`);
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
  const { flagged, stdout } = auditProbe("check-persistence-stubs.mjs", rel, code);
  assert.equal(flagged, true, `auditor must flag an in-memory DB backing in production:\n${stdout}`);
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
  const { flagged, stdout } = auditProbe("check-persistence-stubs.mjs", rel, code);
  assert.equal(flagged, true, `auditor must flag a 501 stub route:\n${stdout}`);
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
  const { flagged, stdout } = auditProbe("check-prod-no-demo.mjs", rel, code);
  assert.equal(flagged, true, `auditor must flag a hardcoded demo identity in a production route:\n${stdout}`);
});

test("source-hygiene FAILS when truncated source is stored in a .txt under src/", () => {
  // The check1.txt class: TypeScript fragments saved as .txt production residue.
  const rel = "apps/platform-admin/src/lib/__mutation_probe__.txt";
  const code = `export const SYNC_STAGES = ["check", "fetch"] as const;\nexport f`;
  const { flagged, stdout } = auditProbe("check-source-hygiene.mjs", rel, code);
  assert.equal(flagged, true, `auditor must flag code stored in a .txt under a src/ tree:\n${stdout}`);
});

test("source-hygiene FAILS on unresolved merge-conflict markers in source", () => {
  const rel = `apps/web/src/lib/${PROBE}`;
  const code = `<<<<<<< HEAD\nexport const a = 1;\n=======\nexport const a = 2;\n>>>>>>> other\n`;
  const { flagged, stdout } = auditProbe("check-source-hygiene.mjs", rel, code);
  assert.equal(flagged, true, `auditor must flag conflict markers in production source:\n${stdout}`);
});

test("source-hygiene FAILS on editor backup residue under a production root", () => {
  const rel = "apps/help-center/src/lib/support.ts.orig";
  const { flagged, stdout } = auditProbe("check-source-hygiene.mjs", rel, "export const stale = true;\n");
  assert.equal(flagged, true, `auditor must flag .orig backup files:\n${stdout}`);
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
  const { flagged, stdout } = auditProbe("check-learner-safety.mjs", rel, code, { seed: learnerSafetySeed() });
  assert.equal(flagged, true, `auditor must exit non-zero and name the probe when a \`?? 1\` level fallback returns:\n${stdout}`);
  assert.ok(stdout.includes("level-1 fallback reintroduced"), "the finding is the level-1 fallback one");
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
  const { flagged, stdout } = auditProbe("check-learner-safety.mjs", rel, code, { seed: learnerSafetySeed() });
  assert.equal(flagged, true, `auditor must exit non-zero and name the probe when support filtering returns:\n${stdout}`);
  assert.ok(
    stdout.includes("hiddenSupportItems") && stdout.includes("support floor filtered"),
    "the findings cover both filtering patterns",
  );
});

test("learner-safety FAILS on banned vocabulary in a learner.* catalog value", () => {
  // Red-team class: clinical/pressure language on learner surfaces. The probe
  // catalog lives in the scratch tree and is named by
  // AIVO_LEARNER_SAFETY_CATALOG, so the REAL en.json is never touched.
  const rel = "__mutation_probe_catalog__.json";
  const catalog = JSON.stringify(
    { learner: { home: { probeBanner: "You are on level 3 today" } } },
    null,
    2,
  );
  const { flagged, stdout } = auditProbe("check-learner-safety.mjs", rel, catalog, {
    env: { AIVO_LEARNER_SAFETY_CATALOG: rel },
  });
  assert.equal(flagged, true, `auditor must exit non-zero on banned learner vocabulary:\n${stdout}`);
  assert.ok(
    stdout.includes("learner.home.probeBanner") && stdout.includes("banned learner vocabulary"),
    "auditor must report the flat learner.* key that carries it",
  );
});

test("control: each auditor PASSES on a scratch tree that has no probe", () => {
  // The other half of every mutation proof above: on the same kind of tree
  // without the probe the auditor is green, so a non-zero exit there is caused
  // by the probe and by nothing about scanning a scratch directory.
  for (const script of ["check-persistence-stubs.mjs", "check-prod-no-demo.mjs", "check-source-hygiene.mjs"]) {
    const { code, stdout } = withScratchTree({}, (root) => runAuditor(script, { root }));
    assert.equal(code, 0, `${script} must pass on an empty scratch tree:\n${stdout}`);
  }
  const { code, stdout } = withScratchTree(learnerSafetySeed(), (root) => runAuditor("check-learner-safety.mjs", { root }));
  assert.equal(code, 0, `check-learner-safety must pass on a scratch tree that holds only the real catalog:\n${stdout}`);
});

test("--root fails closed: a missing value or a path that is not a directory exits 2", () => {
  // A typo must never turn a gate into a pass over an empty tree.
  const missing = path.join(os.tmpdir(), "aivo-auditor-mutation-no-such-directory");
  for (const script of ["check-persistence-stubs.mjs", "check-prod-no-demo.mjs", "check-source-hygiene.mjs", "check-learner-safety.mjs"]) {
    assert.equal(runAuditor(script, { root: missing }).code, 2, `${script} --root <missing directory>`);
  }
});

test("no probe is left in the real tree", () => {
  // Where an older version of this test planted its probes. A killed run could
  // leave one behind; nothing writes there now, so finding one means it is
  // stale and should be deleted.
  const formerProbePaths = [
    `services/tutor-svc/src/routes/${PROBE}`,
    `services/tutor-svc/src/lib/${PROBE}`,
    `apps/web/src/app/api/${PROBE}`,
    "apps/platform-admin/src/lib/__mutation_probe__.txt",
    `apps/web/src/lib/${PROBE}`,
    "apps/help-center/src/lib/support.ts.orig",
    `apps/web/src/components/learner/${PROBE}`,
    `apps/web/src/components/learner/lesson-shell/${PROBE}`,
    "scripts/__tests__/__mutation_probe_catalog__.json",
  ];
  const left = formerProbePaths.filter((rel) => fs.existsSync(path.join(ROOT, rel)));
  assert.deepEqual(left, [], "stale mutation probes in the source tree; delete them");
});

test("baseline: the auditors PASS on the real tree", () => {
  // The gates themselves are green on this checkout.
  for (const script of ["check-persistence-stubs.mjs", "check-prod-no-demo.mjs", "check-source-hygiene.mjs"]) {
    const { code, stdout } = runAuditor(script);
    assert.equal(code, 0, `${script} must pass on the untouched repo:\n${stdout}`);
  }
});

test("baseline: learner-safety PASSES on the untouched repo", () => {
  // The clean-tree contract for the learner:safety gate: with no probe
  // planted, zero findings at every severity. If this fails the tree carries
  // a REAL regression of a red-team defect class; fix the tree, never the
  // auditor.
  const { code, stdout } = runAuditor("check-learner-safety.mjs");
  assert.equal(code, 0, `learner-safety must pass on the untouched repo:\n${stdout}`);
});
