/**
 * Teaching-contract authority against REAL Postgres.
 *
 * Evidence class: DB-INTEGRATED. `resolveSessionTeaching` and
 * `refreshSessionTeaching` — the functions agent open and every new agent
 * turn call — run here over real `consents`, `learner_adaptive_profiles` and
 * `learners` rows through the shared governed lookup. Only the brain fetch
 * (an HTTP call to brain-svc) is injected. No model is involved.
 *
 * Synthetic learners only: every row is created by this file under a fresh
 * tenant.
 */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { teachingContractIssues, type TeachingContract } from "@aivo/aivo-intelligence-contracts";
import { refreshSessionTeaching, resolveSessionTeaching, type SessionTeaching } from "../src/lib/teaching-contract.js";
import type { BrainContextFetch } from "../src/lib/brain.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let db: any;
let schema: typeof import("@aivo/db");

before(async () => {
  if (SKIP) return;
  schema = await import("@aivo/db");
  db = schema.createDb(process.env.DATABASE_URL!);
});

after(async () => {
  await db?.$client?.end?.().catch(() => {});
});

const brain = (context: Record<string, unknown> = {}): ((learnerId: string) => Promise<BrainContextFetch>) => async () =>
  ({ state: "usable", context: { functioning_level_profile: { level: "STANDARD" }, ...context } }) as BrainContextFetch;

interface Seed {
  gradeLevel?: string | null;
  /** Omit for none on file. */
  revision?: {
    enrolledGrade: string;
    placements?: Record<string, string>;
    access?: Record<string, unknown>;
    required?: Array<{ accommodation: string; source: string }>;
    guardianReviewStatus?: string;
    reviewStatus?: string;
    profileVersion?: number;
  };
}

async function seed(opts: Seed = {}) {
  const { tenants, users, learners } = schema;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `tc-auth-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Parent", role: "PARENT", email: `tc-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Learner", role: "LEARNER", email: `tc-l-${stamp}@test.local` } as any).returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: opts.gradeLevel === undefined ? "3" : opts.gradeLevel } as any)
    .returning();
  const ids = { tenantId: t.id as string, learnerId: learner.id as string };
  if (opts.revision) await addRevision(ids, opts.revision);
  return ids;
}

async function addRevision(ids: { tenantId: string; learnerId: string }, r: NonNullable<Seed["revision"]>) {
  const placement = (level: string) => ({
    targetGrade: r.enrolledGrade,
    currentInstructionalLevel: level,
    currentIndependentLevel: level,
    currentSupportedLevel: level,
    confidence: null,
    evidenceSources: ["baseline"],
    lastUpdatedAt: "2026-11-01T00:00:00Z",
  });
  const [row] = await db
    .insert(schema.learnerAdaptiveProfiles)
    .values({
      tenantId: ids.tenantId,
      learnerId: ids.learnerId,
      profileVersion: r.profileVersion ?? 1,
      enrolledGrade: r.enrolledGrade,
      targetCurriculumGrade: r.enrolledGrade,
      academicPlacements: Object.fromEntries(Object.entries(r.placements ?? {}).map(([k, v]) => [k, placement(v)])),
      accessProfile: r.access ?? {},
      cognitiveProfile: {},
      reviewStatus: r.reviewStatus ?? "approved",
      ...(r.guardianReviewStatus ? { guardianReviewStatus: r.guardianReviewStatus } : {}),
      accommodations: (r.required ?? []).map((a) => ({ accommodation: a.accommodation, required: true, source: a.source })),
    } as any)
    .returning();
  return String(row.id);
}

const consent = (ids: { tenantId: string; learnerId: string }, values: Record<string, unknown>) =>
  db.insert(schema.consents).values({ tenantId: ids.tenantId, subjectId: ids.learnerId, consentType: "child_data_collection", ...values } as any);

function resolved(result: Awaited<ReturnType<typeof resolveSessionTeaching>>): SessionTeaching {
  assert.equal(result.status, "resolved", JSON.stringify(result));
  const teaching = (result as { teaching: SessionTeaching }).teaching;
  assert.deepEqual(teachingContractIssues(teaching.contract), []);
  return teaching;
}

const keys = (c: TeachingContract) => c.supports.required.map((s) => s.key);

test("an approved revision's required supports are carried with their authority and the revision is pinned", { skip: SKIP }, async () => {
  const ids = await seed({
    gradeLevel: "3",
    revision: {
      enrolledGrade: "3",
      access: { responseMode: "aac", choiceCountMax: 2 },
      required: [
        { accommodation: "aac", source: "iep" },
        { accommodation: "visual_supports", source: "therapist" },
        { accommodation: "read_aloud", source: "parent" },
      ],
    },
  });

  const teaching = resolved(await resolveSessionTeaching(db, { ...ids, tutorKey: "nova", subjectRequested: "math", brainFetch: brain() }));

  const c = teaching.contract;
  assert.equal(c.plan.status, "approved");
  assert.equal(typeof c.plan.revisionId, "string");
  assert.equal(c.plan.profileVersion, 1);
  assert.deepEqual(c.supports.required, [
    { key: "aac", authorities: ["iep"], enforcement: "client_acknowledged" },
    { key: "read_aloud", authorities: ["parent"], enforcement: "client_acknowledged" },
    { key: "visual_supports", authorities: ["therapist"], enforcement: "client_acknowledged" },
  ]);
  assert.deepEqual([...teaching.requiredAccommodations].sort(), ["aac", "read_aloud", "visual_supports"]);
  assert.ok(c.communication.allowedResponseModes.includes("aac"), "required AAC is deliverable through an allowed mode");
  assert.equal(c.supports.floor.maxChoices, 2);
  assert.deepEqual(c.grade, { enrolled: "3", enrolledSource: "governed_revision", delivery: c.grade.delivery, deliverySource: c.grade.deliverySource, readingDemand: c.grade.readingDemand, presentation: "3" });
});

test("none on file is a legitimate contract with no required supports", { skip: SKIP }, async () => {
  const ids = await seed({ gradeLevel: "5" });

  const teaching = resolved(await resolveSessionTeaching(db, { ...ids, tutorKey: "nova", subjectRequested: "math", brainFetch: brain() }));

  assert.deepEqual(teaching.contract.plan.status, "none_on_file");
  assert.equal(teaching.contract.plan.revisionId, null);
  assert.deepEqual(teaching.contract.supports.required, []);
  assert.deepEqual(teaching.requiredAccommodations, []);
  assert.equal(teaching.contract.grade.enrolled, "5");
  assert.equal(teaching.contract.grade.enrolledSource, "learner_record");
});

test("Pre-K is never Kindergarten: every stored spelling resolves PRE_K, delivered at K", { skip: SKIP }, async () => {
  for (const stored of ["PreK", "Pre-K", "PRE_K", "PK"]) {
    const ids = await seed({ gradeLevel: stored });
    const c = resolved(await resolveSessionTeaching(db, { ...ids, tutorKey: "muse", subjectRequested: "art", brainFetch: brain() })).contract;
    assert.equal(c.grade.enrolled, "PRE_K", stored);
    assert.equal(c.grade.presentation, "PRE_K", stored);
    assert.equal(c.grade.delivery, "K", stored);
  }
  const k = await seed({ gradeLevel: "K" });
  const kc = resolved(await resolveSessionTeaching(db, { ...k, tutorKey: "muse", subjectRequested: "art", brainFetch: brain() })).contract;
  assert.equal(kc.grade.enrolled, "K");
  assert.equal(kc.grade.delivery, "K");
});

test("an unknown age is never given a grade: scoring is unavailable", { skip: SKIP }, async () => {
  const ids = await seed({ gradeLevel: null });

  const c = resolved(
    await resolveSessionTeaching(db, {
      ...ids,
      tutorKey: "nova",
      subjectRequested: "math",
      brainFetch: brain(),
      objective: { kind: "enrolled_curriculum", targetObjectiveId: "ccss-math.3.NF.A.3a" },
    }),
  ).contract;

  assert.equal(c.grade.enrolled, null);
  assert.equal(c.grade.enrolledSource, "none");
  assert.equal(c.scoring.mode, "unavailable");
  assert.equal(c.scoring.reason, "enrolled_grade_unresolved");
});

test("one learner, one tutor: reading and writing are resolved at their own levels", { skip: SKIP }, async () => {
  const ids = await seed({ gradeLevel: "7", revision: { enrolledGrade: "7", placements: { reading: "4", writing: "6" } } });

  const reading = resolved(await resolveSessionTeaching(db, { ...ids, tutorKey: "sage", subjectRequested: "reading", brainFetch: brain() })).contract;
  const writing = resolved(await resolveSessionTeaching(db, { ...ids, tutorKey: "sage", subjectRequested: "writing", brainFetch: brain() })).contract;

  assert.equal(reading.subject.id, "reading");
  assert.equal(writing.subject.id, "writing");
  assert.equal(reading.grade.delivery, "4");
  assert.equal(writing.grade.delivery, "6");
  assert.equal(reading.grade.enrolled, "7");
  assert.equal(writing.grade.enrolled, "7");
  assert.equal(reading.plan.revisionId, writing.plan.revisionId);
  // A plan objective in the other subject moves the session to that subject.
  const viaObjective = resolved(
    await resolveSessionTeaching(db, {
      ...ids,
      tutorKey: "sage",
      subjectRequested: "reading",
      brainFetch: brain(),
      objective: { kind: "enrolled_curriculum", targetObjectiveId: "ccss-writing.7.W.1", subjectId: "writing" },
    }),
  ).contract;
  assert.equal(viaObjective.subject.id, "writing");
  assert.equal(viaObjective.subject.source, "objective");
  assert.equal(viaObjective.grade.delivery, "6");
});

test("a grade 11 learner with grade 5 reading keeps grade 11 presentation and the high-school objective", { skip: SKIP }, async () => {
  const ids = await seed({
    gradeLevel: "11",
    revision: {
      enrolledGrade: "11",
      placements: { reading: "5" },
      access: { readingAccessLevel: "5", languageComplexityLevel: "5", audioSupportRequired: true, responseMode: "typing" },
      required: [{ accommodation: "read_aloud", source: "iep" }],
    },
  });

  const c = resolved(
    await resolveSessionTeaching(db, {
      ...ids,
      tutorKey: "chrono",
      subjectRequested: "social-studies",
      brainFetch: brain(),
      objective: { kind: "enrolled_curriculum", targetObjectiveId: "c3.d2.his.14.9-12", standardCode: "D2.His.14.9-12", framework: "C3" },
    }),
  ).contract;

  assert.equal(c.grade.enrolled, "11");
  assert.equal(c.grade.presentation, "11");
  assert.equal(c.grade.readingDemand, "5");
  assert.equal(c.objective.targetObjectiveId, "c3.d2.his.14.9-12");
  assert.deepEqual(keys(c), ["read_aloud"]);
  assert.equal(c.scoring.mode, "scored");
});

test("a grade 7 science bridge names the grade 5 prerequisite and returns to the unchanged grade 7 target", { skip: SKIP }, async () => {
  const ids = await seed({ gradeLevel: "7", revision: { enrolledGrade: "7" } });

  const c = resolved(
    await resolveSessionTeaching(db, {
      ...ids,
      tutorKey: "spark",
      subjectRequested: "science",
      brainFetch: brain(),
      objective: {
        kind: "prerequisite_bridge",
        targetObjectiveId: "aivo.sci.g7.ecosystems-matter-energy",
        prerequisiteId: "ngss.5-PS1-1",
        standardCode: "MS-LS2-3",
        framework: "NGSS",
      },
    }),
  ).contract;

  assert.equal(c.objective.kind, "prerequisite_bridge");
  assert.equal(c.objective.prerequisiteId, "ngss.5-PS1-1");
  assert.equal(c.objective.returnToTargetId, "aivo.sci.g7.ecosystems-matter-energy");
  assert.equal(c.grade.enrolled, "7");
  assert.equal(c.grade.presentation, "7");
});

test("consent withdrawn or expired mid-session refuses the next turn; restoring it resumes", { skip: SKIP }, async () => {
  const ids = await seed({ gradeLevel: "4", revision: { enrolledGrade: "4", required: [{ accommodation: "read_aloud", source: "iep" }] } });
  const held = resolved(await resolveSessionTeaching(db, { ...ids, tutorKey: "nova", subjectRequested: "math", brainFetch: brain() }));

  await consent(ids, { granted: false });
  const withdrawn = await refreshSessionTeaching(db, { ...ids, tutorKey: "nova", held, brainFetch: brain() });
  assert.deepEqual(withdrawn, { status: "refused", code: "profile_authority_withdrawn", httpStatus: 409, retryable: false, reason: "consent_withdrawn" });

  // A later grant restores the authority: the session's contract stands.
  await new Promise((r) => setTimeout(r, 5));
  await consent(ids, { granted: true });
  const restored = await refreshSessionTeaching(db, { ...ids, tutorKey: "nova", held, brainFetch: brain() });
  assert.equal(restored.status, "unchanged");

  await new Promise((r) => setTimeout(r, 5));
  await consent(ids, { granted: true, effectiveUntil: new Date(Date.now() - 60_000) });
  const expired = await refreshSessionTeaching(db, { ...ids, tutorKey: "nova", held, brainFetch: brain() });
  assert.equal(expired.status, "refused");
  assert.equal((expired as { reason?: string }).reason, "consent_expired");
});

test("a guardian's change request withdraws authority for new turns", { skip: SKIP }, async () => {
  const ids = await seed({ gradeLevel: "4", revision: { enrolledGrade: "4", guardianReviewStatus: "changes_requested" } });

  const result = await resolveSessionTeaching(db, { ...ids, tutorKey: "nova", subjectRequested: "math", brainFetch: brain() });

  assert.deepEqual(result, { status: "refused", code: "profile_authority_withdrawn", httpStatus: 409, retryable: false, reason: "guardian_changes_requested" });
});

test("an identical authority changes nothing; a corrected revision governs the next turn", { skip: SKIP }, async () => {
  const ids = await seed({ gradeLevel: "6", revision: { enrolledGrade: "6", required: [{ accommodation: "extended_time", source: "iep" }] } });
  const held = resolved(await resolveSessionTeaching(db, { ...ids, tutorKey: "nova", subjectRequested: "math", brainFetch: brain() }));

  const same = await refreshSessionTeaching(db, { ...ids, tutorKey: "nova", held, brainFetch: brain() });
  assert.equal(same.status, "unchanged");
  assert.equal((same as { teaching: SessionTeaching }).teaching.contract.digest, held.contract.digest);

  // A newly approved revision adds a required support mid-session.
  await addRevision(ids, {
    enrolledGrade: "6",
    profileVersion: 2,
    required: [
      { accommodation: "extended_time", source: "iep" },
      { accommodation: "simplified_language", source: "iep" },
    ],
  });
  const corrected = await refreshSessionTeaching(db, { ...ids, tutorKey: "nova", held, brainFetch: brain() });

  assert.equal(corrected.status, "resolved");
  const next = (corrected as { teaching: SessionTeaching; changes: string[] }).teaching;
  assert.deepEqual((corrected as { changes: string[] }).changes.sort(), ["plan_revision", "required_supports"]);
  assert.equal(next.contract.plan.profileVersion, 2);
  assert.notEqual(next.contract.plan.revisionId, held.contract.plan.revisionId);
  assert.deepEqual(keys(next.contract), ["extended_time", "simplified_language"]);
  assert.equal(next.contract.supports.required.find((s) => s.key === "simplified_language")?.enforcement, "text_checkable");
  assert.notEqual(next.authorityKey, held.authorityKey);
  // The held contract is untouched: a settled receipt keeps its own scope.
  assert.deepEqual(keys(held.contract), ["extended_time"]);
});

test("a superseded or pending revision never governs; the newest approved one does", { skip: SKIP }, async () => {
  const ids = await seed({ gradeLevel: "6", revision: { enrolledGrade: "6", required: [{ accommodation: "read_aloud", source: "iep" }] } });
  await addRevision(ids, { enrolledGrade: "6", profileVersion: 2, reviewStatus: "superseded", required: [{ accommodation: "aac", source: "iep" }] });
  await addRevision(ids, { enrolledGrade: "6", profileVersion: 3, reviewStatus: "pending_review", required: [{ accommodation: "scribe", source: "teacher" }] });

  const c = resolved(await resolveSessionTeaching(db, { ...ids, tutorKey: "nova", subjectRequested: "math", brainFetch: brain() })).contract;

  assert.equal(c.plan.profileVersion, 1);
  assert.deepEqual(keys(c), ["read_aloud"]);
});

test("a required support with no catalogue meaning is carried as an opaque reference, never as text", { skip: SKIP }, async () => {
  const label = "Weighted lap pad during seat work";
  const ids = await seed({ gradeLevel: "3", revision: { enrolledGrade: "3", required: [{ accommodation: label, source: "therapist" }] } });

  const teaching = resolved(await resolveSessionTeaching(db, { ...ids, tutorKey: "nova", subjectRequested: "math", brainFetch: brain() }));

  assert.deepEqual(teaching.contract.supports.required, []);
  assert.equal(teaching.contract.supports.unmappedRequired.length, 1);
  assert.match(teaching.contract.supports.unmappedRequired[0]!, /^unmapped:[0-9a-f]{16}$/);
  assert.doesNotMatch(JSON.stringify(teaching.contract), /lap pad/i);
  // The floor still carries the stored token, so it reaches the brain snapshot.
  assert.deepEqual(teaching.requiredAccommodations, [label]);
});

test("a profile is read only under the learner's own tenant", { skip: SKIP }, async () => {
  const ids = await seed({ gradeLevel: "4", revision: { enrolledGrade: "4", required: [{ accommodation: "read_aloud", source: "iep" }] } });
  const other = await seed({ gradeLevel: "4" });

  const crossTenant = resolved(
    await resolveSessionTeaching(db, { tenantId: other.tenantId, learnerId: ids.learnerId, tutorKey: "nova", subjectRequested: "math", brainFetch: brain() }),
  );

  assert.equal(crossTenant.contract.plan.status, "none_on_file");
  assert.deepEqual(crossTenant.contract.supports.required, []);
});

test("an unreadable profile is a retryable refusal, never a contract without its supports", { skip: SKIP }, async () => {
  const ids = await seed({ gradeLevel: "4", revision: { enrolledGrade: "4", required: [{ accommodation: "aac", source: "iep" }] } });
  const broken = new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === "select") {
        return () => {
          throw new Error("connection terminated unexpectedly");
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });

  const result = await resolveSessionTeaching(broken, { ...ids, tutorKey: "nova", subjectRequested: "math", brainFetch: brain() });

  assert.deepEqual(result, { status: "refused", code: "profile_temporarily_unavailable", httpStatus: 503, retryable: true });
});

test("DV2-2 Test 8: tutor-svc resolveSessionTeaching reads live confirmed accommodations for both approved and none_on_file learners", { skip: SKIP }, async () => {
  const { spedAccommodationConfirmations } = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");
  const ids = await seed({ gradeLevel: "4" }); // no adaptive profile -> none_on_file
  const [learnerRow] = await db.select({ parentId: schema.learners.parentId }).from(schema.learners).where(eq(schema.learners.id, ids.learnerId));

  await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${ids.tenantId}'`));
    await tx.insert(spedAccommodationConfirmations).values({
      tenantId: ids.tenantId,
      learnerId: ids.learnerId,
      planId: null,
      source: "parent",
      accommodationText: "Read aloud at home",
      supportToken: "read_aloud",
      decision: "confirmed",
      decidedBy: learnerRow!.parentId!,
      decidedRole: "parent",
    });
  });

  const teaching = resolved(
    await resolveSessionTeaching(db, {
      ...ids,
      tutorKey: "nova",
      subjectRequested: "math",
      brainFetch: brain(),
    }),
  );

  assert.equal(teaching.contract.plan.status, "none_on_file");
  assert.ok(teaching.requiredAccommodations.includes("read_aloud"), "tutor-svc must read live confirmed accommodations for none_on_file");

  // And for a learner with an approved profile, the live confirmed accommodation is
  // merged into BOTH teaching.requiredAccommodations AND contract.supports.required!
  const approvedIds = await seed({ gradeLevel: "4", revision: { enrolledGrade: "4", required: [{ accommodation: "extended_time", source: "baseline" }] } });
  const [approvedLearner] = await db.select({ parentId: schema.learners.parentId }).from(schema.learners).where(eq(schema.learners.id, approvedIds.learnerId));
  await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${approvedIds.tenantId}'`));
    await tx.insert(spedAccommodationConfirmations).values({
      tenantId: approvedIds.tenantId,
      learnerId: approvedIds.learnerId,
      planId: null,
      source: "parent",
      accommodationText: "Read aloud at home",
      supportToken: "read_aloud",
      decision: "confirmed",
      decidedBy: approvedLearner!.parentId!,
      decidedRole: "parent",
    });
  });
  const approvedTeaching = resolved(
    await resolveSessionTeaching(db, {
      ...approvedIds,
      tutorKey: "nova",
      subjectRequested: "math",
      brainFetch: brain(),
    }),
  );
  assert.equal(approvedTeaching.contract.plan.status, "approved");
  assert.ok(approvedTeaching.requiredAccommodations.includes("read_aloud"));
  assert.ok(approvedTeaching.contract.supports.required.some((s) => s.key === "read_aloud"));
});
