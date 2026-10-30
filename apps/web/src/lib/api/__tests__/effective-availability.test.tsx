// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearAvailabilityCache,
  readEffectiveAvailability,
  revalidateForStart,
  tutorAvailabilityState,
  validateEffectiveAvailability,
  type AvailabilityScope,
} from "../effective-availability";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { useEffectiveAvailability } from "../useEffectiveAvailability";
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
const transport = vi.hoisted(() => vi.fn());
vi.mock("../wire/timeout", () => ({
  READ_TIMEOUT_MS: 15000,
  fetchWithDeadline: transport,
}));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: vi.fn() }));
const scope: AvailabilityScope = {
  sessionUserId: "u",
  learnerId: "l",
  tutorKey: "nova",
  gradeBand: "3",
};
function payload(s = scope) {
  return {
    tutorKey: s.tutorKey,
    gradeBand: s.gradeBand ?? null,
    content: { state: "available", sources: ["cms:reviewed"] },
    agenticSession: {
      state: "disabled",
      reason: "operator-only reason",
      stage: null,
      rolloutPercent: null,
    },
    tools: [{ toolId: "read", state: "disabled", reason: "operator reason" }],
    session: { state: "allowed" },
    asOf: new Date().toISOString(),
  };
}
function response(body: unknown, status = 200) {
  return {
    kind: "response",
    res: { ok: status === 200, status, json: async () => body },
  };
}
afterEach(() => {
  clearAvailabilityCache();
  vi.useRealTimers();
  transport.mockReset();
});
const cases = [
  ["available", "allowed", "available", true],
  ["starter_floor_only", "allowed", "practice_only", true],
  ["unavailable", "allowed", "content_not_qualified", false],
  ["unsupported_band", "allowed", "unsupported_band", false],
  ["available", "quota_exhausted", "quota_exhausted", false],
  ["unavailable", "not_entitled", "locked_by_plan", false],
] as const;
describe("real wire validation, mapping and start", () => {
  it.each(cases)(
    "content %s session %s maps %s and freshly gates start",
    async (content, session, expected, allowed) => {
      const p = payload();
      p.content.state = content;
      p.session.state = session;
      expect(
        tutorAvailabilityState(validateEffectiveAvailability(p, scope), "nova"),
      ).toBe(expected);
      transport.mockResolvedValue(response(p));
      const result = await revalidateForStart({ ...scope, tutorKey: "nova" });
      expect(result.allowed).toBe(allowed);
      if (!result.allowed) expect(result.state).toBe(expected);
    },
  );
  it.each([
    "available",
    "disabled",
    "unreviewed",
    "not_configured",
    "unsupported",
    "temporarily_unavailable",
  ])("agentic %s and disabled tools do not gate a normal lesson", (state) => {
    const p = payload();
    p.agenticSession.state = state;
    expect(
      tutorAvailabilityState(validateEffectiveAvailability(p, scope), "nova"),
    ).toBe("available");
  });
  it("backend lifecycle/kill-switch outage shape parses and does not gate a normal lesson", async () => {
    const p: any = payload();
    p.agenticSession = {
      state: "temporarily_unavailable",
      reason: "the tutor lifecycle authority could not be read",
      stage: null,
      rolloutPercent: null,
    };
    p.tools = ["read", "hint"].map((toolId) => ({
      toolId,
      state: "temporarily_unavailable",
      reason: "the tool kill-switch register could not be read",
    }));
    const parsed = validateEffectiveAvailability(p, scope);
    expect(parsed.status).toBe("ready");
    expect(tutorAvailabilityState(parsed, "nova")).toBe("available");
    transport.mockResolvedValue(response(p));
    expect(await revalidateForStart({ ...scope, tutorKey: "nova" })).toEqual({
      allowed: true,
      practiceOnly: false,
    });
  });
  it("503 is unavailable, read once, never cached", async () => {
    transport.mockResolvedValue(
      response({ code: "temporarily_unavailable", retryable: true }, 503),
    );
    expect((await readEffectiveAvailability(scope)).status).toBe("unavailable");
    expect(transport).toHaveBeenCalledTimes(1);
    transport.mockResolvedValue(response(payload()));
    expect((await readEffectiveAvailability(scope)).status).toBe("ready");
    expect(transport).toHaveBeenCalledTimes(2);
  });
  it.each([
    "tutorKey",
    "gradeBand",
    "session",
    "content_enum",
    "session_enum",
    "agent_enum",
    "tool_enum",
    "sources",
    "tools",
    "asOf",
    "detail",
  ])("rejects malformed %s", (kind) => {
    const p: any = payload();
    if (kind === "tutorKey") p.tutorKey = "sage";
    if (kind === "gradeBand") p.gradeBand = "another learner's band";
    if (kind === "session") delete p.session;
    if (kind === "content_enum") p.content.state = "maybe";
    if (kind === "session_enum") p.session.state = "temporarily_unavailable";
    if (kind === "agent_enum") p.agenticSession.state = "maybe";
    if (kind === "tool_enum") p.tools[0].state = "maybe";
    if (kind === "sources") p.content.sources = [123];
    if (kind === "tools") p.tools = [null];
    if (kind === "asOf") p.asOf = "yesterday";
    if (kind === "detail") p.session.detail = [];
    expect(validateEffectiveAvailability(p, scope).status).toBe("invalid");
  });
  it.each([-60001, 5001])(
    "stale asOf offset %s denies start",
    async (offset) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-10-30T12:00:00.000Z"));
      const p = payload();
      p.asOf = new Date(Date.now() + offset).toISOString();
      transport.mockResolvedValue(response(p));
      expect(await revalidateForStart({ ...scope, tutorKey: "nova" })).toEqual({
        allowed: false,
        state: "stale",
      });
    },
  );
  it("expires at receipt TTL", () => {
    const now = Date.now(),
      r = validateEffectiveAvailability(payload(), scope, now);
    vi.useFakeTimers();
    vi.setSystemTime(now + 60000);
    expect(tutorAvailabilityState(r, "nova")).toBe("stale");
  });
  it("omitted row is unknown; missing band never enables available or practice", async () => {
    expect(
      tutorAvailabilityState(
        { status: "ready", perTutor: {}, expiresAt: Date.now() + 60000 },
        "nova",
      ),
    ).toBe("unknown");
    const s = { ...scope, tutorKey: "nova", gradeBand: null };
    for (const state of ["available", "starter_floor_only"]) {
      const p = payload(s);
      p.content.state = state;
      transport.mockResolvedValue(response(p));
      expect(await revalidateForStart(s)).toEqual({
        allowed: false,
        state: "not_confirmed",
      });
      expect(transport.mock.calls.at(-1)?.[0]).not.toContain("gradeBand=");
    }
  });
});
describe("transport isolation and cache", () => {
  it("isolates the same learner across actors and discards prior actor entries", async () => {
    transport.mockResolvedValue(response(payload()));
    await readEffectiveAvailability(scope);
    await readEffectiveAvailability(scope);
    expect(transport).toHaveBeenCalledTimes(1);
    const p = payload();
    p.session.state = "not_entitled";
    transport.mockResolvedValue(response(p));
    const second = await readEffectiveAvailability({
      ...scope,
      sessionUserId: "caregiver",
    });
    expect(tutorAvailabilityState(second, "nova")).toBe("locked_by_plan");
    expect(transport).toHaveBeenCalledTimes(2);
    transport.mockResolvedValue(response(payload()));
    await readEffectiveAvailability(scope);
    expect(transport).toHaveBeenCalledTimes(3);
  });
  it.each([undefined, null, ""])(
    "never caches without an actor (%s)",
    async (sessionUserId) => {
      transport.mockResolvedValue(response(payload()));
      await readEffectiveAvailability({ ...scope, sessionUserId });
      await readEffectiveAvailability({ ...scope, sessionUserId });
      expect(transport).toHaveBeenCalledTimes(2);
    },
  );
  it("logout clears cached entries and prevents in-flight repopulation", async () => {
    transport.mockResolvedValue(response(payload()));
    await readEffectiveAvailability(scope);
    let finish!: (value: unknown) => void;
    transport.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const pending = readEffectiveAvailability(scope, true);
    SignOutForm({ children: null }).props.onSubmit();
    finish(response(payload()));
    expect((await pending).status).toBe("unavailable");
    await readEffectiveAvailability(scope);
    expect(transport).toHaveBeenCalledTimes(3);
  });
  it("ignores late old-actor responses for the same learner", async () => {
    let finish!: (value: unknown) => void;
    transport.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const host = document.createElement("div"),
      root = createRoot(host);
    function Probe({ actor }: { actor: string }) {
      const { result } = useEffectiveAvailability({
        ...scope,
        sessionUserId: actor,
      });
      return <span>{tutorAvailabilityState(result, "nova")}</span>;
    }
    await act(async () => root.render(<Probe actor="old-actor" />));
    transport.mockResolvedValue(response(payload()));
    await act(async () => root.render(<Probe actor="new-actor" />));
    const p = payload();
    p.session.state = "not_entitled";
    await act(async () => finish(response(p)));
    expect(host.textContent).toBe("available");
    expect(transport).toHaveBeenCalledTimes(2);
    const current = await readEffectiveAvailability({
      ...scope,
      sessionUserId: "new-actor",
    });
    expect(tutorAvailabilityState(current, "nova")).toBe("available");
    expect(transport).toHaveBeenCalledTimes(2);
    await act(async () => root.unmount());
  });

  it("accepts empty sources/tools and object detail without inventing coverage", () => {
    const p = {
      ...payload(),
      tools: [],
      content: { state: "starter_floor_only", sources: [] },
      session: { state: "allowed", detail: {} },
    };
    expect(
      tutorAvailabilityState(validateEffectiveAvailability(p, scope), "nova"),
    ).toBe("practice_only");
  });
  it("fresh start rejects malformed session and thrown network errors", async () => {
    const p: any = payload();
    delete p.session;
    transport.mockResolvedValue(response(p));
    expect(await revalidateForStart({ ...scope, tutorKey: "nova" })).toEqual({
      allowed: false,
      state: "invalid",
    });
    transport.mockRejectedValue(new Error("offline"));
    expect(await revalidateForStart({ ...scope, tutorKey: "nova" })).toEqual({
      allowed: false,
      state: "unavailable",
    });
  });

  it.each([401, 403, 404, 500, 503])(
    "HTTP %s stays fail closed",
    async (status) => {
      transport.mockResolvedValue(response(null, status));
      const expected =
        status === 401 || status === 403 ? "unauthorized" : "unavailable";
      expect((await readEffectiveAvailability(scope, true)).status).toBe(
        expected,
      );
      expect(await revalidateForStart({ ...scope, tutorKey: "nova" })).toEqual({
        allowed: false,
        state: expected,
      });
    },
  );
  it.each(["network", "timeout"])("%s is unavailable", async (kind) => {
    transport.mockResolvedValue({ kind });
    expect((await readEffectiveAvailability(scope, true)).status).toBe(
      "unavailable",
    );
  });
  it("encodes key and requests only learner and server band", async () => {
    const s = { ...scope, tutorKey: "nova /1" };
    transport.mockResolvedValue(response(payload(s)));
    await readEffectiveAvailability(s, true);
    expect(transport.mock.calls[0][0]).toBe(
      "/api/bff/tutor/api/tutors/nova%20%2F1/availability?learnerId=l&gradeBand=3",
    );
  });
  it("makes 14 parallel reads, isolating one failure", async () => {
    transport.mockImplementation(async (url: string) => {
      const tutorKey = url.split("/tutors/")[1].split("/")[0];
      return tutorKey === "sage"
        ? response(null, 404)
        : response(payload({ ...scope, tutorKey }));
    });
    const r = await readEffectiveAvailability(
      { ...scope, tutorKey: null },
      true,
    );
    expect(transport).toHaveBeenCalledTimes(14);
    expect(tutorAvailabilityState(r, "nova")).toBe("available");
    expect(tutorAvailabilityState(r, "sage")).toBe("unavailable");
  });
  it("bypasses cached success at start", async () => {
    transport.mockResolvedValue(response(payload()));
    await readEffectiveAvailability(scope, true);
    transport.mockResolvedValue(response(null, 403));
    expect(await revalidateForStart({ ...scope, tutorKey: "nova" })).toEqual({
      allowed: false,
      state: "unauthorized",
    });
  });
  it("ignores late old-key reads and rereads at expiry", async () => {
    vi.useFakeTimers();
    let finish!: (v: unknown) => void;
    transport.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const host = document.createElement("div"),
      root = createRoot(host);
    function Probe({ learnerId }: { learnerId: string }) {
      const { result } = useEffectiveAvailability({ ...scope, learnerId });
      return <span>{tutorAvailabilityState(result, "nova")}</span>;
    }
    await act(async () => root.render(<Probe learnerId="old" />));
    transport.mockResolvedValue(response(payload()));
    await act(async () => root.render(<Probe learnerId="new" />));
    const p = payload();
    p.session.state = "not_entitled";
    await act(async () => finish(response(p)));
    expect(host.textContent).toBe("available");
    transport.mockImplementation(async () => response(payload()));
    await act(async () => vi.advanceTimersByTimeAsync(60000));
    expect(transport).toHaveBeenCalledTimes(3);
    await act(async () => root.unmount());
  });
});
