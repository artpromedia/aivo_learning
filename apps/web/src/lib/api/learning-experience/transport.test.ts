import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../wire/base", () => ({
  apiUrl: (path: string) => path,
  authHeaders: () => ({ "x-session": "session" }),
}));

import { lxCall, newIdempotencyKey } from "./transport";

const fetchMock = vi.fn();

function respond(status: number, body: unknown) {
  fetchMock.mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("lxCall", () => {
  it.each([
    [404, "unavailable"],
    [501, "unavailable"],
    [503, "unavailable"],
    [401, "forbidden"],
    [403, "forbidden"],
    [409, "conflict"],
    [410, "expired"],
    [422, "invalid"],
    [500, "unavailable"],
  ] as const)("maps HTTP %i to %s and preserves the response body", async (status, kind) => {
    const body = { error: "version_conflict", current: { version: 2 } };
    respond(status, body);

    const result = await lxCall("/test");

    expect(result).toMatchObject({ ok: false, kind, status, body });
  });

  it("maps a disabled feature and an unknown contract version to unavailable", async () => {
    respond(200, { error: "feature_disabled" });
    expect(await lxCall("/test")).toMatchObject({ ok: false, kind: "unavailable", status: 200 });

    respond(200, { contractVersion: "lx.v2" });
    expect(await lxCall("/test")).toMatchObject({ ok: false, kind: "unavailable", status: 200 });
  });

  it("unwraps successful envelopes and sends credentials with JSON headers", async () => {
    respond(200, { status: "success", data: { answer: 42 }, contractVersion: "lx.v1" });

    expect(await lxCall<{ answer: number }>("/test")).toEqual({ ok: true, data: { answer: 42 } });
    expect(fetchMock).toHaveBeenCalledWith("/test", expect.objectContaining({
      credentials: "include",
      headers: expect.objectContaining({ accept: "application/json", "x-session": "session" }),
    }));
  });

  it("sends a stable idempotency key for a write retry", async () => {
    respond(200, { saved: true });
    const key = newIdempotencyKey();
    await lxCall("/test", { method: "POST", body: { value: 1 }, idempotencyKey: key });
    await lxCall("/test", { method: "POST", body: { value: 1 }, idempotencyKey: key });

    expect(fetchMock.mock.calls.map(([, init]) => (init as RequestInit).headers)).toEqual([
      expect.objectContaining({ "Idempotency-Key": key, "content-type": "application/json" }),
      expect.objectContaining({ "Idempotency-Key": key, "content-type": "application/json" }),
    ]);
  });

  it("generates idempotency keys for writes and maps fetch failures to offline", async () => {
    respond(200, {});
    await lxCall("/test", { method: "DELETE" });
    const headers = fetchMock.mock.calls[0][1].headers as Record<string, string>;
    expect(headers["Idempotency-Key"]).toMatch(/^[0-9a-f-]{36}$/i);

    fetchMock.mockRejectedValueOnce(new TypeError("network unavailable"));
    expect(await lxCall("/test")).toMatchObject({ ok: false, kind: "offline", status: null });
  });

  it("returns offline without attempting a request when the browser is offline", async () => {
    vi.stubGlobal("navigator", { onLine: false });

    expect(await lxCall("/test")).toMatchObject({ ok: false, kind: "offline", status: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
