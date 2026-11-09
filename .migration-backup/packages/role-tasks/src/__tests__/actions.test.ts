import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ROLE_TASK_ACTION_DESTINATIONS,
  createRoleTaskAction,
  taskActionDestination,
  type RoleTaskActionInput,
} from "../actions.js";

// Read the actual mobile parity table rather than duplicating the accepted
// screen list in this test. No app import is required in this pure package.
const paritySource = readFileSync(new URL("../../../../apps/mobile/src/routeParity.ts", import.meta.url), "utf8");

function parityRows(role: string): Map<string, string> {
  const block = new RegExp(`^  ${role}: \\{([\\s\\S]*?)^  \\},`, "m").exec(paritySource)?.[1];
  if (!block) throw new Error(`No mobile parity entries for ${role}`);
  return new Map(
    [...block.matchAll(/^    (?:"([^"]+)"|([a-z][\w-]*)):\s*\{\s*mobileScreen:\s*"([^"]+)"/gm)]
      .map((match) => [match[1] ?? match[2]!, match[3]!] as [string, string]),
  );
}

const CASES: RoleTaskActionInput[] = [
  { id: "open_submission", quizId: "quiz-1", submissionId: "submission-2", learnerId: "learner-b" },
  { id: "open_access", role: "teacher", learnerId: "learner-b", grantId: "grant-1" },
  { id: "open_access", role: "therapist", learnerId: "learner-b", grantId: "grant-1" },
  { id: "open_session", learnerId: "learner-b", sessionId: "session-1" },
  { id: "write_note", learnerId: "learner-b", sessionId: "session-1" },
  { id: "open_goal", learnerId: "learner-b", goalId: "goal-1" },
  { id: "open_assignment", learnerId: "learner-b", assignmentId: "assignment-1" },
  { id: "open_schedule", learnerId: "learner-b", sessionId: "session-1" },
  { id: "respond_observation", learnerId: "learner-b", requestId: "request-1" },
  { id: "provide_iep_input", learnerId: "learner-b", requestId: "request-1" },
];

describe("role task action destinations", () => {
  it("advertises only native IDs registered for the actual role and paired web route", () => {
    for (const contract of Object.values(ROLE_TASK_ACTION_DESTINATIONS)) {
      if (contract.native.screen === null) {
        expect(contract.native.readiness).toBe("requires_route");
        continue;
      }
      const rows = parityRows(contract.role);
      const localRoute = contract.web.route.slice(`/${contract.role}/`.length);
      expect(rows.get(localRoute), `${contract.role} ${contract.actionId} route ${localRoute}`)
        .toBe(contract.native.screen);
    }
  });

  it("preserves actor-selected learner and exact record identifiers on both clients", () => {
    for (const input of CASES) {
      const action = createRoleTaskAction(input);
      const contract = taskActionDestination(input);
      const url = new URL(action.href, "https://aivo.example");
      expect(action.id).toBe(input.id);
      expect(action.primary).toBe(true);
      expect(url.searchParams.get("learner")).toBe("learner-b");
      for (const [query, parameter] of Object.entries(contract.web.query)) {
        expect(url.searchParams.get(query)).toBe((input as unknown as Record<string, string>)[parameter]);
      }
      for (const [_, pathParameter] of contract.web.route.matchAll(/\[([^\]]+)\]/g)) {
        expect(decodeURIComponent(url.pathname)).toContain((input as unknown as Record<string, string>)[pathParameter!]);
      }
      if (action.native) {
        expect(action.native.params).toEqual(Object.fromEntries(contract.native.params.map((key) => [key, (input as unknown as Record<string, string>)[key]])));
      }
    }
  });

  it("does not advertise fictitious native screens for the missing detail flows", () => {
    for (const input of [CASES[0]!, CASES[1]!, CASES[9]!]) {
      const action = createRoleTaskAction(input);
      expect(action.native).toBeUndefined();
      expect(taskActionDestination(input).web.readiness).toBe("requires_route");
    }
    expect(createRoleTaskAction(CASES[0]!).href).toContain("/teacher/quizzes/quiz-1/submissions/submission-2");
    expect(createRoleTaskAction(CASES[9]!).href).toContain("/therapist/iep-input/request-1");
  });

  it("uses real caregiver assignment and session route containers with exact target queries", () => {
    const assignment = new URL(createRoleTaskAction(CASES[6]!).href, "https://aivo.example");
    expect(assignment.pathname).toBe("/caregiver/assignments");
    expect(assignment.searchParams.get("assignment")).toBe("assignment-1");
    const schedule = new URL(createRoleTaskAction(CASES[7]!).href, "https://aivo.example");
    expect(schedule.pathname).toBe("/caregiver/sessions");
    expect(schedule.searchParams.get("session")).toBe("session-1");
    expect(taskActionDestination(CASES[6]!).web.readiness).toBe("requires_record_consumer");
    expect(taskActionDestination(CASES[7]!).native.readiness).toBe("requires_record_consumer");
  });

  it("encodes path and query identifiers instead of accepting URL injection", () => {
    const learnerId = "learner-b&learner=foreign#other";
    const requestId = "request/with?next=https://attacker.example";
    const action = createRoleTaskAction({ id: "respond_observation", learnerId, requestId });
    const url = new URL(action.href, "https://aivo.example");
    expect(url.origin).toBe("https://aivo.example");
    expect(url.searchParams.getAll("learner")).toEqual([learnerId]);
    expect(url.searchParams.get("next")).toBeNull();
    expect(url.hash).toBe("");
    expect(url.pathname).toBe(`/caregiver/observations/respond/${encodeURIComponent(requestId)}`);
    expect(action.native?.params).toEqual({ learnerId, requestId });
  });

  it.each(["", "   ", "learner\nother", "x".repeat(257)])("rejects invalid record parameters: %j", (learnerId) => {
    expect(() => createRoleTaskAction({ id: "open_goal", learnerId, goalId: "goal-1" })).toThrow(TypeError);
  });

  it("rejects unsupported runtime action IDs rather than falling back to another screen", () => {
    expect(() => createRoleTaskAction({ id: "open_any_url", learnerId: "learner-b" } as unknown as RoleTaskActionInput)).toThrow(TypeError);
  });

  it("rejects unsupported runtime access roles rather than routing to another role", () => {
    expect(() => createRoleTaskAction({ id: "open_access", role: "parent", learnerId: "learner-b", grantId: "grant-1" } as unknown as RoleTaskActionInput)).toThrow(TypeError);
  });
});
