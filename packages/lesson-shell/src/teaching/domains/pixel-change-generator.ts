import { runChangeReview, changeCounterfactuals, type ChangeProgram, type ChangeMisconception } from "./pixel-change-review.js";
import { changeReviewModelSchema, deriveChangeState, changeAnswer, changeClaimHolds, type ChangeModel, type ChangeState } from "./pixel-change-model.js";
import { CHANGE_FOCUSES, CHANGE_SCENARIOS, changeProgram, type ChangeFocus, type ChangeScenario } from "./pixel-change-scenarios.js";
import { pixelChoicePosition } from "./pixel-copy.js";
import { normalizePixelAnswer } from "./pixel-grid-generator.js";
import type { PixelSpec } from "./pixel-topic-map.js";

const copy: Record<ChangeFocus, { title: string; rule: string; prompt: string }> = {
  "user-plan": { title: "Let a user revise a plan", rule: "A changed criterion can reopen completed work. Check dependencies before marking the next task done.", prompt: "What happens to this board after the changed user request?" },
  "linked-history": { title: "Show why a change exists", rule: "Follow changed fields to their commit and linked need. An empty commit does not change the field.", prompt: "Which recorded change explains the current offset?" },
  "checked-feedback": { title: "Turn feedback into a checked change", rule: "Apply the change, then rerun the linked checks. A description alone is not evidence that behavior changed.", prompt: "What review result follows from the changed artifact and its acceptance checks?" },
  "task-board": { title: "Keep changing work visible", rule: "Reopen work when its criterion changes. Show ownership and blocked dependencies without judging anyone's skill.", prompt: "Which task states follow from the revised criteria and dependency checks?" },
  "change-trail": { title: "Leave a useful change trail", rule: "Record actual diffs, linked needs and reasons. A commit count alone does not explain an artifact.", prompt: "Which commit and linked edits explain this artifact field?" },
  "merge-contributions": { title: "Combine typed contributions", rule: "Conflicting edits need an explicit resolution. Do not silently discard another contribution.", prompt: "Which fields conflict, and which independent edits can be combined?" },
  "prototype-check": { title: "Check a small working version", rule: "A prototype must run its stated criteria. Accepting this toy contract does not certify a whole product.", prompt: "What do the prototype's linked checks and review gates show?" },
  "dependency-build": { title: "Coordinate a reproducible build", rule: "Declared dependencies must match installed versions. More commits cannot repair a missing dependency.", prompt: "What build result follows from these dependency versions and artifact checks?" },
  "decision-record": { title: "Link a recorded design decision", rule: "Connect a typed reason and changed field to a requirement. Human review still judges the quality of the rationale.", prompt: "Which linked change records why the current field exists?" },
  "release-recovery": { title: "Deliver and safely restore a version", rule: "Release only after the fixture gates clear. A rollback restores the previous version, not an arbitrary new one.", prompt: "Which version remains after the isolated release and rollback operations?" },
  "meaningful-history": { title: "Keep history understandable", rule: "Distinguish actual edits from empty commits. Trace linked requirements rather than treating activity as progress.", prompt: "What does the computed diff history establish about this field?" },
  "criteria-coverage": { title: "Tie checks to requirements", rule: "Link each acceptance criterion to a test. A few matching checks do not cover every advertised behavior.", prompt: "What review decision follows from the complete criteria and declared test links?" },
  "regression-review": { title: "Check a feature for side effects", rule: "Rerun old behavior as well as new behavior. A new feature does not excuse an observed regression.", prompt: "Which review result includes the old criterion and the new feature checks?" },
  "review-evidence": { title: "Review with usable evidence", rule: "Inspect history as well as current files. Removing a pretend token later does not remove it from history.", prompt: "What do the checks and synthetic secret findings require this reviewer to do?" },
  "build-story": { title: "Describe changes with a visible trail", rule: "Show what changed and the need it links to. Empty commits do not change the program.", prompt: "Which change explains this part, and how many edits have linked needs?" },
};
const feedback: Record<ChangeMisconception, string> = {
  "commit-count-is-progress": "That assigns the field to its latest mention, even when the commit changes nothing.",
  "message-is-a-trail": "That removes requirement links from the recorded changes.",
  "single-case-is-enough": "That uses one test and bypasses the full review gates.",
  "drop-review-tests": "That removes the review tests instead of checking the artifact.",
  "ignore-dependency": "That substitutes repaired dependency versions for the given build state.",
  "partial-dependency-fix": "That repairs only part of the dependency build state.",
  "last-writer-wins": "That silently overwrites a conflicting contribution.",
  "discard-contribution": "That discards the right contribution instead of comparing both branches.",
  "stale-completion": "That leaves work completed after its acceptance criterion changes.",
  "ignore-user-change": "That ignores the user's revised plan.",
  "delivery-is-recovery": "That delivers a version but omits the requested rollback.",
  "rollback-without-release": "That requests a rollback without first recording a release.",
};
export function changeState(program: ChangeProgram, cursor = 0): ChangeState {
  const raw = { change: "project" as const, program, cursor }; return { ...raw, derived: deriveChangeState(raw) };
}
function taskFor(s: ChangeScenario, focus: ChangeFocus, segmentId: string, id: string): ChangeModel["guided"] {
  const program = changeProgram(s, focus), state = changeState(program), actual = changeAnswer(state), correct = pixelChoicePosition(segmentId, id);
  const choices: { label: string; feedback?: string }[] = changeCounterfactuals(program).map(c => ({ label: runChangeReview(c.program).final.result!, feedback: `${feedback[c.misconception]} Follow the project rules.` }));
  choices.splice(correct, 0, { label: actual });
  return { id, state, ask: "result", prompt: copy[focus].prompt, choices, correct, hints: [copy[focus].rule], right: `Yes. The project gives ${actual}. ${copy[focus].rule}` };
}
export function generateChangeReviewModel(spec: PixelSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): ChangeModel | null {
  if (!CHANGE_FOCUSES.includes(spec.focus as ChangeFocus) || !CHANGE_SCENARIOS.some(s => s.id === spec.scenario)) return null;
  const focus = spec.focus as ChangeFocus, c = copy[focus], excluded = new Set([...avoid].map(normalizePixelAnswer));
  const pool = [...CHANGE_SCENARIOS].sort((a, b) => Number(b.id === spec.scenario) - Number(a.id === spec.scenario));
  for (const demo of pool) {
    const program = changeProgram(demo, focus), run = runChangeReview(program), changed = changeCounterfactuals(program)[0]!, bad = runChangeReview(changed.program);
    if ([run, bad].some(r => r.trace.some(t => t.result !== null && excluded.has(normalizePixelAnswer(t.result))))) continue;
    for (const a of pool.filter(s => s.id !== demo.id)) for (const b of pool.filter(s => s.id !== demo.id && s.id !== a.id)) {
      const guided = taskFor(a, focus, segmentId, "change-guided"), fresh = taskFor(b, focus, segmentId, "change-fresh");
      if ([guided, fresh].some(t => t.choices.some(v => excluded.has(normalizePixelAnswer(v.label))))) continue;
      const state = changeState(program), explanation = `${feedback[changed.misconception]} The changed project gives ${bad.final.result}. The original gives ${run.final.result}.`;
      const model: ChangeModel = { kind: "change_review", family: "C13", focus, construct: c.title,
        beats: Array.from({ length: run.trace.length + 1 }, (_, cursor) => ({ id: `change-model-${cursor}`, state: changeState(program, cursor), caption: cursor === 0 ? `Project only. ${c.rule}` : `Project trace: ${run.trace[cursor - 1]!.event}.`, ...(cursor === run.trace.length ? { why: c.rule } : {}) })),
        guided, misconception: { id: "change-check", prompt: `${feedback[changed.misconception]} Would that change leave the simulated result unchanged?`, state, claim: { type: "ignore-change", params: {} }, claimHolds: changeClaimHolds(state, { type: "ignore-change", params: {} }), feedbackYes: explanation, feedbackNo: `Right. ${explanation}`,
          reteach: [{ id: "change-changed", state: changeState(changed.program, bad.trace.length), caption: `Changed project: ${bad.final.result}.` }, { id: "change-original", state: changeState(program, run.trace.length), caption: `Original project: ${run.final.result}.`, why: "Synthetic changes only. No real repository, package install, publication or deployment occurs. Checks do not establish individual skill." }], fresh } };
      const parsed = changeReviewModelSchema.safeParse(model); if (parsed.success) return parsed.data;
    }
  }
  return null;
}
