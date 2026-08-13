/**
 * All-Tutors Agentic Program — get_language_activity executor tests.
 *
 * The executor is retrieval-only over the sealed lingua starter pack:
 * every returned activity must trace back to a pack activity id verbatim
 * (no composed Spanish, no free translation, no assessment), Spanish is
 * the only approved language, and the ACTFL tag rides through as source
 * metadata — never as a verified alignment or CEFR claim.
 *
 * Imported directly (not via src/agent/tools.js) so this suite does not
 * depend on sibling domain modules still being written.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getLanguageActivity,
  buildLanguageActivityIndex,
  GET_LANGUAGE_ACTIVITY_SCHEMA,
} from "../src/agent/domain/language-activities.js";
import { linguaStarterPack } from "../src/content-packs/lingua.pack.js";
import type { ContentPack } from "@aivo/content-pack/authoring";
import type { DomainToolContext } from "../src/agent/tools.js";
import type { LessonObservation } from "../src/agent/orchestrator.js";

function ctx(brain?: Record<string, unknown>): DomainToolContext {
  const observation: LessonObservation = {
    beatIndex: 2,
    totalBeats: 8,
    beatKind: "guided",
    beatKinds: ["welcome", "goal", "micro", "example", "guided", "guided", "check", "celebrate"],
    prompt: "It's 9:00 p.m. and you're greeting your neighbor. Which greeting fits?",
    learnerResponse: "buenas noches",
    isCorrect: true,
    skillId: "actfl.nl.com.greet",
  };
  return { learnerId: "22222222-2222-4222-8222-222222222222", observation, brain };
}

interface ActivityPayload {
  id: string;
  title: string;
  skill_area: string;
  prompt_summary: string;
  source: string;
}

const activitiesOf = (r: Record<string, unknown>): ActivityPayload[] => {
  assert.equal(r.error, undefined);
  return r.activities as ActivityPayload[];
};
const idsOf = (r: Record<string, unknown>): string[] => activitiesOf(r).map((a) => a.id);

const PACK_BY_ID = new Map(linguaStarterPack.activities.map((a) => [a.id, a]));

describe("get_language_activity schema", () => {
  it("advertises an object schema with the retrieval-only posture", () => {
    assert.equal((GET_LANGUAGE_ACTIVITY_SCHEMA.parameters as { type: string }).type, "object");
    assert.equal(GET_LANGUAGE_ACTIVITY_SCHEMA.parameters.additionalProperties, false);
    assert.deepEqual(
      (GET_LANGUAGE_ACTIVITY_SCHEMA.parameters as { required: string[] }).required,
      ["skill_area"],
    );
    const props = (GET_LANGUAGE_ACTIVITY_SCHEMA.parameters as {
      properties: Record<string, { enum?: string[] }>;
    }).properties;
    assert.deepEqual(props.skill_area.enum, ["vocabulary", "grammar", "comprehension", "speaking"]);
    // The model must be told this tool only retrieves approved activities
    // and never free-translates or assesses.
    assert.match(GET_LANGUAGE_ACTIVITY_SCHEMA.description, /retriev/i);
    assert.match(GET_LANGUAGE_ACTIVITY_SCHEMA.description, /approved/i);
    assert.match(GET_LANGUAGE_ACTIVITY_SCHEMA.description, /never performs\s+free translation/i);
    assert.match(GET_LANGUAGE_ACTIVITY_SCHEMA.description, /never assesses/i);
  });
});

describe("get_language_activity happy paths", () => {
  it("returns up to 3 speaking activities in pack order", () => {
    const result = getLanguageActivity({ skill_area: "speaking" }, ctx());
    assert.deepEqual(idsOf(result), ["lingua-inst-01", "lingua-inst-02", "lingua-guided-01"]);
    for (const a of activitiesOf(result)) {
      assert.equal(a.skill_area, "speaking");
      assert.equal(a.source, "lingua starter pack (authored, reviewed)");
    }
    assert.equal(result.language, "es");
  });

  it("narrows comprehension activities by topic", () => {
    const result = getLanguageActivity({ skill_area: "comprehension", topic: "menu" }, ctx());
    assert.deepEqual(idsOf(result), ["lingua-form-02", "lingua-reteach-02", "lingua-ind-01"]);
  });

  it("finds cognate work under vocabulary", () => {
    const result = getLanguageActivity({ skill_area: "vocabulary", topic: "cognates" }, ctx());
    assert.deepEqual(idsOf(result), ["lingua-reteach-02", "lingua-ind-04"]);
  });

  it("matches topics diacritic-insensitively (cafe → Café Sol)", () => {
    const accented = getLanguageActivity({ skill_area: "comprehension", topic: "café" }, ctx());
    const plain = getLanguageActivity({ skill_area: "comprehension", topic: "cafe" }, ctx());
    assert.deepEqual(idsOf(accented), idsOf(plain));
    assert.ok(idsOf(plain).includes("lingua-form-02"));
  });

  it("maps grammar to the pack's question/answer form-echo work", () => {
    const result = getLanguageActivity({ skill_area: "grammar" }, ctx());
    assert.deepEqual(idsOf(result), ["lingua-inst-02", "lingua-guided-03", "lingua-form-01"]);
  });

  it("accepts Spanish under BCP-47 tags and common names", () => {
    for (const language of ["es", "ES", "es-MX", "es-419", "Spanish", "español", "ESPAÑOL", "spa", "castellano"]) {
      const result = getLanguageActivity({ skill_area: "speaking", language }, ctx());
      assert.equal(result.error, undefined, `rejected approved language spelling "${language}"`);
      assert.equal(result.language, "es");
    }
  });
});

describe("get_language_activity provenance and alignment honesty", () => {
  it("returns only activities that exist verbatim in the sealed pack", () => {
    for (const area of ["vocabulary", "grammar", "comprehension", "speaking"]) {
      const result = getLanguageActivity({ skill_area: area }, ctx());
      for (const a of activitiesOf(result)) {
        const authored = PACK_BY_ID.get(a.id);
        assert.ok(authored, `${a.id} is not a pack activity id`);
        // The summary must be a leading slice of the AUTHORED prompt —
        // proof the tool composed no new target-language content.
        assert.ok(authored!.prompt.startsWith(a.prompt_summary.replace(/…$/, "")));
      }
    }
  });

  it("carries pack id + content digest as provenance", () => {
    const result = getLanguageActivity({ skill_area: "speaking" }, ctx());
    const pack = result.source_pack as { id: string; version: string; content_digest: string };
    assert.equal(pack.id, "lingua-world-languages-nl-starter");
    assert.equal(pack.version, linguaStarterPack.version);
    assert.match(pack.content_digest, /^[0-9a-f]{64}$/);
    assert.equal(pack.content_digest, linguaStarterPack.review?.contentDigest);
  });

  it("passes ACTFL through as a source tag, never as a CEFR/alignment claim", () => {
    const result = getLanguageActivity({ skill_area: "comprehension" }, ctx());
    assert.equal(result.proficiency_source_tag, "ACTFL Novice-Low");
    assert.match(String(result.alignment_note), /not a verified alignment/i);
    assert.ok(!JSON.stringify(result).includes("CEFR"), "output must never mention CEFR");
  });
});

describe("get_language_activity honest failures", () => {
  it("refuses unapproved languages with the exact approved-set pointer", () => {
    for (const [language, echoed] of [
      ["fr", "fr"],
      ["French", "French"],
      ["zh-CN", "zh-CN"],
      ["Klingon", "Klingon"],
    ] as const) {
      const result = getLanguageActivity({ skill_area: "speaking", language }, ctx());
      assert.equal(
        result.error,
        `no approved curriculum for '${echoed}' — the approved set is Spanish (es) at ACTFL Novice-Low`,
      );
      assert.equal(result.activities, undefined, "no activities may ride along a refusal");
    }
  });

  it("clips a hostile language echo instead of reflecting it whole", () => {
    const result = getLanguageActivity(
      { skill_area: "speaking", language: "x".repeat(500) },
      ctx(),
    );
    assert.ok(typeof result.error === "string" && result.error.length <= 130);
  });

  it("refuses a missing or unknown skill_area", () => {
    for (const args of [{}, { skill_area: "listening" }, { skill_area: 3 }, { skill_area: null }]) {
      const result = getLanguageActivity(args as Record<string, unknown>, ctx());
      assert.ok(typeof result.error === "string" && result.error.includes("skill_area"));
    }
  });

  it("refuses non-string language and topic values", () => {
    const badLang = getLanguageActivity({ skill_area: "speaking", language: 42 }, ctx());
    assert.ok(typeof badLang.error === "string" && badLang.error.includes("language"));
    const badTopic = getLanguageActivity({ skill_area: "speaking", topic: {} }, ctx());
    assert.ok(typeof badTopic.error === "string" && badTopic.error.includes("topic"));
  });

  it("reports honest empty (not an error, not an invention) on a no-match topic", () => {
    const result = getLanguageActivity(
      { skill_area: "grammar", topic: "quantum entanglement" },
      ctx(),
    );
    assert.equal(result.error, undefined);
    assert.deepEqual(result.activities, []);
    assert.ok(typeof result.note === "string" && result.note.includes("no approved activity"));
    assert.equal(result.proficiency_source_tag, undefined);
  });

  it("says so when the approved pack is unavailable", () => {
    const result = getLanguageActivity({ skill_area: "speaking" }, ctx(), []);
    assert.ok(typeof result.error === "string" && result.error.includes("unavailable"));
  });

  it("never throws on hostile args", () => {
    for (const args of [
      { skill_area: ["speaking"] },
      { skill_area: "speaking", language: null },
      { skill_area: "speaking", topic: 9 },
      { skill_area: "vocabulary", topic: "  \n\t  " },
      { skill_area: "vocabulary", language: "" },
    ]) {
      assert.doesNotThrow(() => getLanguageActivity(args as Record<string, unknown>, ctx()));
    }
  });
});

describe("get_language_activity output bounding", () => {
  it("caps activities at 3 with clipped fields for every skill area", () => {
    for (const area of ["vocabulary", "grammar", "comprehension", "speaking"]) {
      const result = getLanguageActivity({ skill_area: area }, ctx());
      const activities = activitiesOf(result);
      assert.ok(activities.length >= 1 && activities.length <= 3, `${area} count`);
      for (const a of activities) {
        assert.ok(a.prompt_summary.length <= 160, `${a.id} summary too long`);
        assert.ok(a.title.length <= 80);
        assert.ok(a.source.length <= 200);
      }
    }
  });

  it("keeps the no-match note bounded even for a maximal topic", () => {
    const result = getLanguageActivity(
      { skill_area: "comprehension", topic: "z".repeat(400) },
      ctx(),
    );
    assert.ok(typeof result.note === "string" && result.note.length <= 200);
  });

  it("is deterministic: identical input yields an identical payload", () => {
    const a = getLanguageActivity({ skill_area: "vocabulary", topic: "menu" }, ctx());
    const b = getLanguageActivity({ skill_area: "vocabulary", topic: "menu" }, ctx());
    assert.deepEqual(a, b);
  });
});

describe("get_language_activity index construction", () => {
  it("indexes every mapped pack activity exactly once", () => {
    const index = buildLanguageActivityIndex(linguaStarterPack);
    assert.equal(index.length, linguaStarterPack.activities.length);
    assert.equal(new Set(index.map((e) => e.id)).size, index.length);
  });

  it("skips unmapped pack skills instead of guessing an area", () => {
    const fake = {
      ...linguaStarterPack,
      activities: [
        { ...linguaStarterPack.activities[0], id: "x-1", skillId: "actfl.nl.com.greet" },
        { ...linguaStarterPack.activities[0], id: "x-2", skillId: "someday.jlpt.n5.kanji" },
      ],
    } as unknown as ContentPack;
    const index = buildLanguageActivityIndex(fake);
    assert.deepEqual(index.map((e) => e.id), ["x-1"]);
  });
});
