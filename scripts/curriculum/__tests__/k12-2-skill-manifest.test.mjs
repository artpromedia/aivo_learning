import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildManifests,
  codeSpellings,
  generateManifests,
  manifestScopes,
  parentSpellings,
  parseArgs,
} from "../k12-2-skill-manifest.mjs";

// Independent contract list: forgetting a Wave-2 subject must fail this test.
const subjects = [
  "art", "coding", "engineering", "executive-function", "geography", "life", "math", "music",
  "physical-education", "reading", "science", "social-studies", "social", "speech", "world-languages", "writing",
];
const grades = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
const emptyUniverse = () => new Map(subjects.map((subject) => [subject, { entries: [] }]));
const makeEntry = (id, subject, grade, code, framework = "CCSS-ELA") => ({
  id, subject, grade, subDomain: "test-domain", descriptor: "A distinct learning objective",
  source: code ? { framework, code } : { aivoScope: "An Aivo learning objective" },
});
const makeSkill = (id, code, framework = "CCSS-ELA", extra = {}) => ({
  id, subject: "reading", gradeBand: "9", label: "A distinct learning objective", summary: "I can explain an idea.",
  frameworkRefs: code ? [{ framework, code }] : [],
  ...extra,
});
const allRows = (manifests) => [...manifests.values()].flatMap((doc) => doc.entries);

function manifestsFor(entries, skills, wave = "all") {
  const universe = emptyUniverse();
  for (const entry of entries) universe.get(entry.subject).entries.push(entry);
  return buildManifests({ skills }, universe, wave);
}

test("both waves partition every K-12 subject and grade while excluding PreK and adult", () => {
  const universe = emptyUniverse();
  for (const subject of subjects) {
    universe.get(subject).entries = [...grades, "PreK", "ADULT"].map((grade) => makeEntry(`${subject}.${grade}`, subject, grade));
  }
  const wave1 = buildManifests({ skills: [] }, universe, "1");
  const wave2 = buildManifests({ skills: [] }, universe, "2");
  const combined = buildManifests({ skills: [] }, universe);
  assert.equal(wave1.size, 6);
  assert.equal(wave2.size, 26);
  assert.equal(combined.size, 32);
  assert.equal(allRows(wave1).length, 6 * 9);
  assert.equal(allRows(wave2).length, 10 * 9 + 16 * 4);
  assert.equal(allRows(combined).length, 16 * 13);
  const wave1Ids = new Set(allRows(wave1).map((row) => row.entryId));
  const wave2Ids = new Set(allRows(wave2).map((row) => row.entryId));
  assert.equal([...wave2Ids].filter((id) => wave1Ids.has(id)).length, 0);
  assert.equal(new Set([...wave1Ids, ...wave2Ids]).size, 16 * 13);
  for (const [filename, doc] of [...wave1, ...wave2]) {
    assert.deepEqual(combined.get(filename), doc);
  }
  assert.deepEqual([...wave1.keys()], [
    "manifest-math.json", "manifest-reading.json", "manifest-writing.json",
    "manifest-science.json", "manifest-social-studies.json", "manifest-social.json",
  ]);
  for (const subject of subjects) {
    assert.equal(combined.get(`manifest-${subject}.json`).gradeScope, "K-8");
    assert.equal(combined.get(`manifest-${subject}-9-12.json`).gradeScope, "9-12");
  }
});

test("ELA respelling preserves complete HS bands in both directions and keeps frameworks separate", () => {
  for (const grade of ["K", "3", "9-10", "11-12"]) {
    assert.deepEqual(codeSpellings("CCSS-ELA", `RI.${grade}.6`), [`RI.${grade}.6`, `${grade}.RI.6`]);
    assert.deepEqual(codeSpellings("CCSS-ELA", `${grade}.RI.6`), [`${grade}.RI.6`, `RI.${grade}.6`]);
  }
  assert.deepEqual(codeSpellings("OTHER", "RI.9-10.6"), ["RI.9-10.6"]);
  const manifests = manifestsFor([
    makeEntry("nine", "reading", "9", "RI.9-10.6"),
    makeEntry("eleven", "reading", 11, "11-12.RI.6"),
  ], [
    makeSkill("z.strand-first", "RI.9-10.6"),
    makeSkill("a.grade-first", "9-10.ri.6"),
    makeSkill("a.grade-first", "9-10.ri.6"), // duplicate refs do not duplicate ids
    makeSkill("wrong.single-grade", "9.RI.6"),
    makeSkill("wrong.framework", "RI.9-10.6", "OTHER"),
    makeSkill("upper.band", "ri.11-12.6"),
  ], "2");
  const rows = manifests.get("manifest-reading-9-12.json").entries;
  assert.deepEqual(rows.find((row) => row.entryId === "nine").existingSkillIds, ["a.grade-first", "z.strand-first"]);
  assert.deepEqual(rows.find((row) => row.entryId === "eleven").existingSkillIds, ["upper.band"]);
  // No new framework code or band-to-single-grade placement is manufactured.
  assert.equal(rows.find((row) => row.entryId === "eleven").code, "11-12.RI.6");
  assert.equal(rows.find((row) => row.entryId === "eleven").grade, 11);
});

test("exact letter matches take precedence; HS parent matches remain explicit authoring decisions", () => {
  const manifests = manifestsFor([
    makeEntry("exact", "writing", "9", "W.9-10.1a"),
    { ...makeEntry("parent-nine", "writing", "9", "W.9-10.1b"), flags: ["band_scope_sequence_pending"] },
    makeEntry("parent-eleven", "writing", "11", "11-12.WHST.1C"),
    makeEntry("unmatched", "writing", "11", "W.11-12.2"),
  ], [
    makeSkill("parent.nine", "9-10.W.1"),
    makeSkill("letter.nine", "9-10.W.1a"),
    makeSkill("parent.eleven", "WHST.11-12.1"),
  ], "2");
  const doc = manifests.get("manifest-writing-9-12.json");
  const rows = new Map(doc.entries.map((row) => [row.entryId, row]));
  assert.deepEqual(rows.get("exact").existingSkillIds, ["letter.nine"]);
  assert.equal(rows.get("exact").parentStandardSkillIds, undefined);
  assert.deepEqual(rows.get("parent-nine").existingSkillIds, []);
  assert.deepEqual(rows.get("parent-nine").parentStandardSkillIds, ["parent.nine"]);
  assert.deepEqual(rows.get("parent-nine").flags, ["band_scope_sequence_pending"]);
  assert.deepEqual(rows.get("parent-eleven").existingSkillIds, []);
  assert.deepEqual(rows.get("parent-eleven").parentStandardSkillIds, ["parent.eleven"]);
  assert.deepEqual(rows.get("unmatched").existingSkillIds, []);
  assert.equal(rows.get("unmatched").parentStandardSkillIds, undefined);
  assert.deepEqual(doc.summary, { entries: 4, withExistingSkill: 1, withParentStandardSkill: 2, needingNewSkill: 1 });
  assert.deepEqual(parentSpellings("CCSS-ELA", "W.9-10.1"), []);
  assert.deepEqual(parentSpellings("OTHER", "VA:Cr1.1.HSI"), []);
});

test("Wave-1 math alias and ELA spellings retain exact versus parent semantics", () => {
  const manifests = manifestsFor([
    makeEntry("math-exact", "math", "3", "3.NF.A.3a", "CCSS-M"),
    makeEntry("math-parent", "math", "3", "3.NF.A.3b", "CCSS-M"),
    makeEntry("ela-exact", "reading", "K", "RF.K.3d"),
  ], [
    makeSkill("math.parent", "3.NF.A.3", "CCSS-Math"),
    makeSkill("math.letter", "3.NF.A.3a", "CCSS-Math"),
    makeSkill("ela.letter", "k.rf.3d"),
  ], "1");
  const rows = new Map(allRows(manifests).map((row) => [row.entryId, row]));
  assert.deepEqual(rows.get("math-exact").existingSkillIds, ["math.letter"]);
  assert.equal(rows.get("math-exact").framework, "CCSS-M");
  assert.deepEqual(rows.get("math-parent").existingSkillIds, []);
  assert.deepEqual(rows.get("math-parent").parentStandardSkillIds, ["math.parent"]);
  assert.deepEqual(rows.get("ela-exact").existingSkillIds, ["ela.letter"]);
  assert.equal(manifests.get("manifest-reading.json").kind, "aivo.k12-2-skill-manifest/1");
});

test("suggestions never count as mappings and only apply to uncoded entries at the same subject and grade", () => {
  const descriptor = "shape color clay project";
  const entries = [
    { ...makeEntry("native", "art", "9"), descriptor },
    { ...makeEntry("coded-no-match", "art", "9", "VA:Cr1.1.HSI", "NCAS"), descriptor },
  ];
  const skills = [
    makeSkill("suggestion.first", null, "NCAS", { subject: "art", label: descriptor, universeRefs: ["native"] }),
    makeSkill("suggestion.second", null, "NCAS", { subject: "art", label: "shape color clay" }),
    makeSkill("suggestion.third", null, "NCAS", { subject: "art", label: "shape color" }),
    makeSkill("suggestion.fourth", null, "NCAS", { subject: "art", label: "shape" }),
    makeSkill("wrong.subject", null, "NCAS", { subject: "music", label: descriptor }),
    makeSkill("wrong.grade", null, "NCAS", { subject: "art", gradeBand: "10", label: descriptor }),
    makeSkill("zero.overlap", null, "NCAS", { subject: "art", label: "expressive pattern" }),
  ];
  const doc = manifestsFor(entries, skills, "2").get("manifest-art-9-12.json");
  const native = doc.entries.find((row) => row.entryId === "native");
  const coded = doc.entries.find((row) => row.entryId === "coded-no-match");
  assert.deepEqual(native.existingSkillIds, []);
  assert.deepEqual(native.candidates, ["suggestion.first", "suggestion.second", "suggestion.third"]);
  assert.equal(native.aivoScope, true);
  assert.equal(native.code, undefined);
  assert.equal(native.framework, undefined);
  assert.deepEqual(coded.existingSkillIds, []);
  assert.equal(coded.candidates, undefined);
  assert.equal(coded.parentStandardSkillIds, undefined);
  assert.deepEqual(doc.summary, { entries: 2, withExistingSkill: 0, withParentStandardSkill: 0, needingNewSkill: 2 });
});

test("unknown codes and zero-overlap native entries remain honestly unmatched", () => {
  const manifests = manifestsFor([
    makeEntry("native-empty", "engineering", "K"),
    makeEntry("code-empty", "engineering", "9", "HS-ETS1-99", "NGSS"),
  ], []);
  for (const row of allRows(manifests)) {
    assert.deepEqual(row.existingSkillIds, []);
    assert.equal(row.candidates, undefined);
    assert.equal(row.parentStandardSkillIds, undefined);
  }
  assert.equal(manifests.get("manifest-engineering.json").summary.needingNewSkill, 1);
  assert.equal(manifests.get("manifest-engineering-9-12.json").summary.needingNewSkill, 1);
});

test("Wave-2 ETS1 work orders route exact legacy aliases to their own subject", () => {
  const code = "HS-ETS1-2";
  const manifests = manifestsFor([
    makeEntry("engineering", "engineering", "9", code, "NGSS"),
    makeEntry("science", "science", "9", code, "NGSS"),
  ], [
    makeSkill("plain", code, "NGSS", { subject: "science" }),
    makeSkill("stem", code, "NGSS-Engineering", { subject: "engineering" }),
    makeSkill("wrong", "HS-ETS1-3", "NGSS-Engineering", { subject: "engineering" }),
  ], "2");
  assert.deepEqual(manifests.get("manifest-engineering-9-12.json").entries[0].existingSkillIds, ["stem"]);
  assert.deepEqual(manifests.get("manifest-science-9-12.json").entries[0].existingSkillIds, ["plain"]);
});

test("new Wave-2 expansion skills never match their own work-order rows", () => {
  const code = "RI.9-10.6";
  const source = "CCSS-ELA — Wave 2 (seed k12w2-reading-9-12, original id expansion)";
  const manifests = manifestsFor([
    makeEntry("coded", "reading", "9", code),
    makeEntry("native", "reading", "9"),
  ], [makeSkill("expansion", code, "CCSS-ELA", { source })], "2");
  const [coded, native] = manifests.get("manifest-reading-9-12.json").entries;
  assert.deepEqual(coded.existingSkillIds, []);
  assert.equal(native.candidates, undefined);
});

test("wave options are explicit and invalid options fail instead of silently narrowing a check", () => {
  assert.deepEqual(parseArgs([]), { wave: "all", check: false, help: false });
  assert.deepEqual(parseArgs(["--wave", "2", "--check"]), { wave: "2", check: true, help: false });
  assert.deepEqual(parseArgs(["--check", "--wave=1"]), { wave: "1", check: true, help: false });
  assert.deepEqual(parseArgs(["--wave=all", "--help"]), { wave: "all", check: false, help: true });
  for (const args of [["--wave"], ["--wave="], ["--wave", "3"], ["--wave", "--check"], ["--wave=1", "--wave=2"], ["--chek"]]) {
    assert.throws(() => parseArgs(args));
  }
  assert.throws(() => manifestScopes("unknown"));
});

test("drift checks catch missing and changed files, cover both waves by default, and never write", (t) => {
  const repoRoot = mkdtempSync(join(tmpdir(), "k12-manifest-test-"));
  t.after(() => rmSync(repoRoot, { recursive: true, force: true }));
  const dataDir = join(repoRoot, "packages/skill-graphs/data");
  const universeDir = join(dataDir, "k12-universe");
  const outDir = join(repoRoot, "docs/curriculum/k12-2");
  mkdirSync(universeDir, { recursive: true });
  writeFileSync(join(dataDir, "catalogue.generated.json"), JSON.stringify({ skills: [] }));
  for (const subject of subjects) {
    writeFileSync(join(universeDir, `${subject}.json`), JSON.stringify({
      entries: grades.map((grade) => makeEntry(`${subject}.${grade}`, subject, grade)),
    }));
  }
  assert.equal(generateManifests({ repoRoot, check: true }).stale.length, 32);
  assert.equal(existsSync(outDir), false, "a check must not create its output directory");
  generateManifests({ repoRoot, wave: "1" });
  const mathPath = join(outDir, "manifest-math.json");
  writeFileSync(mathPath, "deliberate drift\n");
  generateManifests({ repoRoot, wave: "2" });
  assert.equal(readFileSync(mathPath, "utf8"), "deliberate drift\n", "Wave 2 must not overwrite Wave 1");
  assert.deepEqual(generateManifests({ repoRoot, wave: "2", check: true }).stale, []);
  assert.deepEqual(generateManifests({ repoRoot, check: true }).stale, ["manifest-math.json"]);
  assert.equal(readFileSync(mathPath, "utf8"), "deliberate drift\n");
  generateManifests({ repoRoot, wave: "1" });
  assert.deepEqual(generateManifests({ repoRoot, check: true }).stale, []);
  const artPath = join(outDir, "manifest-art.json");
  const artBody = readFileSync(artPath, "utf8");
  writeFileSync(artPath, `${artBody}\n`);
  rmSync(join(outDir, "manifest-art-9-12.json"));
  assert.deepEqual(generateManifests({ repoRoot, wave: "2", check: true }).stale, [
    "manifest-art.json", "manifest-art-9-12.json",
  ]);
  assert.equal(readFileSync(artPath, "utf8"), `${artBody}\n`);
  assert.equal(existsSync(join(outDir, "manifest-art-9-12.json")), false);
});
