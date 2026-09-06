/**
 * staging-locale-reset.test.mjs — pins the fail-closed contract of the
 * seed-preflight interface-language reset (nightly 2026-09-06, run
 * 34009744164: a Spanish account record poisoned every sign-in).
 *
 * The decision function is pure; the runner takes an injected fetch so every
 * branch runs without network: a Spanish stored row is patched and read back,
 * an already-English account is left untouched (no write ever happens), a
 * write that fails blocks, a read-back that disagrees with the write blocks,
 * and missing credentials block only for a role the suite needs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { planReset, isVerifiedEnglish, run, ROLES } from "../staging-locale-reset.mjs";

const payload = ({ stored, uiLocale, effective = uiLocale }) => ({
  stored,
  preferences: { uiLocale, notificationLocale: null, preferredContentLocale: null },
  effective: { uiLocale: effective, sources: { ui: stored ? "user" : "orgDefault" } },
});

test("planReset: stored English needs nothing; stored Spanish needs a reset", () => {
  assert.equal(planReset(payload({ stored: true, uiLocale: "en" })).needsReset, false);
  const es = planReset(payload({ stored: true, uiLocale: "es" }));
  assert.equal(es.needsReset, true);
  assert.equal(es.current, "es");
  assert.match(es.reason, /stored uiLocale is es/);
});

test("planReset: with no stored row the EFFECTIVE locale decides", () => {
  assert.equal(planReset(payload({ stored: false, uiLocale: "en" })).needsReset, false);
  const orgSpanish = planReset(payload({ stored: false, uiLocale: "es" }));
  assert.equal(orgSpanish.needsReset, true);
  assert.match(orgSpanish.reason, /effective uiLocale is es/);
});

test("planReset: an unreadable payload is a reset, never a pass (fail-closed)", () => {
  assert.equal(planReset(null).needsReset, true);
  assert.equal(planReset({}).needsReset, true);
  assert.equal(planReset({ stored: true, effective: { uiLocale: "en" } }).needsReset, true);
});

test("isVerifiedEnglish requires BOTH the effective and any stored value to be en", () => {
  assert.equal(isVerifiedEnglish(payload({ stored: true, uiLocale: "en" })), true);
  assert.equal(isVerifiedEnglish(payload({ stored: false, uiLocale: "en" })), true);
  assert.equal(isVerifiedEnglish(payload({ stored: true, uiLocale: "es", effective: "en" })), false);
  assert.equal(isVerifiedEnglish(payload({ stored: true, uiLocale: "en", effective: "es" })), false);
  assert.equal(isVerifiedEnglish(undefined), false);
});

/** A fake staging: per-role account state, a request log, and switchable failures. */
function fakeStaging({ accounts, failPatch = false, readBackLies = false }) {
  const calls = [];
  const tokens = new Map();
  const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  const fetchImpl = async (url, init = {}) => {
    const path = new URL(url).pathname;
    const method = init.method ?? "GET";
    calls.push({ path, method, body: init.body ? JSON.parse(init.body) : null });
    if (path === "/api/auth/token") {
      const { email, password } = JSON.parse(init.body);
      const account = accounts[email];
      if (!account || account.password !== password) return res(401, { status: "error" });
      const token = `tok-${email}`;
      tokens.set(token, email);
      return res(200, { status: "success", data: { accessToken: token, role: account.role } });
    }
    const email = tokens.get(init.headers?.authorization?.replace(/^Bearer /, ""));
    if (!email) return res(401, { status: "error", code: "UNAUTHENTICATED" });
    const account = accounts[email];
    if (path === "/api/account/language-preferences" && method === "GET") {
      return res(200, { status: "ok", data: payload({ stored: account.stored, uiLocale: account.uiLocale }) });
    }
    if (path === "/api/account/language-preferences" && method === "PATCH") {
      if (failPatch) return res(500, { status: "error", code: "STORE_UNAVAILABLE" });
      const body = JSON.parse(init.body);
      if (!readBackLies) {
        account.uiLocale = body.uiLocale;
        account.stored = true;
      }
      return res(200, { status: "ok", data: payload({ stored: true, uiLocale: body.uiLocale }) });
    }
    return res(404, {});
  };
  return { fetchImpl, calls };
}

const ENV = {
  EXPO_PUBLIC_API_URL: "https://staging.test",
  MAESTRO_PARENT_EMAIL: "parent@test", MAESTRO_PARENT_PASSWORD: "pw",
  MAESTRO_CAREGIVER_EMAIL: "caregiver@test", MAESTRO_CAREGIVER_PASSWORD: "pw",
  MAESTRO_TEACHER_EMAIL: "teacher@test", MAESTRO_TEACHER_PASSWORD: "pw",
  MAESTRO_THERAPIST_EMAIL: "therapist@test", MAESTRO_THERAPIST_PASSWORD: "pw",
};
const allEnglish = () => ({
  "parent@test": { password: "pw", role: "parent", stored: true, uiLocale: "en" },
  "caregiver@test": { password: "pw", role: "caregiver", stored: true, uiLocale: "en" },
  "teacher@test": { password: "pw", role: "teacher", stored: false, uiLocale: "en" },
  "therapist@test": { password: "pw", role: "therapist", stored: true, uiLocale: "en" },
});

test("a Spanish parent record is patched to English and read back; English accounts are never written", async () => {
  const accounts = allEnglish();
  accounts["parent@test"].uiLocale = "es";
  const staging = fakeStaging({ accounts });
  const { ok, rows } = await run({ env: ENV, fetchImpl: staging.fetchImpl, log: () => {} });
  assert.equal(ok, true);
  assert.deepEqual(rows.map((r) => r.state), ["VERIFIED", "VERIFIED", "VERIFIED", "VERIFIED"]);
  const patches = staging.calls.filter((c) => c.method === "PATCH");
  assert.equal(patches.length, 1, "exactly one write: the Spanish account");
  assert.deepEqual(patches[0].body, { uiLocale: "en" }, "uiLocale only — no notification/content locale, no source");
  assert.equal(accounts["parent@test"].uiLocale, "en");
  assert.match(rows[0].detail, /before=es \(stored\) → PATCH uiLocale=en → after=en/);
});

test("a write that fails BLOCKS the run", async () => {
  const accounts = allEnglish();
  accounts["teacher@test"] = { ...accounts["teacher@test"], stored: true, uiLocale: "ar" };
  const staging = fakeStaging({ accounts, failPatch: true });
  const { ok, rows } = await run({ env: ENV, fetchImpl: staging.fetchImpl, log: () => {} });
  assert.equal(ok, false);
  assert.equal(rows.find((r) => r.role === "teacher").state, "WRITE-FAIL");
});

test("a read-back that disagrees with the accepted write BLOCKS the run", async () => {
  const accounts = allEnglish();
  accounts["parent@test"].uiLocale = "es";
  const staging = fakeStaging({ accounts, readBackLies: true });
  const { ok, rows } = await run({ env: ENV, fetchImpl: staging.fetchImpl, log: () => {} });
  assert.equal(ok, false);
  assert.equal(rows[0].state, "VERIFY-FAIL");
});

test("missing credentials block only for a role the suite needs; a sign-in failure always blocks", async () => {
  const accounts = allEnglish();
  delete accounts["therapist@test"];
  const staging = fakeStaging({ accounts });
  const env = { ...ENV, REQUIRED_FIXTURES: "MAESTRO_PARENT_EMAIL MAESTRO_LEARNER_ID" };
  delete env.MAESTRO_CAREGIVER_EMAIL;
  const { ok, rows } = await run({ env, fetchImpl: staging.fetchImpl, log: () => {} });
  assert.equal(ok, true, "caregiver creds missing and therapist sign-in failing are advisory for a parent-only suite");
  assert.equal(rows.find((r) => r.role === "caregiver").state, "NO-CREDS");
  assert.equal(rows.find((r) => r.role === "therapist").state, "SIGN-IN-FAIL");
  const strict = await run({ env: { ...env, REQUIRED_FIXTURES: "" }, fetchImpl: staging.fetchImpl, log: () => {} });
  assert.equal(strict.ok, false, "with no scoping every role blocks");
});

test("a network failure is a blocking failure, not a crash", async () => {
  const fetchImpl = async () => { throw new Error("ECONNRESET"); };
  const { ok, rows } = await run({ env: ENV, fetchImpl, log: () => {} });
  assert.equal(ok, false);
  assert.ok(rows.every((r) => r.state === "SIGN-IN-FAIL"));
});

test("the role table names exactly the four seeded adults the flows sign in with", () => {
  assert.deepEqual(ROLES.map((r) => r.role), ["parent", "caregiver", "teacher", "therapist"]);
});
