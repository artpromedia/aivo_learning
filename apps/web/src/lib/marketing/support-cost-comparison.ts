import type { FamilyPlanVM } from "./family-pricing-types";

/**
 * U.S. monthly family support cost comparison table (checked November 20, 2026).
 *
 * Rules from 01_Web_Frontend.md #3 & Aivo_Marketing_Visual_Direction.pdf Board 6:
 *   - External comparators are verified U.S. public pricing snapshots with explicit
 *     checked date ("2026-11-20") and provider citations.
 *   - Wyzant totals include the 9% student platform service fee:
 *       • 2 hrs/month: 2 × $35–$60 × 1.09 = $76.30–$130.80
 *       • 4 hrs/month: 4 × $35–$60 × 1.09 = $152.60–$261.60
 *   - Aivo Pro and Aivo Premium rows NEVER hardcode prices: they bind strictly
 *     from the served `FamilyPlanVM` so public pricing cannot drift.
 *   - Never sum alternatives as "savings", and never price Aivo's optional
 *     therapist or teacher accounts as human clinical or tutoring labor.
 */

export const COST_COMPARISON_CHECKED_DATE = "2026-11-20";
export const COST_COMPARISON_CHECKED_LABEL = "November 20, 2026";
export const WYZANT_SERVICE_FEE_MULTIPLIER = 1.09;

export interface SupportCostRow {
  id: string;
  provider: string;
  category: string;
  monthlyCost: string;
  scopeSummary: string;
  citation: string;
  isAivo?: boolean;
}

export function computeWyzantMonthlyRange(hoursPerMonth: number, minHourlyUsd = 35, maxHourlyUsd = 60): {
  minUsd: number;
  maxUsd: number;
  formattedRange: string;
} {
  const minUsd = Number((hoursPerMonth * minHourlyUsd * WYZANT_SERVICE_FEE_MULTIPLIER).toFixed(2));
  const maxUsd = Number((hoursPerMonth * maxHourlyUsd * WYZANT_SERVICE_FEE_MULTIPLIER).toFixed(2));
  return {
    minUsd,
    maxUsd,
    formattedRange: `$${minUsd.toFixed(2)}–$${maxUsd.toFixed(2)}/month`,
  };
}

export const EXTERNAL_US_SUPPORT_COMPARATORS: readonly SupportCostRow[] = [
  {
    id: "khan-academy",
    provider: "Khan Academy",
    category: "Free learning library",
    monthlyCost: "$0/month",
    scopeSummary:
      "Free self-paced videos and practice exercises. Does not include AI Homework Helper, parent IEP progress reports, or care-team seats.",
    citation: "Khan Academy public access (U.S., checked Nov 20, 2026)",
  },
  {
    id: "khanmigo-parent",
    provider: "Khanmigo Parent",
    category: "AI study assistant",
    monthlyCost: "$4/month",
    scopeSummary:
      "Covers up to 10 children under 18 for an eligible U.S. parent. General study chat without adapted IEP progress reports or care-team invitations.",
    citation: "Khan Academy Khanmigo Parent pricing (U.S., checked Nov 20, 2026)",
  },
  {
    id: "wyzant-2h",
    provider: "Private tutor (Wyzant, 2 hrs/mo)",
    category: "Live 1:1 human tutoring",
    monthlyCost: computeWyzantMonthlyRange(2).formattedRange,
    scopeSummary:
      "2 hours/month at $35–$60/hr plus Wyzant's 9% service fee. Live human instruction; separate from daily adaptive software and IEP progress tracking.",
    citation: "Wyzant published hourly range & 9% service fee (U.S., checked Nov 20, 2026)",
  },
  {
    id: "wyzant-4h",
    provider: "Private tutor (Wyzant, 4 hrs/mo)",
    category: "Live 1:1 human tutoring",
    monthlyCost: computeWyzantMonthlyRange(4).formattedRange,
    scopeSummary:
      "4 hours/month at $35–$60/hr plus Wyzant's 9% service fee. Live human instruction; separate from daily adaptive software and IEP progress tracking.",
    citation: "Wyzant published hourly range & 9% service fee (U.S., checked Nov 20, 2026)",
  },
] as const;

export function buildSupportCostComparisonRows(
  plans: readonly FamilyPlanVM[],
  options?: { omitComparatorIds?: readonly string[] },
): SupportCostRow[] {
  const omitted = new Set(options?.omitComparatorIds ?? []);
  const rows: SupportCostRow[] = EXTERNAL_US_SUPPORT_COMPARATORS.filter((r) => !omitted.has(r.id));

  const pro = plans.find((p) => p.id === "pro");
  if (pro) {
    const hwLabel =
      pro.decision.homeworkAllowance.kind === "monthly_cap"
        ? `${pro.decision.homeworkAllowance.minutesPerMonth} active min/mo AI Homework Helper`
        : "AI Homework Helper";
    rows.push({
      id: "aivo-pro",
      provider: pro.name,
      category: "Adaptive learning & homework",
      monthlyCost: `${pro.displayPrice}/learner/month`,
      scopeSummary: `${hwLabel}, core subjects plus ${pro.decision.subjects.chooseUpTo} selected subjects, monthly parent IEP progress report, and ${pro.decision.collaboration.parent ?? 2} parent accounts + ${pro.decision.collaboration.caregiver ?? 1} caregiver.`,
      citation: "Current Aivo family catalog (USD)",
      isAivo: true,
    });
  }

  const premium = plans.find((p) => p.id === "premium");
  if (premium) {
    rows.push({
      id: "aivo-premium",
      provider: premium.name,
      category: "Full family support & care team",
      monthlyCost: `${premium.displayPrice}/learner/month`,
      scopeSummary: `Unlimited AI Homework Helper, all subjects and released family learning features, weekly parent IEP progress reports, and ${premium.decision.collaboration.parent ?? 2} parents + ${premium.decision.collaboration.caregiver ?? 3} caregivers + ${premium.decision.collaboration.therapist ?? 1} therapist + ${premium.decision.collaboration.teacher ?? 1} optional teacher account.`,
      citation: "Current Aivo family catalog (USD)",
      isAivo: true,
    });
  }

  return rows;
}
