import { ensembleModelSchema } from "../../src/teaching/domains/cadence-ensemble.js";
import { contextModelSchema } from "../../src/teaching/domains/cadence-context.js";
import { trackModelSchema } from "../../src/teaching/domains/cadence-track.js";
import { rehearsalModelSchema } from "../../src/teaching/domains/cadence-rehearsal.js";
import { practiceModelSchema } from "../../src/teaching/domains/cadence-practice.js";
import { vocalModelSchema } from "../../src/teaching/domains/cadence-vocal.js";
import { expressionModelSchema } from "../../src/teaching/domains/cadence-expression.js";
import { listeningModelSchema } from "../../src/teaching/domains/cadence-listening.js";
import { motifModelSchema } from "../../src/teaching/domains/cadence-motif.js";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CADENCE_TOPIC_MAP, resolveCadenceTopic } from "../../src/teaching/domains/cadence-topic-map.js";
import { CADENCE_FAMILIES, CADENCE_KINDS } from "../../src/teaching/domains/cadence-schema.js";
import { generateCadenceSegment, cadenceTeachingDomain, structuredCadenceSpec } from "../../src/teaching/domains/cadence.js";
import { pulseModelSchema } from "../../src/teaching/domains/cadence-pulse.js";
import { rhythmModelSchema } from "../../src/teaching/domains/cadence-rhythm.js";
import { pitchModelSchema } from "../../src/teaching/domains/cadence-pitch.js";
import { chordModelSchema } from "../../src/teaching/domains/cadence-chord.js";
import { formModelSchema } from "../../src/teaching/domains/cadence-form.js";
import { staffModelSchema } from "../../src/teaching/domains/cadence-staff.js";
import { teachingSegmentSchema, buildTeachingModelSchema } from "../../src/teaching-segment.js";
import { getTeachingDomainModelSchemas } from "../../src/teaching/domains/index.js";
import { cadenceScoredAnswerTokens, normalizeCadenceAnswerToken } from "../../src/teaching/domains/cadence-copy.js";
import type { Lesson } from "../../src/types.js";
import { withoutPreKObservationSkills } from "../helpers/prek-observation-skills.js";

const PENDING_KINDS: string[] = [];
const UNRESOLVED: string[] = [];
describe("CADENCE crosswalk", () => {
  it("accounts for all 249 skills, including explicit unresolved bindings", () => {
    const catalogue = withoutPreKObservationSkills(JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")));
    const universe = JSON.parse(readFileSync(new URL("../../../skill-graphs/data/k12-universe/music.json", import.meta.url), "utf8"));
    const skills = catalogue.skills.filter((s: { subject: string }) => s.subject === "music");
    const universeIds = new Set(universe.entries.map((e: { id: string }) => e.id));
    expect(skills).toHaveLength(249); expect(CADENCE_TOPIC_MAP).toHaveLength(249);
    expect(new Set(CADENCE_TOPIC_MAP.map(r => r.skillId)).size).toBe(249);
    expect(CADENCE_TOPIC_MAP.filter(r => r.status === "unresolved").map(r => r.skillId).sort()).toEqual([...UNRESOLVED].sort());
    for (const s of skills) {
      const row = CADENCE_TOPIC_MAP.find(r => r.skillId === s.id)!;
      expect(row, s.id).toBeDefined(); expect(row.universeIds).toEqual(s.universeRefs ?? []);
      expect(row.label).toBe(s.label); expect(row.grade).toBe(s.gradeBand); expect(row.subDomain).toBe(s.subDomain);
      expect(["mapped", "unresolved"]).toContain(row.status);
      if (row.status === "unresolved") expect(row.reason.length).toBeGreaterThan(20);
      for (const id of row.universeIds) { expect(universeIds.has(id), id).toBe(true); expect(resolveCadenceTopic([id.toUpperCase()])).toBe(row); }
      expect(resolveCadenceTopic([s.id.toUpperCase()])).toBe(row);
      expect(CADENCE_KINDS[CADENCE_FAMILIES.indexOf(row.family)]).toBe(row.kind);
      const band = s.gradeBand === "PRE_K" || s.gradeBand === "K" || Number(s.gradeBand) <= 2 ? "prek2" : Number(s.gradeBand) <= 5 ? "35" : Number(s.gradeBand) <= 8 ? "68" : "912";
      expect(row.spec.gradeBand).toBe(band);
    }
    expect(new Set(CADENCE_TOPIC_MAP.map(r => r.family)).size).toBe(15);
    expect(resolveCadenceTopic([])).toBeNull(); expect(resolveCadenceTopic(["unknown"])).toBeNull();
  });
  it("validates every implemented mapping through both kind and shared segment schemas; all fifteen kinds are implemented", () => {
    expect(PENDING_KINDS).toHaveLength(0);
    const registered = buildTeachingModelSchema(getTeachingDomainModelSchemas());
    for (const row of CADENCE_TOPIC_MAP) {
      const segment = generateCadenceSegment(row, { segmentId: "coverage" });
      if (row.status === "unresolved" || (PENDING_KINDS as readonly string[]).includes(row.kind)) { expect(segment, row.skillId).toBeNull(); continue; }
      expect(segment, row.skillId).not.toBeNull();
      const schema = row.kind === "pulse_grid" ? pulseModelSchema : row.kind === "rhythm_grid" ? rhythmModelSchema : row.kind === "staff_reader" ? staffModelSchema : row.kind === "pitch_contour" ? pitchModelSchema : row.kind === "chord_stack" ? chordModelSchema : row.kind === "expression_compare" ? expressionModelSchema : row.kind === "listening_map" ? listeningModelSchema : row.kind === "motif_workshop" ? motifModelSchema : row.kind === "ensemble_parts" ? ensembleModelSchema : row.kind === "context_listening" ? contextModelSchema : row.kind === "track_mixer" ? trackModelSchema : row.kind === "rehearsal_log" ? rehearsalModelSchema : row.kind === "practice_loop" ? practiceModelSchema : row.kind === "vocal_phrase" ? vocalModelSchema : formModelSchema;
      expect(schema.safeParse(segment!.model).success, row.skillId).toBe(true);
      expect(registered.safeParse(segment!.model).success, row.skillId).toBe(true);
      expect(teachingSegmentSchema.safeParse(segment).success, row.skillId).toBe(true);
    }
  });
  it("fails closed for bad requests and avoids both answers and derived facts", () => {
    const spec = { kind: "pulse_grid" as const, focus: "count_beats", scenario: "drum-circle", gradeBand: "35" as const };
    expect(generateCadenceSegment({ ...spec, focus: "unknown" }, { segmentId: "bad" })).toBeNull();
    expect(generateCadenceSegment({ ...spec, scenario: "unknown" }, { segmentId: "bad" })).toBeNull();
    expect(generateCadenceSegment(spec, { segmentId: "" })).toBeNull();
    expect(generateCadenceSegment(spec, { segmentId: "x".repeat(81) })).toBeNull();
    expect(generateCadenceSegment(spec, { segmentId: "avoid", avoid: new Set([" 4 BEATS! "]) })).toBeNull();
    expect(generateCadenceSegment(spec, { segmentId: "avoid", avoid: new Set(["0.5"]) })).toBeNull();
    const first = generateCadenceSegment({ ...spec, focus: "seconds_per_beat" }, { segmentId: "retry", avoid: new Set(["1 seconds"]) });
    expect(first).not.toBeNull();
    expect(pulseModelSchema.parse(first!.model).guided.choices.some(c => c.label === "three quarters of a second")).toBe(true);
  });
  it("normalizes and collects nested scored tokens, never learning or reteach answers", () => {
    expect(normalizeCadenceAnswerToken(" 1 SECOND! ")).toBe(normalizeCadenceAnswerToken("1 seconds"));
    expect(normalizeCadenceAnswerToken("1 beat")).toBe(normalizeCadenceAnswerToken("1 beats"));
    expect(normalizeCadenceAnswerToken("")).toBe("");
    const lesson = { steps: [
      { id: "teach", stage: "learn", kind: "teach", choices: [{ t: "C4", correct: true }] },
      { id: "practice~reteach", stage: "practice", kind: "mcq", choices: [{ t: "F4", correct: true }] },
      { id: "practice", stage: "practice", kind: "mcq", choices: [{ t: "D4", correct: true }, { t: "E4", correct: false }], scene: { answer: { target: { pitches: [60, "G4"] } } } },
      { id: "direct", stage: "independent", kind: "scene", scene: { answer: "A4" } },
    ] } as unknown as Lesson;
    expect(cadenceScoredAnswerTokens(lesson)).toEqual(new Set(["d4", "60", "g4", "a4"]));
    expect(cadenceScoredAnswerTokens({ steps: [] } as unknown as Lesson)).toEqual(new Set());
    expect(normalizeCadenceAnswerToken(" Ｃ4?! ")).toBe("c4");
  });
  it("prefers structured content, attaches once and only to a first eligible teaching step", () => {
    const spec = { kind: "staff_reader", focus: "note_name", scenario: "bass-line", gradeBand: "35" };
    const lesson = { steps: [{ id: "intro", stage: "learn", kind: "teach", cadenceSpec: spec }, { id: "next", stage: "learn", kind: "teach" }] } as unknown as Lesson;
    const ctx = { tutorSlug: "cadence", templateId: "test", graphSkillIds: ["prek.music.keep-beat"] };
    const attached = cadenceTeachingDomain.attach!(lesson, ctx)!;
    expect(structuredCadenceSpec(lesson)).toEqual(spec);
    expect(staffModelSchema.safeParse(attached.steps[0]!.teaching!.model).success).toBe(true);
    expect(attached.steps[1]!.teaching).toBeUndefined();
    expect(lesson.steps[0]!.teaching).toBeUndefined();
    expect(cadenceTeachingDomain.attach!(attached, ctx)!.steps[0]).toBe(attached.steps[0]);
    expect(cadenceTeachingDomain.attach!(lesson, { ...ctx, tutorSlug: "muse" })).toBe(lesson);
    const empty = { steps: [] } as unknown as Lesson;
    expect(cadenceTeachingDomain.attach!(empty, ctx)).toBe(empty);
    const unknown = { steps: [{ id: "intro", stage: "learn", kind: "teach", cadenceSpec: { ...spec, focus: "unknown" } }] } as unknown as Lesson;
    expect(cadenceTeachingDomain.attach!(unknown, ctx)).toBe(unknown);
    const pending = { steps: [{ id: "intro", stage: "learn", kind: "teach", cadenceSpec: { ...spec, kind: "track_mixer" } }] } as unknown as Lesson;
    expect(cadenceTeachingDomain.attach!(pending, ctx)).toBe(pending);
    const plain = { steps: [{ id: "intro", stage: "learn", kind: "teach" }] } as unknown as Lesson;
    expect(cadenceTeachingDomain.attach!(plain, { ...ctx, skillCode: "PREK.MUSIC.KEEP-BEAT", graphSkillIds: [] })!.steps[0]!.teaching).toBeDefined();
    expect(cadenceTeachingDomain.attach!(plain, { ...ctx, graphSkillIds: ["unknown"] })).toBe(plain);
  });
  it("leaves a server teaching model opaque and untouched", () => {
    const serverStep = { id: "server", stage: "learn", kind: "teach", teachingModel: { serverOnly: true }, cadenceSpec: { kind: "pulse_grid", focus: "count_beats", scenario: "drum-circle", gradeBand: "35" } };
    const lesson = { steps: [serverStep] } as unknown as Lesson;
    const ctx = { tutorSlug: "cadence", templateId: "server", graphSkillIds: ["prek.music.keep-beat"] };
    expect(structuredCadenceSpec(lesson)).toBeNull();
    expect(cadenceTeachingDomain.attach!(lesson, ctx)).toBe(lesson);
    expect(serverStep.teachingModel).toEqual({ serverOnly: true });
  });
  it("skips a server model and binds the later client step's structured spec", () => {
    const server = { id: "server", stage: "learn", kind: "teach", teachingModel: { serverOnly: true }, cadenceSpec: { kind: "pulse_grid", focus: "count_beats", scenario: "drum-circle", gradeBand: "35" } };
    const spec = { kind: "staff_reader", focus: "note_name", scenario: "bass-line", gradeBand: "35" };
    const client = { id: "client", stage: "learn", kind: "teach", cadenceSpec: spec };
    const lesson = { steps: [server, client] } as unknown as Lesson;
    const attached = cadenceTeachingDomain.attach!(lesson, { tutorSlug: "cadence", templateId: "server", graphSkillIds: [] })!;
    expect(structuredCadenceSpec(lesson)).toEqual(spec);
    expect(attached.steps[0]).toBe(server);
    expect(attached.steps[0]!.teaching).toBeUndefined();
    expect(staffModelSchema.safeParse(attached.steps[1]!.teaching!.model).success).toBe(true);
  });
  it("does not let an irrelevant server spec suppress a client crosswalk fallback", () => {
    const server = { id: "server", stage: "learn", kind: "teach", teachingModel: { serverOnly: true }, cadenceSpec: { kind: "unknown" } };
    const lesson = { steps: [server, { id: "client", stage: "learn", kind: "teach" }] } as unknown as Lesson;
    const attached = cadenceTeachingDomain.attach!(lesson, { tutorSlug: "cadence", templateId: "fallback", graphSkillIds: ["prek.music.keep-beat"] })!;
    expect(attached.steps[0]).toBe(server);
    expect(pulseModelSchema.safeParse(attached.steps[1]!.teaching!.model).success).toBe(true);
  });
});
