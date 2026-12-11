import { assessFrustration, type BaselineItem, type BaselineState } from "@aivo/adaptive-baseline";
import { canonicalSubjectKey } from "@aivo/scoring";
import { parseGrade } from "./baseline-bank-readiness.js";

/** Server-resolved inputs only. One current, authorized observation per source. */
export type FirstActivityByDomain = Record<string, {
  measuredLevel?: number;
  enrolledLevel?: number;
  reports: readonly number[];
}>;

interface OpeningDecision {
  source: "measurement" | "enrollment";
  anchor: number;
  target: number;
  reportCount: number;
  direction: "above" | "below" | "unchanged";
}

/** Pin the selection decision, without copying adult records into scoring state. */
export type FirstActivityPlan = Record<string, OpeningDecision>;
const validLevel = (level: unknown): level is number =>
  typeof level === "number" && Number.isInteger(level) && level >= -1 && level <= 12;

export function planFirstActivities(input?: FirstActivityByDomain): FirstActivityPlan | undefined {
  if (!input) return undefined;
  const plan: FirstActivityPlan = {};
  for (const [subject, evidence] of Object.entries(input)) {
    if (!evidence || !/^[a-z][a-z-]*$/.test(subject)) continue;
    const measured = validLevel(evidence.measuredLevel);
    const anchor = measured ? evidence.measuredLevel! : evidence.enrolledLevel;
    if (!validLevel(anchor)) continue;
    const reports = Array.isArray(evidence.reports) ? evidence.reports : [];
    const consistent = reports.length > 0 && reports.every(validLevel);
    const offset = consistent && reports.every(level => level > anchor) ? 1
      : consistent && reports.every(level => level < anchor) ? -1 : 0;
    plan[subject] = {
      source: measured ? "measurement" : "enrollment",
      anchor, target: anchor + offset, reportCount: reports.length,
      direction: offset === 1 ? "above" : offset === -1 ? "below" : "unchanged",
    };
  }
  return Object.keys(plan).length ? plan : undefined;
}

/** The ordinary selector chooses the subject. Narrow only that subject's
 * first draw inside the already reviewed, language- and grade-filtered bank.
 * Even a skip or an access barrier consumes that opportunity. */
export function firstActivityPool(
  state: BaselineState,
  bank: readonly BaselineItem[],
  candidate: BaselineItem,
  plan: FirstActivityPlan,
): BaselineItem[] | null {
  const subject = canonicalSubjectKey(candidate.subjectId);
  if (!subject || !Object.hasOwn(plan, subject)) return null;
  const seen = new Set(state.administered.map(response => response.itemId));
  if (bank.some(item => seen.has(item.id) && canonicalSubjectKey(item.subjectId) === subject)) return null;
  const { anchor, target } = plan[subject]!;
  const guard = assessFrustration(state);
  const cells = new Map<number, BaselineItem[]>();
  for (const item of bank) {
    if (item.subjectId !== candidate.subjectId || seen.has(item.id)) continue;
    if (guard.level !== "none" && item.difficulty > state.theta + guard.ceiling) continue;
    const level = parseGrade(item.gradeBand);
    if (level === null) continue;
    const cell = cells.get(level) ?? [];
    cell.push(item);
    cells.set(level, cell);
  }
  // Never leap over a missing adjacent grade to satisfy a reported direction.
  // For an unavailable anchor, use the nearest available grade independently
  // of the reports. Prefer the lower grade on a tie.
  const nearest = [...cells.keys()].sort((a, b) => Math.abs(a - anchor) - Math.abs(b - anchor) || a - b)[0];
  if (nearest === undefined) return null;
  return (nearest === anchor ? cells.get(target) : undefined) ?? cells.get(nearest)!;
}
