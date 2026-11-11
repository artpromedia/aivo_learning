/**
 * scripts/i18n/ui-term-consistency.mjs: one rendering per language for
 * product terms in the UI catalogs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { ROOT, CONFIG_PATH, BASELINE_PATH, againstBaseline, allFindings, findingsFor, flatten, loadConfig } from "../ui-term-consistency.mjs";

const config = loadConfig();
const LOCALES = ["es", "fr", "pt", "de", "zh", "ja", "ko", "ar", "hi"];

test("every term names one working rendering, labels and avoided renderings for all nine languages", () => {
  assert.deepEqual(Object.keys(config.terms).sort(), ["caseManager", "learner"]);
  for (const [termKey, term] of Object.entries(config.terms)) {
    assert.deepEqual(Object.keys(term.locales).sort(), [...LOCALES].sort(), termKey);
    for (const [locale, spec] of Object.entries(term.locales)) {
      const id = `${termKey}/${locale}`;
      assert.ok(spec.text && spec.label?.singular && spec.label?.plural, `${id} has a rendering and labels`);
      const canonical = new RegExp(spec.canonical, "iu");
      // The working rendering and its labels are themselves canonical, and none of them is an avoided rendering.
      for (const sample of [spec.text, spec.label.singular, spec.label.plural]) {
        assert.match(sample, canonical, `${id}: "${sample}" matches the canonical pattern`);
        for (const entry of spec.avoid) assert.doesNotMatch(sample, new RegExp(entry.pattern, "iu"), `${id}: "${sample}" is not an avoided rendering`);
      }
      assert.ok(spec.avoid.length > 0, `${id} lists what to avoid`);
      for (const entry of spec.avoid) {
        assert.doesNotThrow(() => new RegExp(entry.pattern, "iu"), `${id}: ${entry.pattern}`);
        if (entry.unlessEnglish) assert.doesNotThrow(() => new RegExp(entry.unlessEnglish, "iu"));
      }
    }
  }
});

test("the working renderings are recorded in the translation glossary as machine drafts, never as approved", () => {
  const glossary = JSON.parse(readFileSync(join(ROOT, "docs", "i18n", "translation-glossary.json"), "utf8"));
  const byKey = new Map(glossary.domainTerms.map((entry) => [entry.key, entry]));
  for (const [termKey, term] of Object.entries(config.terms)) {
    const entry = byKey.get(termKey);
    assert.ok(entry, `the glossary has a domain term ${termKey}`);
    assert.equal(entry.en, term.labels.singular);
    for (const [locale, spec] of Object.entries(term.locales)) {
      const slot = entry.translations[locale];
      assert.ok(slot, `${termKey}/${locale} has a glossary slot`);
      assert.equal(slot.text, spec.label.singular, `${termKey}/${locale}: the glossary and the checker name the same rendering`);
      // No native speaker has reviewed these. A binding status would make the
      // content translation pipeline enforce an unreviewed choice.
      assert.equal(slot.status, "machine_draft");
      assert.ok(glossary.reviewStatuses.includes(slot.status));
    }
  }
});

const term = config.terms.learner;
const check = (locale, english, translated) => findingsFor({ termKey: "learner", term, locale, english: { k: english }, translated: { k: translated } });

test("a string whose English uses the term must not use an avoided rendering", () => {
  assert.equal(check("fr", "Add a learner to your family", "Ajoutez un apprenant à votre famille").length, 0);
  const [finding] = check("fr", "Add a learner to your family", "Ajoutez un élève à votre famille");
  assert.deepEqual({ kind: finding.kind, found: finding.found, want: finding.want }, { kind: "avoid", found: "élève", want: "apprenant" });
  // Whole words only, in the English and in the translation.
  assert.equal(check("fr", "Learnership programme", "Programme pour élèves").length, 0, "the English does not use the term");
  assert.equal(check("es", "Learner progress", "Aprendizaje del estudiante").length, 0, "aprendizaje is not aprendiz");
  assert.equal(check("es", "Learner progress", "Progreso del aprendiz").length, 1);
  assert.equal(check("pt", "Your learner's plan", "O plano de aprendizagem do aluno").length, 0);
  // Inflected and attached forms are found.
  assert.equal(check("ko", "The learner finished", "학생이 완료했습니다").length, 1);
  assert.equal(check("hi", "Learners in this class", "इस कक्षा के लर्नरों").length, 1);
  assert.equal(check("ar", "The learner's work", "عمل المتعلم").length, 1, "written without the shadda");
  assert.equal(check("ar", "The learner's work", "عمل المتعلّم").length, 0);
  assert.equal(check("de", "Learner: {name}", "Lernende/r: {name}").length, 1);
  assert.equal(check("de", "Learner: {name}", "Lernende:r: {name}").length, 0);
  assert.equal(check("zh", "Each learner", "每位学员").length, 1);
});

test("a rendering that correctly translates another English word in the same string is not a finding", () => {
  assert.equal(check("fr", "Learners are students aged 5 to 18", "Les apprenants sont des élèves de 5 à 18 ans").length, 0);
  assert.equal(check("ko", "Student ID for this learner", "이 학습자의 학생 번호").length, 0);
  assert.equal(check("ja", "Learner (pupil record)", "学習者（生徒記録）").length, 0);
  // Without the other word, the same translation is a finding.
  assert.equal(check("ja", "Learner record", "生徒記録").length, 1);
  // The exemption is per avoided rendering: one that has no exemption still counts.
  assert.equal(check("zh", "Students and learners", "学生和学员").length, 1);
});

test("a string that IS the term must use the working rendering, and may say more than the bare label", () => {
  assert.equal(check("fr", "Learner", "Apprenant").length, 0);
  assert.equal(check("fr", "learners", "apprenants").length, 0);
  // An avoided rendering in a label is reported like in any other string.
  const [avoided] = check("fr", "Learner", "Élève");
  assert.deepEqual({ kind: avoided.kind, found: avoided.found, want: avoided.want }, { kind: "avoid", found: "Élève", want: "apprenant" });
  // A label that uses neither the working rendering nor a listed one is still wrong.
  const [singular] = check("fr", "Learner", "Participant");
  assert.deepEqual({ kind: singular.kind, want: singular.want }, { kind: "label", want: "Apprenant" });
  const [plural] = check("pt", "Learners", "Participantes");
  assert.deepEqual({ kind: plural.kind, want: plural.want }, { kind: "label", want: "Alunos" });
  assert.equal(check("de", " Learner ", "Lernende:r").length, 0, "surrounding space is ignored");
  // Fragments and fuller labels keep their wording: a fragment placed inside
  // "We couldn't find {recordKind}", a count label, an indefinite form.
  assert.equal(check("es", "learner", "ese perfil de estudiante").length, 0);
  assert.equal(check("ko", "Learners", "학습자 수").length, 0);
  assert.equal(check("ar", "Learner", "متعلّم").length, 0);
  assert.equal(check("ar", "learner", "هذا المتعلّم").length, 0);
  assert.equal(check("zh", "Learners", "学员人数").length, 1, "but not with an avoided rendering inside");
  const caseManager = config.terms.caseManager;
  const cm = findingsFor({ termKey: "caseManager", term: caseManager, locale: "hi", english: { k: "Case manager" }, translated: { k: "केस प्रबंधक" } });
  assert.equal(cm[0].want, "केस मैनेजर");
});

test("keys missing from a catalog and non-string values are skipped, and nested catalogs are flattened by path", () => {
  assert.deepEqual(flatten({ a: { b: "x", c: { d: "y" } }, e: ["z"] }), { "a.b": "x", "a.c.d": "y", e: ["z"] });
  assert.equal(findingsFor({ termKey: "learner", term, locale: "fr", english: { a: "Learner", b: ["Learner"] }, translated: { b: ["Élève"] } }).length, 0);
  assert.equal(findingsFor({ termKey: "learner", term, locale: "xx", english: { a: "Learner" }, translated: { a: "?" } }).length, 0);
});

test("the baseline only excuses findings that exist, each with a reason", () => {
  const findings = [
    { term: "learner", locale: "fr", key: "a.b" },
    { term: "learner", locale: "fr", key: "a.c" },
  ];
  const baseline = { accepted: [
    { term: "learner", locale: "fr", key: "a.b", reason: "The string quotes the school's own word for its pupils." },
    { term: "learner", locale: "fr", key: "gone", reason: "No longer a finding; this entry must be removed." },
    { term: "learner", locale: "fr", key: "a.c", reason: "" },
  ] };
  const { unexpected, stale, unexplained } = againstBaseline(findings, baseline);
  assert.deepEqual(unexpected, []);
  assert.deepEqual(stale, ["learner|fr|gone"]);
  assert.deepEqual(unexplained.map((entry) => entry.key), ["a.c"]);
  assert.deepEqual(againstBaseline(findings, { accepted: [] }).unexpected.length, 2);
});

test("the catalogs are consistent: every finding is an accepted exception, and the check exits 0", () => {
  const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"));
  const findings = allFindings();
  const { unexpected, stale, unexplained } = againstBaseline(findings, baseline);
  assert.deepEqual(unexpected.map((f) => `${f.locale} ${f.key}`), []);
  assert.deepEqual(stale, []);
  assert.deepEqual(unexplained, []);
  // Exceptions stay the exception.
  assert.ok(baseline.accepted.length <= 60, `${baseline.accepted.length} accepted exceptions`);
  const cli = spawnSync(process.execPath, [join(ROOT, "scripts", "i18n", "ui-term-consistency.mjs")], { encoding: "utf8" });
  assert.equal(cli.status, 0, cli.stdout);
  assert.match(cli.stdout, /ui term consistency: \d+ finding\(s\), \d+ accepted, 0 unexpected, 0 stale/);
  assert.ok(CONFIG_PATH.endsWith("ui-term-consistency.config.json"));
});
