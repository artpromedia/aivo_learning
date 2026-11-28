/**
 * D-22: server-written learner feedback follows the lesson's instruction
 * locale. Spanish (`es`, `es-*`) gets Spanish lines; anything else English.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SPEECH_FEEDBACK_LINES, feedbackLanguageOf, scoreSpeechAttempt, typedFallbackOutcome, type SpeechAttemptRecord } from "../src/services/speech-response.js";
import { HOMEWORK_STAGE_COACHING_LINES, HOMEWORK_STAGE_COACHING_LINES_ES, resolveHomeworkStep } from "../src/services/homework-step-evidence.js";

const speakStep = { id: "s1", kind: "speak", prompt: "Di: hola amigo", micSeed: "hola amigo", masteryDelta: 8, hints: [] } as any;
const attempt = (transcript: string | null, over: Partial<SpeechAttemptRecord> = {}): SpeechAttemptRecord => ({
  attemptId: "att-1",
  status: "accepted",
  transcript,
  confidence: 0.9,
  quality: { flags: [] },
  binding: { learnerId: "l", sessionId: "s", stepId: "s1", attemptKey: "k", targetLang: "es" },
  receipt: { version: "v1", digest: "sha256:x" },
  ...over,
});

test("D-22: es and es-* select Spanish; other or missing locales fall back to English", () => {
  for (const locale of ["es", "ES", "es-MX", "es_419", " es-US "]) assert.equal(feedbackLanguageOf(locale), "es", locale);
  for (const locale of ["en", "en-US", "fr", "est", "", null, undefined]) assert.equal(feedbackLanguageOf(locale), "en", String(locale));
});

test("D-22: speech verdict lines are Spanish for a Spanish lesson and English otherwise", () => {
  const miss = (locale?: string) => scoreSpeechAttempt({ step: speakStep, attempt: attempt("adios"), locale }).outcome?.feedback;
  assert.equal(miss("es-MX"), SPEECH_FEEDBACK_LINES.es.retry);
  assert.equal(miss("en"), SPEECH_FEEDBACK_LINES.en.retry);
  assert.equal(miss(), SPEECH_FEEDBACK_LINES.en.retry);
  const unclear = scoreSpeechAttempt({ step: speakStep, attempt: attempt(null, { status: "uncertain" }), locale: "es" }).outcome?.feedback;
  assert.equal(unclear, SPEECH_FEEDBACK_LINES.es.unclear);
  const typed = typedFallbackOutcome({ step: speakStep, shell: { scoringMode: "graded" } as any, answer: { text: "hola" }, locale: "es" }).outcome?.feedback;
  assert.equal(typed, SPEECH_FEEDBACK_LINES.es.typed);
  for (const line of Object.values(SPEECH_FEEDBACK_LINES.es)) assert.ok(!Object.values(SPEECH_FEEDBACK_LINES.en).includes(line as any));
});

test("D-22: homework coaching on an answer request is Spanish for a Spanish lesson and English otherwise", () => {
  const step = { id: "hw-1", kind: "free", prompt: "Try your first step.", homework: { role: "attempt", construct: "problem_solving", evidence: "learner_work", graded: false } } as any;
  const state = { answers: {}, stars: 0 } as any;
  const resolve = (locale: string | null) =>
    resolveHomeworkStep({ step, state, sessionId: "sess-1", intakeId: null, task: { taskText: "Add 3/4 and 1/8." }, response: { text: "just tell me the answer" }, work: null, locale });
  const es = resolve("es-419");
  assert.equal(es?.kind, "recorded");
  const esFeedback = es?.kind === "recorded" ? es.feedback : null;
  assert.equal(esFeedback, `${HOMEWORK_STAGE_COACHING_LINES_ES.answer_on_attempt.feedback} ${HOMEWORK_STAGE_COACHING_LINES_ES.answer_on_attempt.question}`);
  const en = resolve(null);
  const enFeedback = en?.kind === "recorded" ? en.feedback : null;
  assert.equal(enFeedback, `${HOMEWORK_STAGE_COACHING_LINES.answer_on_attempt.feedback} ${HOMEWORK_STAGE_COACHING_LINES.answer_on_attempt.question}`);
  assert.deepEqual(Object.keys(HOMEWORK_STAGE_COACHING_LINES_ES).sort(), Object.keys(HOMEWORK_STAGE_COACHING_LINES).sort());
});
