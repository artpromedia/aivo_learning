import { z } from "zod";
import { runDebugTests } from "./pixel-debug-test.js";
import type { PixelInstruction } from "./pixel-text-trace.js";

const name = z.string().regex(/^[a-z][a-z0-9-]{0,31}$/);
const field = z.enum(["factor", "offset", "label", "token"]);
const token = z.string().regex(/^DEMO-[A-Z0-9-]{1,12}$/).nullable();
const artifactSchema = z.object({ factor: z.number().int().min(-5).max(5), offset: z.number().int().min(-20).max(20), label: name, token }).strict();
const patch = z.discriminatedUnion("field", [
  z.object({ field: z.literal("factor"), value: z.number().int().min(-5).max(5) }).strict(),
  z.object({ field: z.literal("offset"), value: z.number().int().min(-20).max(20) }).strict(),
  z.object({ field: z.literal("label"), value: name }).strict(),
  z.object({ field: z.literal("token"), value: token }).strict(),
]);
const criterion = z.object({ id: name, input: z.number().int().min(-10).max(10), expected: z.number().int().min(-100).max(100) }).strict();
const task = z.object({ id: name, requirement: name, owner: name, status: z.enum(["todo", "doing", "done"]), blockedBy: z.array(name).max(4) }).strict();
const planChange = z.discriminatedUnion("type", [
  z.object({ type: z.literal("revise"), criterion: name, expected: z.number().int().min(-100).max(100) }).strict(),
  z.object({ type: z.literal("move"), task: name, status: z.enum(["todo", "doing", "done"]) }).strict(),
  z.object({ type: z.literal("assign"), task: name, owner: name }).strict(),
]);
export const changeProgramSchema = z.object({
  synthetic: z.literal(true), caseId: name, baseVersion: name, artifact: artifactSchema,
  requirements: z.array(z.object({ id: name, criteria: z.array(criterion).min(1).max(2) }).strict()).min(1).max(4),
  commits: z.array(z.object({ id: name, parent: name, author: name, reason: z.enum(["record-need", "add-feature", "fix-boundary", "rename", "busywork"]), requirements: z.array(name).max(4), patches: z.array(patch).max(3) }).strict()).max(4),
  tests: z.array(name).max(8), dependencies: z.array(z.object({ id: name, required: z.number().int().min(1).max(3), installed: z.number().int().min(1).max(3).nullable() }).strict()).max(4),
  tasks: z.array(task).max(4),
  action: z.discriminatedUnion("type", [
    z.object({ type: z.literal("history"), inspect: field, policy: z.enum(["last-change", "last-mention"]) }).strict(),
    z.object({ type: z.literal("review"), policy: z.enum(["strict", "selected-only"]) }).strict(),
    z.object({ type: z.literal("build") }).strict(),
    z.object({ type: z.literal("merge"), left: z.array(patch).max(4), right: z.array(patch).max(4), policy: z.enum(["three-way", "last-writer", "discard-right"]), resolutions: z.array(z.object({ field, side: z.enum(["left", "right"]) }).strict()).max(4) }).strict(),
    z.object({ type: z.literal("plan"), changes: z.array(planChange).max(6), policy: z.enum(["reopen", "keep-complete"]) }).strict(),
    z.object({ type: z.literal("release"), operations: z.array(z.enum(["release", "rollback"])).min(1).max(4) }).strict(),
  ]),
}).strict().superRefine((p, ctx) => {
  const reqs = new Set(p.requirements.map(r => r.id)), criteria = p.requirements.flatMap(r => r.criteria.map(c => c.id)), tasks = new Set(p.tasks.map(t => t.id));
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  if (reqs.size !== p.requirements.length || new Set(criteria).size !== criteria.length || tasks.size !== p.tasks.length || new Set(p.tests).size !== p.tests.length || new Set(p.dependencies.map(d => d.id)).size !== p.dependencies.length) issue("Unique requirement, criterion, task, test and dependency identities required");
  if (p.tests.some(t => !criteria.includes(t)) || p.tasks.some(t => !reqs.has(t.requirement) || t.blockedBy.some(id => !tasks.has(id) || id === t.id))) issue("Known criterion and task references required");
  const versions = new Set([p.baseVersion]); let parent = p.baseVersion;
  for (const c of p.commits) {
    if (c.parent !== parent || versions.has(c.id) || c.requirements.some(r => !reqs.has(r)) || new Set(c.requirements).size !== c.requirements.length || new Set(c.patches.map(v => v.field)).size !== c.patches.length) issue("Linear unique commit ancestry, patch fields and known requirement links required");
    versions.add(c.id); parent = c.id;
  }
  const visiting = new Set<string>(), visited = new Set<string>();
  const visit = (id: string): boolean => { if (visiting.has(id)) return true; if (visited.has(id)) return false; visiting.add(id); if (p.tasks.find(t => t.id === id)?.blockedBy.some(visit)) return true; visiting.delete(id); visited.add(id); return false; };
  if (p.tasks.some(t => visit(t.id))) issue("Task dependencies must be acyclic");
  const a = p.action;
  if (a.type === "merge" && [a.left, a.right, a.resolutions].some(v => new Set(v.map(x => x.field)).size !== v.length)) issue("Unique fields per branch and resolution required");
  if (a.type === "plan" && a.changes.some(c => c.type === "revise" ? !criteria.includes(c.criterion) : !tasks.has(c.task))) issue("Known plan-change references required");
});
export type ChangeProgram = z.infer<typeof changeProgramSchema>;
type Artifact = z.infer<typeof artifactSchema>;
type Patch = z.infer<typeof patch>;
const atom = z.union([z.string(), z.number().finite(), z.null()]);
export const changeSnapshotSchema = z.object({
  result: z.string().nullable(), event: z.string().nullable(), artifact: artifactSchema.nullable(),
  history: z.array(z.object({ commit: z.string(), author: z.string(), reason: z.string(), requirements: z.array(z.string()), changes: z.array(z.object({ field, before: atom, after: atom }).strict()), substantive: z.boolean() }).strict()).max(4),
  blame: z.array(z.object({ field, commit: z.string() }).strict()).max(4),
  checks: z.array(z.object({ criterion: z.string(), requirement: z.string(), input: z.number(), expected: z.number(), actual: z.number().nullable(), matches: z.boolean(), selected: z.boolean() }).strict()).max(8),
  findings: z.array(z.object({ kind: z.enum(["secret", "dependency", "coverage", "criterion"]), subject: z.string() }).strict()).max(32),
  conflicts: z.array(field).max(4), tasks: z.array(task).max(4),
  delivery: z.object({ current: z.string(), previous: z.string().nullable(), artifact: artifactSchema, events: z.array(z.object({ operation: z.string(), version: z.string(), applied: z.boolean() }).strict()).max(4) }).strict().nullable(),
  facts: z.array(z.object({ subject: z.string(), outcome: z.string() }).strict()).max(24),
}).strict();
export type ChangeSnapshot = z.infer<typeof changeSnapshotSchema>;
function apply(a: Artifact, p: Patch): void {
  switch (p.field) { case "factor": a.factor = p.value; break; case "offset": a.offset = p.value; break; case "label": a.label = p.value; break; case "token": a.token = p.value; }
}
export function runChangeReview(value: ChangeProgram, budget = 1024) {
  const p = changeProgramSchema.parse(value);
  if (!Number.isInteger(budget) || budget < 1 || budget > 8192) throw new RangeError("Invalid change simulation budget");
  let work = 0;
  const tick = (n = 1) => { work += n; if (work > budget) throw new RangeError("Change simulation budget exhausted"); };
  const initial: ChangeSnapshot = { result: null, event: null, artifact: null, history: [], blame: [], checks: [], findings: [], conflicts: [], tasks: [], delivery: null, facts: [] };
  const state = structuredClone(initial), trace: ChangeSnapshot[] = [], artifact = structuredClone(p.artifact), requirements = structuredClone(p.requirements);
  const emit = (event: string) => { tick(); state.event = event; trace.push(structuredClone(state)); };
  const fields = ["factor", "offset", "label", "token"] as const, origins = new Map(fields.map(f => [f, p.baseVersion]));
  const secrets = new Set<string>(artifact.token === null ? [] : [p.baseVersion]);
  for (const c of p.commits) {
    const changes: ChangeSnapshot["history"][number]["changes"] = [];
    for (const patch of c.patches) {
      tick(); const before = artifact[patch.field]; apply(artifact, patch);
      if (before !== artifact[patch.field]) { changes.push({ field: patch.field, before: patch.field === "token" && before !== null ? "DEMO-[hidden]" : before, after: patch.field === "token" && artifact.token !== null ? "DEMO-[hidden]" : artifact[patch.field] }); origins.set(patch.field, c.id); }
      if (patch.field === "token" && patch.value !== null) secrets.add(c.id);
    }
    state.history.push({ commit: c.id, author: c.author, reason: c.reason, requirements: [...c.requirements], changes, substantive: changes.length > 0 });
  }
  state.artifact = structuredClone(artifact); state.blame = fields.map(field => ({ field, commit: origins.get(field)! }));
  emit("replay typed diffs; no-op commits do not change provenance");
  let planBlocked = 0, reopened = 0, merged = 0;
  const check = () => {
    const cases = requirements.flatMap(r => r.criteria.map(c => ({ id: c.id, inputs: [c.input], expected: [c.expected] })));
    tick(cases.length * 8);
    const instructions: PixelInstruction[] = [{ op: "print", value: { type: "binary", operator: "add", left: { type: "binary", operator: "multiply", left: { type: "input", index: 0 }, right: { type: "literal", value: artifact.factor } }, right: { type: "literal", value: artifact.offset } } }];
    const results = runDebugTests({ instructions, cases }, 40);
    state.checks = results.cases.map((c, i) => ({ criterion: c.id, requirement: requirements.find(r => r.criteria.some(v => v.id === c.id))!.id, input: cases[i]!.inputs[0]!, expected: cases[i]!.expected[0]!, actual: typeof c.actual[0] === "number" ? c.actual[0] : null, matches: c.passed, selected: p.tests.includes(c.id) }));
  };
  if (p.action.type === "merge") {
    const a = p.action, base = structuredClone(artifact), left = structuredClone(base), right = structuredClone(base);
    a.left.forEach(v => { tick(); apply(left, v); }); a.right.forEach(v => { tick(); apply(right, v); });
    if (left.token !== null && left.token !== base.token) secrets.add("left contribution");
    if (right.token !== null && right.token !== base.token) secrets.add("right contribution");
    for (const f of fields) {
      tick(); const l = left[f] !== base[f], r = a.policy !== "discard-right" && right[f] !== base[f], conflict = l && r && left[f] !== right[f];
      const resolution = a.resolutions.find(v => v.field === f);
      if (resolution && !conflict) throw new TypeError("Resolve only a computed conflicting field");
      if (conflict && a.policy === "three-way" && !resolution) { state.conflicts.push(f); continue; }
      const source = resolution?.side === "left" ? left : resolution?.side === "right" ? right : r ? right : left;
      if (l || r) { apply(artifact, { field: f, value: source[f] } as Patch); origins.set(f, source === left ? "left contribution" : "right contribution"); merged++; }
    }
  }
  state.tasks = structuredClone(p.tasks);
  if (p.action.type === "plan") for (const change of p.action.changes) {
    tick();
    if (change.type === "revise") {
      const req = requirements.find(r => r.criteria.some(c => c.id === change.criterion))!, criterion = req.criteria.find(c => c.id === change.criterion)!;
      if (criterion.expected !== change.expected && p.action.policy === "reopen") for (const task of state.tasks.filter(t => t.requirement === req.id && t.status === "done")) { task.status = "todo"; reopened++; }
      if (p.action.policy === "reopen") for (let i = 0; i < state.tasks.length; i++) for (const task of state.tasks) {
        tick(); if (task.status === "done" && task.blockedBy.some(id => state.tasks.find(t => t.id === id)!.status !== "done")) { task.status = "todo"; reopened++; }
      }
      criterion.expected = change.expected;
    } else {
      const task = state.tasks.find(t => t.id === change.task)!;
      if (change.type === "assign") task.owner = change.owner;
      else if (change.status === "done") { check(); if (task.blockedBy.some(id => state.tasks.find(t => t.id === id)!.status !== "done") || state.checks.some(c => c.requirement === task.requirement && !c.matches)) planBlocked++; else task.status = "done"; }
      else task.status = change.status;
    }
  }
  check();
  for (const subject of secrets) state.findings.push({ kind: "secret", subject });
  if (artifact.token !== null && secrets.size === 0) state.findings.push({ kind: "secret", subject: "merged artifact" });
  p.dependencies.forEach(d => { tick(); if (d.installed !== d.required) state.findings.push({ kind: "dependency", subject: d.id }); });
  state.checks.forEach(c => { if (!c.matches) state.findings.push({ kind: "criterion", subject: c.criterion }); if (!c.selected) state.findings.push({ kind: "coverage", subject: c.criterion }); });
  state.artifact = structuredClone(artifact);
  state.blame = fields.map(field => ({ field, commit: origins.get(field)! }));
  state.facts = [{ subject: "artifact rule", outcome: `y=${artifact.factor}x+${artifact.offset}` }, { subject: "evidence limit", outcome: "These checks describe the artifact, not anyone's skill or participation." }];
  emit("rerun criteria through the bounded fixture interpreter");
  const selected = state.checks.filter(c => c.selected), matching = selected.filter(c => c.matches).length, missing = state.checks.length - selected.length;
  const strictAccept = state.findings.length === 0 && state.conflicts.length === 0 && selected.length > 0;
  let result: string;
  const a = p.action;
  if (a.type === "history") {
    const origin = a.policy === "last-mention" ? [...p.commits].reverse().find(c => c.patches.some(v => v.field === a.inspect))?.id ?? p.baseVersion : origins.get(a.inspect)!;
    const edited = state.history.filter(c => c.substantive), linked = edited.filter(c => c.requirements.length > 0).length;
    result = `${a.inspect} from ${origin}; edits ${edited.length}; linked ${linked}; empty ${state.history.length - edited.length}`;
    state.facts.push({ subject: "linked intent", outcome: state.history.filter(c => c.commit === origin).map(c => `${c.reason}: ${c.requirements.join(", ") || "no requirement links"}`).join("") || "base artifact" });
  } else if (a.type === "merge") result = `conflicts ${state.conflicts.join(",") || "none"}; merged ${merged}; offset ${artifact.offset}`;
  else if (a.type === "plan") result = `todo ${state.tasks.filter(t => t.status === "todo").length}; doing ${state.tasks.filter(t => t.status === "doing").length}; done ${state.tasks.filter(t => t.status === "done").length}; blocked ${planBlocked}; reopened ${reopened}`;
  else if (a.type === "build") result = `build ${strictAccept ? "ready" : "blocked"}; findings ${state.findings.length}; checks ${matching}/${selected.length}`;
  else if (a.type === "release") {
    const candidate = p.commits.at(-1)?.id ?? p.baseVersion;
    state.delivery = { current: p.baseVersion, previous: null, artifact: structuredClone(p.artifact), events: [] };
    let previousArtifact: Artifact | null = null;
    for (const operation of a.operations) {
      tick(); let applied = false;
      if (operation === "release" && strictAccept && state.delivery.current !== candidate) { state.delivery.previous = state.delivery.current; previousArtifact = structuredClone(state.delivery.artifact); state.delivery.current = candidate; state.delivery.artifact = structuredClone(artifact); applied = true; }
      if (operation === "rollback" && state.delivery.previous !== null && previousArtifact !== null) { state.delivery.current = state.delivery.previous; state.delivery.artifact = structuredClone(previousArtifact); state.delivery.previous = null; previousArtifact = null; applied = true; }
      state.delivery.events.push({ operation, version: state.delivery.current, applied });
    }
    result = `at ${state.delivery.current}; delivered ${state.delivery.events.filter(e => e.operation === "release" && e.applied).length}; restored ${state.delivery.events.filter(e => e.operation === "rollback" && e.applied).length}`;
  } else {
    const unsafe = a.policy === "selected-only", accept = unsafe ? selected.length > 0 && matching === selected.length : strictAccept;
    result = `${unsafe ? "unsafe " : ""}${accept ? "accept" : "revise"}; checks ${matching}/${selected.length}; missing ${missing}; findings ${state.findings.length}`;
  }
  state.result = `${p.caseId}: ${result}`; emit("record isolated review and delivery decisions");
  return { initial, trace, final: structuredClone(state), work };
}
export type ChangeMisconception = "commit-count-is-progress" | "message-is-a-trail" | "single-case-is-enough" | "drop-review-tests" | "ignore-dependency" | "partial-dependency-fix" | "last-writer-wins" | "discard-contribution" | "stale-completion" | "ignore-user-change" | "delivery-is-recovery" | "rollback-without-release";
export function changeCounterfactuals(p: ChangeProgram): { misconception: ChangeMisconception; program: ChangeProgram }[] {
  const x = structuredClone(p), y = structuredClone(p); let names: [ChangeMisconception, ChangeMisconception];
  if (x.action.type === "history" && y.action.type === "history") { x.action.policy = "last-mention"; y.commits.forEach(c => { c.requirements = []; }); names = ["commit-count-is-progress", "message-is-a-trail"]; }
  else if (x.action.type === "merge" && y.action.type === "merge") { x.action.policy = "last-writer"; y.action.policy = "discard-right"; names = ["last-writer-wins", "discard-contribution"]; }
  else if (x.action.type === "plan" && y.action.type === "plan") { x.action.policy = "keep-complete"; y.action.changes = []; names = ["stale-completion", "ignore-user-change"]; }
  else if (x.action.type === "release" && y.action.type === "release") { x.action.operations = ["release"]; y.action.operations = ["rollback"]; names = ["delivery-is-recovery", "rollback-without-release"]; }
  else if (x.action.type === "build" && y.action.type === "build") { x.dependencies.forEach(d => { d.installed = d.required; }); y.dependencies.forEach((d, i) => { d.installed = i === y.dependencies.length - 1 ? null : d.required; }); names = ["ignore-dependency", "partial-dependency-fix"]; }
  else { x.action = { type: "review", policy: "selected-only" }; x.tests = p.tests.slice(-1); y.action = { type: "review", policy: "selected-only" }; y.tests = []; names = ["single-case-is-enough", "drop-review-tests"]; }
  return [{ misconception: names[0], program: x }, { misconception: names[1], program: y }];
}
