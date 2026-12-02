/**
 * Mutation tests for the persistence-stub scanner's STRUCTURAL exemptions.
 *
 * The scanner replaced whole-file allowlisting with shape-based recognizers.
 * These tests prove the exemptions are NARROW: the proven-safe pattern is
 * skipped, but a genuine durability stub in the SAME file is still flagged —
 * exactly the blind spot whole-file allowlisting used to hide.
 *
 * Run: node --test scripts/__tests__/check-persistence-stubs.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  scanText,
  REPO_ROOT,
  isEnvGatedTestSeam,
  declIsConnectionRegistry,
  hasWriteThroughToDb,
} from "../check-persistence-stubs.mjs";
import { REPO_ROOT as CHECKOUT, testRepoOption } from "./auditor-harness.mjs";

const p = (rel) => `${REPO_ROOT}/${rel}`;
const sev = (fs) => fs.map((f) => f.severity);

// --- (i) env-gated test seam -------------------------------------------------

const TEST_SEAM = `
function testModeEnabled() {
  return process.env.SVC_TEST_MODE === "1" && process.env.NODE_ENV !== "production";
}
export function registerTestHelperRoutes(app) {
  if (!testModeEnabled()) return;
  app.get("/api/__test__/health", async () => ({ ok: true, mode: "test" }));
  app.post("/api/__test__/fault", async (req, reply) => {
    return { ok: true, active: [] };
  });
}
`;

test("env-gated test seam: fake-success fixtures are NOT flagged", () => {
  assert.equal(isEnvGatedTestSeam(TEST_SEAM), true);
  const findings = scanText(p("services/admin-svc/src/routes/test-helpers.ts"), TEST_SEAM);
  assert.deepEqual(findings, []);
});

test("MUTATION: a fake-success route that is NOT env-gated IS flagged (P0)", () => {
  // Same fake-success literal, but the test-mode/production guard removed →
  // it is now a real production stub and must be caught.
  const real = TEST_SEAM
    .replace('return process.env.SVC_TEST_MODE === "1" && process.env.NODE_ENV !== "production";', "return true;")
    .replace('if (!testModeEnabled()) return;', "");
  assert.equal(isEnvGatedTestSeam(real), false);
  const findings = scanText(p("services/admin-svc/src/routes/danger.ts"), real);
  assert.ok(sev(findings).includes("P0"), `expected a P0, got ${JSON.stringify(findings)}`);
});

// --- (ii) live-connection registry ------------------------------------------

const CONN_REGISTRY = `
import type { RealtimeBus } from "./bus.js";
interface LiveChannel { learnerId: string; send(x: unknown): void; }
// The registry maps userId → live SSE channels.
const registry = new Map<string, Set<LiveChannel>>();
export function attach(userId: string, ch: LiveChannel) {
  const set = registry.get(userId) ?? new Set();
  set.add(ch); registry.set(userId, set);
  void loadStatus(userId);
}
async function loadStatus(id: string) { await db.select().from(x).where(y); }
`;

test("live-connection registry: NOT flagged", () => {
  assert.equal(declIsConnectionRegistry("const registry = new Map<string, Set<LiveChannel>>();"), true);
  const findings = scanText(p("services/learning-svc/src/realtime/relationship-consumer.ts"), CONN_REGISTRY);
  assert.deepEqual(findings, []);
});

test("MUTATION: a plain entity Map (not a connection type) IS flagged (P0)", () => {
  // Same shape, but the value is a plain persisted entity and there is NO db
  // call anywhere → a memory-only store, which must be caught.
  const stub = `
const records = new Map();
export function saveRecord(id, rec) { records.set(id, rec); return { ok: true }; }
`;
  assert.equal(declIsConnectionRegistry("const records = new Map();"), false);
  const findings = scanText(p("services/reports-svc/src/routes/records.ts"), stub);
  assert.ok(sev(findings).includes("P0"), `expected a P0, got ${JSON.stringify(findings)}`);
});

// --- (iii) write-through cache ----------------------------------------------

const WRITE_THROUGH = `
const SESSIONS = new Map();
export async function upsertSession(db, id, s) {
  SESSIONS.set(id, s);
  await persistHomeworkSessionState(db, id, s);
  return s;
}
`;

test("write-through cache backed by persist(db, …): NOT flagged", () => {
  assert.equal(hasWriteThroughToDb(WRITE_THROUGH), true);
  const findings = scanText(p("services/homework-svc/src/routes/homework-sessions.ts"), WRITE_THROUGH);
  assert.deepEqual(findings, []);
});

test("MUTATION: a store Map WITHOUT any db write-through IS flagged (P0)", () => {
  const stub = `
const SESSIONS = new Map();
export function saveSession(id, s) { SESSIONS.set(id, s); return { ok: true }; }
`;
  assert.equal(hasWriteThroughToDb(stub), false);
  const findings = scanText(p("services/homework-svc/src/routes/sessions.ts"), stub);
  assert.ok(sev(findings).includes("P0"), `expected a P0, got ${JSON.stringify(findings)}`);
});

// --- recognizer strictness ---------------------------------------------------

test("test-seam recognizer requires ALL signals (a prod route with a TEST_MODE mention alone does not match)", () => {
  const t = `if (process.env.SVC_TEST_MODE === "1") console.log("x"); app.post("/api/real", async () => ({ ok: true }));`;
  assert.equal(isEnvGatedTestSeam(t), false);
});

// --- the --repo option --------------------------------------------------------

test("on import the audited root is the checkout: --repo applies to a direct run only", () => {
  assert.equal(REPO_ROOT, CHECKOUT);
});

// The default root is unchanged, --repo moves the whole audit (scan, reported
// paths, .sweep/ report), and a bad value is a usage error.
testRepoOption({
  script: "check-persistence-stubs.mjs",
  imports: ["release/next-route-handlers.mjs"],
  violation: {
    rel: "services/reports-svc/src/routes/records.ts",
    contents: `const records = new Map();\nexport function saveRecord(id, rec) { records.set(id, rec); return { ok: true }; }\n`,
    message: /module-level in-memory store 'records' is the sole persistence/,
  },
});
