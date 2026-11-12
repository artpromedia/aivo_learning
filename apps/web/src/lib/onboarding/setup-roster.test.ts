import { describe, it, expect } from "vitest";
import { resolveSetupTarget, setupHomeHref, setupRosterFrom } from "./setup-roster";

const ada = { id: "l-ada", firstName: "Ada" };
const ben = { id: "l-ben", firstName: "Ben" };

describe("setupRosterFrom: the roster's canonical stage", () => {
  it("carries a child's stage only when the roster gave a stage it knows AND a completion flag", () => {
    const roster = setupRosterFrom({
      status: "success",
      data: [
        { id: "l-1", firstName: "Ada", onboardingStage: "baseline", setupComplete: false },
        { id: "l-2", firstName: "Ben", onboardingStage: "brain_approval", setupComplete: true },
        // The canonical service did not answer for this child.
        { id: "l-3", firstName: "Cy" },
        // A stage this client does not know, and a stage with no flag: shown as unknown.
        { id: "l-4", firstName: "Di", onboardingStage: "something_new", setupComplete: false },
        { id: "l-5", firstName: "Ed", onboardingStage: "baseline" },
      ],
    });
    expect(roster).toEqual({
      kind: "ready",
      children: [
        { id: "l-1", name: "Ada", stage: "baseline", setupComplete: false },
        { id: "l-2", name: "Ben", stage: "brain_approval", setupComplete: true },
        { id: "l-3", name: "Cy" },
        { id: "l-4", name: "Di" },
        { id: "l-5", name: "Ed" },
      ],
    });
  });
});

describe("setupRosterFrom", () => {
  it("keeps loading, unavailable and empty distinct", () => {
    expect(setupRosterFrom({ status: "loading" })).toEqual({ kind: "loading" });
    expect(setupRosterFrom({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "x" } })).toEqual({ kind: "unavailable" });
    expect(setupRosterFrom({ status: "success", data: undefined })).toEqual({ kind: "unavailable" });
    expect(setupRosterFrom({ status: "success", data: [] })).toEqual({ kind: "empty" });
  });

  it("maps roster children by id and first name", () => {
    expect(setupRosterFrom({ status: "success", data: [ada, { id: "", firstName: "ghost" }] })).toEqual({
      kind: "ready",
      children: [{ id: "l-ada", name: "Ada" }],
    });
  });
});

describe("resolveSetupTarget", () => {
  const ready = setupRosterFrom({ status: "success", data: [ada, ben] });

  it("asks the parent to choose when no target was supplied — even for one child", () => {
    expect(resolveSetupTarget(ready, "")).toMatchObject({ kind: "choose" });
    expect(resolveSetupTarget(setupRosterFrom({ status: "success", data: [ada] }), "")).toMatchObject({ kind: "choose" });
  });

  it("resolves a supplied target and lists the siblings", () => {
    expect(resolveSetupTarget(ready, "l-ben")).toEqual({
      kind: "resolved",
      child: { id: "l-ben", name: "Ben" },
      siblings: [{ id: "l-ada", name: "Ada" }],
    });
  });

  it("never substitutes another child for a target that is not on the roster", () => {
    const target = resolveSetupTarget(ready, "l-other-family");
    expect(target.kind).toBe("notOnRoster");
  });

  it("refuses a supplied target when the parent's roster is confirmed empty", () => {
    expect(resolveSetupTarget({ kind: "empty" }, "lrn-other-family")).toEqual({
      kind: "notOnRoster",
      targetId: "lrn-other-family",
      children: [],
    });
  });

  it("stays pending while the roster is loading or unreadable", () => {
    expect(resolveSetupTarget({ kind: "loading" }, "l-ada")).toEqual({ kind: "pending" });
    expect(resolveSetupTarget({ kind: "unavailable" }, "l-ada")).toEqual({ kind: "pending" });
  });
});

describe("setupHomeHref", () => {
  it("carries the exact learner id", () => {
    expect(setupHomeHref({ id: "l-ada", name: "Ada" })).toBe("/onboarding/setup?learnerId=l-ada&name=Ada");
    expect(setupHomeHref({ id: "l-x", name: "" })).toBe("/onboarding/setup?learnerId=l-x");
  });
});
