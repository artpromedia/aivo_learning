/**
 * Brain-Clone readiness projection (DEF-14 / DEF-15).
 *
 * Pins three truths:
 *  1. respondentRole filter — a TEACHER-submitted learner_assessments row no
 *     longer satisfies the PARENT-assessment prerequisite (it used to: the
 *     query only checked submitted=true). Only a parent-attributed submission
 *     flips it; caregivers do not carry education decision authority either.
 *  2. contributors[] / requiredContributions[] come from the CANONICAL
 *     assessment-svc readiness projection (mocked here), mapped
 *     evidenceType → contributor type and completionStatus → status.
 *  3. FAIL CLOSED — when assessment-svc is configured but unreachable, the
 *     report blocks with an honest "temporarily unavailable" reason instead
 *     of silently dropping required contributions.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { getBrainCloneReadiness } from "../services/brain/readiness";
import {
  mapCanonicalReadinessToContributors,
  fetchCareTeamReadiness,
} from "../services/brain/careTeam";
import { POLICY_VERSION } from "@/lib/brain-clone";

const LEARNER = "proj-readiness-learner";
const parent = { id: "sarah", role: "parent" as const, tenantId: T };

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
  await db.insert(s.learners).values({
    id: LEARNER,
    tenantId: T,
    firstName: "Proj",
    lastName: "Readiness",
    grade: "Grade 3",
    functioningLevel: "STANDARD",
    guardianIds: ["sarah"],
  });
  // Baseline + consent present so the parent-assessment prerequisite is the
  // only moving part in the respondentRole assertions below.
  await db.insert(s.learnerBaselines).values({
    tenantId: T,
    learnerId: LEARNER,
    score: 3,
    total: 4,
  });
  await db.insert(s.consents).values({
    tenantId: T,
    learnerId: LEARNER,
    guardianId: "sarah",
    method: "signed_form",
    scope: "ai_tutoring,data_processing",
    evidenceRef: "",
    status: "active",
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("respondentRole filter (DEF-15)", () => {
  it("a TEACHER-submitted assessment row does NOT satisfy the parent prerequisite", async () => {
    await db.insert(s.learnerAssessments).values({
      tenantId: T,
      learnerId: LEARNER,
      respondentId: "ppl-alvarez",
      respondentRole: "teacher",
      submitted: true,
    });
    const r = await getBrainCloneReadiness(db, parent, LEARNER);
    expect(r).not.toBeNull();
    expect(r!.sources.find((x) => x.type === "parent_report")?.status).toBe("pending");
    expect(r!.eligible).toBe(false);
    expect(r!.blockers.join(" ")).toMatch(/parent assessment/i);
  });

  it("a CAREGIVER-submitted row does not satisfy it either (no education decision authority)", async () => {
    await db.insert(s.learnerAssessments).values({
      tenantId: T,
      learnerId: LEARNER,
      respondentId: "grandma-lee",
      respondentRole: "caregiver",
      submitted: true,
    });
    const r = await getBrainCloneReadiness(db, parent, LEARNER);
    expect(r!.sources.find((x) => x.type === "parent_report")?.status).toBe("pending");
  });

  it("a PARENT-submitted row satisfies the prerequisite", async () => {
    await db.insert(s.learnerAssessments).values({
      tenantId: T,
      learnerId: LEARNER,
      respondentId: "sarah",
      respondentRole: "parent",
      submitted: true,
    });
    const r = await getBrainCloneReadiness(db, parent, LEARNER);
    expect(r!.sources.find((x) => x.type === "parent_report")?.status).toBe("complete");
    expect(r!.eligible).toBe(true);
    expect(r!.policyVersion).toBe(POLICY_VERSION);
  });
});

const PROJECTION = {
  learnerId: LEARNER,
  canStart: false,
  required: [
    {
      requirementId: "req-teach",
      evidenceType: "teacher_assessment",
      completionStatus: "completed",
      assessmentStatus: "completed",
    },
    {
      requirementId: "req-ther",
      evidenceType: "therapist_assessment",
      completionStatus: "pending",
      assessmentStatus: "invited",
    },
    {
      requirementId: "req-waived",
      evidenceType: "iep_document",
      completionStatus: "waived",
      assessmentStatus: "not_invited",
    },
  ],
  optional: [
    {
      requirementId: "req-cg",
      evidenceType: "caregiver_assessment",
      completionStatus: "pending",
      assessmentStatus: "not_invited",
    },
  ],
};

function stubAssessmentSvc(handler: (url: string) => Promise<Response> | Response) {
  vi.stubEnv("ASSESSMENT_SVC_URL", "http://assessment-svc.test");
  vi.stubEnv("INTERNAL_SERVICE_TOKEN", "internal-test-token");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown) => handler(String(url))),
  );
}

const jsonRes = (body: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => body }) as unknown as Response;

describe("care-team contributors from the canonical projection (DEF-14)", () => {
  it("populates contributors[] and requiredContributions[] from assessment-svc", async () => {
    stubAssessmentSvc((url) => {
      if (url.includes("/readiness")) return jsonRes(PROJECTION);
      return jsonRes({ revision: null });
    });

    const r = await getBrainCloneReadiness(db, parent, LEARNER);
    const teacher = r!.sources.find((x) => x.type === "teacher_report");
    const therapist = r!.sources.find((x) => x.type === "therapist_report");
    const caregiver = r!.sources.find((x) => x.type === "caregiver_report");
    expect(teacher?.status).toBe("complete");
    expect(teacher?.required).toBe(true);
    expect(therapist?.status).toBe("pending");
    expect(therapist?.required).toBe(true);
    expect(caregiver?.required).toBe(false);
    // Required therapist input pending → build blocked with a named reason;
    // waived IEP requirement does NOT block.
    expect(r!.eligible).toBe(false);
    expect(r!.blockers.join(" ")).toMatch(/therapist/i);
    expect(r!.blockers.join(" ")).not.toMatch(/IEP/);
  });

  it("FAILS CLOSED when assessment-svc is configured but unreachable", async () => {
    stubAssessmentSvc((url) => {
      if (url.includes("/readiness")) return Promise.reject(new Error("ECONNREFUSED"));
      return jsonRes({ revision: null });
    });
    const consoleErr = vi.spyOn(console, "error").mockImplementation(() => {});

    const r = await getBrainCloneReadiness(db, parent, LEARNER);
    expect(r!.eligible).toBe(false);
    expect(r!.blockers.join(" ")).toMatch(/care-team readiness is temporarily unavailable/i);
    // Degraded state is surfaced in logs, never swallowed.
    expect(consoleErr).toHaveBeenCalled();
  });

  it("a 5xx from the readiness endpoint also fails closed", async () => {
    stubAssessmentSvc((url) => {
      if (url.includes("/readiness")) return jsonRes({ error: "boom" }, 503);
      return jsonRes({ revision: null });
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const care = await fetchCareTeamReadiness(LEARNER);
    expect(care.status).toBe("unavailable");
  });

  it("unconfigured topology (no ASSESSMENT_SVC_URL) means no canonical requirements — not a block", async () => {
    const r = await getBrainCloneReadiness(db, parent, LEARNER);
    expect(r!.eligible).toBe(true);
    expect(r!.blockers).toEqual([]);
  });
});

describe("mapCanonicalReadinessToContributors (pure)", () => {
  it("maps evidence types and statuses; waived required entries drop out of requiredContributions", () => {
    const { contributors, requiredContributions } = mapCanonicalReadinessToContributors(PROJECTION);
    expect(requiredContributions.sort()).toEqual(["teacher_report", "therapist_report"]);
    expect(contributors.find((c) => c.type === "teacher_report")?.status).toBe("complete");
    expect(contributors.find((c) => c.type === "therapist_report")?.status).toBe("pending");
    // waived IEP requirement → not required, nothing engaged → not_submitted.
    expect(contributors.find((c) => c.type === "iep_document")?.status).toBe("not_submitted");
    // optional caregiver, nobody invited yet → not_submitted.
    expect(contributors.find((c) => c.type === "caregiver_report")?.status).toBe("not_submitted");
  });

  it("all-invalid entries are excluded with reason 'invalid'", () => {
    const { contributors } = mapCanonicalReadinessToContributors({
      required: [
        {
          requirementId: "r1",
          evidenceType: "teacher_assessment",
          completionStatus: "invalid",
          assessmentStatus: "invalid",
        },
      ],
      optional: [],
    });
    expect(contributors[0]).toMatchObject({
      type: "teacher_report",
      status: "not_submitted",
      excludedReason: "invalid",
    });
  });

  it("multiple required entries of one type only read complete when ALL are complete", () => {
    const { contributors } = mapCanonicalReadinessToContributors({
      required: [
        { requirementId: "a", evidenceType: "teacher_assessment", completionStatus: "completed", assessmentStatus: "completed" },
        { requirementId: "b", evidenceType: "teacher_assessment", completionStatus: "pending", assessmentStatus: "in_progress" },
      ],
      optional: [],
    });
    expect(contributors.find((c) => c.type === "teacher_report")?.status).toBe("pending");
  });

  it("parent_assessment entries are never contributors", () => {
    const { contributors, requiredContributions } = mapCanonicalReadinessToContributors({
      required: [
        { requirementId: "p", evidenceType: "parent_assessment", completionStatus: "pending", assessmentStatus: "in_progress" },
      ],
      optional: [],
    });
    expect(contributors).toEqual([]);
    expect(requiredContributions).toEqual([]);
  });
});
