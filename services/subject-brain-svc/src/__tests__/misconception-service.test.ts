/**
 * Service-layer orchestration tests (engine + `InMemoryMisconceptionRepository`).
 * No DB, no Fastify — exercises the async wiring the routes call.
 */
import { describe, expect, it } from "vitest";
import { InMemoryMisconceptionRepository } from "./support/in-memory-misconception-repository.js";
import {
  ingestDetectorEvidence,
  listLearnerHypotheses,
  refreshConsideredFromTopicMatch,
  resolveWithDelayedVerification,
  startHypothesisRemediation,
} from "../services/misconception-service.js";

const TENANT_A = "11111111-1111-1111-1111-111111111111";
const TENANT_B = "22222222-2222-2222-2222-222222222222";
const LEARNER = "33333333-3333-3333-3333-333333333333";
const T0 = new Date("2026-08-01T00:00:00Z");

describe("ingestDetectorEvidence", () => {
  it("creates a hypothesis at `suspected` from one low-specificity point, then confirms on a second independent point", async () => {
    const repo = new InMemoryMisconceptionRepository();
    const first = await ingestDetectorEvidence(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.fractions.add",
      misconceptionId: "denominator_addition",
      evidenceId: "ev-1",
      sessionId: "s1",
      specificity: "low",
      observedAt: T0,
    });
    expect(first.hypothesis?.snapshot.status).toBe("suspected");

    const second = await ingestDetectorEvidence(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.fractions.add",
      misconceptionId: "denominator_addition",
      evidenceId: "ev-2",
      sessionId: "s2",
      specificity: "low",
      observedAt: new Date(T0.getTime() + 3600_000),
    });
    expect(second.hypothesis?.snapshot.status).toBe("supported-by-evidence");
  });

  it("is idempotent: replaying the same evidenceId for the same hypothesis is a no-op", async () => {
    const repo = new InMemoryMisconceptionRepository();
    await ingestDetectorEvidence(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.x",
      misconceptionId: "perimeter_for_area",
      evidenceId: "ev-dup",
      specificity: "high",
      reasonCode: "perimeter_instead_of_area",
      observedAt: T0,
    });
    const replay = await ingestDetectorEvidence(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.x",
      misconceptionId: "perimeter_for_area",
      evidenceId: "ev-dup",
      specificity: "high",
      reasonCode: "perimeter_instead_of_area",
      observedAt: T0,
    });
    expect(replay.idempotentReplay).toBe(true);
    const chain = await repo.loadEvidenceHistory(TENANT_A, replay.hypothesis!.id);
    expect(chain).toHaveLength(1);
  });

  it("rejects access-barrier evidence structurally and records it for audit only if a hypothesis already exists", async () => {
    const repo = new InMemoryMisconceptionRepository();
    const barrierFirst = await ingestDetectorEvidence(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.y",
      misconceptionId: "radius_diameter_swap",
      evidenceId: "ev-barrier-1",
      specificity: "high",
      isAccessBarrier: true,
      observedAt: T0,
    });
    expect(barrierFirst.accepted).toBe(false);
    expect(barrierFirst.hypothesis).toBeNull(); // never spawned

    // Now a real evidence point creates the hypothesis...
    await ingestDetectorEvidence(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.y",
      misconceptionId: "radius_diameter_swap",
      evidenceId: "ev-real-1",
      specificity: "low",
      observedAt: T0,
    });
    // ...and a subsequent barrier report is recorded for audit but rejected.
    const barrierSecond = await ingestDetectorEvidence(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.y",
      misconceptionId: "radius_diameter_swap",
      evidenceId: "ev-barrier-2",
      specificity: "high",
      isAccessBarrier: true,
      observedAt: T0,
    });
    expect(barrierSecond.accepted).toBe(false);
    expect(barrierSecond.hypothesis?.snapshot.status).toBe("suspected"); // unchanged by the barrier
    expect(barrierSecond.hypothesis?.snapshot.supportingEvidenceIds).toEqual(["ev-real-1"]);
  });

  it("contradiction moves the hypothesis to refuted", async () => {
    const repo = new InMemoryMisconceptionRepository();
    await ingestDetectorEvidence(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.z",
      misconceptionId: "perimeter_for_area",
      evidenceId: "ev-s1",
      specificity: "low",
      observedAt: T0,
    });
    const contradicted = await ingestDetectorEvidence(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.z",
      misconceptionId: "perimeter_for_area",
      evidenceId: "ev-c1",
      specificity: "high",
      isContradiction: true,
      observedAt: T0,
    });
    expect(contradicted.hypothesis?.snapshot.status).toBe("refuted");
  });
});

describe("refreshConsideredFromTopicMatch", () => {
  it("creates a `considered` hypothesis with no evidence", async () => {
    const repo = new InMemoryMisconceptionRepository();
    const stored = await refreshConsideredFromTopicMatch(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.geometry.area",
      misconceptionId: "perimeter_for_area",
      now: T0,
    });
    expect(stored.snapshot.status).toBe("considered");
    expect(stored.snapshot.supportingEvidenceIds).toEqual([]);
  });

  it("never overrides an evidence-backed status on a later topic match", async () => {
    const repo = new InMemoryMisconceptionRepository();
    await ingestDetectorEvidence(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.geometry.area",
      misconceptionId: "perimeter_for_area",
      evidenceId: "ev-1",
      specificity: "high",
      reasonCode: "perimeter_instead_of_area",
      observedAt: T0,
    });
    const refreshed = await refreshConsideredFromTopicMatch(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.geometry.area",
      misconceptionId: "perimeter_for_area",
      now: new Date(T0.getTime() + 60_000),
    });
    expect(refreshed.snapshot.status).toBe("supported-by-evidence");
  });
});

describe("remediation + delayed verification, end to end", () => {
  it("supported-by-evidence -> remediation-active -> resolved -> recurring", async () => {
    const repo = new InMemoryMisconceptionRepository();
    const ingested = await ingestDetectorEvidence(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.w",
      misconceptionId: "denominator_addition",
      evidenceId: "ev-1",
      specificity: "high",
      reasonCode: "missing_unit",
      observedAt: T0,
    });
    expect(ingested.hypothesis?.snapshot.status).toBe("supported-by-evidence");
    const hypothesisId = ingested.hypothesis!.id;

    const dueAt = new Date(T0.getTime() + 7 * 86_400_000);
    const remediation = await startHypothesisRemediation(repo, {
      tenantId: TENANT_A,
      hypothesisId,
      remediationRecipeId: "recipe-fractions-1",
      remediationVersion: "1",
      verificationDueAt: dueAt,
      now: T0,
    });
    expect(remediation.ok).toBe(true);

    const tooEarly = await resolveWithDelayedVerification(repo, {
      tenantId: TENANT_A,
      hypothesisId,
      verificationEvidenceId: "ev-verify-early",
      now: new Date(T0.getTime() + 86_400_000),
    });
    expect(tooEarly.ok).toBe(false);

    const resolved = await resolveWithDelayedVerification(repo, {
      tenantId: TENANT_A,
      hypothesisId,
      verificationEvidenceId: "ev-verify",
      now: dueAt,
    });
    expect(resolved.ok).toBe(true);
    if (resolved.ok) expect(resolved.hypothesis.snapshot.status).toBe("resolved");

    const recurred = await ingestDetectorEvidence(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.w",
      misconceptionId: "denominator_addition",
      evidenceId: "ev-recur",
      specificity: "low",
      observedAt: new Date(dueAt.getTime() + 86_400_000),
    });
    expect(recurred.hypothesis?.snapshot.status).toBe("recurring");
  });
});

describe("cross-tenant isolation", () => {
  it("a hypothesis created for tenant A is invisible to tenant B queries", async () => {
    const repo = new InMemoryMisconceptionRepository();
    const created = await ingestDetectorEvidence(repo, {
      tenantId: TENANT_A,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.shared-id",
      misconceptionId: "perimeter_for_area",
      evidenceId: "ev-1",
      specificity: "low",
      observedAt: T0,
    });
    const hypothesisId = created.hypothesis!.id;

    // Same learnerId/misconceptionId/skillId, different tenant: must be a DISTINCT row, invisible cross-tenant.
    const tenantBList = await listLearnerHypotheses(repo, TENANT_B, LEARNER);
    expect(tenantBList).toEqual([]);

    const crossTenantRead = await repo.getHypothesisById(TENANT_B, hypothesisId);
    expect(crossTenantRead).toBeNull();

    const tenantACreated = await ingestDetectorEvidence(repo, {
      tenantId: TENANT_B,
      learnerId: LEARNER,
      subjectId: "math",
      skillId: "skill.shared-id",
      misconceptionId: "perimeter_for_area",
      evidenceId: "ev-1",
      specificity: "low",
      observedAt: T0,
    });
    // Same identity tuple except tenant -> a SEPARATE hypothesis id.
    expect(tenantACreated.hypothesis!.id).not.toBe(hypothesisId);

    const tenantAList = await listLearnerHypotheses(repo, TENANT_A, LEARNER);
    expect(tenantAList).toHaveLength(1);
    expect(tenantAList[0].id).toBe(hypothesisId);
  });
});
