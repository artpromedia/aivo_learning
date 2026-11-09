import assert from "node:assert/strict";
import { test } from "node:test";

import { validateDraftBank } from "../k12-3-validate-bank.mjs";

const skill = {
  id: "ccss.math.4.nbt.a.3",
  subject: "math",
  gradeBand: "4",
  subDomain: "number-and-operations-base-ten",
  label: "Round whole numbers",
  summary: "Use place value to round a whole number.",
  universeRefs: ["u.math.nbt.4.round"],
  evidenceStatements: ["Rounds a whole number to a named place."],
  prerequisites: ["ccss.math.4.nbt.a.1"],
};
const catalogue = { skills: [skill] };

function draftItem(fields = {}) {
  return {
    itemKey: "k12.v3.ccss.math.4.nbt.a.3.e0.easier",
    skillId: skill.id,
    evidenceStatement: 0,
    difficulty: "easier",
    gradeBand: "4",
    subject: "math",
    provenance: "ai_drafted",
    reviewer: null,
    prompt: "Round 163 to the nearest ten.",
    choices: [
      { id: "a", label: "160" },
      { id: "b", label: "170" },
      { id: "c", label: "150" },
      { id: "d", label: "100" },
    ],
    answerKey: "a",
    ...fields,
  };
}

function draftBank(items = [draftItem()]) {
  return {
    bankId: "assessment-bank-v3",
    version: 3,
    status: "draft",
    provenance: "ai_drafted",
    reviewer: null,
    items,
  };
}

function constructedItem(response) {
  const item = draftItem({ response });
  delete item.answerKey;
  delete item.choices;
  return item;
}

test("accepts explicit draft evidence slots with either response format", () => {
  const constructed = constructedItem({
    kind: "constructed",
    exemplar: "160, because 163 is 3 away from 160 and 7 away from 170.",
    criteria: ["Gives 160 as the result.", "Compares the distances to the two closest tens."],
  });
  constructed.itemKey = "k12.v3.ccss.math.4.nbt.a.3.e0.harder";
  constructed.difficulty = "harder";
  constructed.prompt = "A friend picks 170 when rounding 163 to the nearest ten. Show how to check the result.";
  assert.deepEqual(validateDraftBank(draftBank([draftItem(), constructed]), catalogue), []);
});

test("requires exact draft status and forbids approvals and calibration metadata", () => {
  const bank = draftBank([draftItem({ reviewer: "Unverified reviewer", review: { status: "approved" } })]);
  bank.status = "approved";
  bank.provenance = "human_approved";
  bank.reviewedAt = "2026-11-05";
  bank.calibration = { method: "field_calibrated" };
  const errors = validateDraftBank(bank, catalogue).join("\n");
  assert.match(errors, /status must be draft/);
  assert.match(errors, /provenance must be ai_drafted/);
  assert.match(errors, /reviewer must be null/);
  assert.match(errors, /unexpected field review$/m);
  assert.match(errors, /unexpected field reviewedAt/);
  assert.match(errors, /unexpected field calibration/);
});

const ATTESTED = "owner-attested:2026-11-06";

function reviewedBank(items = [draftItem({ reviewer: ATTESTED })]) {
  return { ...draftBank(items), status: "reviewed", reviewer: ATTESTED };
}

test("accepts a reviewed bank whose bank and every item carry the review record", () => {
  assert.deepEqual(validateDraftBank(reviewedBank(), catalogue), []);
});

test("a reviewed bank may not hold an unreviewed item or an empty review record", () => {
  const partial = reviewedBank([draftItem({ reviewer: null })]);
  assert.match(validateDraftBank(partial, catalogue).join("\n"), /items\[0\].*reviewer must name the review record in a reviewed bank/);
  for (const reviewer of [null, "", "   ", 7]) {
    assert.match(validateDraftBank({ ...reviewedBank(), reviewer }, catalogue).join("\n"), /^bank: reviewer must name the review record/m);
  }
  assert.match(validateDraftBank(reviewedBank([draftItem({ reviewer: "TODO" })]), catalogue).join("\n"), /reviewer: placeholder text/);
});

test("review never rewrites provenance, and a draft bank still forbids reviewers", () => {
  const relabelled = reviewedBank([draftItem({ reviewer: ATTESTED, provenance: "human_authored" })]);
  relabelled.provenance = "human_approved";
  const errors = validateDraftBank(relabelled, catalogue).join("\n");
  assert.match(errors, /^bank: provenance must be ai_drafted/m);
  assert.match(errors, /items\[0\].*provenance must be ai_drafted/);
  assert.match(validateDraftBank(draftBank([draftItem({ reviewer: ATTESTED })]), catalogue).join("\n"), /reviewer must be null/);
  assert.match(validateDraftBank({ ...draftBank(), reviewer: ATTESTED }, catalogue).join("\n"), /^bank: reviewer must be null/m);
});

test("only the exact draft and reviewed states exist", () => {
  for (const status of ["approved", "Reviewed", "production", undefined]) {
    const errors = validateDraftBank({ ...reviewedBank(), status }, catalogue).join("\n");
    assert.match(errors, /status must be draft or reviewed/);
    // An unknown status gets the strict draft reviewer rule, never the reviewed one.
    assert.match(errors, /reviewer must be null/);
  }
});

test("rejects aliases and catalogue skills outside the complete linked K–12 scope", () => {
  assert.match(validateDraftBank(draftBank([draftItem({ skillId: "CCSS.MATH.4.NBT.A.3" })]), catalogue).join("\n"), /complete K–12 skill/);
  for (const fields of [{ universeRefs: [] }, { gradeBand: "PreK" }, { gradeBand: "ADULT" }, { prerequisites: [] }, { summary: "" }]) {
    assert.match(validateDraftBank(draftBank(), { skills: [{ ...skill, ...fields }] }).join("\n"), /complete K–12 skill/);
  }
  assert.match(validateDraftBank(draftBank([draftItem({ subject: "reading", gradeBand: 4 })]), catalogue).join("\n"), /match the catalogue skill exactly/);
});

test("requires a numeric evidence index and an explicit difficulty", () => {
  for (const evidenceStatement of [undefined, "0", 1, -1, 0.5]) {
    assert.match(validateDraftBank(draftBank([draftItem({ evidenceStatement })]), catalogue).join("\n"), /evidenceStatement must index/);
  }
  assert.match(validateDraftBank(draftBank([draftItem({ difficulty: "core" })]), catalogue).join("\n"), /difficulty must be easier, on_level or harder/);
});

test("rejects duplicate keys and duplicate evidence slots under different keys", () => {
  const errors = validateDraftBank(draftBank([draftItem(), draftItem(), draftItem({ itemKey: "alternate-id" })]), catalogue).join("\n");
  assert.match(errors, /duplicate itemKey/);
  assert.match(errors, /duplicate evidence slot/);
  assert.match(errors, /itemKey must be k12\.v3\.ccss\.math\.4\.nbt\.a\.3\.e0\.easier/);
});

test("requires exactly four unique choices and a single matching key", () => {
  const item = draftItem({ answerKey: "e" });
  item.choices[1] = { id: "a", label: " 160 " };
  item.choices[2] = { id: "c", label: "" };
  item.choices[3].correct = true;
  const errors = validateDraftBank(draftBank([item]), catalogue).join("\n");
  assert.match(errors, /choice ID must be one of a, b, c, d and occur once/);
  assert.match(errors, /duplicate choice label/);
  assert.match(errors, /must be nonempty text/);
  assert.match(errors, /unexpected field correct/);
  assert.match(errors, /answerKey must identify one of the choices/);
  assert.match(validateDraftBank(draftBank([draftItem({ choices: item.choices.slice(0, 2) })]), catalogue).join("\n"), /requires four choices/);
});

test("preserves meaningful case and internal whitespace in choice labels", () => {
  const labels = ["print('A')", "print('a')", "print('A B')", "print('A  B')"];
  const item = draftItem({ choices: labels.map((label, index) => ({ id: "abcd"[index], label })) });
  assert.deepEqual(validateDraftBank(draftBank([item]), catalogue), []);
});

test("requires nonempty and distinct constructed scoring criteria", () => {
  const item = constructedItem({ kind: "constructed", exemplar: "TODO", criteria: ["Names 160", " names 160 ", ""] });
  const errors = validateDraftBank(draftBank([item]), catalogue).join("\n");
  assert.match(errors, /exemplar: placeholder text/);
  assert.match(errors, /duplicate scoring criterion/);
  assert.match(errors, /criteria\[2\]: must be nonempty text/);
  item.response.criteria = [];
  assert.match(validateDraftBank(draftBank([item]), catalogue).join("\n"), /scoring criteria must be a nonempty array/);
});

test("rejects placeholder prompts and ambiguous or missing response formats", () => {
  const item = draftItem({ prompt: "Sample item", response: { kind: "constructed", exemplar: "160", criteria: ["Gives 160."] } });
  const errors = validateDraftBank(draftBank([item]), catalogue).join("\n");
  assert.match(errors, /prompt: placeholder text/);
  assert.match(errors, /use exactly one response format/);
  delete item.response;
  delete item.answerKey;
  delete item.choices;
  assert.match(validateDraftBank(draftBank([item]), catalogue).join("\n"), /use exactly one response format/);
});

test("fails closed for malformed banks, catalogue data and item rows", () => {
  assert.deepEqual(validateDraftBank(null, catalogue), ["bank: must be an object"]);
  assert.match(validateDraftBank(draftBank([]), catalogue).join("\n"), /items must be a nonempty array/);
  assert.match(validateDraftBank(draftBank(), {}).join("\n"), /skills must be an array/);
  assert.match(validateDraftBank(draftBank([null]), catalogue).join("\n"), /items\[0\]: must be an object/);
  assert.match(validateDraftBank(draftBank(), { skills: [skill, skill] }).join("\n"), /duplicate skill ID/);
});
