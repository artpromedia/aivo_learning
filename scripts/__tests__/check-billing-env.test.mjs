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
import { mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  HOUSEHOLD_COUPON_PERCENTS,
  HOUSEHOLD_DISCOUNT_FLAG_ENV,
  RTDN_TOKEN_REQUIRED_SWITCH,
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

test("billing-svc reads a household coupon only behind the ladder flag (why a missing coupon is INFO while it is off)", () => {
  // The INFO rating above is only honest while NO billing-svc path can price a
  // non-zero household position with the ladder off. If any pin below fails,
  // a coupon can be read in the committed (dark) production state and the
  // preflight must rate a missing coupon P0 in production unconditionally.
  const svcRoot = path.join(ROOT, "services", "billing-svc", "src");
  const files = readdirSync(svcRoot, { recursive: true })
    .map(String)
    .filter((f) => f.endsWith(".ts"))
    .map((f) => ({ rel: f.split(path.sep).join("/"), text: readFileSync(path.join(svcRoot, f), "utf8") }));
  assert.ok(files.length > 20, "billing-svc sources were found");

  // 1. One reader of the coupon env, and a 0% position never reaches it.
  assert.deepEqual(
    files.filter((f) => /process\.env\[\s*`STRIPE_COUPON_HOUSEHOLD_/.test(f.text)).map((f) => f.rel),
    ["lib/stripe.ts"],
  );
  const stripe = files.find((f) => f.rel === "lib/stripe.ts").text;
  const reader = stripe.slice(stripe.indexOf("export function getHouseholdCouponIdForPercent"));
  assert.match(reader.slice(0, reader.indexOf("\n}\n")), /^\s*if \(percent === 0\) return "";\n\s*const v = process\.env\[/m);

  // 2. The graduated ladder is resolved in exactly one place, behind the flag;
  //    the two other policies billing-svc prices under are 0% at every position.
  const billing = files.find((f) => f.rel === "lib/household-billing.ts").text;
  assert.ok(
    billing.includes("return householdDiscountPolicyEnabled() ? getActiveHouseholdDiscountPolicy(now) : ZERO_DISCOUNT_POLICY;"),
    "resolveHouseholdPolicy gates the active ladder on the rollout flag",
  );
  const ladderCalls = files.flatMap((f) => [...f.text.matchAll(/getActiveHouseholdDiscountPolicy\(/g)].map(() => f.rel));
  assert.deepEqual(ladderCalls, ["lib/household-billing.ts"], "no other billing-svc path resolves the active ladder");
  for (const name of ["ZERO_DISCOUNT_POLICY", "VERIFICATION_HOLD_POLICY"]) {
    const decl = billing.slice(billing.indexOf(`const ${name}: HouseholdDiscountPolicyDefinition = {`));
    const pcts = [...decl.slice(0, decl.indexOf("\n};\n")).matchAll(/percentageOff:\s*(\d+)/g)].map((m) => Number(m[1]));
    assert.deepEqual(pcts, [0], `${name} prices every position at list`);
  }

  // 3. The @aivo/billing-entitlements helpers DEFAULT their policy argument to
  //    the active ladder, so every billing-svc call must pass one explicitly.
  const arity = { computeHouseholdAllocations: 2, computeHouseholdDiscount: 3, householdDiscountPercentForPosition: 2 };
  const pkg = source("packages", "billing-entitlements", "src", "household-discount.ts");
  let calls = 0;
  for (const [fn, expected] of Object.entries(arity)) {
    const decl = pkg.slice(pkg.indexOf(`export function ${fn}(`));
    assert.match(
      decl.slice(0, decl.indexOf("): ")),
      /policy: HouseholdDiscountPolicyDefinition = getActiveHouseholdDiscountPolicy\(\),\n$/,
      `${fn} takes the policy as its last, defaulted parameter`,
    );
    for (const f of files) {
      for (const m of f.text.matchAll(new RegExp(`\\b${fn}\\(`, "g"))) {
        // Top-level argument count of this call (balanced over (), [] and {}).
        let depth = 0;
        let args = 1;
        let end = -1;
        for (let i = m.index + m[0].length; i < f.text.length; i += 1) {
          const ch = f.text[i];
          if (ch === "(" || ch === "[" || ch === "{") depth += 1;
          else if (ch === ")" || ch === "]" || ch === "}") {
            if (depth === 0) {
              end = i;
              break;
            }
            depth -= 1;
          } else if (ch === "," && depth === 0 && f.text.slice(i + 1).trimStart()[0] !== ")") args += 1;
        }
        assert.notEqual(end, -1, `${f.rel}: unterminated ${fn}( call`);
        assert.equal(args, expected, `${f.rel}: ${fn}(…) must pass an explicit policy (the default is the active ladder)`);
        calls += 1;
      }
    }
  }
  assert.ok(calls >= 5, "the household pricing call sites were found");
});

test("STRIPE_WEBHOOK_SECRET missing in production is P0, because billing-svc refuses to boot without it (P13)", () => {
  const prod = without(completeProductionEnv(), "STRIPE_WEBHOOK_SECRET");
  assert.deepEqual(p0Names(prod), ["STRIPE_WEBHOOK_SECRET"]);
  assert.equal(p1Names(prod).includes("STRIPE_WEBHOOK_SECRET"), false);
  // Without the secret key as well: still P0 (the boot contract lists both).
  assert.deepEqual(
    p0Names(without(completeProductionEnv(), "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET")),
    ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
  );
  // Outside production the gap stays a P1 (unsigned events hit the sandbox seam).
  const dev = { ...prod, NODE_ENV: "development" };
  assert.equal(p0Names(dev).includes("STRIPE_WEBHOOK_SECRET"), false);
  assert.equal(p1Names(dev).includes("STRIPE_WEBHOOK_SECRET"), true);

  // The severity follows the service: the secret is a boot requirement.
  const boot = source("services", "billing-svc", "src", "boot-env.ts");
  assert.match(boot, /\{\s*name:\s*"STRIPE_WEBHOOK_SECRET",\s*kind:\s*"secret"\s*\}/, "boot-required");

  const run = cli([], prod);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stdout, /\[P0\] STRIPE_WEBHOOK_SECRET /);
});

test("the rollout checklist runs the preflight with the household discount flag loaded (P13)", () => {
  const runbook = source("docs", "deploy", "stripe-live-mode.md");
  assert.match(
    runbook,
    new RegExp(`${HOUSEHOLD_DISCOUNT_FLAG_ENV}=true node scripts/check-billing-env\\.mjs`),
    "the cutover checklist runs the preflight as the ladder rollout will configure it",
  );
});

// P13, RTDN half — a reviewed policy change (decision sheet P13, owner
// accepted the recommended default on 2026-11-15). This test used to pin the
// token as optional and "not a boot requirement". The accepted default makes
// it a production boot requirement only after the operator has set the token
// and the ?token= push URL, encoded as BILLING_RTDN_PUSH_TOKEN_REQUIRED:
// off (default) keeps the old behaviour and its P1, on makes it boot-required
// and P0. Both states are pinned to the billing-svc source.
test("RTDN_PUSH_TOKEN: P1 and not boot-required while the P13 switch is off (the default)", () => {
  const prod = without(completeProductionEnv(), "RTDN_PUSH_TOKEN");
  assert.deepEqual(p0Names(prod), []);
  assert.deepEqual(p1Names(prod), ["RTDN_PUSH_TOKEN"]);
  assert.deepEqual(p1Names({ ...completeProductionEnv(), RTDN_PUSH_TOKEN: "short" }), ["RTDN_PUSH_TOKEN"]);
  assert.deepEqual(p1Names({ ...prod, NODE_ENV: "development" }).includes("RTDN_PUSH_TOKEN"), false);
  assert.deepEqual(p0Names({ ...prod, [RTDN_TOKEN_REQUIRED_SWITCH]: "false" }), []);

  // The severity follows the service: an unset token accepts the push, and
  // the static boot contract (the one boot-contract-parity reads) does not
  // require the token.
  const route = source("services", "billing-svc", "src", "routes", "google-play.ts");
  const check = route.slice(route.indexOf("function rtdnPushTokenOk"));
  assert.match(check.slice(0, check.indexOf("\n}\n")), /if \(!expected\) return true;/, "an unset token accepts the push");
  const boot = source("services", "billing-svc", "src", "boot-env.ts");
  const staticContract = boot.slice(boot.indexOf("export const bootEnvContract"), boot.indexOf("\n};\n", boot.indexOf("export const bootEnvContract")));
  assert.doesNotMatch(staticContract, /"RTDN_PUSH_TOKEN"/, "not in the default boot contract");
});

test("RTDN_PUSH_TOKEN: P0 and boot-required in production once the P13 switch is on", () => {
  assert.equal(RTDN_TOKEN_REQUIRED_SWITCH, "BILLING_RTDN_PUSH_TOKEN_REQUIRED");
  const on = { ...completeProductionEnv(), [RTDN_TOKEN_REQUIRED_SWITCH]: "true" };
  assert.deepEqual(p0Names(on), []);
  assert.deepEqual(p0Names(without(on, "RTDN_PUSH_TOKEN")), ["RTDN_PUSH_TOKEN"]);
  assert.equal(p1Names(without(on, "RTDN_PUSH_TOKEN")).includes("RTDN_PUSH_TOKEN"), false);
  assert.deepEqual(p0Names({ ...on, RTDN_PUSH_TOKEN: "short" }), ["RTDN_PUSH_TOKEN"]);
  assert.deepEqual(p0Names({ ...without(on, "RTDN_PUSH_TOKEN"), [RTDN_TOKEN_REQUIRED_SWITCH]: "1" }), ["RTDN_PUSH_TOKEN"]);
  // Outside production the switch adds nothing (boot-env.ts only adds the
  // requirement under NODE_ENV=production).
  assert.deepEqual(p0Names({ ...without(on, "RTDN_PUSH_TOKEN"), NODE_ENV: "development" }), []);
  // A malformed switch fails the boot (kind "boolean"), so it is P0 too.
  assert.deepEqual(p0Names({ ...completeProductionEnv(), [RTDN_TOKEN_REQUIRED_SWITCH]: "yes" }), [RTDN_TOKEN_REQUIRED_SWITCH]);

  // Pinned to the service: the same switch name, the requirement only in
  // production with the switch on, a 16+ character secret.
  const boot = source("services", "billing-svc", "src", "boot-env.ts");
  assert.match(boot, /RTDN_TOKEN_REQUIRED_SWITCH = "BILLING_RTDN_PUSH_TOKEN_REQUIRED"/);
  assert.match(boot, /name: "RTDN_PUSH_TOKEN",\s*kind: "secret",\s*minLength: 16/);
  assert.match(boot, /env\.NODE_ENV !== "production" \|\| !rtdnPushTokenRequired\(env\)/);
  assert.match(source("services", "billing-svc", "src", "index.ts"), /assertBootEnv\(billingBootEnvContract\(process\.env\)\)/);

  const run = cli([], without(on, "RTDN_PUSH_TOKEN"));
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stdout, /\[P0\] RTDN_PUSH_TOKEN /);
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
