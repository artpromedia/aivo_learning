/**
 * Versioned fixtures of the public catalog (`GET /api/billing/plans` →
 * `plans`), one per consumer offer version.
 *
 * Frontend work builds against these files. They are GENERATED from
 * `servedPlanCatalog`, and this test fails when they drift, so a fixture can
 * never show a price or a term the service does not serve. The per-request
 * fields (`annualCheckoutAvailable`, `checkoutAvailable`) depend on which
 * Stripe Prices a deployment has configured and are not part of the fixture.
 *
 * Regenerate after an intended change:
 *   UPDATE_OFFER_FIXTURES=1 node --test --import tsx tests/offer-catalog-fixtures.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONSUMER_OFFER_VERSIONS } from "@aivo/billing-entitlements";
import { servedPlanCatalog } from "../src/lib/offer-catalog.js";

const FIXTURE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "offers");
const UPDATE = process.env.UPDATE_OFFER_FIXTURES === "1";

for (const version of CONSUMER_OFFER_VERSIONS) {
  test(`the served catalog fixture for offer ${version} matches the service`, () => {
    const file = path.join(FIXTURE_DIR, `plans.${version}.json`);
    const text = `${JSON.stringify({ offerVersion: version, plans: servedPlanCatalog(version) }, null, 2)}\n`;
    if (UPDATE) {
      mkdirSync(FIXTURE_DIR, { recursive: true });
      writeFileSync(file, text);
      return;
    }
    assert.ok(existsSync(file), `${file} is missing: run with UPDATE_OFFER_FIXTURES=1`);
    assert.equal(
      readFileSync(file, "utf8"),
      text,
      `plans.${version}.json is stale: review the change, then regenerate with UPDATE_OFFER_FIXTURES=1`,
    );
  });
}
