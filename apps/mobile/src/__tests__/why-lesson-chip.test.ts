import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  degradationReasonKey,
  freshnessBucket,
  isPreSymbolic,
  learnerSafeUnit,
  pickWhyLessonSentence,
  resolveLearnerSourceProvenance,
} from "../lib/whyLessonChip.ts";

/**
 * "Why this lesson?" — the mobile chip's sentence/gating logic must match the
 * web WhyLessonChip (the source of truth it mirrors; the web component does
 * not export these helpers from a shared lib). Behavior tests pin the rules;
 * the mirror tests pin this module against the web component's source so a
 * change on either side fails here instead of drifting silently.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

const webChipSrc = read("apps/web/src/components/learner/lesson-shell/WhyLessonChip.tsx");
const nativeChipSrc = read("apps/mobile/src/components/WhyLessonChip.tsx");
const stageSrc = read("apps/mobile/src/screens/TutorStage.tsx");
const en = JSON.parse(read("apps/web/messages/en.json"));

// ─────────────────────────────────────────────────────────────────────────────
// (a) Sentence selection — class plan / standards / honest fallback.
// ─────────────────────────────────────────────────────────────────────────────

test("(a) class-plan sentence needs BOTH a plan source and a learner-safe unit", () => {
  assert.deepEqual(
    pickWhyLessonSentence({ curriculumSource: "teacher_uploaded_plan", curriculumProvenance: { unit: "Fractions" } }, "target"),
    { kind: "classTarget", unit: "Fractions" },
  );
  assert.deepEqual(
    pickWhyLessonSentence({ curriculumSource: "school_curriculum", curriculumProvenance: { unit: "Weather systems" } }, "bridge"),
    { kind: "classBridge", unit: "Weather systems" },
  );
  // FX07: a class-plan source with an unbound (or absent) serve makes no class claim.
  assert.deepEqual(
    pickWhyLessonSentence({ curriculumSource: "teacher_uploaded_plan", curriculumProvenance: { unit: "Fractions" } }, "unbound"),
    { kind: "fallback" },
  );
  assert.deepEqual(
    pickWhyLessonSentence({ curriculumSource: "teacher_uploaded_plan", curriculumProvenance: { unit: "Fractions" } }),
    { kind: "fallback" },
  );
  // Plan source without a usable unit → fallback, never a guessed unit.
  assert.deepEqual(
    pickWhyLessonSentence({ curriculumSource: "district_curriculum", curriculumProvenance: {} }),
    { kind: "fallback" },
  );
  // A unit alone (non-plan source) never claims a class connection.
  assert.deepEqual(
    pickWhyLessonSentence({ curriculumSource: "ai_generated", curriculumProvenance: { unit: "Fractions" } }),
    { kind: "fallback" },
  );
  // AG7 (I1): Studio provenance never infers a class claim client-side without a server WhyLessonDescriptor.
  assert.deepEqual(
    pickWhyLessonSentence(
      {
        curriculumSource: "lesson_studio_assignment",
        curriculumProvenance: {
          curriculumSource: "lesson_studio_assignment",
          unitTitle: "Fractions on a number line",
          objectiveBinding: { state: "bound", classClaimAllowed: true },
        },
      },
      "target",
    ),
    { kind: "fallback" },
  );
});

test("(a) standards sentence needs the jurisdictional source AND a grade", () => {
  assert.deepEqual(
    pickWhyLessonSentence({ curriculumSource: "jurisdictional_curriculum", curriculumProvenance: { gradeLevel: "3" } }),
    { kind: "standards", grade: "3" },
  );
  assert.deepEqual(
    pickWhyLessonSentence({ curriculumSource: "jurisdictional_curriculum", curriculumProvenance: { gradeLevel: "  " } }),
    { kind: "fallback" },
  );
});

test("(a) no provenance at all is the honest fallback", () => {
  assert.deepEqual(pickWhyLessonSentence({}), { kind: "fallback" });
  assert.deepEqual(pickWhyLessonSentence({ curriculumSource: null, curriculumProvenance: null }), { kind: "fallback" });
});

test("(a) unit titles that read as files/addresses/admin artifacts are rejected", () => {
  assert.equal(learnerSafeUnit("Fractions unit 3"), "Fractions unit 3");
  assert.equal(learnerSafeUnit("plan_final.pdf"), null);
  assert.equal(learnerSafeUnit("Week 3 Plan.DOCX"), null);
  assert.equal(learnerSafeUnit("ms.jones@school.org"), null);
  assert.equal(learnerSafeUnit("   "), null);
  assert.equal(learnerSafeUnit("x".repeat(81)), null);
  assert.equal(learnerSafeUnit(42), null);
});

// ─────────────────────────────────────────────────────────────────────────────
// (b) Pre-Symbolic gate — the chip is hidden entirely.
// ─────────────────────────────────────────────────────────────────────────────

test("(b) pre-symbolic functioning hides the chip; everything else shows it", () => {
  assert.ok(isPreSymbolic("pre_symbolic"));
  assert.ok(isPreSymbolic("Pre-Symbolic"));
  assert.ok(isPreSymbolic("PRESYMBOLIC"));
  assert.ok(!isPreSymbolic("symbolic"));
  assert.ok(!isPreSymbolic(null));
  assert.ok(!isPreSymbolic(undefined));
  assert.ok(!isPreSymbolic(""));
});

// ─────────────────────────────────────────────────────────────────────────────
// (c) Mirror pinning against the web component (the source of truth).
// ─────────────────────────────────────────────────────────────────────────────

test("(c) the closed class-plan source set matches the web chip verbatim", () => {
  for (const source of ["teacher_uploaded_plan", "school_curriculum", "district_curriculum"]) {
    assert.ok(webChipSrc.includes(`"${source}"`), `web chip must list ${source}`);
  }
  assert.ok(webChipSrc.includes('"jurisdictional_curriculum"'));
  // The web unit-safety rule (file extensions + address + 80-char cap) is the
  // one this module mirrors.
  assert.ok(webChipSrc.includes("pdf|docx?|xlsx?|pptx?|csv|txt|png|jpe?g"));
  assert.ok(webChipSrc.includes("s.length > 80"));
  assert.ok(webChipSrc.includes("pre[_-]?symbolic"));
});

// ─────────────────────────────────────────────────────────────────────────────
// (d) Native chip wiring — real reads, honest absence, learner-safe first.
// ─────────────────────────────────────────────────────────────────────────────

test("(d) the native chip reads the real session + decision and hides itself honestly", () => {
  // Same reads as web: session provenance + the persisted adaptation decision.
  assert.match(nativeChipSrc, /api\.getLessonStageSession\(sessionId\)/);
  assert.match(nativeChipSrc, /getAdaptationExplanation\(learnerId, sessionId\)/);
  // Nothing renders before the read answers, and never for Pre-Symbolic.
  assert.match(nativeChipSrc, /if \(!loaded \|\| !session\) return null;/);
  assert.match(nativeChipSrc, /isPreSymbolic\(session\.functioningLevel\)/);
  // Decision-level "why" leads; provenance sentence is the second line/fallback.
  assert.match(nativeChipSrc, /learnerSafeExplanation/);
  // Copy comes from the SAME learner.whyLesson catalog namespace as web.
  assert.match(nativeChipSrc, /useTranslations\("learner\.whyLesson"\)/);
  for (const key of ["chip", "classTarget", "classBridge", "standards", "fallback"]) {
    assert.equal(typeof en.learner.whyLesson[key], "string", `learner.whyLesson.${key}`);
  }
});

test("(d) TutorStage mounts the chip only with a real session id + authenticated learner", () => {
  assert.match(stageSrc, /session\.sessionId && learnerId \? \(\s*<WhyLessonChip sessionId=\{session\.sessionId\} learnerId=\{learnerId\} objectiveRole=\{goalObjectiveRole\(session\.lessonGoal\)\} \/>/);
});

test("(e) WhyLessonSheet parity: degraded.reason, checkedAt freshness, assignmentContext, offline banner, and SourceProvenance", () => {
  assert.equal(degradationReasonKey("no_authoritative_curriculum_source"), "no_authoritative_curriculum_source");
  assert.equal(degradationReasonKey("resolver_unavailable"), "resolver_unavailable");
  assert.equal(degradationReasonKey("unknown_future_code"), "generic");
  assert.equal(degradationReasonKey(null), "generic");

  const now = new Date("2026-10-20T12:00:00.000Z");
  assert.deepEqual(freshnessBucket("2026-10-20T08:00:00.000Z", now), { kind: "today" });
  assert.deepEqual(freshnessBucket("2026-10-17T08:00:00.000Z", now), { kind: "days", days: 3 });
  assert.deepEqual(freshnessBucket("2026-10-10T08:00:00.000Z", now), { kind: "staleDays", days: 10 });
  assert.equal(freshnessBucket(null, now), null);

  assert.deepEqual(
    resolveLearnerSourceProvenance({
      source: "school_curriculum",
      checkedAt: "2026-10-10T08:00:00.000Z",
      now,
    }),
    {
      sourceKey: { kind: "simple", key: "schoolPlan" },
      freshness: { kind: "staleDays", days: 10 },
      stale: true,
    },
  );
  assert.deepEqual(
    resolveLearnerSourceProvenance({
      source: "grade_level_fallback",
      gradeBand: "5",
      checkedAt: "2026-10-20T08:00:00.000Z",
      now,
    }),
    {
      sourceKey: { kind: "gradeLevelWithGrade", grade: "5" },
      freshness: { kind: "today" },
      stale: false,
    },
  );
  assert.equal(resolveLearnerSourceProvenance({ source: "unrecognized_source" }), null);

  // Native WhyLessonSheet renders typed degraded.reason, stale checkedAt, offline banner, assignmentContext, and SourceProvenanceNative
  assert.match(nativeChipSrc, /degradationReasonKey\(degraded\.reason\)/);
  assert.match(nativeChipSrc, /degraded\.\$\{reasonKey\}\.title/);
  assert.match(nativeChipSrc, /staleTitle/);
  assert.match(nativeChipSrc, /offlineTitle/);
  assert.match(nativeChipSrc, /descriptor\.assignmentContext/);
  assert.match(nativeChipSrc, /assignment\.due/);
  assert.match(nativeChipSrc, /assignment\.note/);
  assert.match(nativeChipSrc, /SourceProvenanceNative/);
});

