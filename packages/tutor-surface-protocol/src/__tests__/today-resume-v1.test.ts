import { describe, expect, it } from "vitest";
import {
  FIXTURE_ALTERNATIVE_INPUT_AND_OFFLINE_PENDING,
  FIXTURE_DISCOVERY_PAUSED_RESUMABLE,
  FIXTURE_PLAN_REST_DAY,
  FIXTURE_PLAN_UNAVAILABLE,
  FIXTURE_TWO_SAME_TUTOR_TASKS,
} from "../learner-journey-fixtures.js";
import { RecognitionGrantSchema } from "../learner-recognition-v1.js";
import {
  TODAY_LESSON_TARGET_KINDS,
  TODAY_RESUME_CONTRACT_VERSION,
  TODAY_RESUME_SOURCE_VERSION,
  TodayResumeSchema,
  TodayResumeSourceSchema,
  TodayTargetSchema,
  TodayTargetV2Schema,
  TodayTaskSchema,
  TodayTaskV2Schema,
  TodayTasksV2Schema,
  TodayTasksVMSchema,
  projectTodayTasksV2ToV1,
  withTodayResume,
  withoutTodayResume,
  type TodayResume,
  type TodayResumeSource,
  type TodayTaskV2,
  type TodayTasksV2VM,
} from "../today-v1.js";

const LEARNER = "learner-synth-01";
const SESSION = "sess-nova-geometry-02";
const resume = (over: Partial<TodayResume> = {}): TodayResume => ({
  contractVersion: TODAY_RESUME_CONTRACT_VERSION,
  sessionId: SESSION,
  stepId: "n4~rt1",
  workRevision: 3,
  artifactSummary: "Saved work: 2 typed lines and 1 item placed.",
  artifactParts: [{ kind: "typed_step", count: 2 }, { kind: "placement", count: 1 }],
  outstandingQuestion: "Mark the other day above 16 degrees.",
  helpUsed: true,
  savedAt: "2026-11-18T14:05:00.000Z",
  confirmed: true,
  contentChanged: false,
  ...over,
});

const active = FIXTURE_TWO_SAME_TUTOR_TASKS;
const ready = active.primary!; // targeted, ready, bound by occurrence
const completed = active.additional[0]!; // assignment, completed, with sessionId + completionId
const grant = RecognitionGrantSchema.parse({
  completionId: completed.completionId,
  grantedAt: "2026-11-18T14:20:00.000Z",
  effortStars: 2,
  xpAwarded: 15,
  earnedCardIds: ["card-fractions-1"],
  avatarUnlockIds: [],
});

const source = (over: Partial<TodayResumeSource> = {}): TodayResumeSource => ({
  version: TODAY_RESUME_SOURCE_VERSION,
  learnerId: LEARNER,
  asOf: "2026-11-18T14:30:00.000Z",
  sessions: [{ sessionId: SESSION, tutorId: "nova", taskOccurrenceId: ready.occurrenceId, assignmentId: null, assignmentVersion: null, resume: resume() }],
  rewards: [{ sessionId: completed.sessionId!, completionId: completed.completionId!, grant }],
  ...over,
});
const scope = { learnerId: LEARNER };
const tasks = (vm: TodayTasksV2VM): TodayTaskV2[] => [...(vm.primary ? [vm.primary] : []), ...vm.additional];
const targetOf = (vm: TodayTasksV2VM, id: string) => tasks(vm).find((task) => task.id === id)!.target as { resume?: TodayResume; rewards?: unknown };
const carries = (vm: TodayTasksV2VM) => tasks(vm).filter((task) => "resume" in task.target || "rewards" in task.target).map((task) => task.id);

describe("today-resume/v1 wire contract", () => {
  it("accepts a full resume, one with no saved work, and one with no open question", () => {
    expect(TodayResumeSchema.parse(resume())).toEqual(resume());
    const none = resume({ workRevision: 0, artifactSummary: null, artifactParts: [], helpUsed: false });
    expect(TodayResumeSchema.parse(none)).toEqual(none);
    const { outstandingQuestion: _question, ...noQuestion } = resume();
    expect(TodayResumeSchema.parse(noQuestion)).toEqual(noQuestion);
    expect(TodayResumeSchema.parse(resume({ artifactParts: [{ kind: "placement", count: 2, of: 3 }] })).artifactParts).toEqual([{ kind: "placement", count: 2, of: 3 }]);
  });

  it("is strict: no field can carry learner work, an artifact reference or a key", () => {
    for (const extra of [
      { text: "what the learner typed" },
      { work: { parts: [] } },
      { artifactRef: { kind: "ink", artifactId: "art-1" } },
      { previewUrl: "https://example.test/ink.png" },
      { answer: 0 },
      { workDigest: "sha256:abc" },
    ]) {
      expect(TodayResumeSchema.safeParse({ ...resume(), ...extra }).success).toBe(false);
    }
    expect(TodayResumeSchema.safeParse(resume({ artifactParts: [{ kind: "typed_step", count: 1, text: "x" } as never] })).success).toBe(false);
    expect(TodayResumeSchema.safeParse(resume({ artifactParts: [{ kind: "reflection" as never, count: 1 }] })).success).toBe(false);
  });

  it.each([
    { contractVersion: "today-resume/v2" },
    { sessionId: "../other" },
    { stepId: "" },
    { workRevision: -1 },
    { workRevision: 1.5 },
    { artifactSummary: "" },
    { artifactSummary: "x".repeat(241) },
    { outstandingQuestion: "  " },
    { outstandingQuestion: "x".repeat(2001) },
    { savedAt: "yesterday" },
    { confirmed: "yes" },
    { helpUsed: undefined },
    { contentChanged: undefined },
    { artifactParts: [{ kind: "ink", count: 0 }] },
  ])("rejects a malformed resume %#", (bad) => {
    expect(TodayResumeSchema.safeParse({ ...resume(), ...bad }).success).toBe(false);
  });

  it("is optional on lesson targets of both versions, and refused on every other target", () => {
    const lessonTargets: Record<(typeof TODAY_LESSON_TARGET_KINDS)[number], Record<string, unknown>> = {
      resume: { kind: "resume", tutorId: "nova", sessionId: SESSION },
      lesson: { kind: "lesson", tutorId: "nova" },
      assignment: { kind: "assignment", tutorId: "nova", assignmentId: "assign-01", assignmentVersion: 1 },
      holiday: { kind: "holiday", tutorId: "nova", holidayItemId: "holiday-1" },
      targeted: { kind: "targeted", tutorId: "nova", graphSkillId: "ccss-math.3.G.A.1" },
    };
    for (const kind of TODAY_LESSON_TARGET_KINDS) {
      const bare = lessonTargets[kind];
      for (const schema of [TodayTargetSchema, TodayTargetV2Schema]) {
        expect(schema.parse(bare), `${kind} without the field`).toEqual(bare);
        expect(schema.parse({ ...bare, resume: resume() })).toEqual({ ...bare, resume: resume() });
        expect(schema.parse({ ...bare, rewards: grant })).toEqual({ ...bare, rewards: grant });
        expect(schema.safeParse({ ...bare, resume: { ...resume(), text: "x" } }).success).toBe(false);
      }
    }
    for (const other of [
      { kind: "homework" }, { kind: "classwork", itemId: "c1" }, { kind: "review", checkId: "r1" },
      { kind: "choice", optionSetId: "o1" }, { kind: "discovery" }, { kind: "browse" }, { kind: "calm" },
    ]) {
      expect(TodayTargetV2Schema.safeParse({ ...other, resume: resume() }).success, other.kind).toBe(false);
      expect(TodayTargetSchema.safeParse({ ...other, rewards: grant }).success, other.kind).toBe(false);
    }
    expect(TodayTargetV2Schema.safeParse({ kind: "enrichment", offerId: "o", activityKind: "project", subjectKey: "math", contentId: "c", resume: resume() }).success).toBe(false);
  });

  it("binds what a task may claim: resume to open work on its own session, rewards to its own completion", () => {
    const withResume = (task: TodayTaskV2, value = resume()) => ({ ...task, target: { ...task.target, resume: value } });
    const withRewards = (task: TodayTaskV2, value = grant) => ({ ...task, target: { ...task.target, rewards: value } });
    expect(TodayTaskV2Schema.safeParse(withResume(ready)).success).toBe(true);
    expect(TodayTaskV2Schema.safeParse(withResume({ ...ready, state: "in-progress" })).success).toBe(true);
    // Never on a completed or unavailable task.
    expect(TodayTaskV2Schema.safeParse(withResume({ ...ready, state: "completed" })).success).toBe(false);
    expect(TodayTaskV2Schema.safeParse(withResume({ ...ready, state: "unavailable" })).success).toBe(false);
    // Never about another session than the task's own.
    expect(TodayTaskV2Schema.safeParse(withResume({ ...ready, sessionId: "another-session" })).success).toBe(false);
    expect(TodayTaskV2Schema.safeParse(withResume({ ...ready, sessionId: SESSION })).success).toBe(true);
    const resumeTask = { ...ready, target: { kind: "resume" as const, tutorId: "nova", sessionId: "another-session" } };
    expect(TodayTaskV2Schema.safeParse(withResume(resumeTask as TodayTaskV2)).success).toBe(false);

    expect(TodayTaskV2Schema.safeParse(withRewards(completed)).success).toBe(true);
    // Never before completion, and never another completion's grant.
    expect(TodayTaskV2Schema.safeParse(withRewards(ready)).success).toBe(false);
    expect(TodayTaskV2Schema.safeParse(withRewards(completed, { ...grant, completionId: "0b8a7a5e-6a39-5b0e-9d1e-0f6a3f1d2c4b" })).success).toBe(false);

    // The v1 task applies the same rule with the fields it has.
    const v1 = { id: "t", title: "Lesson", target: { kind: "resume", tutorId: "nova", sessionId: SESSION, resume: resume() }, state: "in-progress" };
    expect(TodayTaskSchema.safeParse(v1).success).toBe(true);
    expect(TodayTaskSchema.safeParse({ ...v1, state: "completed" }).success).toBe(false);
    expect(TodayTaskSchema.safeParse({ ...v1, target: { ...v1.target, sessionId: "another-session" } }).success).toBe(false);
    expect(TodayTaskSchema.safeParse({ ...v1, target: { kind: "lesson", tutorId: "nova", rewards: grant } }).success).toBe(false);
  });

  it("is additive: every existing fixture still parses, and carries neither field", () => {
    for (const vm of [active, FIXTURE_PLAN_REST_DAY, FIXTURE_PLAN_UNAVAILABLE, FIXTURE_ALTERNATIVE_INPUT_AND_OFFLINE_PENDING, FIXTURE_DISCOVERY_PAUSED_RESUMABLE]) {
      expect(TodayTasksV2Schema.parse(vm)).toEqual(vm);
      expect(carries(vm)).toEqual([]);
      expect(TodayTasksVMSchema.parse(projectTodayTasksV2ToV1(vm))).toEqual(projectTodayTasksV2ToV1(vm));
    }
  });

  it("validates the source: one learner, sessions that own their resume, grants that own their completion", () => {
    expect(TodayResumeSourceSchema.parse(source())).toEqual(source());
    expect(TodayResumeSourceSchema.parse(source({ sessions: [], rewards: [] }))).toEqual(source({ sessions: [], rewards: [] }));
    const entry = source().sessions[0]!;
    expect(TodayResumeSourceSchema.safeParse(source({ sessions: [{ ...entry, sessionId: "another-session" }] })).success).toBe(false);
    expect(TodayResumeSourceSchema.safeParse(source({ rewards: [{ ...source().rewards[0]!, completionId: "0b8a7a5e-6a39-5b0e-9d1e-0f6a3f1d2c4b" }] })).success).toBe(false);
    expect(TodayResumeSourceSchema.safeParse({ ...source(), rewards: [{ ...source().rewards[0]!, grant: "pending" }] }).success).toBe(false);
    expect(TodayResumeSourceSchema.safeParse({ ...source(), version: "today-resume-source/v2" }).success).toBe(false);
    expect(TodayResumeSourceSchema.safeParse({ ...source(), sessions: [{ ...entry, drafts: {} }] }).success).toBe(false);
  });
});

describe("withTodayResume", () => {
  it("in-progress draft: puts the resume on the task the session was started under, and the grant on the completed task", () => {
    const out = withTodayResume(active, source(), scope);
    expect(TodayTasksV2Schema.parse(out)).toEqual(out);
    expect(targetOf(out, ready.id).resume).toEqual(resume());
    expect(targetOf(out, completed.id).rewards).toEqual(grant);
    expect("rewards" in targetOf(out, ready.id)).toBe(false);
    expect("resume" in targetOf(out, completed.id)).toBe(false);
    // Nothing else about the day or its tasks changes.
    expect(withoutTodayResume(out)).toEqual(active);
    expect(out.primary?.id).toBe(active.primary?.id);
    expect(out.dayStatus).toBe(active.dayStatus);
    expect(out.totals).toEqual(active.totals);
  });

  it("names the session by the target, the task's session, the occurrence, or the assignment and its version", () => {
    const entry = source().sessions[0]!;
    const one = (task: TodayTaskV2, session: typeof entry) =>
      targetOf(withTodayResume({ ...active, primary: task, additional: [] }, source({ sessions: [session], rewards: [] }), scope), task.id).resume;
    const unbound = { ...entry, taskOccurrenceId: null };
    // A resume target names its session itself.
    const resumeTask = { ...ready, id: "resume:" + SESSION, target: { kind: "resume" as const, tutorId: "nova", sessionId: SESSION } } as TodayTaskV2;
    expect(one(resumeTask, unbound)).toEqual(resume());
    expect(one({ ...resumeTask, target: { kind: "resume", tutorId: "nova", sessionId: "another-session" } } as TodayTaskV2, unbound)).toBeUndefined();
    // A task that already knows its session matches on that alone.
    expect(one({ ...ready, sessionId: SESSION }, unbound)).toEqual(resume());
    expect(one({ ...ready, sessionId: "another-session" }, entry)).toBeUndefined();
    // Otherwise the occurrence.
    expect(one(ready, entry)).toEqual(resume());
    expect(one(ready, { ...entry, taskOccurrenceId: "another-occurrence" })).toBeUndefined();
    expect(one(ready, unbound)).toBeUndefined();
    // An assignment target: the same assignment at the same version.
    const assignment = { ...ready, id: "assign-02", target: { kind: "assignment" as const, tutorId: "nova", assignmentId: "assign-02", assignmentVersion: 2 } } as TodayTaskV2;
    expect(one(assignment, { ...unbound, assignmentId: "assign-02", assignmentVersion: 2 })).toEqual(resume());
    expect(one(assignment, { ...unbound, assignmentId: "assign-02", assignmentVersion: 1 }), "a session started under an earlier version").toBeUndefined();
    expect(one(assignment, { ...unbound, assignmentId: "assign-03", assignmentVersion: 2 })).toBeUndefined();
    // Another tutor's session never lands on this tutor's task.
    expect(one(ready, { ...entry, tutorId: "sage" })).toBeUndefined();
  });

  it("child switching: a source for another learner changes nothing", () => {
    expect(withTodayResume(active, source(), { learnerId: "learner-synth-02" })).toBe(active);
    expect(withTodayResume(active, source({ learnerId: "learner-synth-02" }), scope)).toBe(active);
  });

  it("duplicate resume: a session is described once, and a task two sessions claim gets neither", () => {
    const entry = source().sessions[0]!;
    // The same session matches a resume task and the lesson task it was started under.
    const resumeTask = { ...ready, id: "resume:" + SESSION, occurrenceId: "occ-resume", state: "in-progress", target: { kind: "resume", tutorId: "nova", sessionId: SESSION } } as TodayTaskV2;
    const both = withTodayResume({ ...active, primary: resumeTask, additional: [ready, completed] }, source(), scope);
    expect(carries(both).filter((id) => "resume" in targetOf(both, id))).toEqual([resumeTask.id]);
    // Two sessions that both claim one task: neither is shown.
    const second = { ...entry, sessionId: "sess-nova-geometry-03", resume: resume({ sessionId: "sess-nova-geometry-03" }) };
    const ambiguous = withTodayResume(active, source({ sessions: [entry, second], rewards: [] }), scope);
    expect(carries(ambiguous)).toEqual([]);
    // Applying the same source twice is the same as once.
    const once = withTodayResume(active, source(), scope);
    expect(withTodayResume(once, source(), scope)).toEqual(once);
  });

  it("no reward receipt: a completed task gets rewards only from the grant of its own completion", () => {
    expect(carries(withTodayResume(active, source({ sessions: [], rewards: [] }), scope))).toEqual([]);
    const foreign = { ...grant, completionId: "0b8a7a5e-6a39-5b0e-9d1e-0f6a3f1d2c4b" };
    expect(carries(withTodayResume(active, source({ sessions: [], rewards: [{ sessionId: completed.sessionId!, completionId: foreign.completionId, grant: foreign }] }), scope))).toEqual([]);
    // The right completion on another session's row is not this task's grant either.
    expect(carries(withTodayResume(active, source({ sessions: [], rewards: [{ sessionId: "another-session", completionId: grant.completionId, grant }] }), scope))).toEqual([]);
    // A completed task with no completion id of its own cannot be matched.
    const { completionId: _completion, ...noReceipt } = completed;
    expect(carries(withTodayResume({ ...active, additional: [noReceipt as TodayTaskV2] }, source({ sessions: [] }), scope))).toEqual([]);
    // A grant never lands on a task that is not completed.
    const stillOpen = { ...completed, state: "in-progress" } as TodayTaskV2;
    expect(carries(withTodayResume({ ...active, additional: [stillOpen] }, source({ sessions: [] }), scope))).toEqual([]);
  });

  it("an empty day, a rest day, a day on hold and an unavailable day keep their state", () => {
    const empty = { ...active, primary: null, additional: [] };
    expect(withTodayResume(empty, source(), scope)).toEqual(empty);
    for (const vm of [FIXTURE_PLAN_REST_DAY, FIXTURE_PLAN_UNAVAILABLE, FIXTURE_DISCOVERY_PAUSED_RESUMABLE]) {
      const out = withTodayResume(vm, source(), scope);
      expect(carries(out)).toEqual([]);
      expect(out).toEqual(vm);
    }
    // A rest day that still lists an open lesson task: the day is not turned into a resume.
    const restWithTask = { ...FIXTURE_PLAN_REST_DAY, additional: [...FIXTURE_PLAN_REST_DAY.additional, ready] };
    expect(carries(withTodayResume(restWithTask, source({ rewards: [] }), scope))).toEqual([]);
    // Work waiting for offline validation is not described from the server's older copy.
    const offline = FIXTURE_ALTERNATIVE_INPUT_AND_OFFLINE_PENDING;
    const offlineSource = source({ sessions: [{ ...source().sessions[0]!, taskOccurrenceId: offline.primary!.occurrenceId }], rewards: [] });
    expect(carries(withTodayResume(offline, offlineSource, scope))).toEqual([]);
    // The calm break is never a resume.
    expect("resume" in targetOf(withTodayResume({ ...active, additional: [...active.additional, FIXTURE_PLAN_REST_DAY.additional[0]!] }, source(), scope), "reset:calm")).toBe(false);
  });

  it("a withdrawn assignment: with its task gone from Today, a session the source still lists lands nowhere", () => {
    const entry = { ...source().sessions[0]!, taskOccurrenceId: null, assignmentId: "assign-withdrawn", assignmentVersion: 1 };
    expect(carries(withTodayResume(active, source({ sessions: [entry], rewards: [] }), scope))).toEqual([]);
  });

  it("a changed content version is carried as the signal, never dropped", () => {
    const changed = resume({ contentChanged: true });
    const out = withTodayResume(active, source({ sessions: [{ ...source().sessions[0]!, resume: changed }] }), scope);
    expect(targetOf(out, ready.id).resume?.contentChanged).toBe(true);
    expect(targetOf(out, ready.id).resume?.workRevision).toBe(3);
  });

  it("is closed on an unreadable source", () => {
    for (const bad of [null, undefined, "nope", {}, { ...source(), version: "today-resume-source/v0" }, { ...source(), sessions: [{ ...source().sessions[0]!, resume: { ...resume(), text: "leak" } }] }]) {
      expect(withTodayResume(active, bad, scope)).toBe(active);
    }
  });

  it("older clients: the v1 projection carries the fields for a client that reads v1 tasks, and the frozen shape drops them", () => {
    const out = withTodayResume(active, source(), scope);
    const v1 = projectTodayTasksV2ToV1(out);
    expect(TodayTasksVMSchema.parse(v1)).toEqual(v1);
    expect((v1.primary!.target as { resume?: TodayResume }).resume).toEqual(resume());
    // A lesson target is rebuilt by the projection and keeps them too.
    const lessonTask = { ...ready, target: { kind: "lesson" as const, tutorId: "nova", objectiveId: "ccss-math.3.G.A.1" } } as TodayTaskV2;
    const lessonV1 = projectTodayTasksV2ToV1(withTodayResume({ ...active, primary: lessonTask }, source(), scope));
    expect(lessonV1.primary!.target).toEqual({ kind: "lesson", tutorId: "nova", resume: resume() });
    // What a client built before the field is sent: byte-for-byte the earlier shape.
    const frozen = withoutTodayResume(out);
    expect(frozen).toEqual(active);
    expect(JSON.stringify(frozen)).toBe(JSON.stringify(active));
    expect(JSON.stringify(projectTodayTasksV2ToV1(frozen))).toBe(JSON.stringify(projectTodayTasksV2ToV1(active)));
  });
});
