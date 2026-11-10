import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { LINGUA_TOPIC_MAP, generateLinguaTeachingSegment } from "../../src/teaching/domains/lingua.js";
import { extractProseFromLesson, fleschKincaidGrade } from "@aivo/pedagogy";
import { deriveAdaptationProfile } from "../../src/adaptation.js";
import { composeLesson } from "../../src/compose.js";
import { getTemplateById } from "../../src/templates/index.js";

function lexicalCopy(value: unknown): string[] {
  return typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(lexicalCopy) : [];
}

export function linguaCopy(): string[] {
  return LINGUA_TOPIC_MAP.filter(r => r.binding === "mapped").flatMap(row => {
    const m = generateLinguaTeachingSegment(row.spec!.kind, row.spec!, { segmentId: "copy" })!.model;
    const states = [...m.beats, ...m.misconception.reteach].map(b => b.state).concat(m.guided.state, m.misconception.fresh.state, m.misconception.state, m.guided.choices.map(c => c.state), m.misconception.fresh.choices.map(c => c.state));
    return [m.construct, ...m.beats.flatMap(b => [b.caption, b.why ?? ""]), ...m.misconception.reteach.flatMap(b => [b.caption, b.why ?? ""]), ...[m.guided, m.misconception.fresh].flatMap(g => [g.prompt, g.right, ...g.hints, ...g.choices.map(c => c.label)]), m.misconception.prompt, m.misconception.feedbackYes, m.misconception.feedbackNo, ...(m.bridges?.map(b => b.caption) ?? []), ...states.flatMap(s => [...lexicalCopy(s.display.mediation), ...lexicalCopy(s.display.composer), ...lexicalCopy(s.display.script), ...lexicalCopy(s.display.lexical), ...s.lines.flatMap(l => [l.speaker, l.text, l.purpose]), ...(s.display.form ? [s.display.form.context, s.display.form.cue, s.display.form.intention, s.display.form.link, s.display.form.sentence, s.display.form.focus, s.display.form.features] : []), ...(s.display.entry ? [s.display.entry.target, s.display.entry.instruction, s.display.entry.home, ...s.display.entry.cards.flatMap(c => [c.label, c.text, c.context]), s.display.entry.comparison, s.display.entry.practice] : []), ...(s.display.reading ? [s.display.reading.title, ...s.display.reading.spans.flatMap(p => [p.label, p.text, p.source]), ...s.display.reading.glosses.flatMap(g => [g.word, g.gloss]), ...s.display.reading.structure.flatMap(p => [p.label, p.spans]), s.display.reading.claim, s.display.reading.support] : []), ...(s.display.speech ? [s.display.speech.message, s.display.speech.purpose, s.display.speech.audience, ...s.display.speech.words, s.display.speech.focus, ...s.display.speech.pauses.flatMap(p => [p.text, p.annotation]), s.display.speech.repair.original, s.display.speech.repair.repaired, s.display.speech.repair.reason, s.display.speech.alternative, s.display.speech.contrast] : []), s.display.message, s.display.evidence, s.display.register, ...(s.display.interaction ? [s.display.interaction.simulation, s.display.interaction.context, s.display.interaction.relationship, ...s.display.interaction.knowledge, s.display.interaction.repair] : [])])];
  });
}
it("contains no internal identifiers or marked answers in learner copy", () => {
  for (const copy of linguaCopy()) expect(copy).not.toMatch(/lingua-|actfl\.|aivo\.|[a-z]_[a-z]|correct answer|✓|wrong accent|you must (say|speak)/i);
});
it("supplies translated chrome in all twenty files without target-language content", () => {
  for (const directory of ["web/messages", "mobile/src/messages"]) for (const locale of ["en", "ar", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh"]) {
    const messages = JSON.parse(readFileSync(new URL(`../../../../apps/${directory}/${locale}.json`, import.meta.url), "utf8"));
    const block = messages.learner.lesson.teaching.domains.lingua;
    expect(Object.keys(block)).toHaveLength(27);
    for (const value of Object.values(block)) expect(typeof value === "string" && value.length > 0).toBe(true);
  }
});

it("keeps the composed grade-one name exchange within the instruction contract's reading ceiling", () => {
  const { lesson } = composeLesson({
    template: getTemplateById("lingua.all-tutors.v1")!,
    adaptation: deriveAdaptationProfile({ learnerTenantId: "lingua-copy", tutorSlug: "lingua", gradeLevel: "1", brain: null }),
    mode: "lesson",
  });
  expect(lesson.steps.some((step) => step.teaching?.model.kind === "lingua_register_roleplay")).toBe(true);
  expect(fleschKincaidGrade(extractProseFromLesson(lesson))).toBeLessThanOrEqual(2);
});
