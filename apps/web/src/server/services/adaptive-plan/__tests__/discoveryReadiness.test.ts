import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveDiscoveryForToday } from "../discoveryReadiness";

const TENANT_ID = "508bac35-2572-40d9-af97-d6e289add3dc";
const LEARNER_ID = "56774a28-d594-4714-9d31-9843b47fbb27";
const SESSION_ID = "b1ea919d-f866-43cd-8763-6c7b858fbde4";
const NOW = new Date("2026-12-04T07:17:12.000Z");

const fakeDb = {} as Parameters<typeof resolveDiscoveryForToday>[0];

function mockAssessmentFetch(projection: Record<string, unknown>, bankMeasurable = true) {
  const fetchMock = vi.fn(async (input: string | URL | Request) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes("/projection")) {
      return new Response(JSON.stringify(projection), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.includes("/next-action")) {
      return new Response(JSON.stringify({ action: projection.nextAction ?? "start_baseline" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.includes("/bank-coverage")) {
      return new Response(JSON.stringify({ measurable: bankMeasurable }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("not found", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("resolveDiscoveryForToday — assessment-svc AdaptiveOnboardingProjectionV1 contract", () => {
  const originalAssessmentUrl = process.env.ASSESSMENT_SVC_URL;
  const originalInternalToken = process.env.INTERNAL_SERVICE_TOKEN;

  beforeEach(() => {
    process.env.ASSESSMENT_SVC_URL = "http://assessment-svc.test";
    process.env.INTERNAL_SERVICE_TOKEN = "test-internal-service-token";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalAssessmentUrl === undefined) delete process.env.ASSESSMENT_SVC_URL;
    else process.env.ASSESSMENT_SVC_URL = originalAssessmentUrl;
    if (originalInternalToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = originalInternalToken;
  });

  it("maps finalized baseline awaiting guardian profile review (state='saved') to awaiting_adult, not learner_ready", async () => {
    mockAssessmentFetch({
      projectionVersion: "adaptive-onboarding-1.1",
      learnerId: LEARNER_ID,
      currentStage: "profile_review",
      nextAction: "review_profile",
      activeBaselineSession: null,
      baselineRun: {
        state: "saved",
        resolution: { action: "review_profile", blockerCodes: [] },
        activeLearningPermitted: false,
        rebaselinePending: false,
      },
      guardianReviewStatus: "pending",
      brainTeachGateStatus: "no_brain",
      readiness: { canStart: true, canFinalize: true, blockers: [] },
      blockers: [],
    });

    const resolved = await resolveDiscoveryForToday(fakeDb, {
      tenantId: TENANT_ID,
      learnerId: LEARNER_ID,
      grade: "6",
      now: NOW,
      serving: { kind: "legacy" },
    });

    expect(resolved.projection.status).toBe("awaiting_adult");
    expect(resolved.projection.launchAllowed).toBe(false);
    expect(resolved.activeLearningPermitted).toBe(false);
    expect(resolved.blockerCode).toBe("awaiting_guardian_approval");
  });

  it("maps acknowledged profile with approved brain (state='acknowledged', brainTeachGateStatus='approved_current') to complete", async () => {
    mockAssessmentFetch({
      projectionVersion: "adaptive-onboarding-1.1",
      learnerId: LEARNER_ID,
      currentStage: "brain_approval",
      nextAction: "start_first_lesson",
      activeBaselineSession: null,
      baselineRun: {
        state: "acknowledged",
        resolution: { action: "start_first_lesson", blockerCodes: [] },
        activeLearningPermitted: false,
        rebaselinePending: false,
      },
      guardianReviewStatus: "acknowledged",
      brainTeachGateStatus: "approved_current",
      readiness: { canStart: true, canFinalize: true, blockers: [] },
      blockers: [],
    });

    const resolved = await resolveDiscoveryForToday(fakeDb, {
      tenantId: TENANT_ID,
      learnerId: LEARNER_ID,
      grade: "6",
      now: NOW,
      serving: { kind: "legacy" },
    });

    expect(resolved.projection.status).toBe("complete");
    expect(resolved.projection.launchAllowed).toBe(false);
    expect(resolved.activeLearningPermitted).toBe(true);
    expect(resolved.blockerCode).toBeNull();
  });

  it("maps acknowledged profile still awaiting brain approval to awaiting_adult", async () => {
    mockAssessmentFetch({
      projectionVersion: "adaptive-onboarding-1.1",
      learnerId: LEARNER_ID,
      currentStage: "brain_approval",
      nextAction: "approve_brain",
      activeBaselineSession: null,
      baselineRun: {
        state: "acknowledged",
        resolution: { action: "review_profile", blockerCodes: [] },
        activeLearningPermitted: false,
        rebaselinePending: false,
      },
      guardianReviewStatus: "acknowledged",
      brainTeachGateStatus: "pending_review",
      readiness: { canStart: true, canFinalize: true, blockers: [] },
      blockers: [],
    });

    const resolved = await resolveDiscoveryForToday(fakeDb, {
      tenantId: TENANT_ID,
      learnerId: LEARNER_ID,
      grade: "6",
      now: NOW,
      serving: { kind: "legacy" },
    });

    expect(resolved.projection.status).toBe("awaiting_adult");
    expect(resolved.activeLearningPermitted).toBe(false);
    expect(resolved.blockerCode).toBe("awaiting_guardian_approval");
  });

  it("maps responses_complete to awaiting_server with retry_finalization and sessionId", async () => {
    mockAssessmentFetch({
      projectionVersion: "adaptive-onboarding-1.1",
      learnerId: LEARNER_ID,
      currentStage: "baseline",
      nextAction: "resume_baseline",
      activeBaselineSession: {
        sessionId: SESSION_ID,
        status: "awaiting_finalization",
        itemsAnswered: 32,
        phase: "complete",
      },
      baselineRun: {
        state: "responses_complete",
        resolution: { action: "finalize_baseline", blockerCodes: [] },
        activeLearningPermitted: false,
        rebaselinePending: false,
      },
      readiness: { canStart: true, canFinalize: true, blockers: [] },
      blockers: [],
    });

    const resolved = await resolveDiscoveryForToday(fakeDb, {
      tenantId: TENANT_ID,
      learnerId: LEARNER_ID,
      grade: "6",
      now: NOW,
      serving: { kind: "legacy" },
    });

    expect(resolved.projection.status).toBe("awaiting_server");
    expect(resolved.projection.sessionId).toBe(SESSION_ID);
    expect(resolved.projection.recoveryAction).toBe("retry_finalization");
    expect(resolved.activeLearningPermitted).toBe(false);
  });

  it("maps running/paused baseline to paused_resumable using sessionId and itemsAnswered", async () => {
    mockAssessmentFetch({
      projectionVersion: "adaptive-onboarding-1.1",
      learnerId: LEARNER_ID,
      currentStage: "baseline",
      nextAction: "resume_baseline",
      activeBaselineSession: {
        sessionId: SESSION_ID,
        status: "in_progress",
        itemsAnswered: 12,
        phase: "math",
      },
      baselineRun: {
        state: "paused",
        resolution: { action: "resume_baseline", blockerCodes: [] },
        activeLearningPermitted: false,
        rebaselinePending: false,
      },
      readiness: { canStart: true, canFinalize: true, blockers: [] },
      blockers: [],
    });

    const resolved = await resolveDiscoveryForToday(fakeDb, {
      tenantId: TENANT_ID,
      learnerId: LEARNER_ID,
      grade: "6",
      now: NOW,
      serving: { kind: "legacy" },
    });

    expect(resolved.projection.status).toBe("paused_resumable");
    expect(resolved.projection.sessionId).toBe(SESSION_ID);
    expect(resolved.projection.launchAllowed).toBe(true);
    expect(resolved.answeredCount).toBe(12);
    expect(resolved.activeLearningPermitted).toBe(false);
  });

  it("maps startable baseline with canStart=true to learner_ready", async () => {
    mockAssessmentFetch({
      projectionVersion: "adaptive-onboarding-1.1",
      learnerId: LEARNER_ID,
      currentStage: "baseline",
      nextAction: "start_baseline",
      activeBaselineSession: null,
      baselineRun: {
        state: "startable",
        resolution: { action: "start_baseline", blockerCodes: [] },
        activeLearningPermitted: false,
        rebaselinePending: false,
      },
      readiness: { canStart: true, canFinalize: true, blockers: [] },
      blockers: [],
    });

    const resolved = await resolveDiscoveryForToday(fakeDb, {
      tenantId: TENANT_ID,
      learnerId: LEARNER_ID,
      grade: "6",
      now: NOW,
      serving: { kind: "legacy" },
    });

    expect(resolved.projection.status).toBe("learner_ready");
    expect(resolved.projection.launchAllowed).toBe(true);
    expect(resolved.activeLearningPermitted).toBe(false);
  });
});
