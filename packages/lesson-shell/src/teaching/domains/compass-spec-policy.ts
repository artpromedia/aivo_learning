import type { CompassFamily, CompassGradeBand, CompassKind } from "./compass-schema.js";

export interface CompassSelectionBasis {
  rule: string;
  source: "label" | "summary" | "fallback";
  matched: string[];
}
interface FocusRule { focus: string; words: RegExp; rule: string }
interface Example { scenario: string; words: RegExp; olderOnly?: boolean }
const routine: readonly FocusRule[] = [
  { focus: "next_after_pause", words: /pause|return|resume|remember|memory|keep|track|follow|rehears/i, rule: "retain a place or remembered sequence" },
  { focus: "blocked_step", words: /wait|block|missing|gap|need|barrier|before|order|sequence/i, rule: "find an unmet earlier need" },
  { focus: "first_step", words: /begin|start|first|prepar|ready|set up|initiat|entry|cue/i, rule: "identify an accessible first move" },
];
const timeline: readonly FocusRule[] = [
  { focus: "buffer", words: /break|rest|pause|recover|delay|buffer|extra time|change|replan|balanc|capacity|interrup/i, rule: "allow recovery or respond to a changed plan" },
  { focus: "latest_start", words: /deadline|due|start|backward|calendar|milestone|priorit|schedule|ahead|long.term|goal|work periods|work session/i, rule: "work backward from a commitment" },
  { focus: "finish_time", words: /estimat|how long|duration|guess|total|finish|complete|pace|chunk|time used|short|longer/i, rule: "calculate the duration or finish" },
];
const money: readonly FocusRule[] = [
  { focus: "best_value", words: /compar.*(?:price|cost|pack|plan|offer)|unit|per (?:item|pack)|value|cheap/i, rule: "compare like units rather than pack prices" },
  { focus: "remaining", words: /budget|sav|balance|afford|goal|remaining|bank|income/i, rule: "check money retained within a budget" },
  { focus: "change", words: /change|cash back|tender|money back/i, rule: "subtract a purchase from a payment" },
  { focus: "total", words: /pay|price|cost|buy|purchase|fee|bill|spend|checkout|receipt/i, rule: "account for the full payment or purchase" },
];
const check: readonly FocusRule[] = [
  { focus: "prediction_gap", words: /predict|estimat|guess|observ|record.*time|duration|confidence|calibrat/i, rule: "compare an estimate with recorded evidence" },
  { focus: "first_unmet", words: /check|error|missing|revis|fix|mismatch|review|test|evaluat|adjust|monitor|repair/i, rule: "locate evidence that still needs revision" },
  { focus: "meets_all", words: /choos|compar|option|fit|match|select|decid|prefer|access|support|alternativ|meet|strength|strategy/i, rule: "compare options against all chosen needs" },
];
const sort: readonly FocusRule[] = [
  { focus: "after_switch", words: /switch|chang|revis|new rule|alternativ|flexib|adapt|different|second|another/i, rule: "apply the replacement rule" },
  { focus: "moved_item", words: /mov|relocat|return|reorganiz|restore|repair/i, rule: "identify a placement that must move" },
  { focus: "group_of", words: /sort|group|categori|label|place|store|organ|folder|belong|find/i, rule: "use the named grouping attribute" },
];
const safe: readonly FocusRule[] = [
  { focus: "safest", words: /pause|help|ask|respond|prepar|stay|care|emergen|decid|choos/i, rule: "pause or choose trusted help" },
  { focus: "reject_reason", words: /privat|shar|secret|scam|verify|check|identify|recogn|label|limit|risk|read|detect|report|rule/i, rule: "explain a privacy, rule or helper constraint" },
];
export const COMPASS_FOCUS_FALLBACKS: Readonly<Record<CompassFamily, { focus: string; reason: string }>> = {
  "COM-E01": { focus: "first_step", reason: "Begin with one accessible action." },
  "COM-E02": { focus: "next_after_pause", reason: "Keep the remembered place in a sequence." },
  "COM-E03": { focus: "safest", reason: "Pause and check with trusted help." },
  "COM-E04": { focus: "after_switch", reason: "Try the replacement rule." },
  "COM-E05": { focus: "finish_time", reason: "Place all parts of a linked plan." },
  "COM-E06": { focus: "group_of", reason: "Organize by a named attribute." },
  "COM-E07": { focus: "finish_time", reason: "Make elapsed time visible." },
  "COM-E08": { focus: "first_unmet", reason: "Find the first check without evidence." },
  "COM-E09": { focus: "prediction_gap", reason: "Compare a strategy prediction with a trial." },
  "COM-E10": { focus: "latest_start", reason: "Work backward from a learner-chosen goal." },
  "COM-E11": { focus: "buffer", reason: "Protect a recovery interval and return point." },
  "COM-L01": { focus: "next_after_pause", reason: "Keep a place in a daily care routine." },
  "COM-L02": { focus: "first_step", reason: "Prepare food with the necessary earlier steps." },
  "COM-L03": { focus: "group_of", reason: "Read household labels before placing items." },
  "COM-L04": { focus: "total", reason: "Account for the whole pretend purchase." },
  "COM-L05": { focus: "first_unmet", reason: "Find a required field missing from a practice form." },
  "COM-L06": { focus: "safest", reason: "Prepare general care questions with a caregiver." },
  "COM-L07": { focus: "safest", reason: "Pause and involve a trusted helper." },
  "COM-L08": { focus: "buffer", reason: "Include waits and contingency time in a journey." },
  "COM-L09": { focus: "safest", reason: "Pause before sharing or responding." },
  "COM-L10": { focus: "meets_all", reason: "Compare community access needs." },
  "COM-L11": { focus: "meets_all", reason: "Compare practical choices against chosen constraints." },
  "COM-L12": { focus: "latest_start", reason: "Plan learner-chosen next steps without prescribing an adult outcome." },
};
const examples: Readonly<Record<CompassFamily, readonly Example[]>> = {
  "COM-E01": [{ scenario: "art-start", words: /art|draw|blank/i }, { scenario: "research-start", words: /research|poster|source/i }, { scenario: "desk-start", words: /journal|desk|position/i }],
  "COM-E02": [{ scenario: "bag-bookmark", words: /bag|school|material/i }, { scenario: "game-bookmark", words: /game|turn/i }, { scenario: "recipe-memory", words: /list|fetch|collect|picnic/i }],
  "COM-E03": [{ scenario: "angry-reply", words: /reply|message/i }, { scenario: "game-pause", words: /game/i }],
  "COM-E04": [{ scenario: "lunchbox", words: /food|lunch/i }, { scenario: "art-supplies", words: /art|tool/i }, { scenario: "animal-cards", words: /animal|home|movement/i }],
  "COM-E05": [{ scenario: "homework-evening", words: /homework|work|task/i }, { scenario: "library-time", words: /read|book/i }, { scenario: "club-plan", words: /club|suppl|material/i }],
  "COM-E06": [{ scenario: "school-papers", words: /paper|folder|subject|due|document/i }, { scenario: "changing-game", words: /game|rule/i }, { scenario: "supply-trays", words: /suppl|material|tool/i }],
  "COM-E07": [{ scenario: "poster-plan", words: /poster|meeting/i }, { scenario: "garden-plan", words: /garden|drawing/i }, { scenario: "baking-clock", words: /cook|bake|wait/i }],
  "COM-E08": [{ scenario: "lab-report", words: /report|experiment|data/i }, { scenario: "poster-check", words: /poster|plan/i }, { scenario: "story-check", words: /story|writ|work/i }],
  "COM-E09": [{ scenario: "study-prediction", words: /read|study|comprehension|recall|understand|meaning|retain|course/i }, { scenario: "practice-evidence", words: /draw|practice|tool/i }, { scenario: "puzzle-prediction", words: /puzzle|sort|strategy/i }],
  "COM-E10": [{ scenario: "project-milestones", words: /project|capstone|milestone/i }, { scenario: "display-milestones", words: /display|chart|progress|record/i }, { scenario: "reading-goal", words: /reading|book|chapter|halfway/i }],
  "COM-E11": [{ scenario: "study-break", words: /read|study|manageable|period|capacity/i }, { scenario: "practice-break", words: /draw|practice|work session/i }, { scenario: "puzzle-break", words: /return|cue|puzzle/i }],
  "COM-L01": [{ scenario: "school-ready", words: /school|morning|care/i }, { scenario: "room-ready", words: /room|space/i }, { scenario: "coat-routine", words: /cloth|dress|coat|weather|fasten/i }],
  "COM-L02": [{ scenario: "handwash", words: /wash|hygiene/i }, { scenario: "sandwich", words: /meal|cook|recipe|plate/i }, { scenario: "fruit-snack", words: /fruit|snack|utensil/i }, { scenario: "meal-storage", words: /storage|portion|later|history|record/i }],
  "COM-L03": [{ scenario: "laundry", words: /laundry|garment|cloth/i }, { scenario: "household-shelf", words: /room|space|suppl|belong|shelf/i }, { scenario: "linen-cupboard", words: /bed|clean|linen/i }],
  "COM-L04": [{ scenario: "snack-shop", words: /snack|buy|purchase|pay/i }, { scenario: "saving-goal", words: /sav|goal|budget|income|bank/i }, { scenario: "receipt-fee", words: /receipt|fee|bill|checkout/i }, { scenario: "grocery-value", words: /unit|grocery|price|food/i }, { scenario: "phone-plans", words: /phone|data plan/i, olderOnly: true }, { scenario: "bus-passes", words: /bus|ticket|transport/i }],
  "COM-L05": [{ scenario: "library-card-form", words: /library|record|privacy/i }, { scenario: "field-trip-form", words: /trip|mail|purchase|counter|exchange/i }, { scenario: "appointment-details", words: /appointment|visit|check.in|clinic|bank/i }],
  "COM-L06": [{ scenario: "doctor-questions", words: /doctor|provider|care level|level of care|appointment/i }, { scenario: "medicine-question", words: /medicine|medication|pill|dos|label/i }, { scenario: "care-card", words: /question|first response|scrape|help/i }],
  "COM-L07": [{ scenario: "kitchen-spill", words: /spill|clean|product/i }, { scenario: "hot-tray", words: /hot|burn|kitchen|fire/i }, { scenario: "stranger-ride", words: /ride|stranger|signal|boundary|traffic/i }],
  "COM-L08": [{ scenario: "bus-transfer", words: /bus|transfer|transport/i }, { scenario: "train-delay", words: /train|delay|missed|backup/i }, { scenario: "museum-shuttle", words: /entrance|floor|map|indoor|group/i }],
  "COM-L09": [{ scenario: "password-message", words: /password|account|login/i }, { scenario: "prize-popup", words: /pop.up|prize|scam|link|adver/i }, { scenario: "photo-request", words: /photo|post|share|image/i }],
  "COM-L10": [{ scenario: "library-program", words: /library|book/i }, { scenario: "rec-program", words: /recreation|activity|group|membership/i }, { scenario: "museum-program", words: /museum|sign|entrance|public/i }],
  "COM-L11": [{ scenario: "bike-plan", words: /repair|bike|problem|backup/i }, { scenario: "rain-plan", words: /plan|schedule|calendar|time/i }, { scenario: "shared-tools", words: /help|request|support|choice|prefer|share/i }],
  "COM-L12": [{ scenario: "pathway-visit", words: /school|college|course/i }, { scenario: "role-explore", words: /role|interest/i }, { scenario: "work-visit", words: /career|job|work|employ/i }, { scenario: "application-schedule", words: /schedule|deadline|calendar/i }],
};
const transitionForms: readonly Example[] = [
  { scenario: "job-application", words: /job|resume|career|work/i },
  { scenario: "course-application", words: /course|college|school|fafsa|education/i },
  { scenario: "interview-checklist", words: /interview|meeting|question|access/i },
];
export function compassSkillHash(skillId: string): number {
  let hash = 2166136261;
  for (const char of skillId) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}
export function chooseCompassWorkedExample(input: { skillId: string; label: string; summary: string; family: CompassFamily; gradeBand: CompassGradeBand | "ADULT" }) {
  const { family, label, summary } = input;
  if (!input.skillId.trim() || !Object.hasOwn(COMPASS_FOCUS_FALLBACKS, family) || !["prek2", "35", "68", "912", "ADULT"].includes(input.gradeBand)) throw new Error("Unsupported Compass binding input");
  const form = family === "COM-L12" && /application|apply|form|resume|résumé|checklist|interview|accommodation/i.test(label + " " + summary);
  const kind: CompassKind = family === "COM-L12" ? form ? "compass_check_revise" : "compass_plan_timeline"
    : ["COM-E01", "COM-E02", "COM-L01", "COM-L02"].includes(family) ? "compass_routine_sequence"
    : ["COM-E05", "COM-E07", "COM-E10", "COM-E11", "COM-L08"].includes(family) ? "compass_plan_timeline"
    : family === "COM-L04" ? "compass_money_ledger"
    : ["COM-E08", "COM-E09", "COM-L05", "COM-L10", "COM-L11"].includes(family) ? "compass_check_revise"
    : ["COM-E04", "COM-E06", "COM-L03"].includes(family) ? "compass_sort_rules" : "compass_safe_choice";
  const rules = ({ compass_routine_sequence: routine, compass_plan_timeline: timeline, compass_money_ledger: money, compass_check_revise: check, compass_sort_rules: sort, compass_safe_choice: safe })[kind];
  const labelRule = rules.find(r => r.words.test(label)), summaryRule = rules.find(r => r.words.test(summary));
  const rule = labelRule ?? summaryRule;
  const fallback = form ? { focus: "first_unmet", reason: "Check required fields or preparation needs on a practice application." } : COMPASS_FOCUS_FALLBACKS[family];
  const focusBasis: CompassSelectionBasis = rule ? { rule: rule.rule, source: labelRule ? "label" : "summary", matched: [...((labelRule ? label : summary).match(rule.words) ?? [])] } : { rule: fallback.reason, source: "fallback", matched: [] };
  const available = (form ? transitionForms : examples[family]).filter(e => !e.olderOnly || ["68", "912", "ADULT"].includes(input.gradeBand));
  const labelExamples = available.filter(e => e.words.test(label)), summaryExamples = available.filter(e => e.words.test(summary));
  const pool = labelExamples.length ? labelExamples : summaryExamples.length ? summaryExamples : available;
  const scenario = pool[compassSkillHash(input.skillId) % pool.length]!;
  const scenarioBasis: CompassSelectionBasis = { rule: "FNV-1a of skillId selects among band-appropriate matching family contexts", source: labelExamples.length ? "label" : summaryExamples.length ? "summary" : "fallback", matched: [...((labelExamples.length ? label : summaryExamples.length ? summary : "").match(scenario.words) ?? [])] };
  const focus = rule?.focus ?? fallback.focus;
  const spec = input.gradeBand === "ADULT" ? { focus, scenario: scenario.scenario, gradeBand: "ADULT" as const, contentBand: "912" as const } : { focus, scenario: scenario.scenario, gradeBand: input.gradeBand };
  return { kind, spec, focusBasis, scenarioBasis };
}
