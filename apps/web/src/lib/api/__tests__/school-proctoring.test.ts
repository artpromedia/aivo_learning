import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ASSESSMENT_CAPABILITY_DENIED,
  COPPA_CONSENT_REQUIRED,
  respondAdaptiveBaseline,
  skipAdaptiveBaselineItem,
} from "../baseline-new";
import {
  classifyStaffEntryState,
  districtRequirementSliceToSpecs,
  getBaselineDiscoveryState,
  makeBaselineOperationId,
  updateDistrictSchoolProctoring,
  type BaselineRequirementRow,
} from "../school-proctoring";

const LEARNER_ID = "11111111-2222-4333-8444-555555555555";
const SESSION_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

describe("school-proctoring API contract", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("districtRequirementSliceToSpecs", () => {
    it("preserves only source === 'district' rows and strips null optional fields for Fastify schema validation", () => {
      const rows: BaselineRequirementRow[] = [
        {
          id: "req-dist-1",
          evidenceType: "parent_intake",
          relationshipRole: "guardian",
          relationshipId: null,
          assessorUserId: null,
          requirementScope: null,
          discipline: null,
          subject: null,
          required: true,
          dueAt: "2026-11-15T00:00:00.000Z",
          source: "district",
          waiverAllowed: true,
        },
        {
          id: "req-dist-2",
          evidenceType: "teacher_observation",
          relationshipRole: "teacher",
          relationshipId: null,
          assessorUserId: null,
          requirementScope: "subject_linked",
          discipline: null,
          subject: "math",
          required: true,
          dueAt: null,
          source: "district",
          waiverAllowed: false,
        },
        {
          id: "req-school-1",
          evidenceType: "specialist_input",
          relationshipRole: "therapist",
          relationshipId: null,
          assessorUserId: null,
          requirementScope: "discipline_matched",
          discipline: "slp",
          subject: null,
          required: true,
          dueAt: null,
          source: "school",
          waiverAllowed: false,
        },
      ];

      const specs = districtRequirementSliceToSpecs(rows);
      expect(specs).toEqual([
        {
          evidenceType: "parent_intake",
          relationshipRole: "guardian",
          required: true,
          waiverAllowed: true,
          dueAt: "2026-11-15T00:00:00.000Z",
        },
        {
          evidenceType: "teacher_observation",
          relationshipRole: "teacher",
          requirementScope: "subject_linked",
          subject: "math",
          required: true,
          waiverAllowed: false,
        },
      ]);
      for (const spec of specs) {
        expect(Object.values(spec)).not.toContain(null);
      }
    });
  });

  describe("updateDistrictSchoolProctoring", () => {
    it("sends PUT /requirements with preserved district specs and new schoolProctoring value", async () => {
      let capturedUrl = "";
      let capturedMethod = "";
      let capturedBody: unknown = null;

      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: unknown, init?: RequestInit) => {
          capturedUrl = String(input);
          capturedMethod = init?.method ?? "GET";
          capturedBody = init?.body ? JSON.parse(String(init.body)) : null;
          return new Response(
            JSON.stringify({
              learnerId: LEARNER_ID,
              changed: true,
              requirementSet: {
                id: "set-2",
                version: 2,
                status: "active",
                source: "district",
                startGate: "strict",
                allowParentWaiver: true,
                schoolProctoring: "permitted",
                policyHash: "hash-2",
                supersedesId: "set-1",
              },
              requirements: [],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }),
      );

      const currentRows: BaselineRequirementRow[] = [
        {
          id: "req-1",
          evidenceType: "parent_intake",
          relationshipRole: "guardian",
          relationshipId: null,
          assessorUserId: null,
          requirementScope: null,
          discipline: null,
          subject: null,
          required: true,
          dueAt: null,
          source: "district",
          waiverAllowed: true,
        },
        {
          id: "req-school",
          evidenceType: "teacher_observation",
          relationshipRole: "teacher",
          relationshipId: null,
          assessorUserId: null,
          requirementScope: null,
          discipline: null,
          subject: null,
          required: true,
          dueAt: null,
          source: "school",
          waiverAllowed: false,
        },
      ];

      const res = await updateDistrictSchoolProctoring(LEARNER_ID, currentRows, "permitted");
      expect(res.status).toBe("success");
      expect(capturedMethod).toBe("PUT");
      expect(capturedUrl).toBe(
        `/api/bff/assessment/api/assessments/baseline/${LEARNER_ID}/requirements`,
      );
      expect(capturedBody).toEqual({
        requirements: [
          {
            evidenceType: "parent_intake",
            relationshipRole: "guardian",
            required: true,
            waiverAllowed: true,
          },
        ],
        schoolProctoring: "permitted",
      });
    });
  });

  describe("getBaselineDiscoveryState & classifyStaffEntryState", () => {
    beforeEach(() => {
      vi.unstubAllGlobals();
    });

    it("strips blockedReason, blockerCodes, and profile fields from GET /state and classifies all 5 staff postures", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
          new Response(
            JSON.stringify({
              projectionVersion: "2026-04-discovery-state-v1",
              learnerId: LEARNER_ID,
              state: "waiting",
              blockedReason: "awaiting_guardian_consent",
              blockerCodes: ["parent_intake:secret-row"],
              sessionId: null,
              profileRevisionId: "rev-secret",
              profileVersion: 3,
              evaluatedAt: "2026-11-12T10:00:00.000Z",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          ),
        ),
      );

      const raw = await getBaselineDiscoveryState(LEARNER_ID);
      expect(raw.status).toBe("success");
      if (raw.status === "success") {
        expect(raw.data).not.toHaveProperty("blockedReason");
        expect(raw.data).not.toHaveProperty("blockerCodes");
        expect(raw.data).not.toHaveProperty("profileRevisionId");
        expect(raw.data).not.toHaveProperty("profileVersion");
      }
      expect(classifyStaffEntryState(raw)).toEqual({ kind: "waiting" });

      expect(
        classifyStaffEntryState({
          status: "success",
          data: {
            projectionVersion: "v1",
            learnerId: LEARNER_ID,
            state: "startable",
            sessionId: null,
            evaluatedAt: "2026-11-12T10:00:00.000Z",
          },
        }),
      ).toEqual({ kind: "startable" });

      for (const state of ["in_progress", "paused", "ready_to_finalize"] as const) {
        expect(
          classifyStaffEntryState({
            status: "success",
            data: {
              projectionVersion: "v1",
              learnerId: LEARNER_ID,
              state,
              sessionId: SESSION_ID,
              evaluatedAt: "2026-11-12T10:00:00.000Z",
            },
          }),
        ).toEqual({ kind: "in_progress", sessionId: SESSION_ID });
      }

      expect(
        classifyStaffEntryState({
          status: "success",
          data: {
            projectionVersion: "v1",
            learnerId: LEARNER_ID,
            state: "finalized",
            sessionId: SESSION_ID,
            evaluatedAt: "2026-11-12T10:00:00.000Z",
          },
        }),
      ).toEqual({ kind: "completed" });
    });

    it("preserves 403 assessment_capability_denied as not_permitted and maps generic 403/404 to out_of_scope", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
          new Response(
            JSON.stringify({
              error: "assessment_capability_denied",
              reason: "input_only_contributor",
              permitted: ["adult_instrument"],
            }),
            { status: 403, headers: { "content-type": "application/json" } },
          ),
        ),
      );

      const denied = await getBaselineDiscoveryState(LEARNER_ID);
      expect(denied.status).toBe("error");
      if (denied.status === "error") {
        expect(denied.error?.code).toBe(ASSESSMENT_CAPABILITY_DENIED);
      }
      expect(classifyStaffEntryState(denied)).toEqual({ kind: "not_permitted" });

      expect(
        classifyStaffEntryState({
          status: "error",
          error: { code: "SVC_403", message: "Forbidden", ref: "AIVO-403" },
        }),
      ).toEqual({ kind: "out_of_scope" });

      expect(
        classifyStaffEntryState({
          status: "error",
          error: { code: "SVC_404", message: "Not found", ref: "AIVO-404" },
        }),
      ).toEqual({ kind: "out_of_scope" });
    });
  });

  describe("mid-run proctor write gates & idempotent operationId", () => {
    it("forwards operationId on respond & skip and surfaces mid-run policy/consent withdrawal codes", async () => {
      const sentBodies: Array<Record<string, unknown>> = [];
      let nextStatus = 403;
      let nextErrorPayload: Record<string, unknown> = {
        error: "assessment_capability_denied",
        reason: "school_proctoring_not_permitted",
        permitted: ["adult_instrument"],
      };

      vi.stubGlobal(
        "fetch",
        vi.fn(async (_input: unknown, init?: RequestInit) => {
          if (init?.body) sentBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
          return new Response(JSON.stringify(nextErrorPayload), {
            status: nextStatus,
            headers: { "content-type": "application/json" },
          });
        }),
      );

      const opId = makeBaselineOperationId();
      expect(opId).toMatch(/^[A-Za-z0-9._:-]{8,64}$/);

      const r1 = await respondAdaptiveBaseline(
        LEARNER_ID,
        SESSION_ID,
        "srv-act-1",
        "choice-a",
        1200,
        false,
        "item-1",
        { operationId: opId },
      );
      expect(r1.status).toBe("error");
      if (r1.status === "error") {
        expect(r1.error?.code).toBe(ASSESSMENT_CAPABILITY_DENIED);
      }
      expect(sentBodies[0]?.operationId).toBe(opId);

      nextStatus = 403;
      nextErrorPayload = { error: "coppa_consent_required" };
      const r2 = await skipAdaptiveBaselineItem(
        LEARNER_ID,
        SESSION_ID,
        "srv-act-2",
        800,
        false,
        "item-2",
        { operationId: opId },
      );
      expect(r2.status).toBe("error");
      if (r2.status === "error") {
        expect(r2.error?.code).toBe(COPPA_CONSENT_REQUIRED);
      }
      expect(sentBodies[1]?.operationId).toBe(opId);
    });
  });
});
