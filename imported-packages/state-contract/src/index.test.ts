import { describe, expect, it } from "vitest";
import { STATES, STATE_IDS, copyKeyFor, isFailure, type StateId } from "./index";

describe("state contract", () => {
  it("declares all 22 states exactly once", () => {
    expect(STATE_IDS).toHaveLength(22);
    expect(new Set(STATE_IDS).size).toBe(22);
  });

  it("has a spec for every id, and no spec without an id", () => {
    expect(Object.keys(STATES).sort()).toEqual([...STATE_IDS].sort());
    for (const id of STATE_IDS) expect(STATES[id].id).toBe(id);
  });

  it("gives every failure state a required recovery action", () => {
    // The rule the taxonomy exists for: a user is never left at a dead end.
    for (const id of STATE_IDS) {
      if (isFailure(id)) expect(STATES[id].requiresRecovery, id).toBe(true);
    }
  });

  it("uses one stable analytics name per state on both platforms", () => {
    const names = STATE_IDS.map((id) => STATES[id].analytics);
    expect(new Set(names).size).toBe(names.length);
    expect(STATES["rate.limited"].analytics).toBe("state.rate.limited");
  });

  it("announces content-replacing states to assistive tech", () => {
    const silent = STATE_IDS.filter((id: StateId) => STATES[id].announce === "none");
    // Only the skeleton is silent — it is a placeholder for content that is
    // about to arrive, and announcing it would interrupt for no information.
    expect(silent).toEqual(["loading.skeleton"]);
  });

  it("derives copy keys rather than letting components hardcode English", () => {
    expect(copyKeyFor("access.revoked")).toBe("states.access.revoked");
  });
});
