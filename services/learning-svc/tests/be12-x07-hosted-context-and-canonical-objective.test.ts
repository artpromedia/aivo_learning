/**
 * BE-12 & X-07 verification:
 *   - BE-12: normal lesson preparation wires the full learner PII denylist into
 *     `createLearnerContextResolver` so synthetic identity markers (preferred
 *     name, nickname, guardian, sibling, school, district, learner ID) never
 *     survive into goal summaries or interest themes.
 *   - X-07: canonical universe objective IDs (`u.*`) resolve deterministically
 *     for authored and Today flows while raw standard codes, ambiguous
 *     multi-objective skills, unknown IDs, and conflicting bindings stay null.
 */
import test from "node:test";
import assert from "node:assert/strict";
import type { AccessPlan } from "@aivo/pedagogy";
import type { GoverningProfileLookup } from "@aivo/db";
import {
  buildLearnerPiiDenylistFromRecord,
  createLearnerContextResolver,
} from "../src/services/generation-learner-context.js";
import {
  canonicalObjectiveIdsForSkills,
  isCanonicalObjectiveId,
  resolveCanonicalObjectiveId,
} from "../src/services/canonical-objective.js";

const ACCESS_PLAN: AccessPlan = {
  responseMode: "touch",
  readingDemand: "3",
  languageComplexity: "3",
  hintPolicy: "on_request",
  stepSize: "standard",
  examplesRequired: 1,
  scaffoldLevel: "moderate",
  audioSupport: false,
  visualSupport: "standard",
  choiceCount: 4,
};

const APPROVED_LOOKUP: Extract<GoverningProfileLookup, { status: "approved" }> = {
  status: "approved",
  revision: { id: "rev-be12-1" } as any,
  requiredAccommodations: [],
  requiredAccommodationSources: [],
};

test("BE-12: buildLearnerPiiDenylistFromRecord extracts learner, family, school, district and ID markers", () => {
  const denylist = buildLearnerPiiDenylistFromRecord({
    learnerId: "learner-be12-999",
    learnerRow: {
      name: "Jordan Rivera",
      districtName: "Cedar Unified",
      externalSchool: { name: "Cedar Creek Elementary" },
      supportPreferences: {
        preferredName: "Jordy",
        nicknames: ["JJ"],
        guardianNames: ["Elena Morales"],
        siblingNames: ["Mateo"],
        identifiers: ["SIS-448291"],
      },
    },
  });
  assert.equal(denylist.legalName, "Jordan Rivera");
  assert.equal(denylist.preferredName, "Jordy");
  assert.deepEqual(denylist.nicknames, ["JJ"]);
  assert.deepEqual(denylist.guardianNames, ["Elena Morales"]);
  assert.deepEqual(denylist.siblingNames, ["Mateo"]);
  assert.equal(denylist.schoolName, "Cedar Creek Elementary");
  assert.ok(denylist.identifiers?.includes("learner-be12-999"));
  assert.ok(denylist.identifiers?.includes("Cedar Unified"));
  assert.ok(denylist.identifiers?.includes("SIS-448291"));
});

test("BE-12: createLearnerContextResolver removes synthetic identity markers from IEP goal summaries and themes", async () => {
  const learnerId = "learner-be12-marker-77";
  const denylist = buildLearnerPiiDenylistFromRecord({
    learnerId,
    learnerRow: {
      name: "Jordan Rivera",
      districtName: "Cedar Unified",
      externalSchool: { name: "Cedar Creek Elementary" },
      supportPreferences: {
        preferredName: "Jordy",
        nicknames: ["Skykid"],
        guardianNames: ["Elena Morales"],
        siblingNames: ["Mateo"],
        identifiers: ["SIS-88291"],
      },
    },
  });

  const resolver = createLearnerContextResolver(
    {},
    {
      tenantId: "tenant-be12",
      learnerId,
      subject: "math",
      lookup: APPROVED_LOOKUP,
      accessPlan: ACCESS_PLAN,
      functioningLevel: "STANDARD",
      activeAccommodations: [],
      resolveInterestTheme: async () => "Jordy and Mateo robots",
      learnerNames: ["Jordan Rivera"],
      learnerPiiDenylist: denylist,
      iepDeps: {
        readPlane: async () => "canonical",
        readCanonicalGoals: async () => ({
          inForce: true,
          goals: [
            {
              domain: "math",
              skillRefs: ["ccss-math.3.NF.A.1"],
              standardRefs: ["3.NF.A.1"],
              statement:
                "Jordy (Skykid) will model unit fractions with visual bars at Cedar Creek Elementary after practicing with Elena Morales and Mateo.",
            },
          ],
        }),
      },
    },
  );

  const ctx = await resolver({ skillCode: "ccss-math.3.NF.A.1", standardCodes: ["3.NF.A.1"] });
  assert.equal(ctx.iep.state, "in_force");
  const serialized = JSON.stringify(ctx);
  for (const marker of ["Jordan", "Rivera", "Jordy", "Skykid", "Elena", "Morales", "Mateo", "Cedar Creek", learnerId]) {
    assert.equal(serialized.includes(marker), false, `synthetic identity marker leaked: ${marker}`);
  }
  assert.equal(ctx.interestTheme, null, "theme containing learner/family name is suppressed");
});

test("BE-12: createLearnerContextResolver still redacts learnerNames from theme when learnerPiiDenylist is omitted", async () => {
  const resolver = createLearnerContextResolver(
    {},
    {
      tenantId: "tenant-be12",
      learnerId: "learner-be12-2",
      subject: "math",
      lookup: APPROVED_LOOKUP,
      accessPlan: ACCESS_PLAN,
      functioningLevel: "STANDARD",
      activeAccommodations: [],
      resolveInterestTheme: async () => "Jordan soccer",
      learnerNames: ["Jordan Rivera"],
      iepDeps: {
        readPlane: async () => "canonical",
        readCanonicalGoals: async () => ({ inForce: false, goals: [] }),
      },
    },
  );
  const ctx = await resolver({ skillCode: "ccss-math.3.NF.A.1", standardCodes: ["3.NF.A.1"] });
  assert.equal(ctx.interestTheme, null);
});

test("X-07: canonical objective resolution maps authored and Today flows to canonical u.* IDs and rejects raw/ambiguous/conflicting IDs", () => {
  assert.equal(isCanonicalObjectiveId("u.math.ccss.3-nf-a-1"), true);
  assert.equal(isCanonicalObjectiveId("3.NF.A.1"), false);

  // Authored flow: graphSkillId resolves to canonical universe objective ID, never raw "3.NF.A.1".
  assert.equal(
    resolveCanonicalObjectiveId({
      primaryGraphSkillId: "ccss-math.3.NF.A.1",
      graphSkillIds: ["ccss-math.3.NF.A.1"],
      skillCode: "3.NF.A.1",
    }),
    "u.math.ccss.3-nf-a-1",
  );

  // Normalized catalogue ID also resolves cleanly.
  assert.deepEqual(canonicalObjectiveIdsForSkills(["ccss-math.3.NF.A.1"]), ["u.math.ccss.3-nf-a-1"]);

  // Today flow with canonical objective ID persists verbatim.
  assert.equal(
    resolveCanonicalObjectiveId({
      todayObjectiveId: "u.math.ccss.3-nf-a-1",
      persistedCanonicalObjectiveId: "u.math.ccss.3-nf-a-1",
      graphSkillIds: ["ccss-math.3.NF.A.1"],
    }),
    "u.math.ccss.3-nf-a-1",
  );

  // Today flow carrying a graph skill ID resolves to canonical ID.
  assert.equal(
    resolveCanonicalObjectiveId({
      todayObjectiveId: "ccss-math.3.NF.A.1",
      graphSkillIds: ["ccss-math.3.NF.A.1"],
    }),
    "u.math.ccss.3-nf-a-1",
  );

  // Raw standard code alone (no graph skill mapping) stays unresolved.
  assert.equal(
    resolveCanonicalObjectiveId({
      skillCode: "3.NF.A.1",
    }),
    null,
  );

  // Ambiguous multi-objective graph skills stay unresolved.
  assert.equal(
    resolveCanonicalObjectiveId({
      graphSkillIds: ["ccss-math.3.NF.A.1", "ccss-math.3.NF.A.2a"],
    }),
    null,
  );

  // Conflicting Today vs persisted prepare canonical objective stays unresolved.
  assert.equal(
    resolveCanonicalObjectiveId({
      todayObjectiveId: "u.math.ccss.3-nf-a-1",
      persistedCanonicalObjectiveId: "u.math.ccss.3-nf-a-2a",
    }),
    null,
  );
});
