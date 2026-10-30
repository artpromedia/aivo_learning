// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AVAILABILITY_STATES, readEffectiveAvailability, revalidateForStart, tutorAvailabilityState, validateEffectiveAvailability, type AvailabilityScope, type AvailabilityResult } from "../effective-availability";
import { useEffectiveAvailability } from "../useEffectiveAvailability";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const transport = vi.hoisted(() => vi.fn());
vi.mock("../wire/timeout", () => ({ READ_TIMEOUT_MS: 15000, fetchWithDeadline: transport }));
const scope: AvailabilityScope = { sessionUserId: "u", learnerId: "l", language: "en" };
function payload(s = scope) {
  return {
    contract: "aivo.tutor-availability.effective.v1", learnerId: s.learnerId,
    scope: { gradeBand: "3-5", responseMethod: "typed", language: s.language, tutorKey: s.tutorKey ?? null, objectiveId: s.objectiveId ?? null, objectiveVersion: s.objectiveVersion ?? null, assignmentId: s.assignmentId ?? null },
    authority: { revision: "r", issuedAt: new Date(Date.now() - 1000).toISOString(), expiresAt: new Date(Date.now() + 60000).toISOString() },
    tutors: [{ tutorKey: "nova", subjectId: "math", state: "available", reasonCode: "ok", objective: { id: "goal", version: "v1" }, reviewedCoverage: null, alternatives: [] }],
  };
}
function response(body: unknown, status = 200) { return { kind: "response", res: { ok: status === 200, status, json: async () => body } }; }
afterEach(() => { vi.useRealTimers(); transport.mockReset(); });

describe("effective availability validation", () => {
  it.each(AVAILABILITY_STATES)("preserves %s", state => {
    const p = payload(); p.tutors[0].state = state;
    expect(tutorAvailabilityState(validateEffectiveAvailability(p, scope), "nova")).toBe(state);
  });
  it("omitted tutors are unknown and foreign tutor keys are ignored", () => {
    const p = payload(); p.tutors[0].tutorKey = "foreign";
    const result = validateEffectiveAvailability(p, scope);
    expect(result.status).toBe("ready");
    expect(tutorAvailabilityState(result, "nova")).toBe("unknown");
    expect(result.status === "ready" && result.perTutor.foreign).toBeUndefined();
  });
  it("expires to stale", () => {
    const p = payload();
    expect(validateEffectiveAvailability(p, scope, Date.parse(p.authority.expiresAt)).status).toBe("stale");
  });
  it.each(["learner", "contract", "language", "tutorKey", "objectiveId", "objectiveVersion", "assignmentId", "authority", "enum", "duplicate", "malformed"])("rejects %s", field => {
    const p = payload();
    if (field === "learner") p.learnerId = "other";
    else if (field === "contract") p.contract = "v2";
    else if (field === "language") p.scope.language = "fr";
    else if (field === "authority") p.authority.expiresAt = p.authority.issuedAt;
    else if (field === "enum") p.tutors[0].state = "maybe";
    else if (field === "duplicate") p.tutors.push(p.tutors[0]);
    else if (field === "malformed") p.tutors[0].subjectId = "";
    else Object.assign(p.scope, { [field]: "unexpected" });
    expect(validateEffectiveAvailability(p, scope).status).toBe("invalid");
  });
});

describe("transport and start revalidation", () => {
  it.each([401, 403, 404, 501, 500])( "maps HTTP %s without fallback", async status => {
    transport.mockResolvedValue(response(payload(), status));
    expect((await readEffectiveAvailability(scope, true)).status).toBe(status === 401 || status === 403 ? "unauthorized" : "unavailable");
    expect(transport).toHaveBeenCalledTimes(1);
  });
  it.each(["network", "timeout"])("fails closed on %s", async kind => {
    transport.mockResolvedValue({ kind });
    expect((await readEffectiveAvailability(scope, true)).status).toBe("unavailable");
  });
  it.each(AVAILABILITY_STATES.filter(s => s !== "available"))("denies start for %s", async state => {
    const s = { ...scope, tutorKey: "nova" }; const p = payload(s); p.tutors[0].state = state;
    transport.mockResolvedValue(response(p));
    expect(await revalidateForStart(s)).toEqual({ allowed: false, state });
  });
  it("bypasses cached availability and requires matching objective", async () => {
    const s = { ...scope, sessionUserId: "fresh-start", tutorKey: "nova", objectiveId: "goal", objectiveVersion: "v1" };
    transport.mockResolvedValue(response(payload(s)));
    expect((await readEffectiveAvailability(s)).status).toBe("ready");
    expect(await revalidateForStart({ ...s, objective: { id: "goal", version: "v1" } })).toEqual({ allowed: true });
    expect(transport).toHaveBeenCalledTimes(2);
    const p = payload(s); p.tutors[0].objective.version = "v2";
    transport.mockResolvedValue(response(p));
    expect(await revalidateForStart(s)).toEqual({ allowed: false, state: "unknown" });
    expect(transport).toHaveBeenCalledTimes(3);
  });
  it("denies omitted tutors and whole-read failures", async () => {
    const s = { ...scope, tutorKey: "sage" };
    transport.mockResolvedValue(response(payload(s)));
    expect(await revalidateForStart(s)).toEqual({ allowed: false, state: "unknown" });
    transport.mockResolvedValue({ kind: "timeout" });
    expect(await revalidateForStart(s)).toEqual({ allowed: false, state: "unavailable" });
  });
});

describe("availability hook", () => {
  it("ignores a late old-key result and rereads at expiry", async () => {
    vi.useFakeTimers();
    let finishOld!: (value: unknown) => void;
    transport.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }));
    let latest: AvailabilityResult = { status: "loading" };
    function Probe({ request }: { request: AvailabilityScope }) { latest = useEffectiveAvailability(request).result; return null; }
    const host = document.createElement("div"); const root = createRoot(host);
    const old = { ...scope, sessionUserId: "hook", learnerId: "old" };
    const next = { ...old, learnerId: "new" };
    const p = payload(next); p.authority.expiresAt = new Date(Date.now() + 100).toISOString();
    try {
      await act(async () => root.render(<Probe request={old} />));
      transport.mockResolvedValue(response(p));
      await act(async () => root.render(<Probe request={next} />));
      expect(latest.status).toBe("ready");
      const oldPayload = payload(old); oldPayload.tutors[0].state = "locked_by_plan";
      await act(async () => finishOld(response(oldPayload)));
      expect(latest.status).toBe("ready");
      expect(tutorAvailabilityState(latest, "nova")).toBe("available");
      transport.mockResolvedValue(response(null, 404));
      await act(async () => { await vi.advanceTimersByTimeAsync(101); });
      expect(latest.status).toBe("unavailable");
      expect(transport).toHaveBeenCalledTimes(3);
    } finally { await act(async () => root.unmount()); }
  });
});
