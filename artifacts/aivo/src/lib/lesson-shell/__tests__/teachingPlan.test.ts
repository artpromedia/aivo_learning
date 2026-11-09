import { describe, it, expect, beforeEach } from "vitest";
import {
  clearTeachingPlanSourceForAgent,
  getTeachingPlanSource,
  publishTeachingPlanSource,
  resetTeachingPlanSources,
} from "../teachingPlan";

const src = (run: string, agent: string) => ({ lessonSessionId: run, sessionRoute: "/api/tutor/agent/session", agentSessionId: agent, negotiatedLevel: null });

describe("teaching plan registry", () => {
  beforeEach(() => resetTeachingPlanSources());

  it("keeps only the newest lesson run, so an unclosed earlier run (another actor or sibling) cannot linger", () => {
    publishTeachingPlanSource(src("run-A", "agent-A"));
    publishTeachingPlanSource(src("run-B", "agent-B"));
    expect(getTeachingPlanSource("run-A")).toBeNull();
    expect(getTeachingPlanSource("run-B")?.agentSessionId).toBe("agent-B");
  });

  it("a re-open of the same run replaces its agent handle, and closing clears it", () => {
    publishTeachingPlanSource(src("run-A", "agent-1"));
    publishTeachingPlanSource(src("run-A", "agent-2"));
    expect(getTeachingPlanSource("run-A")?.agentSessionId).toBe("agent-2");
    clearTeachingPlanSourceForAgent("agent-1");
    expect(getTeachingPlanSource("run-A")?.agentSessionId).toBe("agent-2");
    clearTeachingPlanSourceForAgent("agent-2");
    expect(getTeachingPlanSource("run-A")).toBeNull();
  });
});
