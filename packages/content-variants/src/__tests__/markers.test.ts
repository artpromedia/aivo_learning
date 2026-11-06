import { describe, expect, it } from "vitest";
import { extractLessonUnit, type LessonTemplateSource } from "../server/extract.js";
import { checkMarkersAgainstUnits, parseSourceMarkerFile, type SourceMarkerFile } from "../server/markers.js";
import { sourceHash } from "../server/hash.js";
import { SOURCE_MARKERS_SCHEMA } from "../types.js";
import { ECHO_LESSON, NOVA_LESSON, OPTIONS } from "./fixtures.js";

const echo = () => extractLessonUnit(ECHO_LESSON as LessonTemplateSource, OPTIONS);

function markerFile(units: SourceMarkerFile["units"]): SourceMarkerFile {
  return { schema: SOURCE_MARKERS_SCHEMA, domain: "lessons", units };
}

describe("source markers", () => {
  const e4Prompt = 'Say it with me: "sun". Your turn.';

  it("add spans the rules cannot see, pinned to the English", () => {
    const markers = markerFile({
      "echo.s.v1": {
        fields: {
          "lesson.steps[#e4].prompt": {
            sourceHash: sourceHash(e4Prompt),
            protect: [{ kind: "target_language", text: "Your turn" }],
          },
        },
      },
    });
    const unit = extractLessonUnit(ECHO_LESSON as LessonTemplateSource, { ...OPTIONS, markers });
    const spans = unit.fields.find((f) => f.path === "lesson.steps[#e4].prompt")!.protected;
    expect(spans.map((s) => [s.text, s.origin, s.lang])).toEqual([
      ["sun", "auto", "en"],
      ["Your turn", "marker", "en"],
    ]);
  });

  it("are ignored once the English field changes", () => {
    const markers = markerFile({
      "echo.s.v1": { fields: { "lesson.steps[#e4].prompt": { sourceHash: sourceHash("older English"), protect: [{ kind: "target_language", text: "Your turn" }] } } },
    });
    const unit = extractLessonUnit(ECHO_LESSON as LessonTemplateSource, { ...OPTIONS, markers });
    expect(unit.fields.find((f) => f.path === "lesson.steps[#e4].prompt")!.protected.map((s) => s.text)).toEqual(["sun"]);
    expect(checkMarkersAgainstUnits(markers, new Map([[unit.unitId, unit]])).map((i) => i.code)).toEqual(["marker_stale_field"]);
  });

  it("release an automatic span and change a role between translatable and learning text", () => {
    const why = NOVA_LESSON.lesson.why;
    const choice = "Great";
    const markers = markerFile({
      "nova.compare.v1": {
        fields: {
          "lesson.why": { sourceHash: sourceHash(why), release: ["Nova"] },
          "lesson.steps[#n4].choices[0].t": { sourceHash: sourceHash(choice), role: "learning_text", targetLanguage: "en" },
        },
      },
    });
    const unit = extractLessonUnit(NOVA_LESSON as LessonTemplateSource, { ...OPTIONS, markers });
    expect(unit.fields.find((f) => f.path === "lesson.why")!.protected).toEqual([]);
    expect(unit.fields.find((f) => f.path === "lesson.steps[#n4].choices[0].t")).toMatchObject({
      role: "learning_text",
      targetLanguage: "en",
      reason: "marker:learning_text",
    });
  });

  it("never turn an identifier or answer key into translatable text", () => {
    const markers = markerFile({
      "nova.compare.v1": { fields: { "lesson.steps[#n2].micSeed": { sourceHash: sourceHash("three fourths is bigger"), role: "translatable" } } },
    });
    const unit = extractLessonUnit(NOVA_LESSON as LessonTemplateSource, { ...OPTIONS, markers });
    expect(unit.fields.find((f) => f.path === "lesson.steps[#n2].micSeed")!.role).toBe("answer_bound");
    expect(checkMarkersAgainstUnits(markers, new Map([[unit.unitId, unit]])).map((i) => i.code)).toEqual(["marker_role_not_allowed"]);
  });

  it("make a marking-required unit draftable only while the confirmation matches the unit hash", () => {
    const hash = echo().unitSourceHash;
    const confirmed = markerFile({ "echo.s.v1": { markingComplete: { unitSourceHash: hash, by: "synthetic-author", at: "2026-11-06T09:00:00Z" } } });
    expect(extractLessonUnit(ECHO_LESSON as LessonTemplateSource, { ...OPTIONS, markers: confirmed }).draftable).toBe(true);

    const edited = { ...ECHO_LESSON, lesson: { ...ECHO_LESSON.lesson, title: "The S sound, again" } };
    const after = extractLessonUnit(edited as LessonTemplateSource, { ...OPTIONS, markers: confirmed });
    expect(after.markingComplete).toBe(false);
    expect(after.draftable).toBe(false);
    expect(checkMarkersAgainstUnits(confirmed, new Map([[after.unitId, after]])).map((i) => i.code)).toEqual(["marker_stale_confirmation"]);
  });

  it("report protected text that is not in the English, and unknown units or paths", () => {
    const markers = markerFile({
      "echo.s.v1": { fields: { "lesson.steps[#e4].prompt": { sourceHash: sourceHash(e4Prompt), protect: [{ kind: "target_language", text: "moon" }] } } },
      "echo.gone.v1": {},
    });
    const unit = echo();
    expect(checkMarkersAgainstUnits(markers, new Map([[unit.unitId, unit]])).map((i) => i.code).sort()).toEqual([
      "marker_orphan_unit",
      "marker_span_not_in_source",
    ]);
  });

  it("parse strictly", () => {
    expect(parseSourceMarkerFile(markerFile({}), "lessons").issues).toEqual([]);
    const bad = parseSourceMarkerFile(
      {
        schema: SOURCE_MARKERS_SCHEMA,
        domain: "lessons",
        units: {
          u: {
            fields: { "not a path": { sourceHash: "md5:x", role: "fixed", protect: [{ kind: "emoji", text: "" }] } },
            markingComplete: { unitSourceHash: "sha256:abc", by: "", at: "yesterday" },
            extra: 1,
          },
        },
      },
      "lessons",
    );
    expect(bad.markers).toBeNull();
    expect(new Set(bad.issues.map((i) => i.code))).toEqual(new Set(["marker_shape", "marker_path"]));
    expect(parseSourceMarkerFile({ schema: SOURCE_MARKERS_SCHEMA, domain: "scenes", units: {} }, "lessons").issues.map((i) => i.code)).toEqual([
      "marker_domain",
    ]);
  });
});
