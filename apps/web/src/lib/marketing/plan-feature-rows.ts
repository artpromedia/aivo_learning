import type { CatalogFacts, FamilyPlanVM } from "./family-pricing-types";

/**
 * Quantitative "what is included" rows for the family plan cards.
 *
 * Pure: every figure (subject counts, weekly minutes, care-team seats) is
 * read from the FamilyPlanVM / CatalogFacts a surface already holds and
 * handed back as ICU values, so the message catalogs stay figure-free and
 * the drift gate keeps them that way. No server imports — client islands
 * share this.
 */

export type FeatureRowKey = "subjects" | "weeklyTime" | "careTeam";

export interface FeatureRow {
  key: FeatureRowKey;
  /** Message key relative to the `marketing.familyPricing` namespace, e.g. `featureRows.weeklyMinutes`. */
  labelKey: string;
  /** ICU values for the label — the ONLY way a figure reaches the rendered row. */
  params: Record<string, number | string>;
}

/**
 * Care-team seats are the invitable roles; the primary parent seat is not one
 * of them. The caps are PER ROLE (a family cannot spend a teacher seat on a
 * second caregiver), so the row never pools them into one number: equal caps
 * read "one seat each for …", unequal caps list every role. Any unset cap
 * omits the row rather than guessing.
 */
function careTeamRow(seats: FamilyPlanVM["seats"]): FeatureRow | null {
  const { caregiver, therapist, teacher } = seats;
  if (caregiver === null || therapist === null || teacher === null) return null;
  if (caregiver + therapist + teacher === 0) return { key: "careTeam", labelKey: "featureRows.seatsNone", params: {} };
  if (caregiver === therapist && therapist === teacher) {
    return { key: "careTeam", labelKey: "featureRows.seatsEach", params: { each: caregiver } };
  }
  return { key: "careTeam", labelKey: "featureRows.seatsPerRole", params: { caregiver, teacher, therapist } };
}

function subjectsRow(plan: FamilyPlanVM, facts: CatalogFacts): FeatureRow {
  if (plan.id === "premium") {
    return { key: "subjects", labelKey: "featureRows.subjectsAll", params: { tutors: facts.totalTutors ?? plan.includedTutorCount } };
  }
  if (plan.selectableSubjectLimit > 0) {
    return {
      key: "subjects",
      labelKey: "featureRows.subjectsPlus",
      params: { count: plan.coreSubjectCount, selectable: plan.selectableSubjectLimit },
    };
  }
  return { key: "subjects", labelKey: "featureRows.subjectsCore", params: { count: plan.coreSubjectCount } };
}

/**
 * Rows in display order: subjects → weekly time → care team. The care-team
 * row is omitted (not guessed) when the catalog leaves any invitable seat
 * count unset.
 */
export function planFeatureRows(plan: FamilyPlanVM, facts: CatalogFacts): FeatureRow[] {
  const rows: FeatureRow[] = [subjectsRow(plan, facts)];
  rows.push(
    plan.weeklyMinutes === null
      ? { key: "weeklyTime", labelKey: "featureRows.weeklyUnlimited", params: {} }
      : { key: "weeklyTime", labelKey: "featureRows.weeklyMinutes", params: { minutes: plan.weeklyMinutes } },
  );
  const careTeam = careTeamRow(plan.seats);
  if (careTeam) rows.push(careTeam);
  return rows;
}

/**
 * The cross-plan facts exactly as the server adapter derives them
 * (`catalogFacts` in lib/marketing/pricing.ts), rebuilt from the plans a
 * surface already renders — for callers that receive `plans` without the
 * view model's `facts`.
 */
export function catalogFactsFromPlans(plans: readonly FamilyPlanVM[]): CatalogFacts {
  const premium = plans.find((p) => p.id === "premium");
  const pro = plans.find((p) => p.id === "pro");
  const free = plans.find((p) => p.id === "free");
  return {
    totalTutors: premium?.includedTutorCount ?? null,
    freeTutors: free?.includedTutorCount ?? null,
    freeWeeklyMinutes: free?.weeklyMinutes ?? null,
    proSelectableSubjects: pro?.selectableSubjectLimit ?? null,
    trialDays: pro?.trialDays ?? null,
    trialNeedsCard: pro?.requiresCardForTrial ?? null,
  };
}
