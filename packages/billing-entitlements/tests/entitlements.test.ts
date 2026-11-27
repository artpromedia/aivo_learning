import { test } from "node:test";
import assert from "node:assert/strict";
import {
  // catalog
  ALL_TUTOR_KEYS,
  ALL_TUTOR_SKUS,
  ALL_PLAN_IDS,
  ALL_SUBJECT_IDS,
  getTutorSkuForTutorKey,
  getTutorKeyForTutorSku,
  getSubjectsForTutor,
  tutorBacksSubject,
  isPlanId,
  isStoredPlanId,
  PLAN_CATALOG,
  getDisplayPrice,
  normalizeStoredPlan,
  // legacy
  evaluateTutorEntitlement,
  computeEffectiveTutorSkus,
  // resolver
  resolveLearnerTutorAccess,
  // recommend
  recommendUpgrade,
  denialToUpgradeReason,
  // usage
  FREE_WEEKLY_SECONDS,
  usageWeekKey,
  usageWeekResetsAt,
  remainingSeconds,
  reservableSeconds,
  quotaWarningLevel,
  weeklyAllowanceSeconds,
  // selection
  validateProSubjectSelections,
} from "../src/index.js";

const NOW = new Date("2026-06-25T12:00:00.000Z");

function freeCall(subjectId: any, usage?: { committedSeconds: number; reservedSeconds: number }) {
  return resolveLearnerTutorAccess({
    tutorKey: tutorKeyForSubject(subjectId),
    subjectId,
    requestedAt: NOW,
    storedPlan: null,
    subscriptionStatus: "missing",
    selectedSubjects: [],
    usage,
  });
}

function tutorKeyForSubject(subjectId: any): any {
  // small local lookup mirroring the catalog for test ergonomics
  const map: Record<string, string> = {
    reading: "sage",
    writing: "sage",
    math: "nova",
    science: "spark",
    social: "harmony",
    speech: "echo",
    "executive-function": "compass",
    life: "compass",
    art: "muse",
    "social-studies": "chrono",
    "world-languages": "lingua",
    coding: "pixel",
    geography: "atlas",
    music: "cadence",
    "physical-education": "vigor",
    engineering: "forge",
  };
  return map[subjectId];
}

// ── canonical catalog ───────────────────────────────────────────────────────

test("there are exactly 14 tutors with round-tripping SKUs", () => {
  assert.equal(ALL_TUTOR_KEYS.length, 14);
  assert.equal(ALL_TUTOR_SKUS.length, 14);
  for (const key of ALL_TUTOR_KEYS) {
    assert.equal(getTutorKeyForTutorSku(getTutorSkuForTutorKey(key)), key);
  }
});

test("there are exactly four plans: free, pro, premium, enterprise", () => {
  assert.deepEqual([...ALL_PLAN_IDS].sort(), ["enterprise", "free", "premium", "pro"]);
  for (const p of ["free", "pro", "premium", "enterprise"]) assert.ok(isPlanId(p));
  assert.ok(!isPlanId("family"));
  assert.ok(isStoredPlanId("family"));
});

test("prices come from the catalog, never hardcoded strings", () => {
  assert.equal(PLAN_CATALOG.pro.amountCents, 11900);
  assert.equal(PLAN_CATALOG.premium.amountCents, 14999);
  assert.equal(PLAN_CATALOG.free.amountCents, 0);
  assert.equal(PLAN_CATALOG.enterprise.amountCents, null);
  assert.equal(getDisplayPrice("pro"), "$119/learner/month");
  assert.equal(getDisplayPrice("premium"), "$149.99/learner/month");
  assert.equal(getDisplayPrice("enterprise"), "Contact sales");
});

test("subject↔tutor matrix is multi-domain aware", () => {
  assert.equal(ALL_SUBJECT_IDS.length, 16);
  assert.deepEqual(getSubjectsForTutor("sage").sort(), ["reading", "writing"]);
  assert.deepEqual(getSubjectsForTutor("compass").sort(), ["executive-function", "life"]);
  assert.ok(tutorBacksSubject("sage", "reading"));
  assert.ok(!tutorBacksSubject("nova", "reading"));
});

// ── existing-customer grandfathering ────────────────────────────────────────

test("legacy family normalizes to grandfathered premium (no silent downgrade)", () => {
  const n = normalizeStoredPlan("family");
  assert.equal(n.planId, "premium");
  assert.equal(n.grandfathered, true);
  assert.equal(n.sponsorshipType, "consumer");
});

test("legacy district normalizes to enterprise", () => {
  assert.equal(normalizeStoredPlan("district").planId, "enterprise");
});

test("an active grandfathered family subscriber keeps every tutor", () => {
  for (const subjectId of ALL_SUBJECT_IDS) {
    const r = resolveLearnerTutorAccess({
      tutorKey: tutorKeyForSubject(subjectId),
      subjectId,
      requestedAt: NOW,
      storedPlan: "family",
      subscriptionStatus: "active",
      selectedSubjects: [],
    });
    assert.equal(r.allowed, true, `family should grant ${subjectId}`);
  }
});

// ── Free plan ───────────────────────────────────────────────────────────────

test("Free can access Nova for Mathematics", () => {
  const r = freeCall("math");
  assert.equal(r.allowed, true);
  assert.equal(r.entitlementSource, "free_core");
  assert.equal(r.usageLimited, true);
  assert.equal(r.weeklyLimitSeconds, FREE_WEEKLY_SECONDS);
});

test("Free can access Sage for ELA (reading and writing)", () => {
  assert.equal(freeCall("reading").allowed, true);
  assert.equal(freeCall("writing").allowed, true);
});

test("Free cannot access an additional subject (Science) → recommend Pro", () => {
  const r = freeCall("science");
  assert.equal(r.allowed, false);
  assert.equal(r.denialReason, "subject_not_selected");
  assert.equal(r.recommendedPlanId, "pro");
  assert.equal(r.upgradeAction, "request_parent_upgrade");
});

test("Free cannot access Speech or SEL → recommend Premium", () => {
  for (const subjectId of ["speech", "social"]) {
    const r = freeCall(subjectId);
    assert.equal(r.allowed, false);
    assert.equal(r.denialReason, "premium_only");
    assert.equal(r.recommendedPlanId, "premium");
  }
});

test("Free learner can spend the first second of the allowance", () => {
  const r = freeCall("math", { committedSeconds: 0, reservedSeconds: 0 });
  assert.equal(r.allowed, true);
  assert.equal(r.remainingSeconds, FREE_WEEKLY_SECONDS);
});

test("Free ELA + Math usage is pooled into one allowance", () => {
  // 3000s already spent on math; reading sees the same depleted pool.
  const r = freeCall("reading", { committedSeconds: 3000, reservedSeconds: 0 });
  assert.equal(r.allowed, true);
  assert.equal(r.remainingSeconds, 600);
});

test("Free quota exhaustion denies new sessions and recommends Pro, offering Premium", () => {
  const r = freeCall("math", { committedSeconds: FREE_WEEKLY_SECONDS, reservedSeconds: 0 });
  assert.equal(r.allowed, false);
  assert.equal(r.denialReason, "quota_exhausted");
  assert.equal(r.recommendedPlanId, "pro");
  assert.equal(r.alsoOfferPlanId, "premium");
  assert.equal(r.resetsAt !== null, true);
});

test("a reservation on another device counts against the pool (no concurrent overspend)", () => {
  const r = freeCall("math", { committedSeconds: 3500, reservedSeconds: 100 });
  assert.equal(r.allowed, false); // 3500 + 100 reserved = 3600, nothing left
  assert.equal(r.denialReason, "quota_exhausted");
});

// ── Pro plan ────────────────────────────────────────────────────────────────

function proCall(subjectId: any, selected: any[] = []) {
  return resolveLearnerTutorAccess({
    tutorKey: tutorKeyForSubject(subjectId),
    subjectId,
    requestedAt: NOW,
    storedPlan: "pro",
    subscriptionStatus: "active",
    selectedSubjects: selected,
  });
}

test("Pro has unlimited ELA and Mathematics", () => {
  for (const subjectId of ["reading", "writing", "math"]) {
    const r = proCall(subjectId);
    assert.equal(r.allowed, true, subjectId);
    assert.equal(r.entitlementSource, "pro_core");
    assert.equal(r.usageLimited, false);
    assert.equal(r.remainingSeconds, null);
  }
});

test("Pro can access exactly the two selected additional subjects", () => {
  const selected = ["science", "coding"];
  assert.equal(proCall("science", selected).allowed, true);
  assert.equal(proCall("coding", selected).allowed, true);
  assert.equal(proCall("science", selected).entitlementSource, "pro_selected_subject");
});

test("Pro cannot access a third, unselected subject → replace or Premium", () => {
  const selected = ["science", "coding"];
  const r = proCall("music", selected);
  assert.equal(r.allowed, false);
  assert.equal(r.denialReason, "subject_not_selected");
  assert.equal(r.upgradeAction, "replace_pro_subject");
});

test("Pro with a free slot just needs a selection (no upgrade)", () => {
  const r = proCall("music", ["science"]); // 1 of 2 used
  assert.equal(r.allowed, false);
  assert.equal(r.upgradeAction, "select_pro_subject");
  assert.equal(r.recommendedPlanId, null);
});

test("Pro cannot access Speech or SEL by default → Premium", () => {
  for (const subjectId of ["speech", "social"]) {
    const r = proCall(subjectId, ["science", "coding"]);
    assert.equal(r.allowed, false);
    assert.equal(r.denialReason, "premium_only");
    assert.equal(r.recommendedPlanId, "premium");
    assert.equal(r.upgradeAction, "upgrade_to_premium");
  }
});

test("selecting one subject of a multi-domain tutor does not unlock the other", () => {
  // Compass backs both executive-function and life; select only EF.
  assert.equal(proCall("executive-function", ["executive-function"]).allowed, true);
  assert.equal(proCall("life", ["executive-function"]).allowed, false);
});

test("two siblings resolve independently from their own selections", () => {
  const a = proCall("science", ["science", "coding"]);
  const b = proCall("science", ["music", "art"]);
  assert.equal(a.allowed, true);
  assert.equal(b.allowed, false); // sibling B did not select science
});

// ── Premium plan ────────────────────────────────────────────────────────────

test("Premium can access all 14 tutors / every subject including Speech and SEL", () => {
  for (const subjectId of ALL_SUBJECT_IDS) {
    const r = resolveLearnerTutorAccess({
      tutorKey: tutorKeyForSubject(subjectId),
      subjectId,
      requestedAt: NOW,
      storedPlan: "premium",
      subscriptionStatus: "active",
      selectedSubjects: [],
    });
    assert.equal(r.allowed, true, subjectId);
    assert.equal(r.entitlementSource, "premium_all_access");
  }
  const premiumTutors = new Set(ALL_SUBJECT_IDS.map((s) => tutorKeyForSubject(s)));
  assert.equal(premiumTutors.size, 14);
});

// ── Enterprise ──────────────────────────────────────────────────────────────

test("Enterprise default contract is all-access", () => {
  const r = resolveLearnerTutorAccess({
    tutorKey: "echo",
    subjectId: "speech",
    requestedAt: NOW,
    storedPlan: "enterprise",
    subscriptionStatus: "active",
    selectedSubjects: [],
    enterpriseContract: {
      contractId: "c1",
      status: "active",
      allowedSubjects: null,
      allowedTutors: null,
    },
  });
  assert.equal(r.allowed, true);
  assert.equal(r.entitlementSource, "enterprise_contract");
});

test("Enterprise contract restriction denies out-of-package tutors and routes to admin", () => {
  const r = resolveLearnerTutorAccess({
    tutorKey: "echo",
    subjectId: "speech",
    requestedAt: NOW,
    storedPlan: "enterprise",
    subscriptionStatus: "active",
    selectedSubjects: [],
    enterpriseContract: {
      contractId: "c1",
      status: "active",
      allowedSubjects: ["math", "reading"],
      allowedTutors: null,
    },
  });
  assert.equal(r.allowed, false);
  assert.equal(r.denialReason, "enterprise_contract_restriction");
  assert.equal(r.upgradeAction, "contact_organization_admin");
  assert.equal(r.recommendedPlanId, null); // never consumer checkout
});

test("expired enterprise contract floors to Free on core subjects while suspended contracts deny (J1.5)", () => {
  const expiredCore = resolveLearnerTutorAccess({
    tutorKey: "nova",
    subjectId: "math",
    requestedAt: NOW,
    storedPlan: "enterprise",
    subscriptionStatus: "active",
    selectedSubjects: [],
    enterpriseContract: {
      contractId: "c1",
      status: "expired",
      allowedSubjects: null,
      allowedTutors: null,
    },
  });
  assert.equal(expiredCore.allowed, true);
  assert.equal(expiredCore.planId, "free");
  assert.equal(expiredCore.sponsorshipType, "free");
  assert.equal(expiredCore.downgradedFromPlanId, "enterprise");
  assert.equal(expiredCore.usageLimited, true);

  const suspended = resolveLearnerTutorAccess({
    tutorKey: "nova",
    subjectId: "math",
    requestedAt: NOW,
    storedPlan: "enterprise",
    subscriptionStatus: "active",
    selectedSubjects: [],
    enterpriseContract: {
      contractId: "c1",
      status: "suspended",
      allowedSubjects: null,
      allowedTutors: null,
    },
  });
  assert.equal(suspended.allowed, false);
  assert.equal(suspended.denialReason, "enterprise_contract_restriction");
});

// ── inactive subscription ───────────────────────────────────────────────────

test("a lapsed paid subscription downgrades to the Free floor on core subjects", () => {
  const r = resolveLearnerTutorAccess({
    tutorKey: "nova",
    subjectId: "math",
    requestedAt: NOW,
    storedPlan: "pro",
    subscriptionStatus: "canceled",
    selectedSubjects: [],
  });
  // downgraded_to_free: core tutor stays reachable, weekly-metered.
  assert.equal(r.allowed, true);
  assert.equal(r.planId, "free");
  assert.equal(r.downgradedFromPlanId, "pro");
  assert.equal(r.entitlementSource, "free_core");
  assert.equal(r.usageLimited, true);
  assert.equal(r.weeklyLimitSeconds, 3600);
});

test("a lapsed paid subscription loses non-core subjects (Free floor, not Pro)", () => {
  const r = resolveLearnerTutorAccess({
    tutorKey: "spark",
    subjectId: "science",
    requestedAt: NOW,
    storedPlan: "pro",
    subscriptionStatus: "canceled",
    selectedSubjects: ["science"],
  });
  assert.equal(r.allowed, false);
  assert.equal(r.planId, "free");
  assert.equal(r.downgradedFromPlanId, "pro");
  assert.equal(r.denialReason, "subject_not_selected");
});

test("a lapsed subscription exhausts the Free weekly quota like any Free learner", () => {
  const r = resolveLearnerTutorAccess({
    tutorKey: "nova",
    subjectId: "math",
    requestedAt: NOW,
    storedPlan: "premium",
    subscriptionStatus: "canceled",
    selectedSubjects: [],
    usage: { committedSeconds: 3600, reservedSeconds: 0 },
  });
  assert.equal(r.allowed, false);
  assert.equal(r.denialReason, "quota_exhausted");
  assert.equal(r.downgradedFromPlanId, "premium");
});

test("past_due keeps access under the default allow policy", () => {
  const r = resolveLearnerTutorAccess({
    tutorKey: "nova",
    subjectId: "math",
    requestedAt: NOW,
    storedPlan: "premium",
    subscriptionStatus: "past_due",
    selectedSubjects: [],
  });
  assert.equal(r.allowed, true);
});

// ── Pro selection validation ────────────────────────────────────────────────

test("Pro selection validator accepts two eligible subjects", () => {
  assert.equal(validateProSubjectSelections(["science", "coding"]).valid, true);
});

test("Pro selection validator rejects a third selection", () => {
  const v = validateProSubjectSelections(["science", "coding", "music"]);
  assert.equal(v.valid, false);
  assert.equal(v.error, "too_many");
});

test("Pro selection validator excludes Speech and SEL from the pool", () => {
  assert.equal(validateProSubjectSelections(["speech"]).valid, false);
  assert.equal(validateProSubjectSelections(["social"]).valid, false);
  assert.equal(validateProSubjectSelections(["math"]).valid, false); // core not selectable
});

test("Pro selection validator rejects duplicates", () => {
  assert.equal(validateProSubjectSelections(["science", "science"]).error, "duplicate");
});

// ── recommendation engine (§8) ──────────────────────────────────────────────

test("recommendation never over-recommends Premium when Pro satisfies", () => {
  assert.equal(
    recommendUpgrade({ planId: "free", sponsorshipType: "free", denialReason: "subject_not_selected", selectedCount: 0 }).recommendedPlanId,
    "pro",
  );
});

test("premium learner needs no consumer upgrade", () => {
  const r = recommendUpgrade({ planId: "premium", sponsorshipType: "consumer", denialReason: "none", selectedCount: 0 });
  assert.equal(r.recommendedPlanId, null);
  assert.equal(r.upgradeAction, "none");
});

test("enterprise always routes to the org admin, never consumer checkout", () => {
  const r = recommendUpgrade({ planId: "enterprise", sponsorshipType: "enterprise", denialReason: "premium_only", selectedCount: 0 });
  assert.equal(r.recommendedPlanId, null);
  assert.equal(r.upgradeAction, "contact_organization_admin");
});

test("denial → upgrade-request reason mapping", () => {
  assert.equal(denialToUpgradeReason("quota_exhausted", "free", false), "weekly_minutes_exhausted");
  assert.equal(denialToUpgradeReason("premium_only", "pro", true), "premium_specialist_requested");
  assert.equal(denialToUpgradeReason("subject_not_selected", "free", false), "subject_locked");
  assert.equal(denialToUpgradeReason("subject_not_selected", "pro", true), "pro_subject_limit_reached");
  assert.equal(denialToUpgradeReason("subscription_inactive", "pro", false), "subscription_inactive");
});

// ── usage math ──────────────────────────────────────────────────────────────

test("weekly allowance: free is limited, paid plans are unlimited", () => {
  assert.equal(weeklyAllowanceSeconds("free"), FREE_WEEKLY_SECONDS);
  assert.equal(weeklyAllowanceSeconds("pro"), null);
  assert.equal(weeklyAllowanceSeconds("premium"), null);
});

test("remaining/reservable seconds clamp and account for reservations", () => {
  assert.equal(remainingSeconds(3600, { committedSeconds: 3000, reservedSeconds: 200 }), 400);
  assert.equal(remainingSeconds(null, { committedSeconds: 9999, reservedSeconds: 0 }), null);
  assert.equal(reservableSeconds(3600, { committedSeconds: 3500, reservedSeconds: 0 }, 600), 100);
});

test("quota warning thresholds", () => {
  assert.equal(quotaWarningLevel(3600), "none");
  assert.equal(quotaWarningLevel(15 * 60), "fifteen_minutes");
  assert.equal(quotaWarningLevel(5 * 60), "five_minutes");
  assert.equal(quotaWarningLevel(0), "exhausted");
  assert.equal(quotaWarningLevel(null), "none");
});

test("usage week is stable within a week and rolls at the boundary (UTC, Monday)", () => {
  const mon = new Date("2026-06-22T00:00:00Z");
  const sun = new Date("2026-06-28T23:59:59Z");
  const nextMon = new Date("2026-06-29T00:00:00Z");
  assert.equal(usageWeekKey(mon), usageWeekKey(sun));
  assert.notEqual(usageWeekKey(sun), usageWeekKey(nextMon));
  assert.equal(usageWeekKey(mon), "2026-06-22");
  assert.equal(usageWeekResetsAt(mon), "2026-06-29T00:00:00.000Z");
});

test("usage week respects the learner timezone", () => {
  // 2026-06-22T03:00Z is still Sunday 2026-06-21 in America/Los_Angeles,
  // which belongs to the prior (Mon 2026-06-15) week.
  const at = new Date("2026-06-22T03:00:00Z");
  assert.equal(usageWeekKey(at, "UTC"), "2026-06-22");
  assert.equal(usageWeekKey(at, "America/Los_Angeles"), "2026-06-15");
});

// ── legacy SKU-level path (back-compat for checkTutorAccess) ─────────────────

test("legacy evaluateTutorEntitlement: premium is all-access", () => {
  for (const sku of ALL_TUTOR_SKUS) {
    const r = evaluateTutorEntitlement({
      subscription: { plan: "premium", status: "active" },
      tutorSubscriptions: [],
      tutorSku: sku,
    });
    assert.equal(r.entitled, true, sku);
  }
});

test("legacy evaluateTutorEntitlement: free includes only ELA + Math core", () => {
  assert.equal(
    evaluateTutorEntitlement({ subscription: { plan: "free", status: "active" }, tutorSubscriptions: [], tutorSku: getTutorSkuForTutorKey("sage") }).entitled,
    true,
  );
  assert.equal(
    evaluateTutorEntitlement({ subscription: { plan: "free", status: "active" }, tutorSubscriptions: [], tutorSku: getTutorSkuForTutorKey("spark") }).entitled,
    false,
  );
});

test("legacy computeEffectiveTutorSkus: lapsed consumer subscription keeps the Free floor", () => {
  const skus = computeEffectiveTutorSkus({
    subscription: { plan: "premium", status: "canceled" },
    tutorSubscriptions: [],
  });
  assert.deepEqual([...skus].sort(), ["ADDON_TUTOR_ELA", "ADDON_TUTOR_MATH"]);
});

test("legacy computeEffectiveTutorSkus: NO subscription row = the Free plan (2 core tutors)", () => {
  const skus = computeEffectiveTutorSkus({ subscription: null, tutorSubscriptions: [] });
  assert.deepEqual([...skus].sort(), ["ADDON_TUTOR_ELA", "ADDON_TUTOR_MATH"]);
});

test("legacy computeEffectiveTutorSkus: lapsed ENTERPRISE contract yields nothing", () => {
  assert.equal(
    computeEffectiveTutorSkus({
      subscription: { plan: "enterprise", status: "canceled" },
      tutorSubscriptions: [],
    }).length,
    0,
  );
});

test("legacy evaluateTutorEntitlement: no subscription row grants the free core tutors", () => {
  const nova = evaluateTutorEntitlement({
    subscription: null,
    tutorSubscriptions: [],
    tutorSku: "ADDON_TUTOR_MATH",
  });
  assert.equal(nova.entitled, true);
  assert.equal(nova.reason, "included");
  const spark = evaluateTutorEntitlement({
    subscription: null,
    tutorSubscriptions: [],
    tutorSku: "ADDON_TUTOR_SCIENCE",
  });
  assert.equal(spark.entitled, false);
  assert.equal(spark.reason, "not_entitled");
  assert.equal(spark.upgradePath, "upgrade_plan");
});
