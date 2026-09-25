/**
 * The tutor-svc producer resolves the ONE per-subject instructional context and
 * hands it to ai-svc (four-area Discovery P04). These tests pin the LOADER:
 * it reads the governing revision, the brain alignment and the enrolled grade,
 * produces a schema-valid context whose fingerprint recomputes, gives Math and
 * ELA their own context (no global minimum), degrades safely when the profile is
 * unavailable, and scopes the governing-revision read by the LEARNER's tenant.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { instructionalContextIssues } from "@aivo/aivo-intelligence-contracts";
import { resolveInstructionalContextForLearner } from "../src/lib/instructional-context.js";

const AT = "2026-09-20T15:05:00Z";
const REVISION_ID = "6f1d3c2b-8a4e-4b7f-9c0d-1e2f3a4b5c6d";

function placement(level: string) {
  return {
    targetGrade: "7",
    currentInstructionalLevel: level,
    currentIndependentLevel: level,
    currentSupportedLevel: level,
    confidence: null,
    evidenceSources: ["baseline"],
    lastUpdatedAt: AT,
  };
}

const G7_REVISION = {
  id: REVISION_ID,
  tenantId: "tenant-A",
  learnerId: "L1",
  profileVersion: 7,
  enrolledGrade: "7",
  targetCurriculumGrade: "7",
  curriculumFramework: "AIVO",
  reviewStatus: "approved",
  academicPlacements: { math: placement("5"), reading: placement("4"), writing: placement("6") },
  accessProfile: { readingAccessLevel: "3", languageComplexityLevel: "5", responseMode: "touch" },
  cognitiveProfile: {},
  synthesisProfile: {
    evidenceSufficiency: [
      { domain: "math", level: "provisional" },
      { domain: "reading", level: "sufficient" },
      { domain: "writing", level: "sufficient" },
    ],
    regulationSupports: [],
    strengths: [],
    communicationProfile: null,
  },
};

/** Recursively find the first string value inside a drizzle SQL condition
 *  (its Param `.value`s live nested in queryChunks). */
function findTenantParam(node: unknown, seen = new Set<unknown>()): string | null {
  if (node == null || typeof node !== "object" || seen.has(node)) return null;
  seen.add(node);
  for (const v of Object.values(node as Record<string, unknown>)) {
    if (typeof v === "string" && v.startsWith("tenant-")) return v;
    const nested = findTenantParam(v, seen);
    if (nested) return nested;
  }
  return null;
}

/** A fake drizzle db: learners select returns the grade; every other select
 *  (selectGoverningRevision's learner_adaptive_profiles read) returns the
 *  configured revision ONLY when the scoped tenant is one that has it. */
function fakeDb(opts: { gradeLevel?: string | null; hasRevision?: boolean } = {}) {
  const grade = opts.gradeLevel ?? "7";
  const hasRevision = opts.hasRevision ?? true;
  let scopedTenant: string | null = null;
  return {
    _capturedTenant: () => scopedTenant,
    select(projection?: any) {
      const isLearners = projection && "gradeLevel" in projection;
      return {
        from() {
          return {
            where(cond: any) {
              const tenant = findTenantParam(cond);
              if (tenant) scopedTenant = tenant;
              // The governing revision belongs to tenant-A only; a read scoped
              // to any other tenant must return nothing.
              const rows = isLearners
                ? [{ gradeLevel: grade }]
                : hasRevision && tenant === "tenant-A"
                  ? [G7_REVISION]
                  : [];
              const thenable: any = Promise.resolve(rows);
              thenable.orderBy = () => thenable;
              thenable.limit = () => Promise.resolve(rows);
              return thenable;
            },
          };
        },
      };
    },
  } as any;
}

const BRAIN_FETCH = async () => ({
  state: "usable" as const,
  context: {
    curriculum_alignment: {
      grade_band: "7",
      delivery_level: "5",
      delivery_levels: { math: "5", reading: "4", writing: "6" },
      framework: "AIVO",
    },
    functioning_level_profile: { level: "STANDARD" },
    active_accommodations: [],
  },
});

test("resolves a schema-valid context carrying the governing revision + fingerprint", async () => {
  const ctx = await resolveInstructionalContextForLearner(fakeDb(), {
    tenantId: "tenant-A",
    learnerId: "L1",
    subject: "math",
    brainFetch: BRAIN_FETCH,
  });
  assert.equal(instructionalContextIssues(ctx).length, 0);
  assert.equal(ctx.governedProfileRevisionId, REVISION_ID);
  assert.equal(ctx.profileVersion, 7);
  assert.equal(ctx.area, "math");
  assert.equal(ctx.operational.deliveryBand, "5");
  assert.ok(ctx.fingerprint.startsWith("sha256:"));
});

test("Math and ELA get their own context — no global minimum", async () => {
  const math = await resolveInstructionalContextForLearner(fakeDb(), {
    tenantId: "tenant-A",
    learnerId: "L1",
    subject: "math",
    brainFetch: BRAIN_FETCH,
  });
  const reading = await resolveInstructionalContextForLearner(fakeDb(), {
    tenantId: "tenant-A",
    learnerId: "L1",
    subject: "reading",
    brainFetch: BRAIN_FETCH,
  });
  assert.equal(math.operational.deliveryBand, "5");
  assert.equal(reading.operational.deliveryBand, "4");
  assert.notEqual(math.fingerprint, reading.fingerprint);
});

test("degrades safely when the brain is unavailable and no revision exists", async () => {
  const ctx = await resolveInstructionalContextForLearner(
    fakeDb({ hasRevision: false, gradeLevel: "3" }),
    {
      tenantId: "tenant-Z",
      learnerId: "L9",
      subject: "math",
      brainFetch: async () => ({ state: "unavailable" as const, context: {} }),
    },
  );
  assert.equal(instructionalContextIssues(ctx).length, 0);
  assert.equal(ctx.governedProfileRevisionId, null);
  assert.equal(ctx.academic.state, "not_assessed");
  // No brain alignment and no revision: the enrolled grade is the only anchor.
  assert.equal(ctx.operational.deliveryBand, "3");
  assert.equal(ctx.operational.deliveryBandSource, "enrolled_grade_policy");
});

test("scopes the governing-revision read by the learner's tenant (never cross-tenant)", async () => {
  const db = fakeDb();
  const ctx = await resolveInstructionalContextForLearner(db, {
    tenantId: "tenant-B",
    learnerId: "L1",
    subject: "math",
    brainFetch: BRAIN_FETCH,
  });
  // The governing-revision query was scoped to the tenant we passed, never a
  // different one — a tenant-B session can never read tenant-A's revision.
  assert.equal(db._capturedTenant(), "tenant-B");
  assert.equal(ctx.governedProfileRevisionId, null, "tenant-A's revision must not leak into a tenant-B session");
  assert.equal(ctx.academic.state, "not_assessed");
});
