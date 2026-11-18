/**
 * Classroom Sync — truthful capability negotiation (resolution ladder).
 *
 * The ladder, in order:
 *   1. not implemented              → NOT_SUPPORTED (beats everything)
 *   2. classroomSync flag off       → DISABLED_BY_POLICY (feature_flag_off)
 *   3. SUBMISSION_READ sub-flag off → DISABLED_BY_POLICY (submission_read_flag_off)
 *   4. sync mode disallows          → DISABLED_BY_POLICY (mode_<mode>)
 *   5. missing scopes               → NOT_GRANTED (+missingScopes)
 *   6. connection error/disconnected→ REAUTH_REQUIRED
 *   7. connection unhealthy (other) → DEGRADED
 *   8. probe failed                 → DEGRADED
 *   9. everything holds             → ACTIVE
 *
 * Plus the "no fake capability claims" regression: SUBMISSION_WRITE and
 * GRADE_WRITEBACK resolve NOT_SUPPORTED for ALL THREE real adapters.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  catalogCapabilities,
  grantedScopes,
  isUsable,
  resolveCapabilities,
  resolveSyncMode,
} from "../instructional/capabilities.js";
import {
  INSTRUCTIONAL_CAPABILITIES,
  type CapabilityState,
  type ConnectorContext,
  type InstructionalCapability,
  type InstructionalConnector,
} from "../instructional/contract.js";
import { googleClassroomInstructional, GC_SCOPES } from "../instructional/google-classroom.js";
import { canvasInstructional } from "../instructional/canvas.js";
import { schoologyInstructional } from "../instructional/schoology.js";

const FLAG = "AIVO_FEATURE_CLASSROOM_SYNC";
const SUB_FLAG = "AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS";
const NOTIF_FLAG = "AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS";
const savedEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  savedEnv[FLAG] = process.env[FLAG];
  savedEnv[SUB_FLAG] = process.env[SUB_FLAG];
  savedEnv[NOTIF_FLAG] = process.env[NOTIF_FLAG];
  delete process.env[FLAG];
  delete process.env[SUB_FLAG];
  delete process.env[NOTIF_FLAG];
});

afterEach(() => {
  for (const key of [FLAG, SUB_FLAG, NOTIF_FLAG]) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

/** Minimal fake connector: scope-based grants, a configurable capability set. */
function fakeConnector(
  implemented: InstructionalCapability[],
  scopesByCap: Partial<Record<InstructionalCapability, string[]>> = {},
): InstructionalConnector {
  return {
    provider: "fake_lms",
    implementedCapabilities: () => implemented,
    requiredScopes: (cap) => scopesByCap[cap] ?? [],
    probe: async () => ({ ok: true }),
    listCourses: async () => ({ courses: [] }),
    pullCourseDelta: async () => ({ topics: [], classwork: [], complete: true, nextCursor: {} }),
  };
}

function ctxWith(overrides: Partial<ConnectorContext> = {}): ConnectorContext {
  return {
    tenantId: "t1",
    connectionId: "conn1",
    credentials: { scope: "scope.read scope.submissions" },
    config: { syncMode: "classwork_submissions" },
    ...overrides,
  };
}

function stateOf(states: CapabilityState[], cap: InstructionalCapability): CapabilityState {
  const found = states.find((s) => s.capability === cap);
  if (!found) throw new Error(`no state for ${cap}`);
  return found;
}

describe("resolveCapabilities — resolution ladder", () => {
  it("reports NOT_SUPPORTED for unimplemented capabilities regardless of flags, scopes, and health", () => {
    process.env[FLAG] = "true";
    process.env[SUB_FLAG] = "true";
    const connector = fakeConnector(["COURSE_DISCOVERY"]);
    const states = resolveCapabilities({
      connector,
      ctx: ctxWith(),
      connectionStatus: "active",
      probe: { ok: true },
    });
    // Every capability resolves — one state per catalog entry.
    expect(states).toHaveLength(INSTRUCTIONAL_CAPABILITIES.length);
    expect(stateOf(states, "COURSE_DISCOVERY").status).toBe("ACTIVE");
    for (const cap of INSTRUCTIONAL_CAPABILITIES) {
      if (cap === "COURSE_DISCOVERY") continue;
      const s = stateOf(states, cap);
      expect(s.status).toBe("NOT_SUPPORTED");
      // NOT_SUPPORTED never carries a fix-it hint.
      expect(s.missingScopes).toBeUndefined();
    }
  });

  it("NOT_SUPPORTED beats even the flag-off state (unimplemented never becomes DISABLED_BY_POLICY)", () => {
    // Flag deliberately OFF here.
    const connector = fakeConnector(["COURSE_DISCOVERY"]);
    const states = resolveCapabilities({
      connector,
      ctx: ctxWith(),
      connectionStatus: "error",
      probe: { ok: false },
    });
    expect(stateOf(states, "GRADE_WRITEBACK").status).toBe("NOT_SUPPORTED");
    expect(stateOf(states, "COURSE_DISCOVERY").status).toBe("DISABLED_BY_POLICY");
  });

  it("resolves DISABLED_BY_POLICY (feature_flag_off) for implemented caps when the master flag is off", () => {
    const connector = fakeConnector(["COURSE_DISCOVERY", "CLASSWORK_READ"]);
    const states = resolveCapabilities({
      connector,
      ctx: ctxWith(),
      connectionStatus: "active",
      probe: { ok: true },
    });
    for (const cap of ["COURSE_DISCOVERY", "CLASSWORK_READ"] as const) {
      expect(stateOf(states, cap)).toMatchObject({ status: "DISABLED_BY_POLICY", reason: "feature_flag_off" });
    }
  });

  it("gates SUBMISSION_READ on the classroomSyncSubmissions sub-flag even in classwork_submissions mode", () => {
    process.env[FLAG] = "true";
    // sub-flag left off
    const connector = fakeConnector(["COURSE_DISCOVERY", "SUBMISSION_READ"]);
    const states = resolveCapabilities({
      connector,
      ctx: ctxWith({ config: { syncMode: "classwork_submissions" } }),
      connectionStatus: "active",
      probe: { ok: true },
    });
    expect(stateOf(states, "SUBMISSION_READ")).toMatchObject({
      status: "DISABLED_BY_POLICY",
      reason: "submission_read_flag_off",
    });
    expect(stateOf(states, "COURSE_DISCOVERY").status).toBe("ACTIVE");
  });

  it("gates CHANGE_NOTIFICATIONS on the classroomSyncNotifications sub-flag", () => {
    process.env[FLAG] = "true";
    // notifications sub-flag left off
    const connector = fakeConnector(["COURSE_DISCOVERY", "CHANGE_NOTIFICATIONS"]);
    const states = resolveCapabilities({
      connector,
      ctx: ctxWith({ config: { syncMode: "classwork" } }),
      connectionStatus: "active",
      probe: { ok: true },
    });
    expect(stateOf(states, "CHANGE_NOTIFICATIONS")).toMatchObject({
      status: "DISABLED_BY_POLICY",
      reason: "notifications_flag_off",
    });
    expect(stateOf(states, "COURSE_DISCOVERY").status).toBe("ACTIVE");
  });

  it("mode gating: roster mode allows nothing", () => {
    process.env[FLAG] = "true";
    process.env[SUB_FLAG] = "true";
    process.env[NOTIF_FLAG] = "true";
    const connector = fakeConnector(["COURSE_DISCOVERY", "CLASSWORK_READ", "SUBMISSION_READ"]);
    const states = resolveCapabilities({
      connector,
      ctx: ctxWith({ config: { syncMode: "roster" } }),
      connectionStatus: "active",
      probe: { ok: true },
    });
    for (const cap of ["COURSE_DISCOVERY", "CLASSWORK_READ", "SUBMISSION_READ"] as const) {
      expect(stateOf(states, cap)).toMatchObject({ status: "DISABLED_BY_POLICY", reason: "mode_roster" });
    }
  });

  it("mode gating: classwork mode allows classwork reads but not SUBMISSION_READ", () => {
    process.env[FLAG] = "true";
    process.env[SUB_FLAG] = "true"; // sub-flag ON, so the block reason is the MODE
    process.env[NOTIF_FLAG] = "true";
    const connector = fakeConnector([
      "COURSE_DISCOVERY",
      "TOPIC_SYNC",
      "CLASSWORK_READ",
      "MATERIAL_READ",
      "SUBMISSION_READ",
      "CHANGE_NOTIFICATIONS",
      "SOURCE_LAUNCH_LINK",
    ]);
    const states = resolveCapabilities({
      connector,
      ctx: ctxWith({ config: { syncMode: "classwork" } }),
      connectionStatus: "active",
      probe: { ok: true },
    });
    for (const cap of [
      "COURSE_DISCOVERY",
      "TOPIC_SYNC",
      "CLASSWORK_READ",
      "MATERIAL_READ",
      "CHANGE_NOTIFICATIONS",
      "SOURCE_LAUNCH_LINK",
    ] as const) {
      expect(stateOf(states, cap).status).toBe("ACTIVE");
    }
    expect(stateOf(states, "SUBMISSION_READ")).toMatchObject({
      status: "DISABLED_BY_POLICY",
      reason: "mode_classwork",
    });
  });

  it("classwork_submissions mode + both flags allows SUBMISSION_READ", () => {
    process.env[FLAG] = "true";
    process.env[SUB_FLAG] = "true";
    const connector = fakeConnector(["SUBMISSION_READ"]);
    const states = resolveCapabilities({
      connector,
      ctx: ctxWith({ config: { syncMode: "classwork_submissions" } }),
      connectionStatus: "active",
      probe: { ok: true },
    });
    expect(stateOf(states, "SUBMISSION_READ").status).toBe("ACTIVE");
  });

  it("reports NOT_GRANTED with the exact missing scopes listed", () => {
    process.env[FLAG] = "true";
    const connector = fakeConnector(["COURSE_DISCOVERY", "CLASSWORK_READ"], {
      COURSE_DISCOVERY: ["scope.courses"],
      CLASSWORK_READ: ["scope.courses", "scope.classwork"],
    });
    const states = resolveCapabilities({
      connector,
      ctx: ctxWith({ credentials: { scope: "scope.courses" }, config: { syncMode: "classwork" } }),
      connectionStatus: "active",
      probe: { ok: true },
    });
    expect(stateOf(states, "COURSE_DISCOVERY").status).toBe("ACTIVE");
    expect(stateOf(states, "CLASSWORK_READ")).toMatchObject({
      status: "NOT_GRANTED",
      reason: "missing_scopes",
      missingScopes: ["scope.classwork"],
    });
  });

  it("resolves REAUTH_REQUIRED for error and disconnected connections (scopes granted)", () => {
    process.env[FLAG] = "true";
    const connector = fakeConnector(["COURSE_DISCOVERY"]);
    for (const status of ["error", "disconnected"]) {
      const states = resolveCapabilities({
        connector,
        ctx: ctxWith({ config: { syncMode: "classwork" } }),
        connectionStatus: status,
        probe: { ok: true },
      });
      expect(stateOf(states, "COURSE_DISCOVERY")).toMatchObject({
        status: "REAUTH_REQUIRED",
        reason: `connection_${status}`,
      });
    }
  });

  it("missing scopes outrank connection health (NOT_GRANTED, not REAUTH_REQUIRED)", () => {
    process.env[FLAG] = "true";
    const connector = fakeConnector(["COURSE_DISCOVERY"], { COURSE_DISCOVERY: ["scope.courses"] });
    const states = resolveCapabilities({
      connector,
      ctx: ctxWith({ credentials: {}, config: { syncMode: "classwork" } }),
      connectionStatus: "error",
      probe: null,
    });
    expect(stateOf(states, "COURSE_DISCOVERY").status).toBe("NOT_GRANTED");
  });

  it("resolves DEGRADED for an unhealthy-but-not-reauth connection status", () => {
    process.env[FLAG] = "true";
    const connector = fakeConnector(["COURSE_DISCOVERY"]);
    const states = resolveCapabilities({
      connector,
      ctx: ctxWith({ config: { syncMode: "classwork" } }),
      connectionStatus: "pending",
      probe: { ok: true },
    });
    expect(stateOf(states, "COURSE_DISCOVERY")).toMatchObject({
      status: "DEGRADED",
      reason: "connection_pending",
    });
  });

  it("resolves DEGRADED when the live probe failed, carrying the probe reason", () => {
    process.env[FLAG] = "true";
    const connector = fakeConnector(["COURSE_DISCOVERY"]);
    const states = resolveCapabilities({
      connector,
      ctx: ctxWith({ config: { syncMode: "classwork" } }),
      connectionStatus: "active",
      probe: { ok: false, reason: "PROVIDER_UNAVAILABLE" },
    });
    expect(stateOf(states, "COURSE_DISCOVERY")).toMatchObject({
      status: "DEGRADED",
      reason: "PROVIDER_UNAVAILABLE",
    });
  });

  it("skips the probe check when probe is null (list views)", () => {
    process.env[FLAG] = "true";
    const connector = fakeConnector(["COURSE_DISCOVERY"]);
    const states = resolveCapabilities({
      connector,
      ctx: ctxWith({ config: { syncMode: "classwork" } }),
      connectionStatus: "active",
      probe: null,
    });
    expect(stateOf(states, "COURSE_DISCOVERY").status).toBe("ACTIVE");
  });

  it("ACTIVE happy path for healthy statuses active/authorized/syncing", () => {
    process.env[FLAG] = "true";
    const connector = fakeConnector(["COURSE_DISCOVERY"]);
    for (const status of ["active", "authorized", "syncing"]) {
      const states = resolveCapabilities({
        connector,
        ctx: ctxWith({ config: { syncMode: "classwork" } }),
        connectionStatus: status,
        probe: { ok: true },
      });
      expect(stateOf(states, "COURSE_DISCOVERY").status).toBe("ACTIVE");
    }
  });
});

describe("no fake capability claims — the three real adapters", () => {
  const adapters = [googleClassroomInstructional, canvasInstructional, schoologyInstructional];

  it("SUBMISSION_WRITE and GRADE_WRITEBACK are NOT implemented by any adapter", () => {
    for (const adapter of adapters) {
      const implemented = adapter.implementedCapabilities();
      expect(implemented).not.toContain("SUBMISSION_WRITE");
      expect(implemented).not.toContain("GRADE_WRITEBACK");
    }
  });

  it("SUBMISSION_WRITE and GRADE_WRITEBACK resolve NOT_SUPPORTED even with everything granted", () => {
    process.env[FLAG] = "true";
    process.env[SUB_FLAG] = "true";
    for (const adapter of adapters) {
      const states = resolveCapabilities({
        connector: adapter,
        ctx: ctxWith({
          credentials: { scope: Object.values(GC_SCOPES).join(" ") },
          config: { syncMode: "classwork_submissions" },
        }),
        connectionStatus: "active",
        probe: { ok: true },
      });
      expect(stateOf(states, "SUBMISSION_WRITE").status).toBe("NOT_SUPPORTED");
      expect(stateOf(states, "GRADE_WRITEBACK").status).toBe("NOT_SUPPORTED");
    }
  });

  it("catalogCapabilities never advertises write-back either (catalog = adapter truth)", () => {
    for (const adapter of adapters) {
      const states = catalogCapabilities(adapter);
      expect(stateOf(states, "SUBMISSION_WRITE").status).toBe("NOT_SUPPORTED");
      expect(stateOf(states, "GRADE_WRITEBACK").status).toBe("NOT_SUPPORTED");
      // Implemented caps show as reachable-but-not-connected, never ACTIVE.
      for (const cap of adapter.implementedCapabilities()) {
        expect(stateOf(states, cap)).toMatchObject({ status: "NOT_GRANTED", reason: "not_connected" });
      }
    }
  });
});

describe("grantedScopes", () => {
  it("parses a space-separated scope string", () => {
    expect(grantedScopes({ scope: "a b c" })).toEqual(new Set(["a", "b", "c"]));
  });

  it("parses comma- and mixed-separated scope strings", () => {
    expect(grantedScopes({ scope: "a,b,c" })).toEqual(new Set(["a", "b", "c"]));
    expect(grantedScopes({ scope: "a, b  ,c" })).toEqual(new Set(["a", "b", "c"]));
  });

  it("accepts an array of scopes, dropping non-strings", () => {
    expect(grantedScopes({ scope: ["a", 42, "b", null] })).toEqual(new Set(["a", "b"]));
  });

  it("returns an empty set for missing/empty/invalid scope shapes", () => {
    expect(grantedScopes({})).toEqual(new Set());
    expect(grantedScopes({ scope: "" })).toEqual(new Set());
    expect(grantedScopes({ scope: 42 })).toEqual(new Set());
    expect(grantedScopes(null)).toEqual(new Set());
    expect(grantedScopes(undefined)).toEqual(new Set());
  });
});

describe("resolveSyncMode", () => {
  it("passes through the two instructional modes", () => {
    expect(resolveSyncMode({ syncMode: "classwork" })).toBe("classwork");
    expect(resolveSyncMode({ syncMode: "classwork_submissions" })).toBe("classwork_submissions");
  });

  it("defaults everything else to roster (the least-privilege mode)", () => {
    expect(resolveSyncMode({ syncMode: "roster" })).toBe("roster");
    expect(resolveSyncMode({ syncMode: "everything" })).toBe("roster");
    expect(resolveSyncMode({})).toBe("roster");
    expect(resolveSyncMode(null)).toBe("roster");
    expect(resolveSyncMode(undefined)).toBe("roster");
  });
});

describe("isUsable", () => {
  it("is true only for ACTIVE states", () => {
    const states: CapabilityState[] = [
      { capability: "COURSE_DISCOVERY", status: "ACTIVE" },
      { capability: "CLASSWORK_READ", status: "NOT_GRANTED" },
    ];
    expect(isUsable(states, "COURSE_DISCOVERY")).toBe(true);
    expect(isUsable(states, "CLASSWORK_READ")).toBe(false);
    expect(isUsable(states, "SUBMISSION_READ")).toBe(false);
  });
});
