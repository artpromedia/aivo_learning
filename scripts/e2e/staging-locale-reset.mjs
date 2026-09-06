#!/usr/bin/env node
/**
 * staging-locale-reset.mjs — force every seeded ADULT account's interface
 * language back to English before the device jobs run. FAIL-CLOSED.
 *
 * WHY (nightly 2026-09-06, run 34009744164): the ACCOUNT is the system of
 * record for the interface language (apps/mobile/src/localeReconciliation.ts):
 * stored:true means the server value wins on every sign-in, and the app then
 * caches it in SecureStore — on iOS the Keychain, which launchApp clearState
 * never touches. language-settings-change.yaml saves Español to the SHARED
 * parent account server-first and restores English only at its end; a run
 * killed between those two saves (supersession, the per-flow timeout, a
 * swallowed tap) leaves the account Spanish, and from then on EVERY flow that
 * signs in meets a Spanish shell: Android smoke 0/5 ("Sign in as Parent" is
 * visible), every iOS shard flow at "Welcome back". No flow can heal that
 * from a device — a stored row cannot be deleted through any UI, by design —
 * so the reset lives here, server-side, before any device evidence exists.
 *
 * Contract: sign in as each seeded adult through the same /api/auth/token the
 * flows use, read /api/account/language-preferences, PATCH { uiLocale: "en" }
 * when the stored (or, with no stored row, the effective) UI locale is
 * anything else, read back and VERIFY. A role whose credentials this run
 * holds must end verified-English or the step fails. A role without
 * credentials is reported and blocks only when REQUIRED_FIXTURES names its
 * email variable — the same scoping staging-fixture-health.mjs uses. Nothing
 * else on the account is touched: notificationLocale and
 * preferredContentLocale are never sent (scope isolation), and the patch
 * carries no `source`, so the server records it as an explicit self choice —
 * exactly what the Settings row writes.
 *
 * Output is role names and locale codes only — never an email, a password or
 * a token.
 */
import { fileURLToPath } from "node:url";

export const TARGET_LOCALE = "en";

export const ROLES = Object.freeze([
  { role: "parent", emailVar: "MAESTRO_PARENT_EMAIL", passwordVar: "MAESTRO_PARENT_PASSWORD" },
  { role: "caregiver", emailVar: "MAESTRO_CAREGIVER_EMAIL", passwordVar: "MAESTRO_CAREGIVER_PASSWORD" },
  { role: "teacher", emailVar: "MAESTRO_TEACHER_EMAIL", passwordVar: "MAESTRO_TEACHER_PASSWORD" },
  { role: "therapist", emailVar: "MAESTRO_THERAPIST_EMAIL", passwordVar: "MAESTRO_THERAPIST_PASSWORD" },
]);

const NATIVE = { "x-aivo-client": "native", accept: "application/json" };

/**
 * What the language-preferences payload says and whether it needs a reset.
 * Pure, so the node test lane pins every branch. An unreadable payload is a
 * reset (fail-closed): we would rather write English once too often than
 * trust a shape we cannot read.
 */
export function planReset(data) {
  const stored = data?.stored === true;
  const storedLocale = stored ? (data?.preferences?.uiLocale ?? null) : null;
  const effective = data?.effective?.uiLocale ?? null;
  if (typeof effective !== "string") {
    return { needsReset: true, stored, current: null, reason: "payload unreadable" };
  }
  const current = stored ? storedLocale : effective;
  if (stored && typeof storedLocale !== "string") {
    return { needsReset: true, stored, current: null, reason: "stored row without a uiLocale" };
  }
  return {
    needsReset: current !== TARGET_LOCALE,
    stored,
    current,
    reason: current === TARGET_LOCALE ? "already English" : `${stored ? "stored" : "effective"} uiLocale is ${current}`,
  };
}

/** After a write (or when nothing needed writing): is the account provably English? */
export function isVerifiedEnglish(data) {
  if (data?.effective?.uiLocale !== TARGET_LOCALE) return false;
  if (data?.stored === true && data?.preferences?.uiLocale !== TARGET_LOCALE) return false;
  return true;
}

function describe(plan) {
  return plan.current === null ? "unreadable" : `${plan.current}${plan.stored ? " (stored)" : " (effective)"}`;
}

/**
 * Run the reset for every role. Injectable fetch/env so the test lane drives
 * it without network. Returns { ok, rows }; `ok` is false on any BLOCKING
 * failure. Never throws on a network error — it records the row as failed.
 */
export async function run({ env = process.env, fetchImpl = globalThis.fetch, log = console.log } = {}) {
  const base = (env.EXPO_PUBLIC_API_URL || "https://staging.aivolearning.com").replace(/\/$/, "");
  const required = new Set((env.REQUIRED_FIXTURES || "").split(/\s+/).filter(Boolean));
  const isRequired = (fixture) => required.size === 0 || required.has(fixture);
  const rows = [];
  let ok = true;

  const json = async (res) => res.json().catch(() => null);
  const request = (path, init) =>
    fetchImpl(`${base}${path}`, init).then(
      (res) => res,
      () => null,
    );

  for (const { role, emailVar, passwordVar } of ROLES) {
    const email = env[emailVar];
    const password = env[passwordVar];
    const blocking = isRequired(emailVar);
    const finish = (state, detail) => {
      rows.push({ role, state, detail, blocking });
      const tag = state === "VERIFIED" ? "✓" : blocking ? "✗" : "·";
      log(`locale-reset: ${tag} ${role.padEnd(9)} ${state.padEnd(12)} ${detail}`);
      if (state !== "VERIFIED" && blocking) ok = false;
    };

    if (!email || !password) {
      finish("NO-CREDS", blocking ? "credentials not provided to this run" : "credentials not provided (not needed by this suite)");
      continue;
    }

    const signIn = await request("/api/auth/token", {
      method: "POST",
      headers: { "content-type": "application/json", ...NATIVE },
      body: JSON.stringify({ email, password }),
    });
    const signInBody = signIn ? await json(signIn) : null;
    const token = signIn?.ok && signInBody?.status === "success" ? signInBody?.data?.accessToken : null;
    if (!token) {
      finish("SIGN-IN-FAIL", signIn ? `HTTP ${signIn.status}${signInBody?.status ? ` (${signInBody.status})` : ""}` : "network error reaching staging");
      continue;
    }
    const auth = { ...NATIVE, authorization: `Bearer ${token}` };

    const before = await request("/api/account/language-preferences", { headers: auth });
    const beforeBody = before ? await json(before) : null;
    if (!before?.ok || beforeBody?.status !== "ok") {
      finish("READ-FAIL", before ? `GET language-preferences HTTP ${before.status}` : "network error reading language-preferences");
      continue;
    }
    const plan = planReset(beforeBody.data);
    if (!plan.needsReset) {
      finish("VERIFIED", `before=${describe(plan)} — ${plan.reason}, nothing written`);
      continue;
    }

    const patch = await request("/api/account/language-preferences", {
      method: "PATCH",
      headers: { "content-type": "application/json", ...auth },
      body: JSON.stringify({ uiLocale: TARGET_LOCALE }),
    });
    const patchBody = patch ? await json(patch) : null;
    if (!patch?.ok || patchBody?.status !== "ok") {
      finish("WRITE-FAIL", `before=${describe(plan)} — PATCH HTTP ${patch?.status ?? 0}${patchBody?.code ? ` ${patchBody.code}` : ""}`);
      continue;
    }

    const after = await request("/api/account/language-preferences", { headers: auth });
    const afterBody = after ? await json(after) : null;
    if (after?.ok && afterBody?.status === "ok" && isVerifiedEnglish(afterBody.data)) {
      finish("VERIFIED", `before=${describe(plan)} → PATCH uiLocale=${TARGET_LOCALE} → after=${afterBody.data.effective.uiLocale} (read back)`);
    } else {
      finish("VERIFY-FAIL", `before=${describe(plan)} — PATCH answered ok but the read-back is ${afterBody?.data?.effective?.uiLocale ?? "unreadable"}`);
    }
  }

  const blockingFailures = rows.filter((r) => r.state !== "VERIFIED" && r.blocking).length;
  log(
    blockingFailures === 0
      ? `locale-reset: every seeded adult this suite signs in with is verified ${TARGET_LOCALE}.`
      : `locale-reset: ${blockingFailures} blocking failure(s) — the device jobs would meet a shell in the wrong language, so this run stops here.`,
  );
  return { ok, rows };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { ok } = await run();
  process.exit(ok ? 0 : 1);
}
