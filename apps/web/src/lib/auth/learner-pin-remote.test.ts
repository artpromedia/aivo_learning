import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { importLearnerPinRemote, verifyLearnerPinRemote } from "./learner-pin-remote";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("learner PIN identity delegation", () => {
  it("returns unconfigured only when IDENTITY_SVC_URL is absent", async () => {
    vi.stubEnv("IDENTITY_SVC_URL", "");
    expect(await verifyLearnerPinRemote("learner-1", "1234")).toEqual({
      status: "unconfigured",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts INTERNAL_SERVICE_TOKEN as the canonical service credential", async () => {
    vi.stubEnv("IDENTITY_SVC_URL", "https://identity.example.test");
    vi.stubEnv("INTERNAL_SERVICE_TOKEN", "token-only-secret");
    vi.stubEnv("INTERNAL_SERVICE_KEY", "");
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          learner: {
            id: "learner-1",
            tenantId: "tenant-1",
            name: "Mia",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const result = await verifyLearnerPinRemote("learner-1", "1234");
    expect(result).toEqual({
      status: "ok",
      learnerId: "learner-1",
      tenantId: "tenant-1",
      name: "Mia",
    });

    const init = fetchMock.mock.calls[0]?.[1];
    const headers = new Headers(init?.headers);
    expect(headers.get("x-internal-key")).toBe("token-only-secret");
  });

  it("does not reinterpret an identity 503 as permission to use the local PIN store", async () => {
    vi.stubEnv("IDENTITY_SVC_URL", "https://identity.example.test");
    vi.stubEnv("INTERNAL_SERVICE_KEY", "shared-secret");
    fetchMock.mockResolvedValue(new Response(null, { status: 503 }));

    expect(await verifyLearnerPinRemote("learner-1", "1234")).toEqual({
      status: "unreachable",
    });
  });

  it("treats an internal service-key rejection as dependency unavailability, not a wrong PIN", async () => {
    vi.stubEnv("IDENTITY_SVC_URL", "https://identity.example.test");
    vi.stubEnv("INTERNAL_SERVICE_KEY", "stale-shared-secret");
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    );

    expect(await verifyLearnerPinRemote("learner-1", "1234")).toEqual({
      status: "unreachable",
    });
  });

  it("keeps a genuine learner credential rejection as invalid", async () => {
    vi.stubEnv("IDENTITY_SVC_URL", "https://identity.example.test");
    vi.stubEnv("INTERNAL_SERVICE_KEY", "shared-secret");
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ ok: false, error: "invalid_pin" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    );

    expect(await verifyLearnerPinRemote("learner-1", "0000")).toEqual({
      status: "invalid",
    });
  });

  it("fails closed in production when no internal service credential is configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("IDENTITY_SVC_URL", "https://identity.example.test");
    vi.stubEnv("INTERNAL_SERVICE_TOKEN", "");
    vi.stubEnv("INTERNAL_SERVICE_KEY", "");

    expect(await verifyLearnerPinRemote("learner-1", "1234")).toEqual({
      status: "unreachable",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("applies the same fail-closed semantics to one-time PIN imports", async () => {
    vi.stubEnv("IDENTITY_SVC_URL", "https://identity.example.test");
    vi.stubEnv("INTERNAL_SERVICE_KEY", "shared-secret");
    fetchMock.mockResolvedValue(new Response(null, { status: 503 }));

    expect(await importLearnerPinRemote("learner-1", "scrypt$salt$hash")).toEqual({
      status: "unreachable",
    });
  });
});
