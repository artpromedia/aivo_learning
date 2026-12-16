import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const draft = readFileSync(new URL("./counsel-draft-privacy-and-subprocessors.md", import.meta.url), "utf8");
const sections = draft.split(/^## /m);
const section = (name) => sections.find((part) => part.startsWith(name)) ?? "";
const privacy = section("Privacy policy");
const listing = section("Sub-processor list");
const notice = section("Family notice");
const providers = ["Clever", "Google Classroom", "Instructure (Canvas)", "PowerSchool", "ClassLink"];

test("English review draft identifies the signed direction and holds publication and translation", () => {
  assert.match(draft, /answer-counsel-2026-12-15\.md/);
  assert.match(draft, /counsel.{0,32}review.{0,32}before publication/i);
  assert.match(draft, /nine.{0,28}after.{0,20}English/i);
  assert.doesNotMatch(draft, /\bCanva\b|pending Gate B/i);
});

test("policy and separate list identify all five district contracts", () => {
  for (const part of [privacy, listing]) {
    for (const provider of providers) assert.ok(part.includes(provider), provider);
    assert.match(part, /district.{0,38}(agreement|contract)/i);
    assert.match(part, /district.{0,25}direct/i);
  }
  assert.match(listing, /separate from Aivo’s sub-processors/i);
});

test("the policy limits imports, teacher approval and grade return", () => {
  assert.match(privacy, /only at the school district’s direction/i);
  assert.match(privacy, /titles and descriptions/i);
  assert.match(privacy, /only after.{0,26}teacher confirms/i);
  assert.match(privacy, /Aivo-created assignments/i);
  assert.match(privacy, /do not return grades for teacher/i);
});

test("disconnect stops access and notices immediately and fixes both deletion deadlines", () => {
  assert.match(privacy, /immediately revokes?.{0,60}credentials/i);
  assert.match(privacy, /webhooks.{0,40}sync jobs.{0,50}family notices/i);
  assert.match(privacy, /within 30 days.{0,60}immediately if the district requests/i);
  assert.match(privacy, /permanently deletes?.{0,60}roster data.{0,40}guardian contact/i);
  assert.match(privacy, /all personal information.{0,32}family notice/i);
  assert.match(privacy, /only the time and type.{0,70}no personal information or external identifiers/i);
});

test("learner erasure removes the provider ID even when the guardian is shared", () => {
  assert.match(privacy, /immediately deletes? the provider’s student ID/i);
  assert.match(privacy, /unless.{0,40}actively linked to another learner in the same district.{0,34}erased/i);
});

test("each family source line identifies only the actual provider and the district agreement", () => {
  const rows = notice.split("\n").filter((line) => line.startsWith("| ") && line.includes("Aivo receives"));
  assert.equal(rows.length, providers.length);
  for (const name of providers) {
    const row = rows.find((line) => line.startsWith("| " + name + " |"));
    assert.ok(row, name);
    const copy = row.split("|")[2];
    assert.ok(copy.includes(name), name);
    assert.match(copy, /only at your district’s direction.{0,28}agreement/i);
    for (const other of providers) if (other !== name) assert.ok(!copy.includes(other), other);
  }
  assert.match(notice, /contact your school office.{0,60}stop sharing/i);
  assert.match(notice, /no action is required/i);
});

test("publication notes keep the purge off pending both handlers and owner approval", () => {
  const notes = section("Before publication");
  for (const table of ["roster_guardian_contacts", "integration_family_notices"]) assert.ok(notes.includes(table), table);
  assert.match(notes, /export and erasure/i);
  assert.match(notes, /INTEGRATION_DISCONNECT_PURGE_ENABLED.{0,14}unset/i);
  assert.match(notes, /owner approval/i);
});
