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
