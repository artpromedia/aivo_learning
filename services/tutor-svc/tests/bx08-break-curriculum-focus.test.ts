/**
 * BX08 — the tutor's curriculum focus on break days.
 *
 * On a skill-graph break day (`breakTarget.nextTermSource !== "teacher_syllabus"`)
 * brain-svc still returns the CURRENT assignment's `course` and
 * `sourceAuthority`, with `activeUnit` null and `sourceStatus`
 * `standards_catalogue`. Before this change `toCurriculumFocus` titled the
 * focus with the class's course name and added `Course:` / `Source:` parts,
 * so the tutor could tell the child about "their class" when the server never
 * claimed it.
 *
 * Proves:
 *   1. school day: unchanged (unit title, Course / Grade / Source parts, no
 *      `classClaim`), including the course-name title when no unit is active;
 *   2. teacher_syllabus break: unchanged (the class's own next unit);
 *   3. skill-graph break: titled by the preview skill, no course name, no
 *      Course / Grade / Source parts, `classClaim: false`, the preview note;
 *      a break block without a next-term source counts the same;
 *   4. `sourceStatus: "standards_catalogue"` passes through verbatim and the
 *      provenance columns pin no version; an older resolver's `published`
 *      with no version pin reads `standards_catalogue`; on a school day the
 *      status alone does not trigger the break rule;
 *   4b. the preview's `source` is `jurisdictional_curriculum`, never the
 *      current assignment's `teacher_uploaded_plan`;
 *   5. the agent persona line and the `get_curriculum_context` tool result
 *      never call a skill-graph preview the school syllabus;
 *   6. the adaptive state names no `syllabusContext` unit for it.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CATALOGUE_BREAK_PREVIEW_NOTE,
  curriculumProvenanceColumns,
  isAuthoritativeCurriculumContext,
  isBreakDay,
  isCatalogueBreakPreview,
  toCurriculumFocus,
} from "../src/lib/curriculum-context.js";
import {
  AgentOrchestrator,
  buildPersonaContext,
  initialAgentState,
  type AgentSessionRow,
  type AgentSessionState,
  type AiTurnResult,
  type LessonObservation,
} from "../src/agent/orchestrator.js";
import { memoryDecisionStore } from "../src/agent/decision-store.js";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { getTutorDefinition } from "../src/modes/registry.js";
import { mathTutor } from "../src/modes/mathTutor.js";
import {
  CLASS_AUTHORITY,
  CLASS_COURSE_NAME,
  CURRENT_ASSIGNMENT_ID,
  CURRENT_UNIT,
  NEXT_UNIT,
  NEXT_VERSION_ID,
  PREVIEW_SKILLS,
  SCHOOL_DAY_CONTEXT,
  SKILL_GRAPH_BREAK_CONTEXT,
  TEACHER_SYLLABUS_BREAK_CONTEXT,
} from "./helpers/break-day-contexts.js";

const ctx = (c: object) => structuredClone(c) as Record<string, unknown>;

/** Every string a class claim could ride in, flattened. */
function assertNoClassClaim(value: unknown, label: string) {
  const text = JSON.stringify(value);
  assert.ok(!text.includes(CLASS_COURSE_NAME), `${label}: names the class course`);
  assert.ok(!text.includes(CLASS_AUTHORITY), `${label}: names the class's teacher`);
  assert.ok(!text.includes("Course:"), `${label}: carries a Course: part`);
  assert.ok(!text.includes("Source:"), `${label}: carries a Source: part`);
  assert.ok(!text.includes("teacher_uploaded_plan"), `${label}: labelled as the teacher's plan`);
  assert.ok(!/\bgrade\b/i.test(text), `${label}: carries grade language`);
}

describe("BX08 toCurriculumFocus — school day and teacher_syllabus break unchanged", () => {
  it("school day: the class's unit, Course / Grade / Source parts, no classClaim", () => {
    const focus = toCurriculumFocus(ctx(SCHOOL_DAY_CONTEXT));
    assert.deepEqual(focus, {
      title: CURRENT_UNIT,
      topics: ["Find the volume of a rectangular prism"],
      skills: [],
      standards: ["5.MD.C.5"],
      summary: `Course: ${CLASS_COURSE_NAME} · Framework: Common Core State Standards · Grade: 5 · Source: ${CLASS_AUTHORITY}`,
      source: "teacher_uploaded_plan",
      sourceStatus: "published",
    });
    assert.equal(isCatalogueBreakPreview(ctx(SCHOOL_DAY_CONTEXT)), false);
    assert.equal(isBreakDay(ctx(SCHOOL_DAY_CONTEXT)), false);
  });

  it("school day with no active unit still titles the focus with the course (unchanged)", () => {
    const focus = toCurriculumFocus(ctx({ ...SCHOOL_DAY_CONTEXT, activeUnit: null }));
    assert.equal(focus.title, CLASS_COURSE_NAME);
    assert.equal(
      focus.summary,
      `Framework: Common Core State Standards · Grade: 5 · Source: ${CLASS_AUTHORITY}`,
    );
    assert.equal("classClaim" in focus, false);
  });

  it("teacher_syllabus break: the class's own next unit with its course, no classClaim", () => {
    const context = ctx(TEACHER_SYLLABUS_BREAK_CONTEXT);
    assert.equal(isCatalogueBreakPreview(context), false);
    // Still a break day: the Classroom Sync overlay stays off (chat/homework).
    assert.equal(isBreakDay(context), true);
    assert.deepEqual(toCurriculumFocus(context), {
      title: NEXT_UNIT,
      topics: ["Add and subtract decimals to hundredths"],
      skills: [],
      standards: ["5.NBT.B.7"],
      summary: `Course: ${CLASS_COURSE_NAME} · Framework: Common Core State Standards · Grade: 5 · Source: ${CLASS_AUTHORITY}`,
      source: "teacher_uploaded_plan",
      sourceStatus: "published",
    });
    const cols = curriculumProvenanceColumns(context);
    assert.equal(cols.curriculumVersionId, NEXT_VERSION_ID);
  });
});

describe("BX08 toCurriculumFocus — skill-graph break day", () => {
  it("describes the preview skill: no course title, no Course / Grade / Source part", () => {
    const context = ctx(SKILL_GRAPH_BREAK_CONTEXT);
    // Still authoritative (a live teacher assignment won) — the focus is
    // built from the resolver, not the legacy upload.
    assert.equal(isAuthoritativeCurriculumContext(context), true);
    assert.equal(isCatalogueBreakPreview(context), true);
    assert.equal(isBreakDay(context), true);
    const focus = toCurriculumFocus(context);
    assert.deepEqual(focus, {
      title: PREVIEW_SKILLS[0],
      topics: PREVIEW_SKILLS,
      skills: [],
      standards: ["4.NBT.B.5", "4.NBT.B.6"],
      summary: `${CATALOGUE_BREAK_PREVIEW_NOTE} · Framework: Common Core State Standards`,
      // The catalogue content it is — never the current assignment's tier.
      source: "jurisdictional_curriculum",
      sourceStatus: "standards_catalogue",
      classClaim: false,
    });
    // The note itself tells the tutor what not to say; everything else is
    // free of the class's course, its teacher and grade language.
    assertNoClassClaim({ ...focus, summary: undefined }, "skill-graph focus");
    assert.ok(!/\bgrade\b/i.test(CATALOGUE_BREAK_PREVIEW_NOTE));
    assert.ok(!/\bthe AI\b/i.test(CATALOGUE_BREAK_PREVIEW_NOTE));
  });

  it("ignores a stray activeUnit on a skill-graph break day", () => {
    const focus = toCurriculumFocus(ctx({ ...SKILL_GRAPH_BREAK_CONTEXT, activeUnit: CURRENT_UNIT }));
    assert.equal(focus.title, PREVIEW_SKILLS[0]);
  });

  it("no preview topics: no title at all (never the course name)", () => {
    const focus = toCurriculumFocus(
      ctx({ ...SKILL_GRAPH_BREAK_CONTEXT, objectives: [], standards: [] }),
    );
    assert.equal("title" in focus, false);
    assert.deepEqual(focus.topics, []);
    assert.equal(focus.classClaim, false);
    assertNoClassClaim({ ...focus, summary: undefined }, "empty preview");
  });

  it("a break block without a next-term source is a catalogue preview too", () => {
    const context = ctx({
      ...SKILL_GRAPH_BREAK_CONTEXT,
      breakTarget: { ...SKILL_GRAPH_BREAK_CONTEXT.breakTarget, nextTermSource: null },
    });
    assert.equal(isCatalogueBreakPreview(context), true);
    const focus = toCurriculumFocus(context);
    assert.equal(focus.title, PREVIEW_SKILLS[0]);
    assert.equal(focus.classClaim, false);
  });
});

describe("BX08 sourceStatus standards_catalogue", () => {
  it("passes through verbatim on the skill-graph break day and pins no version", () => {
    const context = ctx(SKILL_GRAPH_BREAK_CONTEXT);
    assert.equal(toCurriculumFocus(context).sourceStatus, "standards_catalogue");
    const cols = curriculumProvenanceColumns(context);
    assert.equal(cols.curriculumSource, "teacher_uploaded_plan");
    assert.equal(cols.curriculumVersionId, null);
    assert.equal(cols.curriculumUnitId, null);
    assert.deepEqual(cols.curriculumObjectiveIds, []);
    // The live assignment stays in provenance — the adult surfaces' truth.
    assert.equal(cols.curriculumProvenance.assignmentId, CURRENT_ASSIGNMENT_ID);
  });

  it("an older resolver's published with no version pin reads standards_catalogue", () => {
    const context = ctx({ ...SKILL_GRAPH_BREAK_CONTEXT, sourceStatus: "published" });
    assert.equal(toCurriculumFocus(context).sourceStatus, "standards_catalogue");
    // A teacher_syllabus break keeps its pinned, published status.
    assert.equal(toCurriculumFocus(ctx(TEACHER_SYLLABUS_BREAK_CONTEXT)).sourceStatus, "published");
  });

  it("on a school day the status alone does not trigger the break rule", () => {
    const focus = toCurriculumFocus(
      ctx({ ...SCHOOL_DAY_CONTEXT, sourceStatus: "standards_catalogue", curriculumVersionId: null }),
    );
    assert.equal(focus.title, CURRENT_UNIT);
    assert.equal(focus.sourceStatus, "standards_catalogue");
    assert.equal("classClaim" in focus, false);
    assert.equal(focus.source, "teacher_uploaded_plan");
    assert.ok(String(focus.summary).includes(`Course: ${CLASS_COURSE_NAME}`));
  });
});

describe("BX08 agent persona line and adaptive state", () => {
  const def = getTutorDefinition("nova")!;

  it("buildPersonaContext: school syllabus on a school day, never on a skill-graph break", () => {
    const school = toCurriculumFocus(ctx(SCHOOL_DAY_CONTEXT));
    const schoolLine = buildPersonaContext({
      def,
      negotiatedLevel: "STANDARD",
      deliveryLevel: "5",
      curriculumFocusTitle: school.title as string,
      curriculumFocusClassClaim: school.classClaim !== false,
    });
    assert.ok(schoolLine.includes(`School syllabus focus this week: ${CURRENT_UNIT}.`));

    const preview = toCurriculumFocus(ctx(SKILL_GRAPH_BREAK_CONTEXT));
    const previewLine = buildPersonaContext({
      def,
      negotiatedLevel: "STANDARD",
      deliveryLevel: "3",
      curriculumFocusTitle: preview.title as string,
      curriculumFocusClassClaim: preview.classClaim !== false,
    });
    assert.ok(!previewLine.includes("School syllabus"), previewLine);
    assert.ok(previewLine.includes(`Break-day practice focus`), previewLine);
    assert.ok(previewLine.includes(PREVIEW_SKILLS[0]), previewLine);
    assert.ok(!previewLine.includes(CLASS_COURSE_NAME), previewLine);
  });

  it("buildAdaptiveStateV2: syllabusContext for the class's unit, none for a preview skill", () => {
    const build = (focus: Record<string, unknown>) =>
      buildAdaptiveStateV2({
        brainContext: {
          grade_band: "5",
          functioning_level_profile: { level: "STANDARD" },
          mastery_levels: {},
          curriculum_focus: focus,
        },
        functioningLevel: "STANDARD",
        def: mathTutor,
        aiPersonalizationConsent: false,
        now: () => new Date("2026-12-22T15:00:00Z"),
      });
    assert.deepEqual(build(toCurriculumFocus(ctx(SCHOOL_DAY_CONTEXT))).syllabusContext, {
      assignmentId: undefined,
      unitTitle: CURRENT_UNIT,
      dueAt: undefined,
    });
    assert.equal(
      build(toCurriculumFocus(ctx(TEACHER_SYLLABUS_BREAK_CONTEXT))).syllabusContext?.unitTitle,
      NEXT_UNIT,
    );
    const preview = build(toCurriculumFocus(ctx(SKILL_GRAPH_BREAK_CONTEXT)));
    assert.equal(preview.syllabusContext, undefined);
    assert.equal(preview.fieldProvenance.syllabusContext, undefined);
  });
});

// ---- orchestrator turn: persona_context + get_curriculum_context ----------
const LEARNER = "11111111-1111-4111-8111-111111111111";
const SESSION = "22222222-2222-4222-8222-222222222222";
const TENANT = "33333333-3333-4333-8333-333333333333";

function observation(): LessonObservation {
  return {
    beatIndex: 5,
    totalBeats: 8,
    beatKind: "guided",
    beatKinds: ["welcome", "goal", "micro", "example", "guided", "guided", "check", "celebrate"],
    prompt: "What is 23 x 4?",
    learnerResponse: "82",
    isCorrect: false,
    attemptsOnBeat: 2,
    hintsUsed: 1,
    recentMissStreak: 2,
    skillId: "ccss.4.nbt.b.5",
  };
}

async function runAgentTurn(context: Record<string, unknown>) {
  const focus = toCurriculumFocus(context);
  const agentState: AgentSessionState = initialAgentState({
    tutorKey: "nova",
    negotiatedLevel: "STANDARD",
    deliveryLevel: "3",
    lessonRunId: "lesson-run-1",
  });
  const row: AgentSessionRow = {
    id: SESSION,
    tenantId: TENANT,
    learnerId: LEARNER,
    tutorSku: "ADDON_TUTOR_MATH",
    sessionType: "agent_lesson",
    functioningLevel: "STANDARD",
    brainContext: { grade_band: "5", mastery_levels: {}, curriculum_focus: focus },
    agentState,
    completedAt: null,
  };
  const aiCalls: Array<Record<string, unknown>> = [];
  const script: AiTurnResult[] = [
    { kind: "tool_request", tool_calls: [{ name: "get_curriculum_context", arguments: {} }], usage: {} },
    { kind: "action", action: { kind: "advance" }, usage: {} },
  ];
  const orchestrator = new AgentOrchestrator({
    store: memoryDecisionStore({
      async loadSession() {
        return { ...row, agentState: structuredClone(row.agentState) };
      },
      async saveAgentState(_id, state) {
        row.agentState = structuredClone(state);
      },
      async insertTrace() {},
    }),
    async callAiTurn(payload) {
      aiCalls.push(payload);
      const next = script.shift();
      if (!next) throw new Error("ai script exhausted");
      return next;
    },
    async fetchBrainContext() {
      return { grade_band: "5", mastery_levels: {} };
    },
    async getCurriculumFocus() {
      return toCurriculumFocus(context);
    },
  });
  const result = await orchestrator.runTurn({
    sessionId: SESSION,
    learnerId: LEARNER,
    observation: observation(),
    getDefinition: getTutorDefinition,
  });
  assert.ok(!("error" in result), JSON.stringify(result));
  assert.equal(aiCalls.length, 2);
  const toolResults = aiCalls[1].tool_results as Array<{ name: string; result: Record<string, unknown> }>;
  return {
    persona: String(aiCalls[0].persona_context),
    tool: toolResults.find((t) => t.name === "get_curriculum_context")!.result,
  };
}

describe("BX08 agent turn — what the model is told", () => {
  it("school day: the school syllabus line and the bare focus (unchanged)", async () => {
    const { persona, tool } = await runAgentTurn(ctx(SCHOOL_DAY_CONTEXT));
    assert.ok(persona.includes(`School syllabus focus this week: ${CURRENT_UNIT}.`), persona);
    assert.deepEqual(Object.keys(tool), ["focus"]);
    assert.equal((tool.focus as Record<string, unknown>).title, CURRENT_UNIT);
  });

  it("teacher_syllabus break: the class's next unit stays the school syllabus focus", async () => {
    const { persona, tool } = await runAgentTurn(ctx(TEACHER_SYLLABUS_BREAK_CONTEXT));
    assert.ok(persona.includes(`School syllabus focus this week: ${NEXT_UNIT}.`), persona);
    assert.deepEqual(Object.keys(tool), ["focus"]);
  });

  it("skill-graph break: the preview skill, never the class's course or syllabus", async () => {
    const { persona, tool } = await runAgentTurn(ctx(SKILL_GRAPH_BREAK_CONTEXT));
    assert.ok(!persona.includes("School syllabus"), persona);
    assert.ok(persona.includes(PREVIEW_SKILLS[0]), persona);
    assert.ok(!persona.includes(CLASS_COURSE_NAME), persona);
    assert.equal(tool.note, CATALOGUE_BREAK_PREVIEW_NOTE);
    const focus = tool.focus as Record<string, unknown>;
    assert.equal(focus.title, PREVIEW_SKILLS[0]);
    assert.equal(focus.classClaim, false);
    assert.equal(focus.sourceStatus, "standards_catalogue");
    assertNoClassClaim({ ...focus, summary: undefined }, "tool focus");
  });
});
