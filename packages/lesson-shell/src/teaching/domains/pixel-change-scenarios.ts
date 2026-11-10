import type { ChangeProgram } from "./pixel-change-review.js";

export const CHANGE_FOCUSES = ["user-plan", "linked-history", "checked-feedback", "task-board", "change-trail", "merge-contributions", "prototype-check", "dependency-build", "decision-record", "release-recovery", "meaningful-history", "criteria-coverage", "regression-review", "review-evidence", "build-story"] as const;
export type ChangeFocus = typeof CHANGE_FOCUSES[number];
export const CHANGE_SCENARIOS = [
  { id: "lab-project", prefix: "lab", amount: 2 }, { id: "pond-project", prefix: "pond", amount: 4 },
  { id: "dune-project", prefix: "dune", amount: 6 }, { id: "glen-project", prefix: "glen", amount: 8 },
] as const;
export type ChangeScenario = typeof CHANGE_SCENARIOS[number];
export function changeProgram(s: ChangeScenario, focus: ChangeFocus): ChangeProgram {
  const id = (x: string) => `${s.prefix}-${x}`, history = ["linked-history", "change-trail", "decision-record", "meaningful-history", "build-story"].includes(focus), plan = focus === "user-plan" || focus === "task-board";
  const p: ChangeProgram = { synthetic: true, caseId: s.prefix, baseVersion: id("base"), artifact: { factor: 1, offset: 0, label: id("counter"), token: null },
    requirements: [{ id: id("need"), criteria: [{ id: id("zero"), input: 0, expected: s.amount }] }, { id: id("feature"), criteria: [{ id: id("one"), input: 1, expected: s.amount + 2 }, { id: id("two"), input: 2, expected: s.amount + 4 }] }],
    commits: [{ id: id("c1"), parent: id("base"), author: "maker-a", reason: "record-need", requirements: [id("need")], patches: [{ field: "offset", value: s.amount }] }, { id: id("c2"), parent: id("c1"), author: "maker-b", reason: "add-feature", requirements: [id("feature")], patches: [{ field: "factor", value: 2 }] }, { id: id("c3"), parent: id("c2"), author: "maker-a", reason: "busywork", requirements: [id("need")], patches: [{ field: "offset", value: s.amount }] }],
    tests: [id("zero"), id("one"), id("two")], dependencies: [{ id: id("format"), required: 1, installed: 1 }, { id: id("runtime"), required: 2, installed: 2 }],
    tasks: [{ id: id("task-a"), requirement: id("need"), owner: "maker-a", status: "done", blockedBy: [] }, { id: id("task-b"), requirement: id("feature"), owner: "maker-b", status: "doing", blockedBy: [id("task-a")] }],
    action: { type: "review", policy: "strict" } };
  if (history) p.action = { type: "history", inspect: "offset", policy: "last-change" };
  else if (plan) p.action = { type: "plan", policy: "reopen", changes: [{ type: "revise", criterion: id("zero"), expected: s.amount + 1 }, { type: "assign", task: id("task-b"), owner: "maker-c" }, { type: "move", task: id("task-b"), status: "done" }] };
  else if (focus === "merge-contributions") p.action = { type: "merge", left: [{ field: "offset", value: s.amount + 1 }, { field: "factor", value: 3 }], right: [{ field: "offset", value: s.amount + 2 }, { field: "label", value: id("display") }], policy: "three-way", resolutions: [] };
  else if (focus === "dependency-build") { p.action = { type: "build" }; p.dependencies[0]!.installed = null; p.dependencies[1]!.installed = 1; }
  else if (focus === "release-recovery") p.action = { type: "release", operations: ["release", "rollback"] };
  else if (focus === "review-evidence") {
    p.commits[2] = { id: id("c3"), parent: id("c2"), author: "maker-a", reason: "add-feature", requirements: [id("feature")], patches: [{ field: "token", value: "DEMO-EXAMPLE" }] };
    p.commits.push({ id: id("c4"), parent: id("c3"), author: "maker-a", reason: "fix-boundary", requirements: [id("feature")], patches: [{ field: "token", value: null }] });
  } else if (focus === "criteria-coverage") p.tests = [id("zero"), id("one")];
  else if (focus === "regression-review") p.requirements[0]!.criteria[0]!.expected = 0;
  return p;
}
