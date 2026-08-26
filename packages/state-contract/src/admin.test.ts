import { describe, expect, it } from "vitest";
import {
  ADMIN_STATES, ADMIN_STATE_IDS, ALL_ADMIN_STATE_IDS, STATE_IDS,
  copyKeyFor, isAdminStateId, type AdminStateId,
} from "./index";

describe("admin state extension (admin design doc 12)", () => {
  it("has a spec for every admin id, and no spec without an id", () => {
    expect(Object.keys(ADMIN_STATES).sort()).toEqual([...ADMIN_STATE_IDS].sort());
    for (const id of ADMIN_STATE_IDS) expect(ADMIN_STATES[id].id).toBe(id);
  });

  it("never collides with the unified taxonomy", () => {
    const shared = ADMIN_STATE_IDS.filter((id) => (STATE_IDS as readonly string[]).includes(id));
    expect(shared).toEqual([]);
    expect(ALL_ADMIN_STATE_IDS).toHaveLength(STATE_IDS.length + ADMIN_STATE_IDS.length);
  });

  it("covers the five state families the admin surfaces add", () => {
    const families = {
      permission: ["perm.readOnly", "perm.narrowed", "grant.revoked", "perm.changedWhileOpen", "perm.wrongScope", "env.wrong", "impersonating", "breakGlass"],
      stepUp: ["stepup.required", "stepup.active", "stepup.expired"],
      dataHonesty: ["data.live", "data.stale", "data.partial", "data.estimated", "data.unavailable"],
      lifecycle: ["mutation.accepted", "mutation.backgroundProcessing", "mutation.timedOut", "mutation.rolledBack"],
      jobs: ["job.queued", "job.running", "job.ready", "job.failed", "job.expired", "job.awaitingReview"],
      audit: ["audit.pending", "audit.confirmed", "audit.delayed", "audit.failed"],
    };
    for (const [family, ids] of Object.entries(families)) {
      for (const id of ids) expect(isAdminStateId(id), `${family}: ${id}`).toBe(true);
    }
  });

  it("keeps a recovery requirement on every failure", () => {
    for (const id of ADMIN_STATE_IDS) {
      if (ADMIN_STATES[id].kind === "failure") {
        expect(ADMIN_STATES[id].requiresRecovery, id).toBe(true);
      }
    }
  });

  it("treats unavailable data as a failure, never as a value", () => {
    // The design's rule B: a failed read renders `data.unavailable` with a
    // retry — a KPI must never draw a 0 it didn't read.
    expect(ADMIN_STATES["data.unavailable"].kind).toBe("failure");
    expect(ADMIN_STATES["data.unavailable"].requiresRecovery).toBe(true);
  });

  it("separates audit pending from confirmed, and makes failed audit loud", () => {
    expect(ADMIN_STATES["audit.pending"].kind).toBe("progress");
    expect(ADMIN_STATES["audit.confirmed"].kind).toBe("confirmation");
    expect(ADMIN_STATES["audit.failed"].kind).toBe("failure");
    expect(ADMIN_STATES["audit.failed"].announce).toBe("assertive");
  });

  it("announces the states that change who the user is acting as", () => {
    // Impersonation and break-glass are the two states a user must never miss.
    const loud: AdminStateId[] = ["impersonating", "breakGlass", "grant.revoked", "perm.changedWhileOpen"];
    for (const id of loud) expect(ADMIN_STATES[id].announce, id).toBe("assertive");
  });

  it("derives copy keys for admin states too", () => {
    expect(copyKeyFor("audit.delayed")).toBe("states.audit.delayed");
    expect(copyKeyFor("perm.readOnly")).toBe("states.perm.readOnly");
  });

  it("uses one stable analytics name per admin state", () => {
    const names = ADMIN_STATE_IDS.map((id) => ADMIN_STATES[id].analytics);
    expect(new Set(names).size).toBe(names.length);
  });
});
