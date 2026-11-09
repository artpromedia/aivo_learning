/**
 * BK-F2 — the server-side skill catalogue lookup (pure, no DB).
 *
 * Pins: the packaged catalogue loads through the installed @aivo/skill-graphs
 * package; seed-form ids (`ccss-math.6.RP.A.3`) and catalogue-form ids
 * (`ccss.math.6.rp.a.3`) resolve to one record; a skill whose sub-domain
 * lives only in the exporter's tag files still gets it (why the generated
 * JSON is read, not SEED_GRAPHS); an unknown id gets five nulls; a known
 * skill with no standards gets `frameworkRefs: []`; an unreadable file is
 * `unavailable` with nulls and a warning, never a throw.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SEED_GRAPHS } from "@aivo/skill-graphs";
import {
  NO_CATALOGUE_FIELDS,
  createSkillCatalogue,
  defaultCataloguePath,
  getSkillCatalogue,
  loadSkillCatalogue,
} from "../src/services/skill-catalogue.js";

test("the packaged catalogue loads and every record carries label, subject, subDomain and gradeBand", () => {
  const path = defaultCataloguePath();
  assert.ok(path && path.endsWith("catalogue.generated.json"), `resolved ${path}`);
  const catalogue = getSkillCatalogue();
  assert.equal(catalogue.state, "available");
  assert.ok(catalogue.skills.length >= 1946, `catalogue has ${catalogue.skills.length} skills`);
  for (const rec of catalogue.skills) {
    assert.ok(rec.label.length > 0, rec.id);
    assert.ok(rec.subject.length > 0, rec.id);
    assert.ok(rec.subDomain && rec.subDomain.length > 0, `${rec.id} has a sub-domain`);
    assert.ok(rec.gradeBand.length > 0, rec.id);
    assert.ok(Array.isArray(rec.frameworkRefs), rec.id);
  }
});

test("seed-form and catalogue-form ids resolve to the same record", () => {
  const catalogue = getSkillCatalogue();
  const seed = catalogue.fieldsFor("ccss-math.6.RP.A.3");
  const canonical = catalogue.fieldsFor("ccss.math.6.rp.a.3");
  assert.deepEqual(seed, canonical);
  assert.deepEqual(seed, {
    label: "Use ratio and rate reasoning",
    subject: "math",
    subDomain: "ratios-proportional-relationships",
    gradeBand: "6",
    frameworkRefs: [{ framework: "CCSS-Math", code: "6.RP.A.3" }],
  });
});

test("a sub-domain that exists only in the exporter's tag files is still served", () => {
  // The seed module carries no inline subDomain for this skill…
  const seedSkill = SEED_GRAPHS.flatMap((g) => g.skills).find((s) => s.id === "cec.ls.6.advocacy.request");
  assert.ok(seedSkill);
  assert.equal(seedSkill!.subDomain, undefined);
  // …the catalogue does, with the canonical subject id (seed: life_skills).
  const fields = getSkillCatalogue().fieldsFor("cec.ls.6.advocacy.request");
  assert.equal(fields.subDomain, "self-advocacy");
  assert.equal(fields.subject, "life");
  assert.equal(fields.label, "Use a self-advocacy script");
});

test("every seed skill id resolves (no seed skill is missing from the catalogue)", () => {
  const catalogue = getSkillCatalogue();
  const missing = SEED_GRAPHS.flatMap((g) => g.skills).filter((s) => catalogue.get(s.id) === null).map((s) => s.id);
  assert.deepEqual(missing, []);
});

test("an id that is not in the catalogue gets null for all five fields", () => {
  const catalogue = getSkillCatalogue();
  for (const id of ["math.b1", "skl-1", "", "General"]) {
    assert.deepEqual(catalogue.fieldsFor(id), NO_CATALOGUE_FIELDS, id);
    assert.equal(catalogue.get(id), null);
  }
});

test("a known skill with no standards has frameworkRefs [] (not null)", () => {
  const fields = getSkillCatalogue().fieldsFor("aivo.science.1.chart-change-over-time");
  assert.deepEqual(fields.frameworkRefs, []);
  assert.equal(fields.subDomain, "science-practices");
});

test("fixture catalogue: first definition wins and returned refs are copies", () => {
  const catalogue = createSkillCatalogue([
    { id: "x.a.1", label: "First", subject: "math", gradeBand: "3", subDomain: "geometry", frameworkRefs: [{ framework: "CCSS-Math", code: "3.G.A.1" }] },
    { id: "X-A.1", label: "Second", subject: "math", gradeBand: "3", frameworkRefs: [] },
    { id: "broken" },
  ]);
  assert.equal(catalogue.skills.length, 1);
  const fields = catalogue.fieldsFor("x-a.1");
  assert.equal(fields.label, "First");
  fields.frameworkRefs!.push({ framework: "x", code: "y" });
  assert.equal(catalogue.fieldsFor("x.a.1").frameworkRefs!.length, 1);
});

test("an unreadable catalogue is unavailable: nulls and one warning, never a throw", () => {
  const warnings: string[] = [];
  const missing = loadSkillCatalogue("/nonexistent/catalogue.generated.json", (msg) => warnings.push(msg));
  assert.equal(missing.state, "unavailable");
  assert.deepEqual(missing.fieldsFor("ccss-math.6.RP.A.3"), NO_CATALOGUE_FIELDS);
  assert.deepEqual(warnings, ["skill_catalogue_unavailable"]);
  const unresolved = loadSkillCatalogue(null, (msg) => warnings.push(msg));
  assert.equal(unresolved.state, "unavailable");
  assert.equal(warnings.length, 2);
});
