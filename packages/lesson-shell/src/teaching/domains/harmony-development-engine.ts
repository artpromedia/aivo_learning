export const SUPPORT_ALLOWANCES = ["movement", "sound", "leaving", "materials", "adult"] as const;
export type SupportAllowance = typeof SUPPORT_ALLOWANCES[number];
export const SUPPORT_MISCONCEPTIONS = ["any_tool_fits", "need_does_not_matter", "support_must_be_earned"] as const;
export const STRENGTH_MISCONCEPTIONS = ["global_label", "evidence_mismatch", "one_result_defines_me"] as const;
export const GOAL_MISCONCEPTIONS = ["skip_checkpoint", "deadline_only", "erase_recovery", "vague_measure"] as const;
export interface SupportState {
  person: string; scene: string; need: string; allowances: SupportAllowance[];
  strategies: { id: string; label: string; requirements: SupportAllowance[]; helpsWith: string[]; mode: "other" | "breathing" | "adult_help" }[];
  selectedId: string; fittingIds: string[]; optOut: string; helpRoute: string; immediateDanger: boolean;
}
export function fittingStrategies(s: SupportState): string[] {
  return s.strategies.filter(o => (!s.immediateDanger || o.mode === "adult_help") && o.requirements.every(r => s.allowances.includes(r)) && o.helpsWith.includes(s.need)).map(o => o.id);
}
export function supportMessage(s: SupportState): string { return s.selectedId === "opt-out" ? s.optOut : s.strategies.find(o => o.id === s.selectedId)?.label ?? ""; }
export function supportSatisfies(t: SupportState, r: SupportState): boolean {
  return JSON.stringify([t.person, t.scene, t.need, t.allowances, t.strategies, t.immediateDanger]) === JSON.stringify([r.person, r.scene, r.need, r.allowances, r.strategies, r.immediateDanger]) && fittingStrategies(t).includes(r.selectedId);
}
export interface StrengthState {
  person: string; scene: string;
  evidence: { id: string; text: string; shows: string[] }[];
  statements: { id: string; text: string; evidenceIds: string[] }[];
  selectedId: string; supportedIds: string[];
}
export function supportedStatements(s: StrengthState): string[] {
  return s.statements.filter(c => !/\b(always|never|just bad at|born unable|everyone|nothing)\b/i.test(c.text) && c.evidenceIds.some(id => s.evidence.some(e => e.id === id && e.shows.includes(c.text)))).map(c => c.id);
}
export function strengthMessage(s: StrengthState): string { return s.statements.find(c => c.id === s.selectedId)?.text ?? ""; }
export function strengthSatisfies(t: StrengthState, r: StrengthState): boolean {
  return JSON.stringify([t.person, t.scene, t.evidence, t.statements]) === JSON.stringify([r.person, r.scene, r.evidence, r.statements]) && supportedStatements(t).includes(r.selectedId);
}
export interface GoalState {
  person: string; scene: string; goal: string; measure: { unit: string; target: number }; deadline: number; recoveryRequired: boolean;
  plan: { label: string; steps: { day: number; action: string }[]; checkpoint: number | null; support: string; recoveryDays: number[] };
  planWorks: boolean; planIssues: string[];
}
export function goalIssues(s: GoalState): string[] {
  const issues: string[] = [];
  if (!s.measure.unit.trim() || s.measure.target <= 0) issues.push("The goal needs an observable measure.");
  if (!s.plan.steps.length || s.plan.steps.some((step, i) => step.day < 0 || step.day >= s.deadline || (i > 0 && step.day <= s.plan.steps[i - 1]!.day))) issues.push("Put ordered steps before the deadline.");
  if (s.plan.checkpoint === null || s.plan.checkpoint < (s.plan.steps[0]?.day ?? 0) || s.plan.checkpoint >= s.deadline) issues.push("Include a review point before the deadline.");
  if (!s.plan.support.trim()) issues.push("Name a support or fallback.");
  if (s.recoveryRequired && !s.plan.recoveryDays.some(d => d >= 0 && d < s.deadline)) issues.push("Protect recovery time in this plan.");
  return issues;
}
export function goalMessage(s: GoalState): string {
  const start = s.plan.steps.length ? `starts ${goalDate(s.plan.steps[0]!.day)}` : "has no steps";
  const review = s.plan.checkpoint === null ? "skips the progress check" : `checks progress ${goalDate(s.plan.checkpoint)}`;
  const recovery = s.recoveryRequired ? s.plan.recoveryDays.length ? ` and rests ${s.plan.recoveryDays.map(goalDate).join(" and ")}` : " and leaves out rest" : "";
  return `${s.person} ${start}, ${review}${recovery}.`;
}
export function goalDate(day: number): string {
  const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  return `${weekdays[day % 7]}${day >= 7 ? ` in week ${Math.floor(day / 7) + 1}` : ""}`;
}
export function goalSatisfies(t: GoalState, r: GoalState): boolean {
  return JSON.stringify([t.person, t.scene, t.goal, t.measure, t.deadline, t.recoveryRequired]) === JSON.stringify([r.person, r.scene, r.goal, r.measure, r.deadline, r.recoveryRequired]) && goalIssues(r).length === 0;
}
