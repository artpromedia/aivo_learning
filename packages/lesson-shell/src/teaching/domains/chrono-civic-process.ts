import { z } from "zod";
import { chronoDisplaySchema, chronoTaskPresentationSchema } from "./chrono-display-schema.js";

const text = z.string().trim().min(1).max(1800);
const purpose = z.enum(["safety", "fairness", "rights", "coordination"]);
const action = z.enum(["match-actor", "next-step", "find-block", "count-vote", "match-purpose", "compare-policy", "match-provision", "choose-participation", "follow-rule"]);
export const chronoCivicStateSchema = z.object({
  display: chronoDisplaySchema.optional(),
  title: text, context: text, jurisdiction: text, action,
  languageStyle: z.enum(["early", "standard"]),
  actors: z.array(z.object({ id: z.string().min(1), label: text, powers: z.array(text).min(1), limits: z.array(text).min(1) }).strict()).min(2).max(8),
  steps: z.array(z.object({ id: z.string().min(1), label: text, actorId: z.string().min(1), reason: text, prerequisiteMet: z.boolean(), needsApproval: z.boolean() }).strict()).min(2).max(12),
  scenario: z.object({ description: text, stepId: z.string().min(1), primaryPurpose: purpose.optional(), provisionId: z.string().optional() }).strict(),
  vote: z.object({ method: z.enum(["plurality", "majority"]), eligible: z.number().int().positive(), options: z.array(z.object({ id: z.string().min(1), label: text, votes: z.number().int().nonnegative() }).strict()).min(2).max(5) }).strict(),
  policy: z.object({ budget: z.number().int().nonnegative(), maxWaitDays: z.number().int().nonnegative(), proposals: z.array(z.object({ id: z.string().min(1), label: text, cost: z.number().int().nonnegative(), waitDays: z.number().int().nonnegative(), accessible: z.boolean() }).strict()).min(2).max(5) }).strict().optional(),
  provisions: z.array(z.object({ id: z.string().min(1), label: text, original: text, citation: text, provenance: z.enum(["public-domain", "composed"]) }).strict()).max(6).optional(),
  participation: z.array(z.object({ id: z.string().min(1), label: text, accessible: z.boolean(), publicRecord: z.boolean(), acceptsDissent: z.boolean() }).strict()).min(2).max(5).optional(),
  actions: z.array(z.object({ id: z.string().min(1), label: text, followsRule: z.boolean(), reason: text }).strict()).min(2).max(5).optional(),
  view: z.enum(["setup", "process", "decision"]),
}).strict().superRefine((state, ctx) => {
  const unique = (entries: readonly { id: string }[]) => new Set(entries.map((entry) => entry.id)).size === entries.length;
  if (![state.actors, state.steps, state.vote.options, state.provisions ?? [], state.participation ?? [], state.policy?.proposals ?? []].every(unique)) ctx.addIssue({ code: "custom", message: "Civic record IDs must be unique" });
  if (!state.steps.some((step) => step.id === state.scenario.stepId) || state.steps.some((step) => !state.actors.some((actor) => actor.id === step.actorId))) ctx.addIssue({ code: "custom", message: "Scenario steps and public roles must exist" });
  if (state.vote.options.reduce((sum, entry) => sum + entry.votes, 0) > state.vote.eligible) ctx.addIssue({ code: "custom", message: "Vote totals cannot exceed the stated eligible group" });
  if (state.action === "next-step" && state.steps.at(-1)?.id === state.scenario.stepId) ctx.addIssue({ code: "custom", message: "A next-step task needs a later step" });
  if (state.action === "match-purpose" && !state.scenario.primaryPurpose) ctx.addIssue({ code: "custom", message: "A rule needs its stated purpose" });
  if (state.action === "compare-policy" && !state.policy) ctx.addIssue({ code: "custom", message: "A policy comparison needs its criteria and proposals" });
  if (state.action === "match-provision" && !state.provisions?.some((entry) => entry.id === state.scenario.provisionId)) ctx.addIssue({ code: "custom", message: "A rights scenario needs a referenced provision" });
  if (state.action === "choose-participation" && !state.participation?.some((entry) => entry.accessible && entry.publicRecord && entry.acceptsDissent)) ctx.addIssue({ code: "custom", message: "Participation must include an accessible, recorded option allowing dissent" });
  if (state.action === "follow-rule" && !state.actions?.some((entry) => entry.followsRule)) ctx.addIssue({ code: "custom", message: "A rule-following example needs a valid action" });
  if (state.provisions?.some((entry) => entry.provenance === "composed" && !/made-up|composed/i.test(entry.citation))) ctx.addIssue({ code: "custom", message: "Composed rules must be clearly identified" });
});
export type ChronoCivicState = z.infer<typeof chronoCivicStateSchema>;
const purposes = { safety: "Keeping people safe", fairness: "Giving people fair turns or treatment", rights: "Protecting a stated right", coordination: "Coordinating a shared activity" };
export function chronoCivicFacts(input: ChronoCivicState) {
  const state = chronoCivicStateSchema.parse(input);
  const totalVotes = state.vote.options.reduce((sum, entry) => sum + entry.votes, 0);
  const highest = Math.max(...state.vote.options.map((entry) => entry.votes));
  const leading = state.vote.options.filter((entry) => entry.votes === highest);
  const winners = totalVotes > 0 && leading.length === 1 && (state.vote.method === "plurality" || highest * 2 > totalVotes) ? leading : [];
  const approval = state.vote.options.find((entry) => entry.id === "approve");
  const approved = !!approval && approval.votes * 2 > totalVotes;
  const blocked = state.steps.find((step) => !step.prerequisiteMet || step.needsApproval && !approved);
  const index = state.steps.findIndex((step) => step.id === state.scenario.stepId);
  const fits = state.policy?.proposals.filter((proposal) => proposal.cost <= state.policy!.budget && proposal.waitDays <= state.policy!.maxWaitDays && proposal.accessible) ?? [];
  return {
    title: state.title, context: state.context, jurisdiction: state.jurisdiction,
    actors: state.actors, steps: state.steps.map((step) => ({ id: step.id, label: step.label, ...(state.view !== "setup" ? { actorLabel: state.actors.find((actor) => actor.id === step.actorId)!.label, reason: step.reason } : {}) })),
    scenario: state.scenario.description, voteLabels: state.vote.options.map((entry) => `${entry.label}: ${entry.votes} votes`),
    totalVotes, uncastVotes: state.vote.eligible - totalVotes,
    policyLabels: state.policy?.proposals.map((entry) => `${entry.label}: ${entry.cost} practice credits; ${entry.waitDays} days; ${entry.accessible ? "step-free access included" : "no step-free access in this proposal"}`),
    policyCriteriaLabel: state.policy ? `At most ${state.policy.budget} practice credits, at most ${state.policy.maxWaitDays} days, and step-free access` : undefined,
    provisions: state.provisions, participation: state.participation?.map(({ id, label }) => ({ id, label })),
    ...(state.view !== "setup" ? { winnerIds: winners.map((entry) => entry.id), winnerLabels: winners.map((entry) => entry.label), approved, blockedId: blocked?.id ?? null, nextId: state.steps[index + 1]?.id ?? null, fittingPolicyIds: fits.map((entry) => entry.id), purposeLabel: state.scenario.primaryPurpose ? purposes[state.scenario.primaryPurpose] : undefined } : {}),
  };
}
export function chronoCivicChoices(state: ChronoCivicState): { id: string; label: string }[] {
  if (state.action === "match-actor") return state.actors.map(({ id, label }) => ({ id, label }));
  if (state.action === "count-vote") return [...state.vote.options.map(({ id, label }) => ({ id, label })), { id: "no-single-winner", label: "No single winner under the stated rule" }];
  if (state.action === "match-purpose") return Object.entries(purposes).map(([id, label]) => ({ id, label }));
  if (state.action === "compare-policy") return [...state.policy!.proposals.map(({ id, label }) => ({ id, label })), { id: "none-fits", label: "None meets all the stated criteria" }];
  if (state.action === "match-provision") return state.provisions!.map(({ id, label }) => ({ id, label }));
  if (state.action === "choose-participation") return state.participation!.map(({ id, label }) => ({ id, label }));
  if (state.action === "follow-rule") return state.actions!.map(({ id, label }) => ({ id, label }));
  return [...state.steps.map(({ id, label }) => ({ id, label })), ...(state.action === "find-block" ? [{ id: "not-blocked", label: "All stated prerequisites are met" }] : [])];
}
export function chronoCivicFeedback(input: ChronoCivicState, choice: string) {
  const state = chronoCivicStateSchema.parse(input);
  if (!chronoCivicChoices(state).some((entry) => entry.id === choice)) return { accepted: false, explanation: "Choose one of the roles, procedures or proposals provided." };
  const facts = chronoCivicFacts({ ...state, view: "decision" });
  const step = state.steps.find((entry) => entry.id === state.scenario.stepId)!;
  if (state.action === "match-actor") return { accepted: choice === step.actorId, explanation: `${state.actors.find((actor) => actor.id === step.actorId)!.label} handles “${step.label}” in this stated system. ${step.reason} A different public job does not automatically include this power.` };
  if (state.action === "next-step") return { accepted: choice === facts.nextId, explanation: `After “${step.label}”, the supplied process lists “${state.steps.find((entry) => entry.id === facts.nextId)!.label}”. ${step.reason} A proposal is not already an implemented rule.` };
  if (state.action === "find-block") { const blocked = state.steps.find((entry) => entry.id === facts.blockedId); return { accepted: choice === (facts.blockedId ?? "not-blocked"), explanation: blocked ? `The first unmet prerequisite is at “${blocked.label}”. ${blocked.reason}${blocked.needsApproval ? ` Recorded approval: ${facts.approved ? "a majority voted to approve" : "a majority did not vote to approve"}.` : ""}` : "Every prerequisite stated for this supplied process is met. That does not establish compliance with any additional rules in another jurisdiction." }; }
  if (state.action === "count-vote") return { accepted: facts.winnerIds!.length ? facts.winnerIds!.includes(choice) : choice === "no-single-winner", explanation: `${facts.voteLabels.join("; ")}. There are ${facts.totalVotes} valid votes and ${facts.uncastVotes} eligible people who did not cast one. ${state.vote.method === "plurality" ? "The supplied rule requires the most votes, with no unresolved tie." : "The supplied rule requires more than half the valid votes, not merely the largest pile."} ${facts.winnerLabels!.length ? `${facts.winnerLabels!.join(" and ")} meets it.` : "No single option meets it; use the stated tie or further-decision procedure."}` };
  if (state.action === "match-purpose") return { accepted: choice === state.scenario.primaryPurpose, explanation: `In this scenario, the stated aim is ${purposes[state.scenario.primaryPurpose!].toLowerCase()}. ${state.scenario.description} ${step.reason} A preference alone is different from this stated public reason.` };
  if (state.action === "compare-policy") return { accepted: facts.fittingPolicyIds!.length ? facts.fittingPolicyIds!.includes(choice) : choice === "none-fits", explanation: `${facts.policyLabels!.join("; ")}. The stated criteria are at most ${state.policy!.budget} practice credits, at most ${state.policy!.maxWaitDays} days, and step-free access. ${facts.fittingPolicyIds!.length ? "Only proposals satisfying all three are eligible; other trade-offs still need discussion." : "No proposal meets all three; revise the proposal or openly reconsider a criterion."}` };
  if (state.action === "match-provision") { const provision = state.provisions!.find((entry) => entry.id === state.scenario.provisionId)!; return { accepted: choice === provision.id, explanation: `The scenario “${state.scenario.description}” connects to ${provision.label}. Read its unchanged text: “${provision.original}” ${step.reason} The scenario interpretation is separate from the original wording and is not individual legal advice.` }; }
  if (state.action === "follow-rule") { const option = state.actions!.find((entry) => entry.id === choice)!; return { accepted: option.followsRule, explanation: `${option.label}: ${option.reason} Check this action against the stated rule, rather than against whether it is your favourite.` }; }
  const option = state.participation!.find((entry) => entry.id === choice)!;
  return { accepted: option.accessible && option.publicRecord && option.acceptsDissent, explanation: `For “${state.title}”, the stated participation criteria are accessible contributions, a record of reasons and permission to dissent. “${option.label}” ${option.accessible && option.publicRecord && option.acceptsDissent ? "meets all three" : "does not meet all three"}. Agreement is not required before someone's contribution can be heard and recorded.` };
}
const beat = z.object({ id: z.string().min(1), caption: text, why: text.optional(), state: chronoCivicStateSchema }).strict();
const task = z.object({ presentation: chronoTaskPresentationSchema.optional(), id: z.string().min(1), action, prompt: text, state: chronoCivicStateSchema, hints: z.tuple([text, text]) }).strict().superRefine((entry, ctx) => {
  if (entry.state.view !== "setup" || entry.action !== entry.state.action) ctx.addIssue({ code: "custom", message: "Civic tasks must hide derived decisions and match their action" });
});
export const chronoCivicModelSchema = z.object({
  kind: z.literal("chrono-civic-process"), construct: text, beats: z.array(beat).min(2).max(6), guided: task, fresh: task,
  misconception: z.object({ name: z.literal("ignoring-stated-rules"), claim: text, explanation: text, reteach: z.array(beat).min(1).max(3) }).strict(),
}).strict().superRefine((model, ctx) => {
  if (!model.beats.some((entry) => entry.why)) ctx.addIssue({ code: "custom", message: "A civic model needs an explanation" });
  if (model.beats.some((entry) => entry.state.scenario.description === model.fresh.state.scenario.description)) ctx.addIssue({ code: "custom", message: "Fresh civic work must use a different scenario" });
});
export type ChronoCivicModel = z.infer<typeof chronoCivicModelSchema>;
export interface ChronoCivicExample { construct: string; point: string; demo: ChronoCivicState; guided: ChronoCivicState; fresh: ChronoCivicState }
export function generateChronoCivicModel(example: ChronoCivicExample): ChronoCivicModel {
  const demo = chronoCivicStateSchema.parse(example.demo);
  const option = chronoCivicChoices(demo).find((entry) => chronoCivicFeedback(demo, entry.id).accepted)!;
  const explanation = chronoCivicFeedback(demo, option.id).explanation;
  const step = demo.steps.find((entry) => entry.id === demo.scenario.stepId)!;
  const otherActor = demo.actors.find((entry) => entry.id !== step.actorId)!;
  const fewerVotes = [...demo.vote.options].sort((a, b) => a.votes - b.votes)[0]!;
  const misconception = demo.action === "count-vote" ? `“${fewerVotes.label}” must win because I prefer it, even though it received only ${fewerVotes.votes} votes.`
    : demo.action === "match-actor" ? `“${otherActor.label}” can take over “${step.label}” because all helpers or public bodies have the same job.`
    : demo.action === "find-block" ? "This bill can go straight to implementation even when a required legislative step has not been completed."
    : demo.action === "next-step" ? `Once we have an idea for “${demo.title}”, we can skip discussion and start implementing it.`
    : demo.action === "match-purpose" ? `The rule in “${demo.title}” has no stated reason; it is only someone's preference.`
    : demo.action === "match-provision" ? "A government official may ban peaceful criticism simply because the official dislikes the opinion."
    : demo.action === "compare-policy" ? "The cheapest route must meet the stated access goal, even if it has only stairs."
    : demo.action === "follow-rule" ? "Because I want a go, I can take your turn and still follow our turn-taking rule."
    : `In “${demo.title}”, only people who agree with me need a turn or a place in the record.`;
  const taskFor = (id: string, state: ChronoCivicState) => ({ id, action: state.action, state: { ...state, view: "setup" },
    prompt: `${state.scenario.description} ${state.action === "match-actor" ? state.languageStyle === "early" ? "Who has the job that helps here?" : "Which named person or body has the stated job or authority here?" : state.action === "next-step" ? state.languageStyle === "early" ? "What comes next in this plan?" : "Which step comes next in the supplied process?" : state.action === "find-block" ? "At which step does the first unmet prerequisite stop this proposal?" : state.action === "count-vote" ? state.languageStyle === "early" ? "Which choice got the most votes?" : `Who wins under this fictional ${state.vote.method === "plurality" ? "most-votes" : "more-than-half"} voting rule?` : state.action === "match-purpose" ? state.languageStyle === "early" ? "What does this rule help us do?" : "Which stated purpose explains this rule in this case?" : state.action === "compare-policy" ? "Which proposal meets all the stated budget, time and access criteria?" : state.action === "match-provision" ? "Which supplied provision addresses this activity or claim?" : state.action === "follow-rule" ? "Which action follows the rule?" : state.languageStyle === "early" ? "Which plan lets everyone join in and share an idea?" : "Which participation plan meets all the stated access, record and dissent criteria?"}`,
    hints: state.languageStyle === "early" ? ["Use the jobs and rules shown in this story.", "Check what happened in the story, not just which choice you like."] as [string, string] : ["Read this case's stated system; do not assume every country or community uses the same rules.", "Check the supplied jobs, prerequisites or criteria, not merely which choice you personally prefer."] as [string, string],
  });
  return chronoCivicModelSchema.parse({ kind: "chrono-civic-process", construct: example.construct,
    beats: [{ id: "scope", caption: `${demo.context} ${demo.languageStyle === "early" ? "" : `Scope: ${demo.jurisdiction}. `}${demo.scenario.description}`, state: { ...demo, view: "setup" } }, { id: "trace", caption: explanation, why: example.point, state: { ...demo, view: "decision" } }],
    guided: taskFor("guided", example.guided), fresh: taskFor("fresh", example.fresh),
    misconception: { name: "ignoring-stated-rules", claim: `Someone says: “${misconception}” Is that right?`, explanation, reteach: [{ id: "check-authority", caption: explanation, why: example.point, state: { ...demo, view: "process" } }] },
  });
}
