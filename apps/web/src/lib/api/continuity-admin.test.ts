import { afterEach, describe, expect, it, vi } from "vitest";
import { continuityDecisionErrorCode, decideContinuityTransition, getContinuityInbox } from "./continuity-admin";

afterEach(() => vi.unstubAllGlobals());

describe("continuity admin API", () => {
  it("uses the pending inbox route without adding a status filter by default", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ transitions: [] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await getContinuityInbox();

    expect(fetchMock.mock.calls[0][0]).toBe("/api/bff/family/api/family/continuity/inbox");
  });

  it("uses the family BFF inbox route and backend status filter", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ transitions: [] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await getContinuityInbox("committed");

    expect(fetchMock.mock.calls[0][0]).toBe("/api/bff/family/api/family/continuity/inbox?status=committed");
  });

  it("sends the destination-admin decision with both current versions", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ transition: {}, decisions: [] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await decideContinuityTransition("transition-1", {
      party: "destination_admin",
      decision: "approve",
      previewVersion: 4,
      expectedVersion: 7,
    });

    expect(fetchMock.mock.calls[0][0]).toBe("/api/bff/family/api/family/continuity/transitions/transition-1/decisions");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      party: "destination_admin",
      decision: "approve",
      previewVersion: 4,
      expectedVersion: 7,
    });
  });

  it("sends required account-recovery verification as supplied", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ transition: {}, decisions: [] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await decideContinuityTransition("transition-2", {
      party: "destination_admin",
      decision: "approve",
      previewVersion: 2,
      expectedVersion: 5,
      verification: { method: "admin_review", ref: "review-123" },
    });

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      party: "destination_admin",
      decision: "approve",
      previewVersion: 2,
      expectedVersion: 5,
      verification: { method: "admin_review", ref: "review-123" },
    });
  });

  it("extracts structured backend decision codes from either error envelope shape", () => {
    expect(continuityDecisionErrorCode({
      status: "error",
      error: { code: "SVC_409", message: "Conflict", details: { error: { code: "STALE_VERSION" } } },
    })).toBe("STALE_VERSION");
    expect(continuityDecisionErrorCode({
      status: "error",
      error: { code: "SVC_409", message: "Conflict", details: { code: "VERSION_CONFLICT" } },
    })).toBe("VERSION_CONFLICT");
  });
});

describe("receiving-admin response contracts", () => {
  const read = {
    transition: { id: "transition-1", learnerId: "learner-1", kind: "school_change",
      status: "awaiting_decisions", version: 8, previewVersion: 3, requiredDecisions: [{ party: "destination_admin" }] },
    decisions: [], receipts: [],
  };
  const decision = { id: "d1", transitionId: "transition-1", party: "destination_admin", decision: "approve", previewVersion: 3 };
  const serve = (data: unknown) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(data))));
  const write = () => decideContinuityTransition("transition-1", { expectedVersion: 8, previewVersion: 3, party: "destination_admin", decision: "approve" });
  it("keeps missing, malformed, duplicate and wrong-filter rows distinct from a confirmed empty inbox", async () => {
    const row = { ...read, pendingDecision: { party: "destination_admin", role: "school_admin" }, requestedAt: new Date().toISOString() };
    for (const data of [{}, { transitions: {} }, { transitions: [null] }, { transitions: [row, row] },
      { transitions: [{ ...row, pendingDecision: null }] }]) {
      serve(data); expect((await getContinuityInbox()).status).toBe("error");
    }
    serve({ transitions: [row] }); expect((await getContinuityInbox("cancelled")).status).toBe("error");
    serve({ transitions: [row] }); expect((await getContinuityInbox()).status).toBe("success");
    serve({ transitions: [] }); expect(await getContinuityInbox()).toMatchObject({ status: "success", data: [] });
  });

  it("rejects unrelated records and missing collections on detail reads", async () => {
    const { getContinuityTransition } = await import("./continuity-admin");
    serve(read); expect((await getContinuityTransition("other")).status).toBe("error");
    serve({ ...read, decisions: [ { ...decision, transitionId: "other" } ] });
    expect((await getContinuityTransition("transition-1")).status).toBe("error");
    serve({ ...read, receipts: undefined }); expect((await getContinuityTransition("transition-1")).status).toBe("error");
    serve(read); expect((await getContinuityTransition("transition-1")).status).toBe("success");
  });

  it("accepts a write only with the matching request, preview, party, choice and advanced version", async () => {
    const t = { ...read.transition, version: 9 };
    for (const [transition, decisions] of [
      [read.transition, [decision]], [{ ...t, id: "wrong" }, [decision]], [t, []],
      [t, [{ ...decision, decision: "reject" }]], [t, [{ ...decision, party: "source_guardian" }]],
      [t, [{ ...decision, previewVersion: 1 }]], [t, [{ ...decision, transitionId: "other" }]],
    ]) { serve({ transition, decisions }); expect((await write()).status).toBe("error"); }
    serve({ transition: t, decisions: [decision] }); expect((await write()).status).toBe("success");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    expect((await write()).status).toBe("error");
  });
});
