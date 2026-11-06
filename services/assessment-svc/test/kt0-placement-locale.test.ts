/**
 * K-T0 — the baseline is a lesson-serving path too: every snapshot's
 * `contentLanguage` is decided per subject by the locale certification gate,
 * with placement always reviewed-only. Nothing changes today (English), and
 * nothing CAN change before a subject's placement items are reviewed in the
 * learner's language (K-T4): even a locale certified for every subject
 * serves English, because no reviewed item variant exists.
 *
 * No database: the frozen-bank path runs against a drizzle-shaped stand-in
 * holding synthetic items. Pool hashes are unchanged (contentLanguage is not
 * part of the hash).
 */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { SUBJECT_IDS } from "@aivo/aivo-intelligence-contracts";
import {
  buildLocaleCertificationRegistry,
  type ContentLocaleDecision,
  type LocaleCertificationFile,
} from "@aivo/content-pack/locale-certification";
import {
  observePlacementDecisionsForTest,
  placementLanguageFor,
  placementSubjectsOf,
  setPlacementRegistryForTest,
  snapshotContentLanguage,
} from "../src/services/placement-locale.js";
import { buildBaselineSnapshot } from "../src/services/baseline-bank-provider.js";
import { buildBaselineSnapshotFromDb, clearBankCacheForTest } from "../src/services/assessment-bank-db.js";

const TARGET_LOCALES = ["es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;

afterEach(() => {
  setPlacementRegistryForTest(null);
  observePlacementDecisionsForTest(null);
  clearBankCacheForTest();
});

function fileFor(locale: string, certifyAll: boolean, translationServing: LocaleCertificationFile["translationServing"] = "reviewed_only"): LocaleCertificationFile {
  return {
    kind: "aivo.locale-certification/1",
    locale,
    translationServing,
    records: SUBJECT_IDS.map((subject) => {
      const certified = locale === "en" || certifyAll;
      return {
        locale,
        subject,
        interfaceTranslated: true,
        contentState: certified ? "CERTIFIED" : "UNAVAILABLE",
        modelLanguageState: certified ? "CERTIFIED" : "UNAVAILABLE",
        direction: "ltr",
        tts: "UNAVAILABLE",
        asr: "UNAVAILABLE",
        ...(certified ? { certificationRef: `synthetic-test-certification:${locale}:${subject}` } : {}),
      };
    }) as LocaleCertificationFile["records"],
  };
}

function record(): ContentLocaleDecision[] {
  const seen: ContentLocaleDecision[] = [];
  observePlacementDecisionsForTest((d) => seen.push(d));
  return seen;
}

/** A drizzle-shaped stand-in for one frozen bank version and its items. */
function bankDb(items: Array<{ itemKey: string; subject: string; gradeBand: string }>) {
  const version = { id: "bank-v-synthetic", bankId: "baseline-core", version: "9.9.9", frozen: true, reviewState: "approved", contentHash: "sha256:synthetic" };
  const rows = items.map((it) => ({
    ...it,
    skillId: `${it.subject}.synthetic`,
    surface: "multiple_choice",
    prompt: `Synthetic question ${it.itemKey}`,
    choices: [{ id: "a", label: "1" }, { id: "b", label: "2" }],
    answerKey: "a",
    hints: [],
    modalities: ["visual"],
    lightReading: true,
    irtA: 1,
    irtB: 0,
    irtC: 0.2,
    measure: null,
    contentLanguage: null,
  }));
  let reads = 0;
  return {
    select: () => ({
      from: () => ({
        where: () => {
          reads += 1;
          const isVersions = reads === 1;
          return Object.assign(Promise.resolve(isVersions ? [version] : rows), {
            orderBy: () => Promise.resolve([version]),
          });
        },
      }),
    }),
  };
}

test("placement subjects canonicalize legacy bank spellings; ela spans reading and writing", () => {
  assert.deepEqual(placementSubjectsOf(["math", "ela", "social_studies", "sel", null, ""]), [
    "math",
    "reading",
    "social",
    "social-studies",
    "writing",
  ]);
});

test("a non-certified locale never serves non-English placement content (committed registry)", () => {
  for (const locale of TARGET_LOCALES) {
    for (const subject of SUBJECT_IDS) {
      const decision = placementLanguageFor({ requestedLocale: locale, subjects: [subject] });
      assert.equal(decision.servedLocale, "en", `${locale}/${subject}`);
      assert.equal(decision.fallbackApplied, true);
      assert.equal(decision.fallbackReason, "CONTENT_UNCERTIFIED");
      assert.equal(decision.translationServing, "reviewed_only");
    }
  }
  const en = placementLanguageFor({ subjects: ["math"] });
  assert.deepEqual({ served: en.servedLocale, fallback: en.fallbackApplied }, { served: "en", fallback: false });
});

test("placement is reviewed-only: a certified locale with machine translation allowed still serves English until reviewed items exist", () => {
  const { registry, issues } = buildLocaleCertificationRegistry([fileFor("en", true), fileFor("es", true, "reviewed_and_machine_labelled")]);
  assert.deepEqual(issues, []);
  setPlacementRegistryForTest(registry);
  const decision = placementLanguageFor({ requestedLocale: "es", subjects: ["math", "reading"] });
  assert.equal(decision.servedLocale, "en");
  assert.equal(decision.fallbackApplied, true);
  assert.equal(decision.fallbackReason, "TRANSLATION_MISSING");
  assert.equal(decision.translationServing, "reviewed_only");
  assert.ok(decision.gates.every((g) => g.decision?.status === "AVAILABLE"), "the gate itself passed; the items are what is missing");
});

test("the dev-seed snapshot's language comes from the gate and stays English, with the same pool hash", () => {
  const seen = record();
  const before = buildBaselineSnapshot({ learnerId: "synthetic-learner-1", gradeBand: "3", countPerSubject: 2 });
  const spanish = buildBaselineSnapshot({ learnerId: "synthetic-learner-1", gradeBand: "3", countPerSubject: 2, instructionalLocale: "es" });
  assert.equal(before.contentLanguage, "en");
  assert.equal(spanish.contentLanguage, "en");
  assert.equal(spanish.itemPoolSnapshotHash, before.itemPoolSnapshotHash);
  assert.equal(seen.length, 2, "each snapshot asked the gate once");
  assert.equal(seen[1]!.requestedLocale, "es");
  assert.equal(seen[1]!.fallbackApplied, true);
  assert.ok(seen[1]!.gates.length > 0, "decided per subject of the snapshot");
});

test("the frozen-bank snapshot (legacy and discovery-v1 selection) takes its language from the gate", async () => {
  const items = [
    ...["a", "b", "c"].map((k) => ({ itemKey: `math-${k}`, subject: "math", gradeBand: "3" })),
    ...["a", "b", "c"].map((k) => ({ itemKey: `ela-${k}`, subject: "ela", gradeBand: "3" })),
  ];
  for (const selectionVersion of [undefined, "discovery-v1"] as const) {
    clearBankCacheForTest();
    const seen = record();
    const snapshot = await buildBaselineSnapshotFromDb(bankDb(items), {
      learnerId: "synthetic-learner-2",
      gradeBand: "3",
      countPerSubject: 2,
      instructionalLocale: "fr",
      ...(selectionVersion ? { selectionVersion } : {}),
    });
    assert.ok(snapshot, "the stand-in bank serves");
    assert.equal(snapshot!.contentLanguage, "en");
    assert.equal(seen.length, 1, `${selectionVersion ?? "legacy"}: the gate decided the snapshot language`);
    assert.equal(seen[0]!.requestedLocale, "fr");
    assert.equal(seen[0]!.servedLocale, "en");
    assert.ok(seen[0]!.gates.some((g) => g.subject === "math"));
  }
});

test("snapshotContentLanguage asks for the source language when the caller resolved none", () => {
  const seen = record();
  assert.equal(snapshotContentLanguage([{ baseline: { subjectId: "math" } }]), "en");
  assert.equal(seen[0]!.requestedLocale, "en");
  assert.equal(seen[0]!.fallbackApplied, false);
});
