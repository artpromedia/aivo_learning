/** Dates are calendar dates; an ambiguous or invalid date needs human review. */
export function reviewedDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

export function suggestedReviewDate(source: string): string {
  const candidates = new Set<string>();
  for (const match of source.matchAll(/\b(?:annual\s+review(?:\s+date)?|next\s+review(?:\s+date)?|review\s+date)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2})\b/gi)) {
    const before = source.slice(0, match.index).split(/[\n.;]/).pop() ?? "";
    if (/\b(?:last|prior|previous|original)\s*$/i.test(before)) continue;
    const after = source.slice(match.index + match[0].length).split(/[\n.;]/)[0];
    if (/\b(?:proposed|possible|tentative|estimated)\s*$/i.test(before) ||
        /^(?:\s*(?:[-–—/]|or\b|to\b|through\b)|\s*\(?(?:tentative|estimated|proposed)\b)/i.test(after)) return "";
    const date = reviewedDate(match[1]);
    if (!date) return "";
    candidates.add(date);
  }
  return candidates.size === 1 ? [...candidates][0] : "";
}

/** Use only a single documented service dose and a single explicit weekly rate. */
export function documentedWeeklyMinutes(text: string): number | null {
  if (/\b(?:or|as\s+(?:needed|available|tolerated)|prn|up\s+to|at\s+(?:least|most)|approximately|about|maximum|minimum|between|alternat(?:ing|e)|varies|variable|optional|except|not|no\s+longer)\b/i.test(text) ||
      /[~≈≤≥<>±]|\d\s*(?:[-–—−/+]|to\b|through\b)\s*\d/i.test(text)) return null;

  const doses = [...text.matchAll(/(?<![\d.\-−])\b(\d+(?:\.\d+)?)\s*min(?:ute)?s?\b/gi)];
  if (doses.length !== 1) return null;
  const [dose] = doses;
  // Keep a marker to distinguish a direct weekly total ("60 min/week") from
  // a session length and rate ("30 minutes per session, twice per week").
  const schedule = text.slice(0, dose.index) + " MINUTES " + text.slice(dose.index + dose[0].length);
  const explicitRate = /\b(\d+)\s*(?:sessions?|times?|days?|x)\s*(?:(?:\/|per|a|each)\s*)?(?:weeks?|wks?|weekly)\b|\b(once|twice)\s*(?:(?:a|per|each)\s*)?(?:week|weekly)\b/i;
  const rate = explicitRate.exec(schedule);
  const weeklyTotal = /\bMINUTES\s*(?:\/\s*(?:week|wk)|(?:per|each|a)\s+week|weekly)\b/i;
  let count = 1;
  let rest: string;
  if (rate) {
    count = rate[1] ? Number(rate[1]) : rate[2].toLowerCase() === "twice" ? 2 : 1;
    rest = schedule.replace(rate[0], " ").replace(/\bMINUTES\s*(?:per\s+session|each\s+session)?\b/i, " ");
  } else if (weeklyTotal.test(schedule)) {
    rest = schedule.replace(weeklyTotal, " ");
  } else {
    return null;
  }

  // Any second frequency, quantity, or duration can change the total, e.g.
  // "30 min per week plus monthly consultation" or "2 sessions of 30 min/week".
  if (/\d|\b(?:once|twice|thrice|times?|sessions?|days?|daily|weeks?|wks?|weekly|biweekly|fortnightly|months?|monthly|quarterly|hours?|hrs?|minutes?|mins?|additional|plus|every|other)\b/i.test(rest)) return null;
  const total = Number(dose[1]) * count;
  return Number.isInteger(total) && total > 0 && total <= 10_080 ? total : null;
}

export interface ReviewedImportSchedule {
  reviewDate: string;
  weeklyMinutes: Record<string, number>;
}
