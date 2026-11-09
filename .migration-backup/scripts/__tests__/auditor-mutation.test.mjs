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
 * The probes live under real scanned service dirs but are removed in a
 * finally, and their basenames are distinctive so a crashed run is obvious.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Run an auditor; return { code, stdout }. Never throws on non-zero exit.
 * `extraEnv` merges over process.env for auditors with env-driven overrides
 * (e.g. check-learner-safety's AIVO_LEARNER_SAFETY_CATALOG). */
function runAuditor(script, extraEnv = null) {
  try {
    const stdout = execFileSync("node", [path.join(ROOT, "scripts", script)], {
      cwd: ROOT,
      encoding: "utf8",
      env: extraEnv ? { ...process.env, ...extraEnv } : process.env,
    });
    return { code: 0, stdout };
  } catch (err) {
    return { code: err.status ?? 1, stdout: `${err.stdout ?? ""}${err.stderr ?? ""}` };
  }
}

/** Write a probe file, run `fn`, then always remove the probe. */
function withProbe(relPath, contents, fn) {
  const abs = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, contents, "utf8");
  try {
    return fn();
  } finally {
    try {
      fs.rmSync(abs, { force: true });
    } catch {
      /* best effort */
    }
  }
}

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
  const { pass } = withProbe(rel, code, () => {
    const { code: exit, stdout } = runAuditor("check-persistence-stubs.mjs");
    return { pass: exit !== 0, saw: stdout.includes(PROBE), stdout };
  });
  assert.equal(pass, true, "auditor must exit non-zero when a Map store returns");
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
  const flagged = withProbe(rel, code, () => runAuditor("check-persistence-stubs.mjs").code !== 0);
  assert.equal(flagged, true, "auditor must flag an in-memory DB backing in production");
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
  const flagged = withProbe(rel, code, () => runAuditor("check-persistence-stubs.mjs").code !== 0);
  assert.equal(flagged, true, "auditor must flag a 501 stub route");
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
  const flagged = withProbe(rel, code, () => runAuditor("check-prod-no-demo.mjs").code !== 0);
  assert.equal(flagged, true, "auditor must flag a hardcoded demo identity in a production route");
});

test("source-hygiene FAILS when truncated source is stored in a .txt under src/", () => {
  // The check1.txt class: TypeScript fragments saved as .txt production residue.
  const rel = "apps/platform-admin/src/lib/__mutation_probe__.txt";
  const code = `export const SYNC_STAGES = ["check", "fetch"] as const;\nexport f`;
  const flagged = withProbe(rel, code, () => runAuditor("check-source-hygiene.mjs").code !== 0);
  assert.equal(flagged, true, "auditor must flag code stored in a .txt under a src/ tree");
});

test("source-hygiene FAILS on unresolved merge-conflict markers in source", () => {
  const rel = `apps/web/src/lib/${PROBE}`;
  const code = `<<<<<<< HEAD\nexport const a = 1;\n=======\nexport const a = 2;\n>>>>>>> other\n`;
  const flagged = withProbe(rel, code, () => runAuditor("check-source-hygiene.mjs").code !== 0);
  assert.equal(flagged, true, "auditor must flag conflict markers in production source");
});

test("source-hygiene FAILS on editor backup residue under a production root", () => {
  const rel = "apps/help-center/src/lib/support.ts.orig";
  const flagged = withProbe(rel, "export const stale = true;\n", () => runAuditor("check-source-hygiene.mjs").code !== 0);
  assert.equal(flagged, true, "auditor must flag .orig backup files");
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
  const { pass, saw } = withProbe(rel, code, () => {
    const { code: exit, stdout } = runAuditor("check-learner-safety.mjs");
    return {
      pass: exit !== 0,
      saw: stdout.includes(PROBE) && stdout.includes("level-1 fallback reintroduced"),
    };
  });
  assert.equal(pass, true, "auditor must exit non-zero when a `?? 1` level fallback returns");
  assert.equal(saw, true, "auditor must NAME the probe file in a level-1 fallback finding");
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
  const { pass, saw } = withProbe(rel, code, () => {
    const { code: exit, stdout } = runAuditor("check-learner-safety.mjs");
    return {
      pass: exit !== 0,
      saw:
        stdout.includes(PROBE) &&
        stdout.includes("hiddenSupportItems") &&
        stdout.includes("support floor filtered"),
    };
  });
  assert.equal(pass, true, "auditor must exit non-zero when support filtering returns");
  assert.equal(saw, true, "auditor must NAME the probe file for both filtering patterns");
});

test("learner-safety FAILS on banned vocabulary in a learner.* catalog value", () => {
  // Red-team class: clinical/pressure language on learner surfaces. The probe
  // catalog is passed via AIVO_LEARNER_SAFETY_CATALOG so the REAL en.json is
  // never touched by a test.
  const rel = "scripts/__tests__/__mutation_probe_catalog__.json";
  const catalog = JSON.stringify(
    { learner: { home: { probeBanner: "You are on level 3 today" } } },
    null,
    2,
  );
  const { pass, saw } = withProbe(rel, catalog, () => {
    const { code: exit, stdout } = runAuditor("check-learner-safety.mjs", {
      AIVO_LEARNER_SAFETY_CATALOG: rel,
    });
    return {
      pass: exit !== 0,
      saw:
        stdout.includes("learner.home.probeBanner") &&
        stdout.includes("banned learner vocabulary"),
    };
  });
  assert.equal(pass, true, "auditor must exit non-zero on banned learner vocabulary");
  assert.equal(saw, true, "auditor must report the flat learner.* key that carries it");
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
