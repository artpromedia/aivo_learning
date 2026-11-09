import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ECHO_TOPIC_MAP, generateEchoTeachingSegment } from "../../src/teaching/domains/echo.js";

export function echoCopy(): string[] {
  return ECHO_TOPIC_MAP.filter(r => r.binding === "mapped").flatMap(row => {
    const m = generateEchoTeachingSegment(row.kind!, row.spec!, { segmentId: row.skillId })!.model;
    const tasks = [m.guided, m.misconception.fresh];
    return [...m.beats, ...m.misconception.reteach].flatMap(b => [b.caption, b.why ?? "", b.state.situation])
      .concat(tasks.flatMap(g => [g.prompt, g.right, ...g.hints, ...g.choices.map(c => c.label)]), [m.misconception.prompt, m.misconception.feedbackYes, m.misconception.feedbackNo], m.bridges?.map(b => b.caption) ?? []);
  });
}
it("keeps learner copy plain, safe and free of internal identifiers", () => {
  for (const copy of echoCopy()) {
    expect(copy).not.toMatch(/aivo\.|asha\.|echo-\d|aac_board|request_vs_comment|[a-z]_[a-z]|✓|correct answer|disorder|impaired|wrong accent|you must (say|speak)/i);
    expect(copy.length).toBeLessThanOrEqual(280);
  }
});
it("puts language chrome in the teaching Echo namespace in all twenty locale files", () => {
  for (const directory of ["web/messages", "mobile/src/messages"]) for (const locale of ["en", "ar", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh"]) {
    const messages = JSON.parse(readFileSync(new URL(`../../../../apps/${directory}/${locale}.json`, import.meta.url), "utf8"));
    const echo = messages.learner.lesson.teaching.domains.echo;
    for (const key of ["sound", "contour", "composer", "visualOnly", "optionalVoice", "previewOnly", "privacyOnly", "syllables", "sounds", "mouth", "stress", "pauses", "rise", "fall", "recipient", "purpose", "missing", "privateFlags", "differences", "positions", "start", "middle", "end", "conversation", "story", "autonomy", "goal", "you", "partner", "shared", "share", "question", "repair", "advocate", "boundary", "invite", "summarize", "audience", "claim", "then", "because", "so", "but", "directions", "semantic", "sentence", "listening", "features", "response", "evidence", "firstThen", "before", "after", "if", "conditionMet", "conditionNotMet", "category", "function", "parts", "location", "attribute", "past", "now", "future", "one", "many", "cause", "contrast", "time", "condition", "checked", "unchecked", "synonym", "antonym", "small", "large"]) expect(echo[key], `${directory}/${locale}: ${key}`).toBeTruthy();
  }
});
