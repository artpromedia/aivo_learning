import { z } from "zod";
import { SUPPORT_ALLOWANCES, fittingStrategies, supportedStatements, goalIssues, goalMessage } from "./harmony-development-engine.js";

const text = (max = 300) => z.string().trim().min(1).max(max);
const ids = z.array(text(40)).max(12);
const unique = (values: readonly string[]) => new Set(values).size === values.length;
export const supportStateSchema = z.object({
  person: text(40), scene: text(500), need: text(100), allowances: z.array(z.enum(SUPPORT_ALLOWANCES)).max(5),
  strategies: z.array(z.object({ id: text(40), label: text(180), requirements: z.array(z.enum(SUPPORT_ALLOWANCES)).max(5), helpsWith: z.array(text(100)).min(1).max(5), mode: z.enum(["other", "breathing", "adult_help"]) }).strict()).min(2).max(8),
  selectedId: z.string().max(40), fittingIds: ids, optOut: text(), helpRoute: text(), immediateDanger: z.boolean(),
}).strict().superRefine((s, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  if (!unique(s.allowances) || !unique(s.strategies.map(o => o.id)) || s.strategies.some(o => o.id === "opt-out" || !unique(o.requirements) || !unique(o.helpsWith))) fail("Invalid strategy identifiers or requirements");
  if (s.selectedId && s.selectedId !== "opt-out" && !s.strategies.some(o => o.id === s.selectedId)) fail("Unknown strategy selection");
  if (JSON.stringify(s.fittingIds) !== JSON.stringify(fittingStrategies(s))) fail("Displayed fitting strategies must match engine");
  if (!s.strategies.some(o => o.mode !== "breathing" && fittingStrategies(s).includes(o.id))) fail("A usable non-breathing alternative is required");
  if (s.optOut !== `${s.person} may skip this tool or ask for another option.` || !/trusted adult/i.test(s.helpRoute)) fail("Optional participation and trusted-adult help are required");
  if (s.strategies.some(o => o.mode === "adult_help" && !/trusted adult/i.test(o.label))) fail("Protective support must name a trusted adult");
});
export const strengthStateSchema = z.object({
  person: text(40), scene: text(500),
  evidence: z.array(z.object({ id: text(40), text: text(), shows: z.array(text(100)).min(1).max(8) }).strict()).min(1).max(12),
  statements: z.array(z.object({ id: text(40), text: text(200), evidenceIds: ids }).strict()).min(2).max(8),
  selectedId: z.string().max(40), supportedIds: ids,
}).strict().superRefine((s, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  if (!unique(s.evidence.map(e => e.id)) || !unique(s.statements.map(c => c.id))) fail("Duplicate portfolio id");
  if (s.statements.some(c => !unique(c.evidenceIds) || c.evidenceIds.some(id => !s.evidence.some(e => e.id === id)))) fail("Invalid evidence citation");
  if (s.selectedId && !s.statements.some(c => c.id === s.selectedId)) fail("Unknown statement selection");
  if (JSON.stringify(s.supportedIds) !== JSON.stringify(supportedStatements(s))) fail("Displayed supported statements must match engine");
});
export const goalStateSchema = z.object({
  person: text(40), scene: text(500), goal: text(200), measure: z.object({ unit: z.string().max(100), target: z.number().finite().min(0).max(10000) }).strict(),
  deadline: z.number().int().min(1).max(366), recoveryRequired: z.boolean(),
  plan: z.object({ label: text(200), steps: z.array(z.object({ day: z.number().int().min(0).max(366), action: text(180) }).strict()).max(12), checkpoint: z.number().int().min(0).max(366).nullable(), support: z.string().max(200), recoveryDays: z.array(z.number().int().min(0).max(366)).max(366) }).strict(),
  planWorks: z.boolean(), planIssues: z.array(text()).max(5),
}).strict().superRefine((s, ctx) => {
  if (s.planWorks !== (goalIssues(s).length === 0) || JSON.stringify(s.planIssues) !== JSON.stringify(goalIssues(s))) ctx.addIssue({ code: "custom", message: "Displayed plan facts must match engine" });
  if (s.plan.label !== goalMessage(s)) ctx.addIssue({ code: "custom", message: "Displayed plan label must match engine" });
  if (new Set(s.plan.recoveryDays).size !== s.plan.recoveryDays.length || s.plan.recoveryDays.some(d => d >= s.deadline)) ctx.addIssue({ code: "custom", message: "Recovery days must be distinct and before deadline" });
});
