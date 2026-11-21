/**
 * Versioned contract fixtures for the consumer offers.
 *
 * `fixtures/offers/*.json` is what frontend and service authors build
 * against: the terms of each offer version, the diff between them, and the
 * entitlement a learner resolves to in each state a client must render
 * (`unavailable`, `limited`, `unlimited`; a reader that cannot resolve a plan
 * reports `unknown` itself). The files are GENERATED from the registry and
 * the resolvers, and this test fails when they drift, so a fixture can never
 * describe terms the code does not implement.
 *
 * Regenerate after an intended change:
 *   UPDATE_OFFER_FIXTURES=1 pnpm --filter @aivo/billing-entitlements test
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BASELINE_CONSUMER_OFFER_VERSION as BASE,
  CONSUMER_OFFERS,
  FAMILY_OFFER_2026_11_VERSION as NEW,
  diffConsumerOffers,
  displayPriceForOffer,
  resolveHomeworkHelperEntitlement,
  resolveLearnerCollaborationEntitlement,
  resolveOfferVersion,
  resolveParentIepReportEntitlement,
  subscriptionMonthWindow,
  parentIepReportPeriodContaining,
  type ConsumerPlanId,
} from "../src/index.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
// tests compile to dist-test/tests; the fixtures live beside src/.
const FIXTURE_DIR = path.resolve(HERE, "..", "..", "fixtures", "offers");
const UPDATE = process.env.UPDATE_OFFER_FIXTURES === "1";

function check(name: string, value: unknown) {
  const file = path.join(FIXTURE_DIR, name);
  const text = `${JSON.stringify(value, null, 2)}\n`;
  if (UPDATE) {
    mkdirSync(FIXTURE_DIR, { recursive: true });
    writeFileSync(file, text);
    return;
  }
  assert.ok(existsSync(file), `${name} is missing: run with UPDATE_OFFER_FIXTURES=1`);
  assert.equal(
    readFileSync(file, "utf8"),
    text,
    `${name} is stale: the code changed. Review the change, then regenerate with UPDATE_OFFER_FIXTURES=1`,
  );
}

const PLANS: ConsumerPlanId[] = ["free", "pro", "premium"];

test("offer terms fixtures match the registry", () => {
  for (const offer of CONSUMER_OFFERS) {
    check(`offer.${offer.version}.json`, {
      version: offer.version,
      label: offer.label,
      approvedAt: offer.approvedAt,
      plans: Object.fromEntries(
        PLANS.map((id) => [id, { ...offer.plans[id], priceLabel: displayPriceForOffer(id, offer.version) }]),
      ),
    });
  }
});

test("the contract diff fixture matches the registry", () => {
  check(`diff.${BASE}__${NEW}.json`, {
    from: BASE,
    to: NEW,
    changes: diffConsumerOffers(BASE, NEW),
  });
});

test("the learner entitlement fixtures match the resolvers", () => {
  // The subscription month and reporting periods the examples sit in.
  const anchor = new Date("2026-11-21T15:00:00.000Z");
  const at = new Date("2026-12-05T12:00:00.000Z");
  const window = subscriptionMonthWindow(anchor, at);

  interface Scenario {
    name: string;
    planId: ConsumerPlanId | "enterprise";
    storedVersion: string | null;
    acquisitionVersion: string;
    sponsorshipType: "free" | "consumer" | "enterprise";
    subscriptionActive?: boolean;
    homeworkUsedSeconds?: number;
  }
  const scenarios: Scenario[] = [
    { name: "free.family-offer", planId: "free", storedVersion: null, acquisitionVersion: NEW, sponsorshipType: "free" },
    { name: "free.before-activation", planId: "free", storedVersion: null, acquisitionVersion: BASE, sponsorshipType: "free" },
    { name: "pro.family-offer.fresh-month", planId: "pro", storedVersion: NEW, acquisitionVersion: NEW, sponsorshipType: "consumer", subscriptionActive: true, homeworkUsedSeconds: 0 },
    { name: "pro.family-offer.one-minute-left", planId: "pro", storedVersion: NEW, acquisitionVersion: NEW, sponsorshipType: "consumer", subscriptionActive: true, homeworkUsedSeconds: 7140 },
    { name: "pro.family-offer.exhausted", planId: "pro", storedVersion: NEW, acquisitionVersion: NEW, sponsorshipType: "consumer", subscriptionActive: true, homeworkUsedSeconds: 7200 },
    { name: "premium.family-offer", planId: "premium", storedVersion: NEW, acquisitionVersion: NEW, sponsorshipType: "consumer", subscriptionActive: true, homeworkUsedSeconds: 9000 },
    { name: "pro.grandfathered-baseline", planId: "pro", storedVersion: BASE, acquisitionVersion: NEW, sponsorshipType: "consumer", subscriptionActive: true, homeworkUsedSeconds: 9000 },
    { name: "premium.grandfathered-baseline", planId: "premium", storedVersion: BASE, acquisitionVersion: NEW, sponsorshipType: "consumer", subscriptionActive: true },
    { name: "pro.unregistered-stamp", planId: "pro", storedVersion: "2026-06-25.1", acquisitionVersion: NEW, sponsorshipType: "consumer", subscriptionActive: true },
    { name: "premium.family-offer.lapsed", planId: "premium", storedVersion: NEW, acquisitionVersion: NEW, sponsorshipType: "consumer", subscriptionActive: false },
    { name: "premium.family-offer.after-rollback", planId: "premium", storedVersion: NEW, acquisitionVersion: BASE, sponsorshipType: "consumer", subscriptionActive: true },
    { name: "school-sponsored", planId: "enterprise", storedVersion: null, acquisitionVersion: NEW, sponsorshipType: "enterprise" },
  ];

  const out = scenarios.map((s) => {
    const offer = resolveOfferVersion({
      planId: s.planId,
      storedVersion: s.storedVersion,
      acquisitionVersion: s.acquisitionVersion,
    });
    const homeworkHelper = resolveHomeworkHelperEntitlement({
      planId: s.planId,
      storedVersion: s.storedVersion,
      acquisitionVersion: s.acquisitionVersion,
      sponsorshipType: s.sponsorshipType,
      subscriptionActive: s.subscriptionActive,
      usedSeconds: s.homeworkUsedSeconds ?? 0,
      window,
    });
    const parentIepReport = resolveParentIepReportEntitlement({
      planId: s.planId,
      storedVersion: s.storedVersion,
      acquisitionVersion: s.acquisitionVersion,
      sponsorshipType: s.sponsorshipType,
      subscriptionActive: s.subscriptionActive,
    });
    const seats =
      s.planId === "enterprise"
        ? null
        : Object.fromEntries(
            (["parent", "caregiver", "therapist", "teacher"] as const).map((role) => {
              const r = resolveLearnerCollaborationEntitlement({
                learnerId: "learner-fixture",
                planId: s.planId,
                planVersion: s.storedVersion ?? undefined,
                acquisitionVersion: s.acquisitionVersion,
                sponsorshipType: s.sponsorshipType,
                role,
                source: "family_invitation",
                requestedAction: "invite",
                // The primary parent holds the first parent seat.
                activeCount: role === "parent" ? 1 : 0,
                pendingReservedCount: 0,
                suspendedCount: 0,
                subscriptionActive: s.subscriptionActive,
              });
              return [
                role,
                {
                  limit: r.limit,
                  availableCount: r.availableCount,
                  allowed: r.allowed,
                  denialReason: r.denialReason,
                  recommendedPlanId: r.recommendedPlanId,
                },
              ];
            }),
          );
    return {
      scenario: s.name,
      input: {
        planId: s.planId,
        storedPlanVersion: s.storedVersion,
        offerOnSale: s.acquisitionVersion,
        sponsorshipType: s.sponsorshipType,
        subscriptionActive: s.subscriptionActive ?? null,
        homeworkUsedSeconds: s.homeworkUsedSeconds ?? 0,
      },
      offer,
      homeworkHelper,
      parentIepReport,
      seats,
    };
  });
  check("learner-entitlements.json", {
    note:
      "Generated from the resolvers. `subscriptionMonth` is the Homework Helper period the limited examples sit in; " +
      "`reportingPeriods` shows the civil dates a client displays as written.",
    subscriptionMonth: {
      anchor: anchor.toISOString(),
      at: at.toISOString(),
      periodStart: window.periodStart.toISOString(),
      resetsAt: window.periodEnd.toISOString(),
    },
    reportingPeriods: {
      weeklyUtc: parentIepReportPeriodContaining("weekly", at, "UTC"),
      monthlyLosAngeles: parentIepReportPeriodContaining("monthly", at, "America/Los_Angeles"),
    },
    scenarios: out,
  });
});
