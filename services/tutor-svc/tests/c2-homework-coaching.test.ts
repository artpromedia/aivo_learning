/**
 * C2 — tutor-svc's side of homework-coaching-action/1 (lib/homework-coaching.ts).
 *
 * Unit tests, no model and no ai-svc: what tutor-svc SUPPLIES as the trusted
 * turn context, and how it CHECKS a coaching block before a reply may be
 * stored or served. The route-level behaviour (with a stubbed ai-svc) is in
 * c2-homework-coaching-route.test.ts.
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LADDER_LINES, parallelExample } from "@aivo/answer-withholding";
import {
  ACTIONS_BY_RUNG,
  ACTIONS_WHEN_TRANSFER_ELIGIBLE,
  COACHING_ACTION_SCHEMA,
  COACHING_ACTIONS,
  COACHING_ADAPTER_VERSION,
  COACHING_SCHEMA_VERSION,
  MAX_PERMITTED_WORK_IDS,
  allowedCoachingActions,
  approvedExamplesFor,
  attemptWorkIds,
  buildCoachingTurnContext,
  checkCoachingAction,
  clientCoaching,
  coachingItemId,
  neutralCoachingCue,
  projectCoachingText,
  readUpstreamCoaching,
  type CoachingAction,
  type CoachingTurnContext,
} from "../src/lib/homework-coaching.js";

const FIXTURE = JSON.parse(
  readFileSync(
    new URL("../../../packages/answer-withholding/fixtures/homework-coaching-contract.json", import.meta.url),
    "utf8",
  ),
);

const ITEM = { itemNumber: "1", text: "What is 6 × 7?", expectedAnswer: "42", choices: null };
const ASSIGNMENT = "22222222-2222-4222-8222-222222222222";
const SESSION = "33333333-3333-4333-8333-333333333333";

function ctx(over: Partial<CoachingTurnContext> = {}): CoachingTurnContext {
  return {
    item_id: coachingItemId({ assignmentId: ASSIGNMENT, sessionId: SESSION, item: ITEM }),
    permitted_work_ids: ["msg-0", "msg-2"],
    hint_ceiling: "prompt",
    response_mode: "text",
    approved_examples: [],
    ...over,
  };
}

function action(c: CoachingTurnContext, over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    action: "ask",
    item_id: c.item_id,
    work_ref: null,
    feedback: "",
    question: "What is the problem asking you to find?",
    example_ref: null,
    ...over,
  };
}

const block = (a: unknown, over: Record<string, unknown> = {}) => ({
  schema_version: COACHING_SCHEMA_VERSION,
  adapter_version: COACHING_ADAPTER_VERSION,
  outcome: "pass",
  source: "model",
  action: a,
  codes: [],
  ...over,
});

describe("C2 coaching contract — pinned to the shared fixture", () => {
  test("versions, schema and actions per hint level match ai-svc's contract file", () => {
    assert.equal(COACHING_SCHEMA_VERSION, FIXTURE.schemaVersion);
    assert.equal(COACHING_ADAPTER_VERSION, FIXTURE.adapterVersion);
    assert.deepEqual(JSON.parse(JSON.stringify(COACHING_ACTION_SCHEMA)), FIXTURE.schema);
    assert.deepEqual(JSON.parse(JSON.stringify(ACTIONS_BY_RUNG)), FIXTURE.actionsByRung);
    assert.deepEqual([...COACHING_ACTIONS], FIXTURE.schema.properties.action.enum);
    // CR-D: what a transfer-eligible turn adds, and the trusted field that marks it.
    assert.deepEqual([...ACTIONS_WHEN_TRANSFER_ELIGIBLE], FIXTURE.transferOnRequest.adds);
    assert.equal(FIXTURE.transferOnRequest.contextField, "transfer_eligible");
    const marked: CoachingTurnContext = { ...ctx(), [FIXTURE.transferOnRequest.contextField]: true };
    for (const rung of Object.keys(FIXTURE.actionsByRung) as Array<CoachingTurnContext["hint_ceiling"]>) {
      const plain = allowedCoachingActions({ ...ctx(), hint_ceiling: rung });
      const eligible = allowedCoachingActions({ ...marked, hint_ceiling: rung });
      assert.deepEqual(eligible, [...plain, ...FIXTURE.transferOnRequest.adds.filter((a: string) => !(plain as string[]).includes(a))], rung);
    }
  });
});

describe("C2 trusted turn context — resolved from stored rows", () => {
  test("the item id names the assignment, the item and the version of its text", () => {
    const id = coachingItemId({ assignmentId: ASSIGNMENT, sessionId: SESSION, item: ITEM });
    assert.match(id, new RegExp(`^hw:${ASSIGNMENT}:1:[0-9a-f]{12}$`));
    assert.match(id, /^[A-Za-z0-9][A-Za-z0-9._:@/-]{0,159}$/, "the id shape ai-svc accepts");
    // Same item, corrected or re-adapted text → another version.
    const edited = coachingItemId({ assignmentId: ASSIGNMENT, sessionId: SESSION, item: { ...ITEM, text: "What is 6 × 8?" } });
    assert.notEqual(edited, id);
    assert.equal(edited.slice(0, -12), id.slice(0, -12));
    // Changed choices are a new version too; another item is another id.
    assert.notEqual(coachingItemId({ assignmentId: ASSIGNMENT, sessionId: SESSION, item: { ...ITEM, choices: ["41", "42"] } }), id);
    assert.notEqual(coachingItemId({ assignmentId: ASSIGNMENT, sessionId: SESSION, item: { ...ITEM, itemNumber: "2" } }), id);
    // No assignment or no current item: a session-scoped id, never a guess.
    assert.equal(coachingItemId({ assignmentId: null, sessionId: SESSION, item: ITEM }), `hw-session:${SESSION}`);
    assert.equal(coachingItemId({ assignmentId: ASSIGNMENT, sessionId: SESSION, item: null }), `hw-session:${SESSION}`);
    // An odd item number cannot break the id shape.
    assert.match(coachingItemId({ assignmentId: ASSIGNMENT, sessionId: SESSION, item: { ...ITEM, itemNumber: "7 b)" } }), /:7_b_:[0-9a-f]{12}$/);
  });

  test("the work ids are the learner's turns on THIS item in this session", () => {
    const messages = [
      { role: "user", content: "help", problemNumber: "1" },
      { role: "assistant", content: "hint", problemNumber: "1" },
      { role: "user", content: "other item", problemNumber: "2" },
      { role: "user", content: "legacy turn" },
      { role: "user", content: "still stuck", problemNumber: 1 },
    ];
    assert.deepEqual([...attemptWorkIds(messages, "1")], [[0, "msg-0"], [4, "msg-4"]]);
    assert.deepEqual([...attemptWorkIds(messages, "2")], [[2, "msg-2"]]);
    assert.deepEqual([...attemptWorkIds(messages, null)], [[3, "msg-3"]]);
    assert.deepEqual([...attemptWorkIds(null, "1")], []);
    const many = Array.from({ length: 20 }, () => ({ role: "user", content: "x", problemNumber: "1" }));
    const ids = [...attemptWorkIds(many, "1").values()];
    assert.equal(ids.length, MAX_PERMITTED_WORK_IDS);
    assert.equal(ids.at(-1), "msg-19", "the newest turns are kept");
  });

  test("a parallel example is approved only at its hint level and only when its outcome differs", () => {
    assert.deepEqual(approvedExamplesFor("reread", ITEM), []);
    assert.deepEqual(approvedExamplesFor("prompt", ITEM), []);
    const [example] = approvedExamplesFor("scaffold", ITEM);
    assert.equal(example!.text, parallelExample(ITEM.text));
    assert.match(example!.id, /^px:[0-9a-f]{12}$/);
    assert.ok(!example!.text.includes("42"));
    assert.deepEqual(approvedExamplesFor("review_chat", ITEM), [example]);
    // No deterministic parallel for a word problem; none without an item.
    assert.deepEqual(approvedExamplesFor("scaffold", { ...ITEM, text: "Name the process plants use to make food." }), []);
    assert.deepEqual(approvedExamplesFor("scaffold", null), []);
  });

  test("the context carries the rung as the hint ceiling and the plan's response mode", () => {
    const built = buildCoachingTurnContext({
      assignmentId: ASSIGNMENT,
      sessionId: SESSION,
      item: ITEM,
      rung: "scaffold",
      responseMode: "partner_assisted",
      workIds: new Map([[4, "msg-4"]]),
    });
    assert.deepEqual(Object.keys(built).sort(), ["approved_examples", "hint_ceiling", "item_id", "permitted_work_ids", "response_mode"]);
    assert.equal(built.hint_ceiling, "scaffold");
    assert.equal(built.response_mode, "partner_assisted");
    assert.deepEqual(built.permitted_work_ids, ["msg-4"]);
    assert.equal(built.approved_examples.length, 1);
    assert.equal(buildCoachingTurnContext({ assignmentId: ASSIGNMENT, sessionId: SESSION, item: ITEM, rung: "prompt", workIds: new Map() }).response_mode, "text");
  });
});

describe("C2 checking an action against the schema and the trusted context", () => {
  test("a valid action is rebuilt from exactly the six schema fields", () => {
    const c = ctx();
    const checked = checkCoachingAction(action(c, { action: "cue", feedback: "You know 6 groups.", work_ref: "msg-2" }), c);
    assert.ok(checked.ok);
    assert.deepEqual(Object.keys(checked.action).sort(), ["action", "example_ref", "feedback", "item_id", "question", "work_ref"]);
  });

  const cases: Array<[string, (c: CoachingTurnContext) => unknown, string, Partial<CoachingTurnContext>?]> = [
    ["not an object", () => "What next?", "schema_violation"],
    ["an array", () => ["ask"], "schema_violation"],
    ["an extra key (a model-authored score)", (c) => action(c, { score: 100 }), "schema_violation"],
    ["an extra key (a model-driven unlock)", (c) => action(c, { unlock_next: true }), "schema_violation"],
    ["a missing key", (c) => { const { example_ref: _drop, ...rest } = action(c); return rest; }, "schema_violation"],
    ["an unknown action", (c) => action(c, { action: "give_answer" }), "schema_violation"],
    ["an empty question", (c) => action(c, { question: "   " }), "schema_violation"],
    ["a question over 220 characters", (c) => action(c, { question: "x".repeat(221) }), "schema_violation"],
    ["feedback over 180 characters", (c) => action(c, { feedback: "y".repeat(181) }), "schema_violation"],
    ["a non-string work_ref", (c) => action(c, { work_ref: 3 }), "schema_violation"],
    ["a forged item id (another item)", (c) => action(c, { item_id: c.item_id.replace(":1:", ":2:") }), "item_mismatch"],
    ["a stale item id (an earlier version)", (c) => action(c, { item_id: `${c.item_id.slice(0, -12)}000000000000` }), "item_mismatch"],
    ["a cue at the re-read level", (c) => action(c, { action: "cue" }), "action_not_allowed_at_hint_level", { hint_ceiling: "reread" }],
    ["a parallel example before its level", (c) => action(c, { action: "parallel_example", example_ref: "px:1" }), "action_not_allowed_at_hint_level", { approved_examples: [{ id: "px:1", text: "6 × 8 = 48" }] }],
    ["a transfer before the review level", (c) => action(c, { action: "transfer" }), "action_not_allowed_at_hint_level", { hint_ceiling: "scaffold" }],
    ["a parallel example with no approved example this turn", (c) => action(c, { action: "parallel_example", example_ref: "px:1" }), "action_not_allowed_at_hint_level", { hint_ceiling: "scaffold" }],
    ["a parallel example without its example_ref", (c) => action(c, { action: "parallel_example" }), "example_ref_required", { hint_ceiling: "scaffold", approved_examples: [{ id: "px:1", text: "6 × 8 = 48" }] }],
    ["an example_ref that was not approved", (c) => action(c, { action: "parallel_example", example_ref: "px:other" }), "example_ref_not_approved", { hint_ceiling: "scaffold", approved_examples: [{ id: "px:1", text: "6 × 8 = 48" }] }],
    ["an example_ref on another action", (c) => action(c, { example_ref: "px:1" }), "example_ref_not_allowed", { hint_ceiling: "scaffold", approved_examples: [{ id: "px:1", text: "6 × 8 = 48" }] }],
    ["a work_ref from outside this attempt", (c) => action(c, { work_ref: "msg-99" }), "work_ref_not_permitted"],
  ];
  for (const [name, build, code, over] of cases) {
    test(`refused: ${name} → ${code}`, () => {
      const c = ctx(over);
      const checked = checkCoachingAction(build(c), c);
      assert.equal(checked.ok, false);
      assert.equal(!checked.ok && checked.code, code);
    });
  }

  test("length limits count characters, not UTF-16 units", () => {
    const c = ctx();
    assert.ok(checkCoachingAction(action(c, { question: "🙂".repeat(220) }), c).ok);
    assert.equal(checkCoachingAction(action(c, { question: "🙂".repeat(221) }), c).ok, false);
  });

  test("allowed actions follow the hint ceiling", () => {
    assert.deepEqual(allowedCoachingActions(ctx({ hint_ceiling: "reread" })), ["clarify", "ask"]);
    assert.deepEqual(allowedCoachingActions(ctx()), ["clarify", "ask", "cue"]);
    assert.ok(!allowedCoachingActions(ctx({ hint_ceiling: "scaffold" })).includes("parallel_example"));
    const review = allowedCoachingActions(ctx({ hint_ceiling: "review_chat" }));
    assert.ok(review.includes("check_step") && review.includes("transfer") && !review.includes("cue"));
  });
});

describe("C2 reading ai-svc's reply — only a checked projection or a reviewed line is served", () => {
  const QUESTION = "What is the problem asking you to find?";

  test("a model action whose projection is the reply text is accepted", () => {
    const c = ctx();
    const read = readUpstreamCoaching(block(action(c, { feedback: "Nice start.", action: "cue" })), `Nice start. ${QUESTION}`, c);
    assert.equal(read.kind, "action");
    assert.equal(read.kind === "action" && read.text, `Nice start. ${QUESTION}`);
    assert.equal(read.kind === "action" && read.outcome, "pass");
  });

  test("a parallel example is projected from the server's approved text", () => {
    const c = ctx({ hint_ceiling: "scaffold", approved_examples: [{ id: "px:1", text: "6 × 8 = 48" }] });
    const a = action(c, { action: "parallel_example", example_ref: "px:1", feedback: "Here is one like yours.", question: "Now try yours. What is your first step?" });
    const text = "Here is one like yours.\n6 × 8 = 48\nNow try yours. What is your first step?";
    assert.equal(projectCoachingText(a as unknown as CoachingAction, c), text);
    assert.equal(readUpstreamCoaching(block(a), text, c).kind, "action");
    // A model-authored example in place of the approved one is not the projection.
    const swapped = readUpstreamCoaching(block(a), text.replace("6 × 8 = 48", "6 × 7 = 42"), c);
    assert.deepEqual(swapped, { kind: "rejected", code: "projection_mismatch" });
  });

  const rejected: Array<[string, unknown, unknown, string]> = [
    ["no coaching block (an older ai-svc, or raw text)", undefined, QUESTION, "contract_missing"],
    ["a null block", null, QUESTION, "contract_missing"],
    ["an unknown schema version", block(action(ctx()), { schema_version: "homework-coaching-action/2" }), QUESTION, "contract_version"],
    ["an unknown adapter version", block(action(ctx()), { adapter_version: "homework-coaching-adapter/9" }), QUESTION, "contract_version"],
    ["no reply text", block(action(ctx())), "", "contract_malformed"],
    ["an unknown source", block(action(ctx()), { source: "fallback" }), QUESTION, "contract_malformed"],
    ["a model action reported as a neutral cue", block(action(ctx()), { outcome: "neutral_cue" }), QUESTION, "contract_malformed"],
    ["a reviewed line that still carries an action", block(action(ctx()), { source: "reviewed_cue" }), QUESTION, "contract_malformed"],
    ["a model source with no action", block(null), QUESTION, "schema_violation"],
    ["text that is not the action's projection", block(action(ctx())), "The answer is 42.", "projection_mismatch"],
    ["text with more than the action says", block(action(ctx())), `${QUESTION} The answer is 42.`, "projection_mismatch"],
    ["a forged item id", block(action(ctx(), { item_id: "hw:other:1:000000000000" })), QUESTION, "item_mismatch"],
  ];
  for (const [name, upstream, text, code] of rejected) {
    test(`rejected: ${name} → ${code}`, () => {
      assert.deepEqual(readUpstreamCoaching(upstream, text, ctx()), { kind: "rejected", code });
    });
  }

  test("a reviewed line is served as declared, with no action", () => {
    const line = LADDER_LINES.en.prompt;
    for (const source of ["reviewed_cue", "safety_line"] as const) {
      assert.deepEqual(readUpstreamCoaching(block(null, { source, outcome: "neutral_cue" }), line, ctx()), { kind: "reviewed", source, text: line });
    }
  });

  test("the neutral cue is the deterministic ladder step for the rung", () => {
    assert.equal(neutralCoachingCue("prompt", { problemText: ITEM.text, locale: "en" }), LADDER_LINES.en.prompt);
    assert.equal(neutralCoachingCue("reread", { locale: "es" }), LADDER_LINES.es.reread);
    assert.ok(!neutralCoachingCue("scaffold", { problemText: ITEM.text }).includes("42"));
  });
});

describe("C2 what a client carries", () => {
  test("only the six checked fields of a served model action; nothing for a reviewed line", () => {
    const c = ctx();
    const wire = { ...action(c), score: 100, codes: ["x"], expected_answer: "42" } as unknown as CoachingAction;
    const served = clientCoaching(c, { outcome: "pass", source: "model", action: wire });
    assert.deepEqual(Object.keys(served).sort(), ["action", "adapterVersion", "itemId", "outcome", "schemaVersion", "source"]);
    assert.deepEqual(Object.keys(served.action!).sort(), ["action", "example_ref", "feedback", "item_id", "question", "work_ref"]);
    assert.doesNotMatch(JSON.stringify(served), /expected_answer|score|codes/);
    assert.equal(served.itemId, c.item_id);
    // An action handed over with a reviewed line is dropped.
    assert.equal(clientCoaching(c, { outcome: "neutral_cue", source: "reviewed_cue", action: wire }).action, null);
    assert.equal(clientCoaching(c, { outcome: "unavailable", source: "reviewed_cue" }).action, null);
  });
});
