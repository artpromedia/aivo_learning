/**
 * Generate docs/tutor-plan-entitlement-matrix.json from the canonical
 * entitlement package so the published matrix can never drift from code.
 *
 *   pnpm --filter @aivo/billing-entitlements build
 *   node scripts/gen-entitlement-matrix.mjs > docs/tutor-plan-entitlement-matrix.json
 */
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = path.resolve(here, "..", "packages", "billing-entitlements", "dist", "index.js");
const E = await import(pkg);

const tierToPlanAccess = (tier) => ({
  free:
    tier === "core"
      ? "included"
      : tier === "premium_only"
        ? "premium_only_locked"
        : "locked_upgrade_pro",
  pro:
    tier === "core"
      ? "included"
      : tier === "premium_only"
        ? "premium_only_locked"
        : "selectable_additional",
  premium: "included",
  enterprise: "contract_default_all",
});

const subjects = E.ALL_SUBJECT_IDS.map((id) => {
  const m = E.SUBJECT_CATALOG[id];
  return {
    subjectId: id,
    name: m.name,
    domain: m.domain,
    tutorKey: m.tutorKey,
    tier: m.tier,
    planAccess: tierToPlanAccess(m.tier),
  };
});

const tutors = E.ALL_TUTOR_KEYS.map((k) => {
  const t = E.TUTOR_CATALOG[k];
  return {
    tutorKey: k,
    sku: t.sku,
    displayName: t.displayName,
    primaryDomain: t.primaryDomain,
    subjects: E.getSubjectsForTutor(k),
  };
});

const plans = E.ALL_PLAN_IDS.map((id) => {
  const p = E.PLAN_CATALOG[id];
  return {
    id: p.id,
    displayName: p.displayName,
    audience: p.audience,
    version: p.version,
    amountCents: p.amountCents,
    currency: p.currency,
    billingInterval: p.billingInterval,
    priceLabel: E.getDisplayPrice(id),
    pricingModel: p.pricingModel,
    coreSubjects: p.coreSubjects,
    selectableSubjectLimit: p.selectableSubjectLimit,
    selectableSubjects: p.selectableSubjects,
    premiumOnlySubjects: p.premiumOnlySubjects,
    includedTutors: p.includedTutors,
    weeklyInstructionMinutes: p.weeklyInstructionMinutes,
    usagePooling: p.usagePooling,
    selfServeCheckout: p.selfServeCheckout,
  };
});

const out = {
  $schema: "tutor-plan-entitlement-matrix",
  generatedFrom: "@aivo/billing-entitlements",
  catalogVersion: E.PLAN_CATALOG_VERSION,
  note: "Generated from the canonical entitlement package. Do not hand-edit; re-run scripts/gen-entitlement-matrix.mjs.",
  plans,
  tutors,
  subjects,
  proSelectableSubjects: E.PRO_SELECTABLE_SUBJECT_IDS,
  premiumOnlySubjects: E.PREMIUM_ONLY_SUBJECT_IDS,
  freeCoreSubjects: E.CORE_SUBJECT_IDS,
  usage: {
    freeWeeklySeconds: E.FREE_WEEKLY_SECONDS,
    pooling: "all_included_subjects",
    weekStart: "monday",
    timezoneAware: true,
  },
};
process.stdout.write(JSON.stringify(out, null, 2) + "\n");
