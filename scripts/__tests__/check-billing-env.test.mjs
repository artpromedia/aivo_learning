import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  HOUSEHOLD_COUPON_PERCENTS,
  PLAN_PRICE_ENVS,
  completeProductionEnv,
  evaluateBillingEnv,
  runSelftest,
} from "../check-billing-env.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const SCRIPT = path.join(ROOT, "scripts", "check-billing-env.mjs");

const p0Names = (env) =>
  [...new Set(evaluateBillingEnv(env).findings.filter((f) => f.severity === "P0").map((f) => f.name))].sort();

test("the built-in selftest passes", () => {
  assert.deepEqual(runSelftest(), []);
});

test("household coupon tiers match the canonical discount ladder", () => {
  const src = readFileSync(
    path.join(ROOT, "packages", "billing-entitlements", "src", "household-discount.ts"),
    "utf8",
  );
  const pcts = [...src.matchAll(/percentageOff:\s*(\d+)/g)].map((m) => Number(m[1])).filter((n) => n > 0);
  assert.deepEqual([...new Set(pcts)].sort((a, b) => a - b), HOUSEHOLD_COUPON_PERCENTS);
});

test("every per-plan monthly and annual price is required in production", () => {
  assert.deepEqual(
    PLAN_PRICE_ENVS.map((p) => p.name).sort(),
    ["STRIPE_PRICE_PREMIUM", "STRIPE_PRICE_PREMIUM_ANNUAL", "STRIPE_PRICE_PRO", "STRIPE_PRICE_PRO_ANNUAL"],
  );
  for (const { name } of PLAN_PRICE_ENVS) {
    const env = completeProductionEnv();
    delete env[name];
    assert.deepEqual(p0Names(env), [name]);
  }
});

test("the removed STRIPE_PRICE_FAMILY fallback no longer satisfies Pro or Premium", () => {
  const env = completeProductionEnv();
  delete env.STRIPE_PRICE_PRO;
  env.STRIPE_PRICE_FAMILY = "price_family_legacy";
  assert.deepEqual(p0Names(env), ["STRIPE_PRICE_PRO"]);
});

test("RTDN_PUSH_TOKEN and household coupons are required in production only", () => {
  const prod = completeProductionEnv();
  delete prod.RTDN_PUSH_TOKEN;
  delete prod.STRIPE_COUPON_HOUSEHOLD_40;
  assert.deepEqual(p0Names(prod), ["RTDN_PUSH_TOKEN", "STRIPE_COUPON_HOUSEHOLD_40"]);
  const dev = { ...prod, NODE_ENV: "development" };
  delete dev.STRIPE_SECRET_KEY;
  assert.deepEqual(p0Names(dev), []);
});

test("CLI: --selftest exits 0; a broken production env exits 1 without printing values", () => {
  const selftest = spawnSync(process.execPath, [SCRIPT, "--selftest"], { encoding: "utf8" });
  assert.equal(selftest.status, 0, selftest.stdout + selftest.stderr);
  assert.match(selftest.stdout, /selftest PASS/);

  const env = completeProductionEnv();
  delete env.RTDN_PUSH_TOKEN;
  const run = spawnSync(process.execPath, [SCRIPT, "--json"], {
    encoding: "utf8",
    env: { PATH: process.env.PATH, ...env },
  });
  assert.equal(run.status, 1, run.stderr);
  const json = JSON.parse(run.stdout);
  assert.equal(json.summary.p0, 1);
  for (const value of Object.values(env)) {
    if (value === "production") continue;
    assert.equal(run.stdout.includes(value), false, "a secret value was printed");
  }
});
