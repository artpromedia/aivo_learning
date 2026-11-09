import { describe, it, expect, vi, afterEach } from "vitest";
import { markNotificationRead } from "./index";

/**
 * F-48 — markNotificationRead must POST to the comms-svc mark-read route through the
 * BFF proxy with the caller's ids (or { all: true }) and adapt the service's
 * { status, updated } body into the Result envelope. We mock global.fetch so the
 * test asserts the exact request shape without a running service.
 */
afterEach(() => {
  vi.restoreAllMocks();
});

type FetchArgs = [input: unknown, init?: { method?: string; body?: unknown }];

function mockFetchOk(body: unknown): { calls: FetchArgs[] } {
  const calls: FetchArgs[] = [];
  const fetchMock = vi.fn(async (input: unknown, init?: { method?: string; body?: unknown }) => {
    calls.push([input, init]);
    return { ok: true, status: 200, json: async () => body } as unknown as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return { calls };
}

describe("markNotificationRead", () => {
  it("POSTs specific ids to the comms mark-read BFF route and adapts the response", async () => {
    const { calls } = mockFetchOk({ status: "ok", updated: 2 });

    const res = await markNotificationRead(["n1", "n2"]);

    expect(res.status).toBe("success");
    if (res.status === "success") expect(res.data?.updated).toBe(2);

    expect(calls).toHaveLength(1);
    const [url, init] = calls[0];
    expect(String(url)).toBe("/api/bff/comms/api/comms/in-app-notifications/mark-read");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ ids: ["n1", "n2"] });
  });

  it("sends { all: true } when marking the whole inbox read", async () => {
    const { calls } = mockFetchOk({ status: "ok", updated: 5 });

    const res = await markNotificationRead({ all: true });

    expect(res.status).toBe("success");
    if (res.status === "success") expect(res.data?.updated).toBe(5);
    const [, init] = calls[0];
    expect(JSON.parse(String(init?.body))).toEqual({ all: true });
  });

  it("surfaces a service error (no silent success) when the route 4xxs", async () => {
    const fetchMock = vi.fn(async () =>
      ({ ok: false, status: 400, json: async () => ({ error: "Provide ids[] or { all: true }" }) }) as unknown as Response,
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await markNotificationRead([]);
    expect(res.status).toBe("error");
  });
});
