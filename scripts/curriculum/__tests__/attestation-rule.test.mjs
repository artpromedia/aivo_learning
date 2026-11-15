// O9: the one attestation rule the K12 bank validator and the studio
// checklist tests share. Owner-accepted default (2026-11-15):
// owner-attested:<YYYY-MM-DD>, or a named human reviewer with a role and a
// date; placeholders and any AI or system identity are refused.
//
// Run: node --test scripts/curriculum/__tests__/attestation-rule.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";

import { ATTESTATION_FORMS, attestationProblem, isAcceptedAttestation, parseAttestation } from "../attestation-rule.mjs";

test("accepts the owner's dated attestation, the form every stored record uses", () => {
  for (const value of ["owner-attested:2026-11-06", "owner-attested:2026-11-14", "owner-attested:2024-02-29"]) {
    assert.equal(attestationProblem(value), null, value);
    assert.deepEqual(parseAttestation(value), { form: "owner", date: value.slice("owner-attested:".length) });
  }
});

test("accepts a named human reviewer with a role and a date", () => {
  const cases = [
    ["reviewer:Pat Teacher; role:certified math teacher; date:2026-11-20", { name: "Pat Teacher", role: "certified math teacher" }],
    ["reviewer:Dr. Ana María López; role:K-5 reading specialist; date:2026-12-01", { name: "Dr. Ana María López", role: "K-5 reading specialist" }],
    ["reviewer:Sam Lee;role:teaching assistant;date:2026-11-20", { name: "Sam Lee", role: "teaching assistant" }],
    ["reviewer:Jo Park; role:school system math coordinator; date:2026-11-20", { name: "Jo Park", role: "school system math coordinator" }],
  ];
  for (const [value, who] of cases) {
    assert.equal(attestationProblem(value), null, value);
    assert.equal(isAcceptedAttestation(value), true);
    assert.deepEqual(parseAttestation(value), { form: "named-reviewer", ...who, date: value.slice(-10) });
  }
});

test("refuses a value that is neither form, or has no role or no date", () => {
  for (const value of [
    "Pat Teacher, certified teacher",
    "Unverified reviewer",
    "owner-attested",
    "owner-attested:",
    "owner-attested:14-11-2026",
    "owner-attested:2026-11-14 by Pat",
    "owner:2026-11-14",
    "reviewer:Pat Teacher",
    "reviewer:Pat Teacher; role:teacher",
    "reviewer:Pat Teacher; date:2026-11-20",
    "reviewer:Pat Teacher; role:teacher; date:20-11-2026",
    "reviewer:Pat Teacher; role:teacher; date:2026-11-20; note:x",
    "reviewer:; role:teacher; date:2026-11-20",
    "reviewer:Pat Teacher; role: ; date:2026-11-20",
    " owner-attested:2026-11-14",
    "owner-attested:2026-11-14\n",
  ]) {
    assert.notEqual(attestationProblem(value), null, JSON.stringify(value));
    assert.equal(parseAttestation(value), null);
  }
  assert.match(attestationProblem("Pat Teacher, certified teacher"), new RegExp(ATTESTATION_FORMS.replace(/[<>;:]/g, ".")));
});

test("refuses an impossible calendar date in either form", () => {
  assert.match(attestationProblem("owner-attested:2026-02-30"), /not a calendar date/);
  assert.match(attestationProblem("owner-attested:2025-02-29"), /not a calendar date/);
  assert.match(attestationProblem("owner-attested:2026-13-01"), /not a calendar date/);
  assert.match(attestationProblem("reviewer:Pat Teacher; role:teacher; date:2026-04-31"), /not a calendar date/);
});

test("refuses blanks and non-strings", () => {
  for (const value of [null, undefined, "", "   ", 7, {}, []]) assert.equal(attestationProblem(value), "must name who attested", JSON.stringify(value));
});

test("refuses placeholders in the value, the name or the role, always as 'placeholder text'", () => {
  for (const value of [
    "TODO",
    "TBD",
    "N/A",
    "unknown",
    "pending",
    "reviewer",
    "[insert reviewer]",
    "<reviewer>",
    "reviewer:<name>; role:<role>; date:<YYYY-MM-DD>",
    "reviewer:TBD; role:teacher; date:2026-11-20",
    "reviewer:N/A; role:teacher; date:2026-11-20",
    "reviewer:Pat Teacher; role:TODO; date:2026-11-20",
    "reviewer:Pat Teacher; role:unknown; date:2026-11-20",
    "reviewer:xxx; role:teacher; date:2026-11-20",
    "reviewer:Pat Teacher; role:teacher; date:YYYY-MM-DD",
  ]) {
    assert.equal(attestationProblem(value), "placeholder text", value);
  }
});

test("refuses any AI or system identity, alone, as the reviewer, or as the role", () => {
  for (const value of [
    "Claude",
    "ChatGPT",
    "GPT-5.5",
    "AI reviewer",
    "automated review",
    "github-actions",
    "aivo-tutor",
    "reviewer:Claude; role:content reviewer; date:2026-11-20",
    "reviewer:claude-opus-5; role:reviewer; date:2026-11-20",
    "reviewer:ChatGPT; role:teacher; date:2026-11-20",
    "reviewer:OpenAI; role:teacher; date:2026-11-20",
    "reviewer:Anthropic; role:teacher; date:2026-11-20",
    "reviewer:Gemini; role:teacher; date:2026-11-20",
    "reviewer:Review Bot; role:teacher; date:2026-11-20",
    "reviewer:aivo-reasoner; role:tutor; date:2026-11-20",
    "reviewer:CI pipeline; role:teacher; date:2026-11-20",
    "reviewer:github-actions; role:teacher; date:2026-11-20",
    "reviewer:System; role:teacher; date:2026-11-20",
    "reviewer:Validation Script; role:teacher; date:2026-11-20",
    "reviewer:Content Generator; role:teacher; date:2026-11-20",
    "reviewer:Pat Teacher; role:AI assistant; date:2026-11-20",
    "reviewer:Pat Teacher; role:LLM reviewer; date:2026-11-20",
    "reviewer:Pat Teacher; role:system; date:2026-11-20",
    "reviewer:Pat Teacher; role:automation; date:2026-11-20",
  ]) {
    assert.match(attestationProblem(value), /AI or system identity/, value);
  }
});
