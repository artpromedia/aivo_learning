import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Exercise the shipping adapter with the real shared URL/auth provider. Only
 * fetch is replaced: mocking apiUrl/authHeaders would miss the native failure
 * this suite protects against (relative URL + no Bearer header).
 */
const origin = "https://mobile-api.example.test";
const learnerId = "learner /B";
const contribution = {
  setting: "clinic" as const,
  observed: "Used a picture schedule before practice.",
  supportUsed: "Picture schedule",
  outcome: "worked-well" as const,
  confidence: "medium" as const,
};

async function client() {
  const base = await import("@/lib/api/wire/base");
  const api = await import("./api");
  return { ...base, ...api };
}

function respond(status: number, body: unknown) {
  return vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("EXPO_PUBLIC_API_URL", origin + "/");
  vi.stubEnv("NEXT_PUBLIC_API_URL", "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("care-adaptive shared web/native transport", () => {
  it("forwards the caller-retained request key unchanged through an uncertain manual retry", async () => {
    const receipt = { id: "support-retry-fixture", kind: "care_evidence_recorded", actor: "caregiver-fixture", at: "2026-10-26T12:00:00.000Z" };
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError("response lost"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: "success", data: { receipt, deduped: true } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { submitCareEvidence } = await client();
    const options = { clientRequestId: "same-logical-care-request" };
    expect((await submitCareEvidence("learner-a", contribution, options)).ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await submitCareEvidence("learner-a", contribution, options)).toEqual({ ok: true, receipt });
    expect(fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body as string).clientRequestId)).toEqual([options.clientRequestId, options.clientRequestId]);
  });
  it("accepts only a successful HTTP response carrying a valid durable receipt", async () => {
    const receipt = { id: "support-receipt-fixture", kind: "care_evidence_recorded", actor: "caregiver-fixture", at: "2026-10-26T12:00:00.000Z" };
    const fetchMock = respond(201, { status: "success", data: { receipt, deduped: false } });
    vi.stubGlobal("fetch", fetchMock);
    const { submitCareEvidence } = await client();
    expect(await submitCareEvidence("learner-a", contribution, { clientRequestId: "durable-request-fixture" })).toEqual({ ok: true, receipt });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).clientRequestId).toBe("durable-request-fixture");
  });

  it("rejects a success envelope on a failed HTTP status for reads and writes", async () => {
    vi.stubGlobal("fetch", respond(500, { status: "success", data: {
      state: "live", data: { fake: true }, receipt: { id: "r", kind: "care_evidence_recorded", actor: "a", at: "2026-10-26T12:00:00.000Z" },
    } }));
    const { fetchCareOverview, submitCareEvidence } = await client();
    expect(await fetchCareOverview("learner-a")).toEqual({ state: "degraded", data: null, reason: "http-500" });
    expect(await submitCareEvidence("learner-a", contribution, { clientRequestId: "durable-request-fixture" })).toEqual({ ok: false, state: "degraded", reason: "http-500" });
  });

  it.each([
    {}, { id: "", kind: "care_evidence_recorded", actor: "a", at: "2026-10-26T12:00:00.000Z" },
    { id: "r", kind: "not-persisted", actor: "a", at: "2026-10-26T12:00:00.000Z" },
    { id: "r", kind: "care_evidence_recorded", actor: "", at: "2026-10-26T12:00:00.000Z" },
    { id: "r", kind: "care_evidence_recorded", actor: "a", at: "invalid-time" },
  ])("rejects a malformed receipt without claiming success (%j)", async (receipt) => {
    vi.stubGlobal("fetch", respond(200, { status: "success", data: { receipt } }));
    const { submitCareEvidence } = await client();
    expect(await submitCareEvidence("learner-a", contribution, { clientRequestId: "durable-request-fixture" })).toEqual({ ok: false, state: "degraded", reason: "INVALID_RECEIPT" });
  });
  it("reads the exact learner through the configured native origin and authenticated header provider", async () => {
    const envelope = {
      state: "degraded",
      data: null,
      asOf: "2026-10-26T12:00:00.000Z",
      reason: "practice-source-unavailable",
    };
    const fetchMock = respond(200, { status: "success", data: envelope });
    vi.stubGlobal("fetch", fetchMock);
    const { setAuthHeaderProvider, fetchCareOverview } = await client();
    setAuthHeaderProvider(() => ({ Authorization: "Bearer native-fixture-token" }));

    expect(await fetchCareOverview(learnerId)).toEqual(envelope);
    expect(fetchMock).toHaveBeenCalledWith(
      origin + "/api/care/adaptive/learners/learner%20%2FB/overview",
      {
        headers: {
          accept: "application/json",
          "x-aivo-surface": "mobile",
          Authorization: "Bearer native-fixture-token",
        },
      },
    );
  });

  it("sends the structured contribution with native auth and preserves the unavailable response", async () => {
    const fetchMock = respond(503, {
      status: "error",
      error: { code: "SERVICE_UNCONFIGURED", message: "Nothing was saved." },
    });
    vi.stubGlobal("fetch", fetchMock);
    const { setAuthHeaderProvider, submitCareEvidence } = await client();
    setAuthHeaderProvider(() => ({ Authorization: "Bearer native-fixture-token" }));

    expect(await submitCareEvidence(learnerId, contribution, { clientRequestId: "care-fixture-001" })).toEqual({
      ok: false,
      state: "unavailable",
      reason: "SERVICE_UNCONFIGURED",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      origin + "/api/care/adaptive/learners/learner%20%2FB/evidence",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-aivo-surface": "mobile",
          Authorization: "Bearer native-fixture-token",
        },
        body: JSON.stringify({ ...contribution, clientRequestId: "care-fixture-001" }),
      },
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reads current auth on every call, including token refresh and sign-out", async () => {
    const fetchMock = respond(200, {
      status: "success",
      data: { state: "not-enough-evidence", data: null },
    });
    vi.stubGlobal("fetch", fetchMock);
    const { setAuthHeaderProvider, fetchCareOverview } = await client();
    setAuthHeaderProvider(() => ({ Authorization: "Bearer first-fixture-token" }));
    await fetchCareOverview("learner-a");
    setAuthHeaderProvider(() => ({ Authorization: "Bearer refreshed-fixture-token" }));
    await fetchCareOverview("learner-a");
    setAuthHeaderProvider(() => ({}));
    await fetchCareOverview("learner-a");

    const headers = fetchMock.mock.calls.map(([, init]) => (init as RequestInit).headers);
    expect(headers).toEqual([
      expect.objectContaining({ Authorization: "Bearer first-fixture-token" }),
      expect.objectContaining({ Authorization: "Bearer refreshed-fixture-token" }),
      { accept: "application/json", "x-aivo-surface": "mobile" },
    ]);
  });

  it("keeps web requests same-origin when no absolute API origin is configured", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_URL", "");
    const fetchMock = respond(200, {
      status: "success",
      data: { state: "not-enough-evidence", data: null },
    });
    vi.stubGlobal("fetch", fetchMock);
    const { fetchCareOverview, submitCareEvidence } = await client();

    await fetchCareOverview("learner-a");
    await submitCareEvidence("learner-a", contribution, { clientRequestId: "care-fixture-001" });

    expect(fetchMock.mock.calls[0]).toEqual([
      "/api/care/adaptive/learners/learner-a/overview",
      { headers: { accept: "application/json", "x-aivo-surface": "web" } },
    ]);
    expect(fetchMock.mock.calls[1][0]).toBe("/api/care/adaptive/learners/learner-a/evidence");
    expect(fetchMock.mock.calls[1][1]).toEqual({
      method: "POST",
      headers: { "content-type": "application/json", "x-aivo-surface": "web" },
      body: JSON.stringify({ ...contribution, clientRequestId: "care-fixture-001" }),
    });
  });

  it.each([401, 403])("keeps an HTTP %s overview unavailable rather than presenting empty data", async (status) => {
    vi.stubGlobal("fetch", respond(status, {
      status: "error",
      error: { code: status === 401 ? "UNAUTHENTICATED" : "FORBIDDEN" },
    }));
    const { fetchCareOverview } = await client();
    expect(await fetchCareOverview("learner-a")).toEqual({
      state: "unavailable",
      data: null,
      reason: "not-authorized",
    });
  });

  it("does not fabricate a successful contribution when the network fails", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Network unavailable"));
    vi.stubGlobal("fetch", fetchMock);
    const { submitCareEvidence } = await client();
    expect(await submitCareEvidence("learner-a", contribution, { clientRequestId: "care-fixture-001" })).toEqual({
      ok: false,
      state: "unavailable",
      reason: "network",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

