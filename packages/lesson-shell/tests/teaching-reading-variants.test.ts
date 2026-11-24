/**
 * A studio's lower-reading-load copy may change words and nothing else: the
 * guards that compare a copy variant with the generator's own studio.
 */
import { describe, expect, it } from "vitest";
import { extractProseFromLesson } from "@aivo/pedagogy";
import { composeLesson } from "../src/compose.js";
import { teachingSegmentSchema } from "../src/teaching-segment.js";
import { cadenceScriptEntries } from "../src/teaching/domains/cadence-dump.js";
import type { CadenceModel } from "../src/teaching/domains/cadence-schema.js";
import {
  applyStudioCopyVariant, checkStudioCopy, copyReplacementIssue, mapStudioCopy, studioCopyStrings, studioCopyVariantByRef,
  studioCopyVariantFor, studioCopyVariantRef, studioFeedbackCopy, STUDIO_COPY_KEYS, STUDIO_COPY_VARIANTS, STUDIO_FEEDBACK_KEYS,
  STUDIO_NARRATION_KEYS, type StudioCopyVariant,
} from "../src/teaching-reading-variants.js";
import { getTemplateById } from "../src/templates/index.js";
import type { TutorAdaptationProfile } from "../src/types.js";

function composed(id: string) {
  const template = getTemplateById(id)!;
  const adaptation = {
    learnerTenantId: "t", tutorSlug: template.tutorSlug, subject: "x", gradeLevel: null, targetGradeLevel: null,
    currentAbilityLevel: "on_grade", difficultyBand: "on_grade", masteryBySkill: {}, confidenceBySkill: {},
    strengths: [], needs: [], accommodations: [], preferredScaffolds: [], pacing: "moderate", renderProfile: {},
    provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessmentIds: [] },
  } as unknown as TutorAdaptationProfile;
  return composeLesson({ template, adaptation, mode: "lesson" });
}
const studioOf = (id: string) => {
  const c = composed(id);
  return { c, studio: c.lesson.steps.find((step) => step.teaching)!.teaching as unknown };
};
/** The lessons the two registered variants were written for. */
const FIXTURES = [
  ["chrono.life-long-ago-vs-today.v1", "chrono.chrono-source-inquiry.c3.3.D2.His.1#reading/1"],
  ["cadence.eight-count-beat.v1", "cadence.motif_workshop.ncas.music.depth.2.improvise-patterns#reading/1"],
] as const;
const variantById = (id: string) => STUDIO_COPY_VARIANTS.find((variant) => variant.variantId === id)!;
type AnyRecord = Record<string, any>;

describe("studio copy keys", () => {
  it("narration keys are read by the contract's prose walk and feedback keys are not", () => {
    for (const key of STUDIO_NARRATION_KEYS) expect(extractProseFromLesson({ [key]: "Some words to read here." }), key).toBe("Some words to read here.");
    for (const key of STUDIO_FEEDBACK_KEYS) expect(extractProseFromLesson({ [key]: "Some words to read here." }), key).toBe("");
    expect([...STUDIO_COPY_KEYS].sort()).toEqual([...STUDIO_NARRATION_KEYS, ...STUDIO_FEEDBACK_KEYS].sort());
  });

  it("copy is the captions, cues and feedback outside a state; a state is never entered", () => {
    const segment = {
      path: "p", model: {
        kind: "k", construct: "not copy",
        beats: [{ id: "b", caption: "c", why: "w", state: { title: "t", caption: "inside a state", hints: ["x"] } }],
        guided: { prompt: "q", hints: ["h1", "h2"], right: "r", choices: [{ label: "A" }, { label: "B", feedback: "f" }], presentation: { choices: [{ id: "a", label: "A" }], responses: [{ id: "a", explanation: "e" }] } },
        misconception: { claim: { type: "x", params: { answer: "A" } }, feedbackYes: "y", feedbackNo: "n" },
        create: { prompt: "cp", reflectionStems: ["s1"], options: [{ id: "o", label: "control label" }] },
      },
    };
    expect(studioCopyStrings(segment).map((entry) => `${entry.key}:${entry.text}`)).toEqual([
      "path:p", "caption:c", "why:w", "prompt:q", "hints:h1", "hints:h2", "right:r", "feedback:f", "explanation:e", "feedbackYes:y", "feedbackNo:n", "prompt:cp", "reflectionStems:s1",
    ]);
    expect(studioFeedbackCopy(segment)).toEqual(["p", "r", "f", "e", "y", "n", "s1"]);
    const upper = mapStudioCopy(segment, (text) => text.toUpperCase()) as AnyRecord;
    expect(upper.model.beats[0].state).toEqual(segment.model.beats[0]!.state);
    expect(upper.model.construct).toBe("not copy");
    expect(upper.model.guided.choices).toEqual([{ label: "A" }, { label: "B", feedback: "F" }]);
    expect(upper.model.misconception.claim).toEqual(segment.model.misconception.claim);
    expect(upper.model.create.options).toEqual(segment.model.create.options);
  });
});

describe("the registered copy variants", () => {
  it.each(FIXTURES)("%s: %s applies to the generated studio and changes only words", (templateId, variantId) => {
    const { c, studio } = studioOf(templateId);
    const variant = variantById(variantId);
    expect(studioCopyVariantFor(c.teachingAttachment)).toBe(variant);
    const applied = applyStudioCopyVariant(studio, variant);
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    expect(applied.replaced).toBeGreaterThanOrEqual(variant.copy.length);
    expect(checkStudioCopy(studio, applied.segment, variant.requiredTerms)).toEqual({ ok: true, changed: applied.replaced });
    const parsed = teachingSegmentSchema.safeParse(applied.segment);
    expect(parsed.success).toBe(true);

    // The diagram, its text equivalent, the evidence and the controls: identical, value for value.
    const before = (studio as AnyRecord).model, after = (applied.segment as AnyRecord).model;
    const states = (model: AnyRecord) => [...model.beats, model.guided, ...(model.misconception.reteach ?? []), model.fresh ?? model.misconception.fresh, model.misconception].map((part) => part?.state);
    expect(states(after)).toEqual(states(before));
    for (const task of ["guided", "fresh"] as const) {
      const a = after[task] ?? after.misconception[task], b = before[task] ?? before.misconception[task];
      expect(a.id).toBe(b.id);
      expect(a.action ?? a.ask).toBe(b.action ?? b.ask);
      expect(a.correct).toBe(b.correct);
      expect((a.choices ?? a.presentation.choices).map((choice: AnyRecord) => choice.label)).toEqual((b.choices ?? b.presentation.choices).map((choice: AnyRecord) => choice.label));
      if (a.presentation) expect(a.presentation.responses.map((r: AnyRecord) => [r.id, r.accepted])).toEqual(b.presentation.responses.map((r: AnyRecord) => [r.id, r.accepted]));
    }
    expect(after.kind).toBe(before.kind);
    expect(after.construct).toBe(before.construct);
    expect(after.beats.map((beat: AnyRecord) => beat.id)).toEqual(before.beats.map((beat: AnyRecord) => beat.id));

    // Every term the objective requires is still used wherever the generator's copy used it.
    const original = studioCopyStrings(studio), reworded = studioCopyStrings(applied.segment);
    for (const term of variant.requiredTerms) {
      const pattern = new RegExp(`\\b${term}\\b`, "i");
      original.forEach((entry, index) => { if (pattern.test(entry.text)) expect(reworded[index]!.text, `${term} in: ${entry.text}`).toMatch(pattern); });
    }
  });

  it("each replacement restates wording the generator really produces, with no duplicates", () => {
    for (const variant of STUDIO_COPY_VARIANTS) {
      expect(new Set(variant.copy.map((entry) => entry.from)).size, variant.variantId).toBe(variant.copy.length);
      for (const entry of variant.copy) {
        expect(entry.to).not.toBe(entry.from);
        expect(copyReplacementIssue(entry.from, entry.to, variant.requiredTerms), entry.from).toBeNull();
      }
    }
    expect(new Set(STUDIO_COPY_VARIANTS.map((variant) => `${variant.tutorSlug}|${variant.kind}|${variant.modelSkillId}`)).size).toBe(STUDIO_COPY_VARIANTS.length);
    expect(new Set(STUDIO_COPY_VARIANTS.map((variant) => variant.variantId)).size).toBe(STUDIO_COPY_VARIANTS.length);
  });

  it("the chronology copy keeps its dates, its quoted evidence and its time-order words", () => {
    const { studio } = studioOf("chrono.life-long-ago-vs-today.v1");
    const applied = applyStudioCopyVariant(studio, variantById(FIXTURES[0][1]));
    if (!applied.ok) throw new Error("variant did not apply");
    const text = studioCopyStrings(applied.segment).map((entry) => entry.text).join(" ");
    for (const year of ["1880", "1920", "2020"]) expect(text).toContain(year);
    for (const quote of ["“A 1880 town record lists a station and two shops.”", "“A 1920 town record lists a bridge and six market stalls.”", "“A 2020 town record lists a library in the former station.”", "“The station may have helped traders reach the town.”"]) expect(text).toContain(quote);
    expect(text).toMatch(/\bchanged\b/);
    expect(text).toMatch(/\bstayed the same\b/);
    expect(text).toMatch(/\bstill\b/);
  });

  it("the reworded studios meet the copy rules their tutors' own copy is held to", () => {
    // Cadence (cadence-copy-lint.test.ts): length limits, no internal names or hyphenated coinages, sentences end, no answer in a prompt or hint.
    const cadence = applyStudioCopyVariant(studioOf("cadence.eight-count-beat.v1").studio, variantById(FIXTURES[1][1]));
    if (!cadence.ok) throw new Error("variant did not apply");
    const model = (cadence.segment as AnyRecord).model as CadenceModel<unknown>;
    for (const entry of cadenceScriptEntries(model)) {
      expect(entry.text.length, entry.path).toBeGreaterThan(0);
      expect(entry.text.length, entry.path).toBeLessThanOrEqual(entry.limit);
      expect(entry.text, entry.path).not.toMatch(/_|aivo\.|u\.music\.|undefined|NaN|\[object|TODO|TBD|placeholder/);
      expect(entry.text, entry.path).not.toMatch(/\b[a-z]+[A-Z][a-zA-Z]*\b|\b[a-z]+-[a-z]+\b|\s{2,}/);
      expect(entry.text, entry.path).not.toMatch(/(?=.*\bbox(?:es)?\b)(?=.*\bunits?\b)/);
      if (entry.sentence) expect(entry.text, entry.path).toMatch(/[.!?]$/);
    }
    for (const task of [model.guided, model.misconception.fresh]) {
      const answer = task.choices[task.correct]!.label.toLowerCase();
      for (const text of [task.prompt, ...task.hints]) expect(text.toLowerCase()).not.toContain(answer);
    }
    expect(model.misconception.prompt.toLowerCase()).not.toContain(model.guided.choices[model.guided.correct]!.label.toLowerCase());

    // Chrono (chrono-copy.test.ts): no internal names or raw ids, a framed misconception, a real explanation.
    const chrono = applyStudioCopyVariant(studioOf("chrono.life-long-ago-vs-today.v1").studio, variantById(FIXTURES[0][1]));
    if (!chrono.ok) throw new Error("variant did not apply");
    const source = (chrono.segment as AnyRecord).model;
    const copy = studioCopyStrings(chrono.segment).map((entry) => entry.text).join("\n");
    expect(copy).not.toMatch(/\bCHRONO\b|:\s*Community(?:\s|$)|\b(?:place|event)-\d+\b|\baivo\.|\bc3\.|\bCHR-\d+\b|Already happened|Read the years aloud if helpful|\bundefined\b|\bNaN\b/);
    expect(source.misconception.claim).toMatch(/^Someone says: .+Is that right\?$/);
    expect(source.misconception.explanation.length).toBeGreaterThan(40);
  });

  it("a reference names a variant only while it is the same copy", () => {
    const variant = STUDIO_COPY_VARIANTS[0]!;
    const ref = studioCopyVariantRef(variant);
    expect(ref).toEqual({ variantId: variant.variantId, version: variant.version, digest: expect.stringMatching(/^[0-9a-f]{16}$/) });
    expect(studioCopyVariantByRef(ref)).toBe(variant);
    expect(studioCopyVariantByRef({ ...ref, digest: "0000000000000000" })).toBeNull();
    expect(studioCopyVariantByRef({ ...ref, version: ref.version + 1 })).toBeNull();
    expect(studioCopyVariantRef({ ...variant, copy: [...variant.copy.slice(1)] }).digest).not.toBe(ref.digest);
    expect(studioCopyVariantFor({ tutorSlug: "chrono", kind: "chrono-timeline", modelSkillId: variant.modelSkillId })).toBeNull();
    expect(studioCopyVariantFor({ tutorSlug: "chrono", kind: null, modelSkillId: null })).toBeNull();
  });
});

describe("applyStudioCopyVariant", () => {
  const { studio } = studioOf("cadence.eight-count-beat.v1");
  const variant = variantById(FIXTURES[1][1]);

  it("applies nothing when one replacement restates words the studio does not carry", () => {
    const stale: StudioCopyVariant = { ...variant, copy: [...variant.copy, { from: "Words the generator never wrote.", to: "Other words." }] };
    expect(applyStudioCopyVariant(studio, stale)).toEqual({ ok: false, reason: "source_mismatch" });
    // Written for another studio entirely.
    expect(applyStudioCopyVariant(studioOf("cadence.copy-the-beat.v1").studio, variant)).toEqual({ ok: false, reason: "source_mismatch" });
  });

  it("cannot reach a state, a choice label or a construct: those are not copy", () => {
    const model = (studio as AnyRecord).model;
    for (const from of [model.beats[0].state.title, model.guided.choices[0].label, model.construct, model.create.options[0].label]) {
      expect(typeof from).toBe("string");
      expect(applyStudioCopyVariant(studio, { ...variant, copy: [{ from, to: "Something else" }] })).toEqual({ ok: false, reason: "source_mismatch" });
    }
  });

  it("refuses a variant that gives one wording two replacements", () => {
    const twice: StudioCopyVariant = { ...variant, copy: [variant.copy[0]!, { from: variant.copy[0]!.from, to: "Another wording." }] };
    expect(applyStudioCopyVariant(studio, twice)).toEqual({ ok: false, reason: "source_mismatch" });
  });
});

describe("checkStudioCopy", () => {
  const { studio } = studioOf("chrono.life-long-ago-vs-today.v1");
  const variant = variantById(FIXTURES[0][1]);
  const edited = (edit: (segment: AnyRecord) => void) => {
    const applied = applyStudioCopyVariant(studio, variant);
    if (!applied.ok) throw new Error("variant did not apply");
    const candidate = structuredClone(applied.segment) as AnyRecord;
    edit(candidate);
    return checkStudioCopy(studio, candidate, variant.requiredTerms);
  };

  it("an unchanged studio and the registered variant both pass", () => {
    expect(checkStudioCopy(studio, structuredClone(studio), variant.requiredTerms)).toEqual({ ok: true, changed: 0 });
    expect(edited(() => undefined).ok).toBe(true);
  });

  it.each([
    ["the evidence", (s: AnyRecord) => { s.model.beats[0].state.sources[0].original = "A 1880 town record lists a station."; }],
    ["the quoted detail", (s: AnyRecord) => { s.model.beats[1].state.detail.quote = "A 1880 town record"; }],
    ["the diagram's text equivalent", (s: AnyRecord) => { s.model.beats[0].state.display.title = "Town note"; }],
    ["a source title", (s: AnyRecord) => { s.model.guided.state.sources[0].title = "Town note 2"; }],
    ["a choice label", (s: AnyRecord) => { s.model.guided.presentation.choices[0].label = "A bridge"; }],
    ["which choice is accepted", (s: AnyRecord) => { s.model.guided.presentation.responses[1].accepted = true; }],
    ["the task's action", (s: AnyRecord) => { s.model.fresh.action = "choose-support"; }],
    ["a beat id", (s: AnyRecord) => { s.model.beats[0].id = "read-2"; }],
    ["the view a beat shows", (s: AnyRecord) => { s.model.beats[2].state.view = "limits"; }],
    ["the segment's domain", (s: AnyRecord) => { s.domain = "reading"; }],
    ["a dropped hint", (s: AnyRecord) => { s.model.guided.hints.pop(); }],
    ["an added beat", (s: AnyRecord) => { s.model.beats.push(structuredClone(s.model.beats[0])); }],
    ["a removed caption", (s: AnyRecord) => { delete s.model.beats[1].why; }],
  ])("refuses a change to %s", (_name, edit) => {
    expect(edited(edit)).toEqual({ ok: false, reason: "structure_changed", check: "structure" });
  });

  it("refuses copy that changes what its original states", () => {
    // A different year.
    expect(edited((s) => { s.model.beats[1].caption = "The source says: “A 1890 town record lists a station and two shops.”"; })).toEqual({ ok: false, reason: "meaning_changed", check: "stated_values" });
    // The quoted evidence reworded.
    expect(edited((s) => { s.model.misconception.reteach[0].caption = "Find these same words: “A 1880 town record lists a station and 2 shops.”."; })).toEqual({ ok: false, reason: "meaning_changed", check: "quoted_evidence" });
    // What stayed is now said to have changed.
    expect(edited((s) => { s.model.beats[2].why = "The station turns into a library. The market changed too. Find what changed."; })).toEqual({ ok: false, reason: "meaning_changed", check: "time_order" });
    // A limit turned into a certainty.
    expect(edited((s) => { s.model.beats[3].why = "A source can tell us all things. Fill the gap with a guess."; })).toEqual({ ok: false, reason: "meaning_changed", check: "polarity" });
    // Words removed outright.
    expect(edited((s) => { s.model.guided.hints[0] = " "; })).toEqual({ ok: false, reason: "meaning_changed", check: "empty" });
  });

  it("refuses copy that drops a term the objective requires", () => {
    expect(edited((s) => { s.model.guided.hints[0] = "Find the exact words in the note."; })).toEqual({ ok: false, reason: "required_term_dropped", check: "required_term" });
    expect(edited((s) => { s.model.misconception.reteach[0].why = "“The station may have helped traders reach the town.” is an idea. It goes next to the source. It never goes inside the quotation."; })).toEqual({ ok: false, reason: "required_term_dropped", check: "required_term" });
    // A term the caller requires, beyond the variant's own list.
    const applied = applyStudioCopyVariant(studio, variant);
    if (!applied.ok) throw new Error("variant did not apply");
    expect(checkStudioCopy(studio, applied.segment, [...variant.requiredTerms, "evidence"]).ok).toBe(true);
    expect(checkStudioCopy(studio, applied.segment, [...variant.requiredTerms, "accounts"])).toEqual({ ok: false, reason: "required_term_dropped", check: "required_term" });
  });
});

describe("copyReplacementIssue", () => {
  const issue = (from: string, to: string, terms: string[] = []) => copyReplacementIssue(from, to, terms)?.check ?? null;

  it("numbers, dates and note names must be the same set, in words or digits", () => {
    expect(issue("The source has a total of sixteen small boxes.", "The source is 16 small boxes long.")).toBeNull();
    expect(issue("Its lengths are 4, 4, 4, 4 small boxes.", "Each note is 4 small boxes long.")).toBeNull();
    expect(issue("The source is C4, D4, E4, C4.", "The source is C4, D4, E4.")).toBeNull();
    expect(issue("The source is C4, D4, E4, C4.", "The source is C4, D4, F4, C4.")).toBe("stated_values");
    expect(issue("It is dated 1880.", "It is dated 1881.")).toBe("stated_values");
    expect(issue("It is dated 1880.", "It is old.")).toBe("stated_values");
    expect(issue("Look at the notes.", "Look at the 4 notes.")).toBe("stated_values");
  });

  it("quoted words must be kept exactly, and none may be added", () => {
    expect(issue("The source says: “A town record lists a well.”", "The note says: “A town record lists a well.”")).toBeNull();
    expect(issue("Someone says: “The source itself says, ‘The station helped.’” Is that right?", "A person says the source says ‘The station helped.’ Is that right?")).toBeNull();
    expect(issue("The source says: “A town record lists a well.”", "The source says a town record lists a well.")).toBe("quoted_evidence");
    expect(issue("The source says a well is there.", "The source says: “a well is there”.")).toBe("quoted_evidence");
  });

  it("time-order words may be restated, never reversed or dropped", () => {
    expect(issue("Which event happened earliest?", "Which one came first?")).toBeNull();
    expect(issue("Read the note before deciding.", "Read the note first. Then decide.")).toBeNull();
    expect(issue("The weekly market continues.", "The market still meets each week.")).toBeNull();
    expect(issue("Which event happened earliest?", "Which one came last?")).toBe("time_order");
    expect(issue("The weekly market continues.", "The market is new.")).toBe("time_order");
    expect(issue("The station becomes a library.", "The station is a library.")).toBe("time_order");
  });

  it("polarity must match", () => {
    expect(issue("A source answers some questions, not every question.", "A source can not tell us all things.")).toBeNull();
    expect(issue("Card order is not time order.", "Card order is time order.")).toBe("polarity");
    expect(issue("Use the dates.", "Do not use the dates.")).toBe("polarity");
    expect(issue("It isn't a quotation.", "It is a quotation.")).toBe("polarity");
  });

  it("a required term is checked where the original uses it, as a whole word", () => {
    expect(issue("Find the last pitch.", "Find the last note.", ["pitch"])).toBe("required_term");
    expect(issue("Find the last pitch.", "Find the last pitch name.", ["pitch"])).toBeNull();
    expect(issue("Find the pitches.", "Find the pitch.", ["pitches"])).toBe("required_term");
    expect(issue("Life long ago was hard.", "Life in the past was hard.", ["long ago"])).toBe("required_term");
    expect(issue("Look at the note.", "Look at it.", ["pitch"])).toBeNull();
  });
});
