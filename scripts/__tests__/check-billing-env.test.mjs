// =============================================================================
// check-billing-env.test.mjs — the Stripe live-mode preflight must model the env
// billing ACTUALLY requires. Every severity below is pinned to the source that
// justifies it, so the preflight cannot drift from the services again (it used
// to model a removed STRIPE_PRICE_FAMILY fallback and reported green for an
// environment where checkout returned 503).
//
// Run: node --test scripts/__tests__/check-billing-env.test.mjs
// =============================================================================
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  HOUSEHOLD_COUPON_PERCENTS,
  HOUSEHOLD_DISCOUNT_FLAG_ENV,
  PLAN_PRICE_ENVS,
  completeProductionEnv,
  evaluateBillingEnv,
  householdDiscountPolicyEnabled,
  runSelftest,
} from "../check-billing-env.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const SCRIPT = path.join(ROOT, "scripts", "check-billing-env.mjs");
const source = (...rel) => readFileSync(path.join(ROOT, ...rel), "utf8");

const names = (env, severity) =>
  [...new Set(evaluateBillingEnv(env).findings.filter((f) => f.severity === severity).map((f) => f.name))].sort();
const p0Names = (env) => names(env, "P0");
const p1Names = (env) => names(env, "P1");
const coupons = HOUSEHOLD_COUPON_PERCENTS.map((pct) => `STRIPE_COUPON_HOUSEHOLD_${pct}`);
const without = (env, ...drop) => Object.fromEntries(Object.entries(env).filter(([k]) => !drop.includes(k)));
/** Run the CLI with EXACTLY this env (plus PATH) — never the caller's. */
const cli = (args, env = {}) =>
  spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env: { PATH: process.env.PATH, ...env } });

test("the built-in selftest passes", () => {
  assert.deepEqual(runSelftest(), []);
});

test("household coupon tiers match the canonical discount ladder", () => {
  const src = source("packages", "billing-entitlements", "src", "household-discount.ts");
  const pcts = [...src.matchAll(/percentageOff:\s*(\d+)/g)].map((m) => Number(m[1])).filter((n) => n > 0);
  assert.deepEqual([...new Set(pcts)].sort((a, b) => a - b), HOUSEHOLD_COUPON_PERCENTS);
});

test("every per-plan monthly and annual price is required in production, and is one billing-svc reads", () => {
  assert.deepEqual(
    PLAN_PRICE_ENVS.map((p) => p.name).sort(),
    ["STRIPE_PRICE_PREMIUM", "STRIPE_PRICE_PREMIUM_ANNUAL", "STRIPE_PRICE_PRO", "STRIPE_PRICE_PRO_ANNUAL"],
  );
  const stripe = source("services", "billing-svc", "src", "lib", "stripe.ts");
  for (const { name } of PLAN_PRICE_ENVS) {
    assert.ok(stripe.includes(`"${name}"`), `billing-svc lib/stripe.ts reads ${name}`);
    assert.deepEqual(p0Names(without(completeProductionEnv(), name)), [name]);
    // Outside production the same gap is informational, never a failure.
    assert.deepEqual(p0Names({ ...without(completeProductionEnv(), name), NODE_ENV: "development" }), []);
  }
});

test("the removed STRIPE_PRICE_FAMILY fallback no longer satisfies Pro or Premium", () => {
  const env = { ...without(completeProductionEnv(), "STRIPE_PRICE_PRO"), STRIPE_PRICE_FAMILY: "price_family_legacy" };
  assert.deepEqual(p0Names(env), ["STRIPE_PRICE_PRO"]);
  const family = evaluateBillingEnv(env).findings.filter((f) => f.name === "STRIPE_PRICE_FAMILY");
  assert.deepEqual(family.map((f) => f.severity), ["INFO"], "the legacy price is reported, never required");
  // The BFF resolver the preflight mirrors is per-plan only.
  const route = source("apps", "web", "src", "app", "api", "billing", "checkout", "session", "route.ts");
  const resolver = route.slice(route.indexOf("function priceIdForPlan"), route.indexOf("function appBaseUrl"));
  assert.match(resolver, /STRIPE_PRICE_PRO/);
  assert.doesNotMatch(resolver, /STRIPE_PRICE_FAMILY/);
});

test("the household-ladder switch mirrors billing-svc householdDiscountPolicyEnabled", () => {
  const svc = source("services", "billing-svc", "src", "lib", "household-billing.ts");
  assert.ok(
    svc.includes(`HOUSEHOLD_DISCOUNT_FLAG_ENV = "${HOUSEHOLD_DISCOUNT_FLAG_ENV}"`),
    "the preflight reads the same rollout flag billing-svc reads",
  );
  const fn = svc.slice(svc.indexOf("export function householdDiscountPolicyEnabled"));
  assert.match(fn.slice(0, fn.indexOf("\n}\n")), /return env\.NODE_ENV !== "production";/, "absent flag: ON outside production, OFF in production");

  const on = (flag, nodeEnv) => householdDiscountPolicyEnabled({ NODE_ENV: nodeEnv, ...(flag === undefined ? {} : { [HOUSEHOLD_DISCOUNT_FLAG_ENV]: flag }) });
  for (const v of ["1", "true", "TRUE", " on ", "yes"]) assert.equal(on(v, "production"), true, `"${v}" is ON`);
  for (const v of ["0", "false", "Off", "no"]) assert.equal(on(v, "development"), false, `"${v}" is OFF`);
  assert.equal(on(undefined, "production"), false, "absent in production is OFF (dark launch)");
  assert.equal(on(undefined, "staging"), true, "absent outside production is ON");
  assert.equal(on("maybe", "production"), false, "an unrecognized value falls back to the NODE_ENV default");
});

test("household coupons are P0 only in production with the ladder ON", () => {
  const prod = without(completeProductionEnv(), "STRIPE_COUPON_HOUSEHOLD_40");
  assert.equal(prod[HOUSEHOLD_DISCOUNT_FLAG_ENV], "true");
  assert.deepEqual(p0Names(prod), ["STRIPE_COUPON_HOUSEHOLD_40"]);

  // Dark launch (the committed production state): no coupon is read, so a
  // missing coupon must not fail the preflight — it stays visible as INFO.
  for (const dark of [
    without(completeProductionEnv(), HOUSEHOLD_DISCOUNT_FLAG_ENV, ...coupons),
    { ...without(completeProductionEnv(), ...coupons), [HOUSEHOLD_DISCOUNT_FLAG_ENV]: "false" },
  ]) {
    const result = evaluateBillingEnv(dark);
    assert.equal(result.householdDiscountPolicy, "off");
    assert.deepEqual(p0Names(dark), []);
    assert.deepEqual(p1Names(dark), []);
    assert.deepEqual(
      result.findings.filter((f) => f.severity === "INFO" && coupons.includes(f.name)).map((f) => f.name).sort(),
      [...coupons].sort(),
    );
  }

  // Outside production the ladder is ON by default but nothing is P0.
  assert.deepEqual(p0Names({ ...without(completeProductionEnv(), HOUSEHOLD_DISCOUNT_FLAG_ENV, ...coupons), NODE_ENV: "staging" }), []);
});

test("RTDN_PUSH_TOKEN is optional: missing in production is P1, never P0", () => {
  const prod = without(completeProductionEnv(), "RTDN_PUSH_TOKEN");
  assert.deepEqual(p0Names(prod), []);
  assert.deepEqual(p1Names(prod), ["RTDN_PUSH_TOKEN"]);
  assert.deepEqual(p1Names({ ...completeProductionEnv(), RTDN_PUSH_TOKEN: "short" }), ["RTDN_PUSH_TOKEN"]);
  assert.deepEqual(p1Names({ ...prod, NODE_ENV: "development" }).includes("RTDN_PUSH_TOKEN"), false);

  // The severity follows the service. If billing-svc ever makes the token a
  // boot requirement (or stops accepting pushes while it is unset), these
  // pins fail and the preflight must be raised to P0 in the same change.
  const route = source("services", "billing-svc", "src", "routes", "google-play.ts");
  const check = route.slice(route.indexOf("function rtdnPushTokenOk"));
  assert.match(check.slice(0, check.indexOf("\n}\n")), /if \(!expected\) return true;/, "an unset token accepts the push");
  assert.doesNotMatch(source("services", "billing-svc", "src", "boot-env.ts"), /RTDN_PUSH_TOKEN/, "not a boot requirement");
});

test("the Focus add-on price stays a production P1 (the rail fails closed, plans still sell)", () => {
  const prod = without(completeProductionEnv(), "STRIPE_PRICE_FOCUS");
  assert.deepEqual(p0Names(prod), []);
  assert.deepEqual(p1Names(prod), ["STRIPE_PRICE_FOCUS"]);
});

test("CLI: --selftest exits 0 and an empty environment is an informational pass", () => {
  const selftest = cli(["--selftest"]);
  assert.equal(selftest.status, 0, selftest.stdout + selftest.stderr);
  assert.match(selftest.stdout, /selftest PASS/);

  const empty = cli(["--json"]);
  assert.equal(empty.status, 0, empty.stderr);
  const json = JSON.parse(empty.stdout);
  assert.equal(json.script, "check-billing-env");
  assert.equal(json.production, false);
  assert.equal(json.summary.p0, 0);
});

test("CLI: --self-test (the repo's usual spelling) runs the fixtures, and an unrecognized argument is refused, never ignored", () => {
  // 30+ gates in scripts/ spell the flag `--self-test`. Ignoring it would
  // evaluate the caller's env instead and print PASS in a clean shell — a
  // self-test request that never ran a fixture, reading as a pass.
  const alias = cli(["--self-test"]);
  assert.equal(alias.status, 0, alias.stdout + alias.stderr);
  assert.match(alias.stdout, /selftest PASS/);

  for (const bad of [["--selftests"], ["--json", "--prod"], ["--selftest", "extra"]]) {
    const run = cli(bad);
    assert.equal(run.status, 2, `${bad.join(" ")} must be a usage error, got ${run.status}: ${run.stdout}`);
    assert.equal(run.stdout, "", "a usage error prints no verdict");
    assert.match(run.stderr, /unrecognized argument/);
    assert.match(run.stderr, /--selftest/, "the usage line names the accepted flags");
  }

  // The refusal never echoes the argument: it could be a pasted credential.
  const pasted = ["sk", "live", "pastedBYmistake0001"].join("_");
  const run = cli([pasted]);
  assert.equal(run.status, 2);
  assert.equal((run.stdout + run.stderr).includes(pasted), false, "the unrecognized argument was printed");
});

test("CLI: production with only the legacy family price exits 1 naming the per-plan prices", () => {
  const env = { ...without(completeProductionEnv(), ...PLAN_PRICE_ENVS.map((p) => p.name)), STRIPE_PRICE_FAMILY: "price_family_legacy" };
  const run = cli([], env);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  for (const { name } of PLAN_PRICE_ENVS) assert.match(run.stdout, new RegExp(`\\[P0\\] ${name} `));
  assert.match(run.stdout, /^FAIL — /m);
});

test("CLI: a broken production env exits 1 without printing any value", () => {
  const env = without(completeProductionEnv(), "STRIPE_PRICE_PREMIUM_ANNUAL");
  for (const args of [["--json"], []]) {
    const run = cli(args, env);
    assert.equal(run.status, 1, run.stderr);
    if (args.includes("--json")) assert.equal(JSON.parse(run.stdout).summary.p0, 1);
    for (const [key, value] of Object.entries(env)) {
      if (key === "NODE_ENV" || value.length < 6) continue;
      assert.equal((run.stdout + run.stderr).includes(value), false, `the value of ${key} was printed`);
    }
  }
});

test("CLI: a misplaced or malformed value is described by kind and length-class, never printed", () => {
  // The realistic leak is a credential pasted into the wrong slot: those are
  // the branches whose findings describe a BAD value ("set but not …",
  // "shorter than …"). The well-formed fixtures above never reach them.
  const part = (...parts) => parts.join("_");
  const misplaced = {
    ...completeProductionEnv(),
    STRIPE_SECRET_KEY: "not-a-stripe-key-misplaced0001",
    STRIPE_WEBHOOK_SECRET: part("sk", "live", "misplacedMISPLACEDmisplaced0002"),
    STRIPE_PUBLISHABLE_KEY: part("whsec", "misplacedMISPLACEDmisplaced0003"),
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: part("sk", "test", "misplacedMISPLACEDmisplaced0004"),
    STRIPE_PRICE_PRO: part("rk", "live", "misplacedMISPLACEDmisplaced0005"),
    STRIPE_PRICE_PREMIUM: "prod_misplaced0006",
    STRIPE_PRICE_PRO_ANNUAL: "plan-misplaced0007",
    STRIPE_PRICE_FAMILY: "family-misplaced0008",
    STRIPE_PRICE_FOCUS: "focus-misplaced0009",
    RTDN_PUSH_TOKEN: "weak-rtdn-0010",
    STRIPE_COUPON_HOUSEHOLD_15: "coupon-misplaced0011",
    APP_URL: "https://misplaced-0012.example.test",
    [HOUSEHOLD_DISCOUNT_FLAG_ENV]: "maybe-0013",
  };
  // Every bad-value branch really fired for this env.
  const flagged = p1Names(misplaced);
  for (const name of [
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
    "STRIPE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY",
    "STRIPE_PRICE_PRO",
    "STRIPE_PRICE_PREMIUM",
    "STRIPE_PRICE_PRO_ANNUAL",
    "STRIPE_PRICE_FAMILY",
    "STRIPE_PRICE_FOCUS",
    "RTDN_PUSH_TOKEN",
  ]) {
    assert.ok(flagged.includes(name), `${name} is reported as a malformed value`);
  }

  for (const nodeEnv of ["production", "development"]) {
    const env = { ...misplaced, NODE_ENV: nodeEnv };
    for (const args of [["--json"], [], ["--quiet"]]) {
      const run = cli(args, env);
      assert.notEqual(run.stdout, "", "the preflight produced a report");
      for (const [key, value] of Object.entries(env)) {
        if (key === "NODE_ENV") continue;
        assert.equal(
          (run.stdout + run.stderr).includes(value),
          false,
          `the value of ${key} was printed (NODE_ENV=${nodeEnv}, ${args.join(" ") || "human format"})`,
        );
      }
    }
  }
});

test("CLI: runs when invoked through a symlinked path (a silent no-op would read as a pass)", { skip: process.platform === "win32" }, () => {
  const dir = mkdtempSync(path.join(tmpdir(), "billing-env-link-"));
  try {
    const link = path.join(dir, "scripts-link");
    symlinkSync(path.join(ROOT, "scripts"), link, "dir");
    const run = spawnSync(process.execPath, [path.join(link, "check-billing-env.mjs")], {
      encoding: "utf8",
      env: { PATH: process.env.PATH, ...without(completeProductionEnv(), "STRIPE_PRICE_PRO") },
    });
    assert.equal(run.status, 1, run.stdout + run.stderr);
    assert.match(run.stdout, /\[P0\] STRIPE_PRICE_PRO /);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
