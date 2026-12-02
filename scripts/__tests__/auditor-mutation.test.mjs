/**
 * Mutation tests for the readiness auditors.
 *
 * These prove the auditors actually FAIL when a known-current violation is
 * reintroduced — so the allowlist trims done in this sweep can't silently rot
 * into "the check passes because it stopped looking". Each test plants a probe
 * file that reproduces a real defect class, runs the relevant auditor, and
 * asserts it reports the probe.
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
 * NOTHING IS WRITTEN TO THE CHECKOUT. The probes used to be planted in the
 * real source trees and removed in a `finally`. `node --test` runs test files
 * concurrently, so a sibling auditor could list a probe and then fail to read
 * it (check-mastery-write-authority crashed with ENOENT on
 * apps/web/src/app/api/__mutation_probe__.ts), and a killed run left the
 * probe in the working tree. Each mutation now gets its own root in a scratch
 * directory under os.tmpdir() (auditor-harness.mjs) and the auditor is
 * pointed at it with --repo. The root holds the probe at its production
 * path, plus only what the auditor needs to run: nothing for the three
 * scanners, the EN catalog for check-learner-safety.
 *
 * A mutation is proven in two runs of the same root (assertDetects): clean
 * before the probe is planted, then exit 1 with a finding that names the
 * probe. The first run pins the failure on the probe. The named finding rules
 * out a crash or a usage error, which also exit non-zero.
 *
 * The probe names stay distinctive, and the run asserts before and after
 * that no file carrying one exists anywhere in the checkout.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT, createScratch, findingsAt, plant, plantCopy, plantRoot, runAuditor } from "./auditor-harness.mjs";

// Every probe name starts with this, so one check finds any of them.
const PROBE_PREFIX = "__mutation_probe";
const PROBE_STEM = `${PROBE_PREFIX}__`;
const PROBE = `${PROBE_STEM}.ts`;

const SCRATCH = createScratch("auditor-mutation");

// What each auditor needs in its root besides the probe. Copied, not linked,
// so the root holds no path back into the checkout. (Linking a source tree
// would not work in any case: the auditors' walkers skip symlinks.)
const NEEDS = {
  "check-learner-safety.mjs": ["apps/web/messages/en.json"],
};

/** A fresh root for one mutation, holding what `script` needs to run. */
function scratchRoot(script) {
  const root = plantRoot(SCRATCH);
  for (const rel of NEEDS[script] ?? []) {
    plant(root, rel, fs.readFileSync(path.join(REPO_ROOT, rel), "utf8"));
  }
  return root;
}

/**
 * Prove one detection.
 *
 *   script    the auditor
 *   probe     path of the probe, relative to the audited root
 *   contents  what the probe holds
 *   env       environment for the mutated run only (it is part of the mutation)
 *   expect    findings the mutated run must report: { severity, message, file }
 *             with `message` a RegExp and `file` defaulting to the probe
 */
function assertDetects({ script, probe, contents, env = null, expect }) {
  const root = scratchRoot(script);

  const clean = runAuditor(script, { repo: root, cwd: root });
  assert.equal(clean.code, 0, `${script} must pass on the scratch root before the probe is planted:\n${clean.output}`);
  assert.deepEqual(clean.report?.findings, [], clean.output);

  plant(root, probe, contents);
  const mutated = runAuditor(script, { repo: root, cwd: root, env });
  assert.equal(
    mutated.code,
    1,
    `${script} must exit 1 once ${probe} is planted (if every mutation fails here, check os.tmpdir(): the auditors ` +
      `match their exclude lists against absolute paths, so a scratch root under /build/, /test/ or /docs/ is skipped):\n${mutated.output}`,
  );
  for (const { severity, message, file = probe } of expect) {
    assert.ok(
      findingsAt(mutated, file).some((f) => f.severity === severity && message.test(f.message)),
      `${script} must report a ${severity} matching ${message} at ${file}:\n${mutated.output}`,
    );
  }
}

// ---------------------------------------------------------------------------
// Guard: a probe name never exists in the checkout. Nothing here can write
// one (plant() refuses any path outside the scratch directory), so a hit is a
// probe left by a run of the old in-tree version of this test, or a new test
// that went back to planting in the real tree. An ignore rule would be the
// wrong guard: it would hide the file from `git status` while every auditor
// still scanned it.
// ---------------------------------------------------------------------------
const PRUNED_DIRS = new Set(["node_modules", ".git", ".next", ".turbo", ".venv", "venv"]);

/**
 * Every file or directory in the checkout whose name starts with the probe
 * prefix (it also matches the old catalog probe, __mutation_probe_catalog__.json).
 */
function probesInCheckout() {
  const hits = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // removed while walking: another test's temp output
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.name.startsWith(PROBE_PREFIX)) hits.push(path.relative(REPO_ROOT, full));
      else if (entry.isDirectory() && !PRUNED_DIRS.has(entry.name)) walk(full);
    }
  };
  walk(REPO_ROOT);
  return hits.sort();
}

function assertNoProbeInCheckout(when) {
  assert.deepEqual(
    probesInCheckout(),
    [],
    `mutation probe files exist in the checkout ${when} the run; delete them, they must never be committed`,
  );
}

before(() => assertNoProbeInCheckout("before"));
after(() => assertNoProbeInCheckout("after"));

// ---------------------------------------------------------------------------
// check-persistence-stubs
// ---------------------------------------------------------------------------

test("persistence-stubs FAILS when a process-local Map store is reintroduced", () => {
  // The Map is named like a limiter, which the store-name heuristic exempts by
  // design; the route is caught because it acknowledges the write with nothing
  // durable behind it. (The store heuristic itself is covered by
  // check-persistence-stubs.test.mjs.)
  assertDetects({
    script: "check-persistence-stubs.mjs",
    probe: `services/tutor-svc/src/routes/${PROBE}`,
    contents: `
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
`,
    expect: [{ severity: "P0", message: /fake-success literal with no preceding persistence call/ }],
  });
});

test("persistence-stubs FAILS on an in-memory PGlite DB in production scope", () => {
  assertDetects({
    script: "check-persistence-stubs.mjs",
    probe: `services/tutor-svc/src/lib/${PROBE}`,
    contents: `
import { PGlite } from "@electric-sql/pglite";
// A dev-only in-memory DB smuggled into a production lib.
export const probeDb = new PGlite();
export async function readProbe() {
  return probeDb.query("select 1");
}
`,
    expect: [{ severity: "P1", message: /in-memory database backing detected in production scope/ }],
  });
});

test("persistence-stubs FAILS on a 501 Not-Implemented stub route", () => {
  assertDetects({
    script: "check-persistence-stubs.mjs",
    probe: `services/tutor-svc/src/routes/${PROBE}`,
    contents: `
import { FastifyInstance } from "fastify";
export function registerProbe(app: FastifyInstance) {
  app.get("/api/probe", async (_req: any, reply: any) => {
    return reply.code(501).send({ error: "Not Implemented" });
  });
}
`,
    expect: [{ severity: "P1", message: /production route returns 501 Not Implemented/ }],
  });
});

// ---------------------------------------------------------------------------
// check-prod-no-demo
// ---------------------------------------------------------------------------

test("prod-no-demo FAILS when a hardcoded demo identity ships in production", () => {
  // Fabricated demo identity in a production surface is a P1 class — the same
  // defect this sweep removed from the platform-admin shell.
  assertDetects({
    script: "check-prod-no-demo.mjs",
    probe: `apps/web/src/app/api/${PROBE}`,
    contents: `
export async function GET() {
  const seededUser = { name: "John Doe", email: "demo@aivolearning.com" };
  return Response.json({ user: seededUser });
}
`,
    expect: [
      { severity: "P1", message: /embeds a demo email address/ },
      { severity: "P1", message: /embeds placeholder identity "John Doe"/ },
    ],
  });
});

// ---------------------------------------------------------------------------
// check-source-hygiene
// ---------------------------------------------------------------------------

test("source-hygiene FAILS when truncated source is stored in a .txt under src/", () => {
  // The check1.txt class: TypeScript fragments saved as .txt production residue.
  assertDetects({
    script: "check-source-hygiene.mjs",
    probe: `apps/platform-admin/src/lib/${PROBE_STEM}.txt`,
    contents: `export const SYNC_STAGES = ["check", "fetch"] as const;\nexport f`,
    expect: [{ severity: "P1", message: /source stored in a \.txt file/ }],
  });
});

test("source-hygiene FAILS on unresolved merge-conflict markers in source", () => {
  assertDetects({
    script: "check-source-hygiene.mjs",
    probe: `apps/web/src/lib/${PROBE}`,
    contents: `<<<<<<< HEAD\nexport const a = 1;\n=======\nexport const a = 2;\n>>>>>>> other\n`,
    expect: [{ severity: "P1", message: /unresolved merge-conflict markers/ }],
  });
});

test("source-hygiene FAILS on editor backup residue under a production root", () => {
  assertDetects({
    script: "check-source-hygiene.mjs",
    probe: `apps/help-center/src/lib/${PROBE}.orig`,
    contents: "export const stale = true;\n",
    expect: [{ severity: "P1", message: /editor backup\/merge residue/ }],
  });
});

// ---------------------------------------------------------------------------
// check-learner-safety (gate learner:safety): the red-team defect classes the
// learner experience redesign removed must be structurally unable to return.
// Required mutation test 1 (level-1 fallback reintroduced) lives here.
// ---------------------------------------------------------------------------

test("learner-safety FAILS when a level-1 functioningLevel fallback returns", () => {
  // Red-team class: a failed or loading learner read silently rendered the
  // least-supported presentation instead of resolving to safe_unknown.
  assertDetects({
    script: "check-learner-safety.mjs",
    probe: `apps/web/src/components/learner/${PROBE}`,
    contents: `
type LearnerRead = { status: string; data?: { functioningLevel?: 1 | 2 | 3 | 4 | 5 } | null };
export function probeSupportLevel(read: LearnerRead): number {
  return read.data?.functioningLevel ?? 1;
}
`,
    expect: [{ severity: "P0", message: /level-1 fallback reintroduced/ }],
  });
});

test("learner-safety FAILS when hiddenSupportItems filtering is reintroduced", () => {
  // Red-team class: support-tray items were filtered away per level. The
  // identifier is retired; representation changes, nothing is ever removed.
  assertDetects({
    script: "check-learner-safety.mjs",
    probe: `apps/web/src/components/learner/lesson-shell/${PROBE}`,
    contents: `
import { SUPPORT_FLOOR } from "@aivo/learner-ui/presentation";
export const probePresentation = {
  hiddenSupportItems: new Set<string>(["scratchpad", "aac_input"]),
};
export const probeVisible = SUPPORT_FLOOR.filter((id) => id !== "aac_input");
`,
    expect: [
      { severity: "P0", message: /hiddenSupportItems/ },
      { severity: "P0", message: /support floor filtered/ },
    ],
  });
});

test("learner-safety FAILS on banned vocabulary in a learner.* catalog value", () => {
  // Red-team class: clinical/pressure language on learner surfaces. The root
  // carries a copy of the real catalog (the clean run reads it); the probe
  // catalog sits beside it and is selected with AIVO_LEARNER_SAFETY_CATALOG.
  const probe = `apps/web/messages/${PROBE_STEM}.json`;
  assertDetects({
    script: "check-learner-safety.mjs",
    probe,
    contents: JSON.stringify({ learner: { home: { probeBanner: "You are on level 3 today" } } }, null, 2),
    env: { AIVO_LEARNER_SAFETY_CATALOG: probe },
    expect: [{ severity: "P1", message: /banned learner vocabulary .* in "learner\.home\.probeBanner"/ }],
  });
});

// ---------------------------------------------------------------------------
// --repo over real code. The roots above hold a probe and little else, so
// their clean runs say nothing about what an auditor makes of real source
// when that source is not under the auditor's own root. Each auditor is run
// once on a copy of the directories its probes above would sit in. An
// allowlist or an exclusion keyed on a path that --repo resolved wrongly
// would show here as a finding.
// ---------------------------------------------------------------------------
const REAL_SLICES = {
  "check-persistence-stubs.mjs": ["services/tutor-svc/src"],
  "check-prod-no-demo.mjs": ["apps/web/src/app/api"],
  "check-source-hygiene.mjs": ["apps/platform-admin/src/lib", "apps/web/src/lib", "apps/help-center/src/lib"],
  // Checks 3 and 4 report an unreadable catalog without the EN catalog.
  "check-learner-safety.mjs": ["apps/web/src/components/learner", "apps/web/messages/en.json"],
};

for (const [script, slice] of Object.entries(REAL_SLICES)) {
  test(`${script} PASSES with --repo on a copy of the real directories it scans`, () => {
    const root = plantRoot(SCRATCH);
    for (const rel of slice) plantCopy(root, rel);
    const run = runAuditor(script, { repo: root, cwd: root });
    assert.equal(run.code, 0, `${script} must pass on a copy of ${slice.join(", ")}:\n${run.output}`);
    assert.ok(run.report, `${script} must print its report:\n${run.output}`);
  });
}

// ---------------------------------------------------------------------------
// Baselines: the real tree, read only, with each auditor's default root.
// ---------------------------------------------------------------------------

test("baseline: the auditors PASS on the real tree (no probes present)", () => {
  // The clean-tree contract of the gates themselves. The mutation tests above
  // no longer depend on it: each proves its own clean run in a scratch root.
  for (const script of ["check-persistence-stubs.mjs", "check-source-hygiene.mjs"]) {
    const { code, output } = runAuditor(script);
    assert.equal(code, 0, `${script} must pass on the untouched repo:\n${output}`);
  }
});

test("baseline: learner-safety PASSES on the untouched repo", () => {
  // The clean-tree contract for the learner:safety gate: with no probe
  // planted, zero findings at every severity. If this fails the tree carries
  // a REAL regression of a red-team defect class; fix the tree, never the
  // auditor.
  const { code, output } = runAuditor("check-learner-safety.mjs");
  assert.equal(code, 0, `learner-safety must pass on the untouched repo:\n${output}`);
});
