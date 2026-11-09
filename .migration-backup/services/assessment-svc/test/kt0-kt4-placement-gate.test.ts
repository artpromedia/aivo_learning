/**
 * K-T0 × K-T4 merge step: the placement gate `/start` asks by default is
 * K-T0's locale certification registry (purpose `placement`), not a
 * hard-coded source-only answer. With the committed registry every
 * non-English locale is UNAVAILABLE, so nothing changes for learners; a
 * registry that certifies Spanish math for placement certifies exactly that.
 */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { SUBJECT_IDS } from "@aivo/aivo-intelligence-contracts";
import { buildLocaleCertificationRegistry, type LocaleCertificationFile } from "@aivo/content-pack/locale-certification";
import { placementCertified, setPlacementRegistryForTest } from "../src/services/placement-locale.js";
import { placementGate, REGISTRY_PLACEMENT_GATE, setPlacementGateForTest } from "../src/services/placement-language.js";

const TARGET_LOCALES = ["es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;

afterEach(() => {
  setPlacementRegistryForTest(null);
  setPlacementGateForTest(null);
});

function fileFor(locale: string, certified: (subject: string) => boolean): LocaleCertificationFile {
  return {
    kind: "aivo.locale-certification/1",
    locale,
    translationServing: "reviewed_only",
    records: SUBJECT_IDS.map((subject) => {
      const ok = locale === "en" || certified(subject);
      return {
        locale,
        subject,
        interfaceTranslated: true,
        contentState: ok ? "CERTIFIED" : "UNAVAILABLE",
        modelLanguageState: ok ? "CERTIFIED" : "UNAVAILABLE",
        direction: "ltr",
        tts: "UNAVAILABLE",
        asr: "UNAVAILABLE",
        ...(ok ? { certificationRef: `synthetic-test-certification:${locale}:${subject}` } : {}),
      };
    }) as LocaleCertificationFile["records"],
  };
}

test("the default placement gate is K-T0's registry decision", () => {
  assert.equal(placementGate(), REGISTRY_PLACEMENT_GATE);
});

test("committed registry: no non-English locale is certified for placement in any subject", () => {
  for (const locale of TARGET_LOCALES) {
    for (const subject of SUBJECT_IDS) {
      assert.equal(placementGate().certified(locale, subject), false, `${locale} ${subject}`);
    }
  }
  assert.equal(placementCertified("en", "math"), true);
});

test("a registry certifying Spanish math certifies exactly Spanish math, and maps scoring keys to contract ids", () => {
  const { registry, issues } = buildLocaleCertificationRegistry([
    fileFor("en", () => true),
    fileFor("es", (subject) => subject === "math" || subject === "life"),
  ]);
  assert.deepEqual(issues, []);
  setPlacementRegistryForTest(registry);
  assert.equal(placementGate().certified("es", "math"), true);
  assert.equal(placementGate().certified("es", "reading"), false);
  assert.equal(placementGate().certified("fr", "math"), false);
  // @aivo/scoring emits `life-skills`; the contract record is `life`.
  assert.equal(placementGate().certified("es", "life-skills"), true);
});
