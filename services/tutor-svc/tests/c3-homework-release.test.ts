/**
 * C3 — tutor-svc's side of homework-release/1 (lib/homework-release.ts) and
 * the adapted-row hint fields (lib/answer-withholding.ts).
 *
 * UNIT and FIXTURE tests of pure functions — no route, no database, no
 * model. The decision's own rules are pinned in @aivo/answer-withholding
 * (src/__tests__/release.test.ts, against the shared fixture); these cover
 * what this service adds: the ledger read from stored turns, the replay
 * view of a transcript, the verified-example payload, the card block, and
 * the row hint fields going through the decision.
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { LADDER_LINES } from "@aivo/answer-withholding";
import {
  HOMEWORK_EXAMPLE_CARDS,
  clearedExampleCards,
  decideExampleCard,
  type HomeworkExampleCard,
  type ReleaseItem,
} from "@aivo/answer-withholding/release";
import { stripAnswerKeys, withholdAnswerInGuides } from "../src/lib/answer-withholding.js";
import { clientCoaching, type CoachingAction } from "../src/lib/homework-coaching.js";
import {
  RELEASE_VERSION,
  clientRelease,
  displayedHintsIn,
  LIVE_EXAMPLE_CARD_SET,
  homeworkExampleCardRelease,
  loadDisplayedHints,
  releaseHomeworkText,
  releaseLogView,
  releaseTextDigest,
  releaseTranscriptView,
} from "../src/lib/homework-release.js";

const ITEM_ID = "hw:asg:1:0123456789ab";
const OTHER_VERSION = "hw:asg:1:ffffffffffff";
const ITEM = { itemId: ITEM_ID, problemText: "What is 6 × 7?", expectedAnswer: "42", choices: null };
const coachingOf = (itemId: string) => ({ schemaVersion: "homework-coaching-action/1", adapterVersion: "homework-coaching-adapter/1", outcome: "pass", source: "model", itemId, action: null });

describe("C3 the ledger: what was displayed for one item and version", () => {
  const transcript = [
    { role: "user", content: "help", problemNumber: "1" },
    { role: "assistant", content: "hint for this version", problemNumber: "1", coaching: coachingOf(ITEM_ID) },
    { role: "user", content: "41?", problemNumber: "1" },
    { role: "assistant", content: "hint for the old version", problemNumber: "1", coaching: coachingOf(OTHER_VERSION) },
    { role: "assistant", content: "hint stored before item ids", problemNumber: "1" },
    { role: "assistant", content: "hint for another item", problemNumber: "2" },
    { role: "assistant", content: "a safety line", problemNumber: "1", safetyRoute: true },
    { role: "assistant", content: 42, problemNumber: "1" },
    null,
  ];

  test("selects by item id; a turn with no id counts for its item number; safety lines and other items do not", () => {
    assert.deepEqual(displayedHintsIn(transcript, ITEM_ID, "1"), [
      { text: "hint for this version", learnerText: "help" },
      { text: "hint stored before item ids", learnerText: null },
    ]);
    assert.deepEqual(displayedHintsIn(transcript, OTHER_VERSION, "1").map((h) => h.text), ["hint for the old version", "hint stored before item ids"]);
    assert.deepEqual(displayedHintsIn("not a transcript", ITEM_ID, "1"), []);
  });

  test("reads every other session of the assignment, oldest first, then the current transcript", async () => {
    const rows = [
      { id: "current", messages: [{ role: "assistant", content: "stale copy of the current session", problemNumber: "1", coaching: coachingOf(ITEM_ID) }], startedAt: new Date("2026-11-20T10:00:00Z") },
      { id: "tablet", messages: [{ role: "assistant", content: "tablet", problemNumber: "1", coaching: coachingOf(ITEM_ID) }], startedAt: new Date("2026-11-19T10:00:00Z") },
      { id: "phone", messages: [{ role: "assistant", content: "phone", problemNumber: "1", coaching: coachingOf(ITEM_ID) }], startedAt: "2026-11-18T10:00:00Z" },
    ];
    const db = { select: () => ({ from: () => ({ where: () => Promise.resolve(rows) }) }) };
    const hints = await loadDisplayedHints(db, {
      assignmentId: "asg",
      learnerId: "learner",
      sessionId: "current",
      messages: [{ role: "assistant", content: "here", problemNumber: "1", coaching: coachingOf(ITEM_ID) }],
      itemId: ITEM_ID,
      itemNumber: "1",
    });
    assert.deepEqual(hints?.map((h) => h.text), ["phone", "tablet", "here"]);
  });

  test("is null — not empty — when the other sessions cannot be read; no assignment means this transcript alone", async () => {
    const failing = { select: () => ({ from: () => ({ where: () => Promise.reject(new Error("down")) }) }) };
    assert.equal(await loadDisplayedHints(failing, { assignmentId: "asg", learnerId: "l", sessionId: "s", messages: [], itemId: ITEM_ID, itemNumber: "1" }), null);
    assert.deepEqual(await loadDisplayedHints(failing, { assignmentId: null, learnerId: "l", sessionId: "s", messages: [], itemId: ITEM_ID, itemNumber: "1" }), []);
  });
});

describe("C3 serving one helper text", () => {
  test("a released text is served with a block that clears exactly it", () => {
    const out = releaseHomeworkText("What do you already know about 6 groups of 7?", { item: ITEM, displayed: [], rung: "prompt", record: false });
    assert.equal(out.served, "candidate");
    assert.deepEqual(out.release, clientRelease(ITEM_ID, out.text, "candidate"));
    assert.equal(out.release.textDigest, releaseTextDigest(out.text));
    assert.equal(out.release.version, RELEASE_VERSION);
    assert.equal("example" in out, false);
  });

  test("a withheld text is replaced by the reviewed line; the log view carries codes and versions, never text or the key", () => {
    const out = releaseHomeworkText("Think of it as 40 + 2.", { item: ITEM, displayed: [], rung: "prompt", learnerText: "Give me the answer", record: false });
    assert.equal(out.served, "neutral_cue");
    assert.equal(out.text, LADDER_LINES.en.prompt);
    assert.equal(out.release.verdict, "neutral_cue");
    const log = JSON.stringify(releaseLogView(out.decision));
    assert.deepEqual(Object.keys(releaseLogView(out.decision)).sort(), ["basis", "channels", "codes", "release", "verdict"]);
    assert.match(log, /equivalent_expression/);
    assert.doesNotMatch(log, /40 \+ 2|42|Give me/);
    assert.equal("codes" in out.release, false);
  });

  test("a paired example is returned only as a verified payload, and only when it cleared as an example", () => {
    const text = "Here is one like yours.\n6 × 8 = 48\nWhat is your first step?";
    const ok = releaseHomeworkText(text, { item: ITEM, displayed: [], rung: "scaffold", pairedExample: { id: "px:1", text: "6 × 8 = 48" }, record: false });
    assert.deepEqual(ok.example, { exampleId: "px:1", text: "6 × 8 = 48", disclosureVerified: true });
    // An "example" with the item's own outcome does not clear: nothing of the turn is served.
    const same = releaseHomeworkText("Here is one.\n7 × 6 = 42\nNow yours?", { item: ITEM, displayed: [], rung: "scaffold", pairedExample: { id: "px:2", text: "7 × 6 = 42" }, record: false });
    assert.equal(same.served, "neutral_cue");
    assert.equal(same.text, LADDER_LINES.en.scaffold);
    assert.equal("example" in same, false);
    // The surrounding text failing also means no example.
    const leak = releaseHomeworkText("It is 42.\n6 × 8 = 48\nSee?", { item: ITEM, displayed: [], rung: "scaffold", pairedExample: { id: "px:1", text: "6 × 8 = 48" }, record: false });
    assert.equal("example" in leak, false);
  });

  test("clientCoaching passes an example on only for a parallel_example action with that example id", () => {
    const ctx = { item_id: ITEM_ID };
    const action: CoachingAction = { action: "parallel_example", item_id: ITEM_ID, work_ref: null, feedback: "", question: "Now yours?", example_ref: "px:1" };
    const example = { exampleId: "px:1", text: "6 × 8 = 48", disclosureVerified: true as const };
    assert.deepEqual(clientCoaching(ctx, { outcome: "pass", source: "model", action, example }).example, example);
    assert.equal("example" in clientCoaching(ctx, { outcome: "pass", source: "model", action }), false);
    assert.equal("example" in clientCoaching(ctx, { outcome: "pass", source: "model", action, example: { ...example, exampleId: "px:other" } }), false);
    assert.equal("example" in clientCoaching(ctx, { outcome: "pass", source: "model", action: { ...action, action: "ask", example_ref: null }, example }), false);
    assert.equal("example" in clientCoaching(ctx, { outcome: "neutral_cue", source: "reviewed_cue", action, example }), false);
  });
});

describe("C3 replay: a stored transcript as it may be shown again", () => {
  const item = { itemNumber: "1", text: "What is 6 × 7?", expectedAnswer: "42", choices: null };
  const resolveItem = (n: string | null) => (n === "1" ? item : null);
  const view = (messages: unknown[]) => releaseTranscriptView(messages, { assignmentId: "asg", sessionId: "s", resolveItem });

  test("learner turns are the same objects; a turn released by this build is not judged again", () => {
    const learner = { role: "user", content: "I got 42 because 6 × 7 = 42", problemNumber: "1" };
    const released = { role: "assistant", content: "How could you check it?", problemNumber: "1", release: clientRelease(ITEM_ID, "How could you check it?", "candidate") };
    const out = view([learner, released]);
    assert.equal(out.messages[0], learner);
    assert.equal(out.messages[1], released);
    assert.deepEqual([out.judged, out.withheld], [0, 0]);
  });

  test("an older turn is judged now; a release block that does not match its text is not trusted", () => {
    const tampered = { role: "assistant", content: "The answer is 42.", problemNumber: "1", rung: "prompt", release: clientRelease(ITEM_ID, "something else", "candidate"), coaching: { ...coachingOf(ITEM_ID), action: { question: "The answer is 42." }, example: { exampleId: "px:1", text: "x", disclosureVerified: true } } };
    const fine = { role: "assistant", content: "What is the problem asking?", problemNumber: "1" };
    const out = view([fine, tampered]);
    assert.deepEqual([out.judged, out.withheld], [2, 1]);
    const [first, second] = out.messages as any[];
    assert.equal(first.content, "What is the problem asking?");
    assert.equal(first.release.verdict, "released");
    assert.equal(second.content, LADDER_LINES.en.prompt);
    assert.equal(second.release.verdict, "neutral_cue");
    assert.deepEqual([second.coaching.outcome, second.coaching.source, second.coaching.action], ["neutral_cue", "reviewed_cue", null]);
    assert.equal("example" in second.coaching, false);
    // Nothing stored was changed.
    assert.equal(tampered.content, "The answer is 42.");
  });
});

describe("C3 the example-card block", () => {
  // The card rules are tested on a frozen set of answer-bearing cards that no
  // client renders (the cards before B1); the live registry has none.
  const FIXTURES = path.resolve(import.meta.dirname, "../../../packages/answer-withholding/fixtures");
  const releaseCases = JSON.parse(readFileSync(path.join(FIXTURES, "homework-release-cases.json"), "utf8")) as {
    items: Record<string, ReleaseItem>;
    cardSet: { file: string; version: string };
  };
  const testSet = JSON.parse(readFileSync(path.join(FIXTURES, releaseCases.cardSet.file), "utf8")) as { version: string; cards: HomeworkExampleCard[] };
  const ANSWER_BEARING = { version: testSet.version, cards: testSet.cards };
  const ITEMS = [
    { itemNumber: "1", text: "Add 1/2 and 1/6.", expectedAnswer: "2/3", choices: null },
    { itemNumber: "2", text: "Add 3/4 and 1/8.", expectedAnswer: "7/8", choices: null },
    { itemNumber: "3", text: "", expectedAnswer: null, choices: null },
  ];
  // Every fixture item of the shared release cases, as stored rows.
  const FIXTURE_ROWS = Object.values(releaseCases.items).map((item, i) => ({
    itemNumber: String(i + 1),
    text: item.problemText ?? "",
    expectedAnswer: item.expectedAnswer ?? null,
    choices: item.choices ?? null,
  }));
  const asReleaseItem = (block: ReturnType<typeof homeworkExampleCardRelease>, row: (typeof FIXTURE_ROWS)[number]): ReleaseItem => ({
    itemId: block.items[row.itemNumber]!.itemId,
    problemText: row.text,
    expectedAnswer: row.expectedAnswer,
    choices: row.choices,
  });

  test("lists verified examples per item and never a key (answer-bearing test set)", () => {
    const block = homeworkExampleCardRelease(ITEMS, { assignmentId: "asg", sessionId: "s", locale: "es", cardSet: ANSWER_BEARING });
    assert.equal(block.registry, "homework-example-cards/1");
    assert.deepEqual(Object.keys(block.items), ["1", "2"]);
    // "Add 1/2 and 1/6." — the fraction card works that very sum: not cleared.
    assert.deepEqual(block.items["1"]!.examples.filter((e) => e.exampleId === "math"), []);
    // "Add 3/4 and 1/8." — the same skill on other fractions: cleared, with the card's own line.
    const math = block.items["2"]!.examples.find((e) => e.exampleId === "math");
    assert.equal(math?.disclosureVerified, true);
    assert.equal(math?.text, testSet.cards.find((c) => c.cardId === "math")!.example.parallelPrompt);
    assert.match(math!.text, /1\/2 and 1\/6/);
    assert.equal(block.fallback.text, LADDER_LINES.es.reread);
    assert.doesNotMatch(JSON.stringify(block), /"7\/8"|expected/i);
  });

  test("the live registry is homework-example-cards/3: a cleared card offers only the neutral practice line, never a solved example", () => {
    const NEUTRAL = "Practice this skill with a different example and details from the assigned problem.";
    assert.equal(LIVE_EXAMPLE_CARD_SET.cards, HOMEWORK_EXAMPLE_CARDS);
    assert.ok(HOMEWORK_EXAMPLE_CARDS.every((c) => c.example.parallelPrompt === NEUTRAL));
    const block = homeworkExampleCardRelease(ITEMS, { assignmentId: "asg", sessionId: "s", locale: "es" });
    assert.equal(block.registry, "homework-example-cards/3", "the registry the client receives");
    assert.deepEqual(Object.keys(block.items), ["1", "2"]);
    // The neutral math card names no value of either sum, so it clears on both
    // items, including "Add 1/2 and 1/6.", where the answer-bearing card (4/6 = 2/3) did not.
    for (const n of ["1", "2"]) {
      const math = block.items[n]!.examples.find((e) => e.exampleId === "math");
      assert.deepEqual(math, { exampleId: "math", text: NEUTRAL, disclosureVerified: true }, `item ${n}`);
    }
    const answerBearing = homeworkExampleCardRelease(ITEMS, { assignmentId: "asg", sessionId: "s", locale: "es", cardSet: ANSWER_BEARING });
    assert.ok(!answerBearing.items["1"]!.examples.some((e) => e.exampleId === "math"));
    assert.ok(answerBearing.items["2"]!.examples.some((e) => e.exampleId === "math"));
    assert.doesNotMatch(JSON.stringify(block), /2\/3|7\/8/);
  });

  test("no example with an empty text is ever offered, for any fixture item, on the live set or the test set", () => {
    for (const cardSet of [undefined, ANSWER_BEARING]) {
      const block = homeworkExampleCardRelease(FIXTURE_ROWS, { assignmentId: "asg", sessionId: "s", cardSet });
      for (const [n, item] of Object.entries(block.items)) {
        for (const example of item.examples) assert.ok(example.text.trim().length > 0, `${cardSet?.version ?? "live"} item ${n}: ${example.exampleId}`);
      }
    }
    // A card set whose example lines are empty offers no example at all, even where the decision would clear the card.
    const blank: typeof LIVE_EXAMPLE_CARD_SET = {
      version: "homework-example-cards/test-blank",
      cards: HOMEWORK_EXAMPLE_CARDS.map((c) => ({ ...c, example: { ...c.example, parallelPrompt: "" } })),
    };
    const blankBlock = homeworkExampleCardRelease(FIXTURE_ROWS, { assignmentId: "asg", sessionId: "s", cardSet: blank });
    assert.ok(Object.values(blankBlock.items).every((item) => item.examples.length === 0));
    const add = { itemId: "hw:asg:2:x", problemText: "Add 3/4 and 1/8.", expectedAnswer: "7/8" };
    assert.equal(decideExampleCard("math", "example", add).verdict, "release");
    assert.equal(decideExampleCard("math", "example", add, null, testSet.cards).verdict, "release");
  });

  test("guided prompts and suggested replies are judged against each item exactly as before", () => {
    // The block lists what the decision clears on the set it reads, for every fixture item, on both sets.
    for (const cardSet of [LIVE_EXAMPLE_CARD_SET, ANSWER_BEARING]) {
      const block = homeworkExampleCardRelease(FIXTURE_ROWS, { assignmentId: "asg", sessionId: "s", cardSet });
      for (const row of FIXTURE_ROWS.filter((r) => r.text)) {
        const cleared = clearedExampleCards(asReleaseItem(block, row), null, cardSet.cards);
        assert.deepEqual(block.items[row.itemNumber]!.guided, cleared.guided, `${cardSet.version} item ${row.itemNumber}`);
        assert.deepEqual(block.items[row.itemNumber]!.suggestedReplies, cleared.suggestedReplies, `${cardSet.version} item ${row.itemNumber}`);
      }
    }
    // B1 changed only the example line: the live cards' questions get the decisions the test set's got.
    const live = homeworkExampleCardRelease(FIXTURE_ROWS, { assignmentId: "asg", sessionId: "s" });
    const before = homeworkExampleCardRelease(FIXTURE_ROWS, { assignmentId: "asg", sessionId: "s", cardSet: ANSWER_BEARING });
    for (const n of Object.keys(live.items)) {
      assert.deepEqual(live.items[n]!.guided, before.items[n]!.guided, `item ${n}`);
      assert.deepEqual(live.items[n]!.suggestedReplies, before.items[n]!.suggestedReplies, `item ${n}`);
    }
    // And a card whose questions carry an item's key is still withheld for it (CR-D).
    const habitRow = FIXTURE_ROWS[Object.keys(releaseCases.items).indexOf("habit")]!;
    const recoveryRow = FIXTURE_ROWS[Object.keys(releaseCases.items).indexOf("recovery")]!;
    assert.ok(!live.items[habitRow.itemNumber]!.guided.includes("pe_health"));
    assert.equal(live.items[habitRow.itemNumber]!.guided.length, HOMEWORK_EXAMPLE_CARDS.length - 1);
    assert.ok(!live.items[recoveryRow.itemNumber]!.suggestedReplies.includes("pe_health"));
    assert.equal(live.items[recoveryRow.itemNumber]!.suggestedReplies.length, HOMEWORK_EXAMPLE_CARDS.length - 1);
  });
});

describe("C3 an adapted row's hint and guide fields go through the decision", () => {
  const row = (extra: Record<string, unknown>) => ({ problem_number: 1, original: "What is 6 × 7?", adapted: "What is 6 × 7?", expected_answer: "42", ...extra });

  test("a scaffolding line that gives the result in another form is dropped; a teaching one is kept", () => {
    const [leaking, teaching, digits] = withholdAnswerInGuides([
      row({ scaffolding: "Think of it as 40 + 2." }),
      row({ scaffolding: "Think of 6 groups of 7." }),
      row({ scaffolding: "The tens digit is 4." }),
    ]) as any[];
    assert.equal("scaffolding" in leaking, false);
    assert.equal(teaching.scaffolding, "Think of 6 groups of 7.");
    assert.equal("scaffolding" in digits, false);
  });

  test("the row's fields are read together; a guide may still script what the adult says", () => {
    const apples = { problem_number: 2, original: "Sam has 12 apples and buys 3 bags of 5 apples. How many apples does Sam have now?" };
    const [together, scripted] = withholdAnswerInGuides([
      { ...apples, scaffolding: "Start with the bags: 3 × 5 = 15.", parent_guide: "Then add them: 12 + 15 = 27." },
      row({ parent_guide: "You could say: let's count the groups together, one group at a time." }),
    ]) as any[];
    assert.equal(together.scaffolding, "Start with the bags: 3 × 5 = 15.");
    assert.equal("parent_guide" in together, false, "the second step completes the worked solution");
    assert.equal(scripted.parent_guide, "You could say: let's count the groups together, one group at a time.");
  });

  test("the client serializer applies it and still strips the key", () => {
    const [out] = stripAnswerKeys([row({ scaffolding: "It is one more than 41.", parent_guide: "Count together." })]) as any[];
    assert.deepEqual(Object.keys(out).sort(), ["adapted", "original", "parent_guide", "problem_number"]);
  });
});
