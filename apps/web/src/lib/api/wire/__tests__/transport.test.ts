import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { viaService, viaServiceWrite } from "../transport";
import { setUnauthorizedHandler } from "../base";

function jsonResponse(body: unknown): Response {
  return {
    status: 200,
    ok: true,
    json: vi.fn().mockResolvedValue(body),
  } as unknown as Response;
}

describe("viaServiceWrite request headers", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue(jsonResponse({}));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("omits content-type and body for a body-less DELETE", async () => {
    await viaServiceWrite("family", "/team/member/1", { method: "DELETE" }, (wire) => wire, async () => {
      throw new Error("unexpected fallback");
    });

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const headers = new Headers(init.headers);
    expect(headers.has("content-type")).toBe(false);
    expect(init.body).toBeUndefined();
  });

  it("sets content-type and serializes an object body", async () => {
    await viaServiceWrite("family", "/team/member", { method: "POST", body: {} }, (wire) => wire, async () => {
      throw new Error("unexpected fallback");
    });

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const headers = new Headers(init.headers);
    expect(headers.get("content-type")).toBe("application/json");
    expect(init.body).toBe("{}");
  });

  it("does not allow caller headers to override accept", async () => {
    await viaServiceWrite(
      "family",
      "/team/member",
      { method: "POST", body: {}, headers: { accept: "text/plain" } },
      (wire) => wire,
      async () => {
        throw new Error("unexpected fallback");
      },
    );

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(new Headers(init.headers).get("accept")).toBe("application/json");
  });

  it("passes raw media bytes without JSON encoding", async () => {
    const file = new Blob(["image-bytes"], { type: "image/png" });
    await viaServiceWrite(
      "learning",
      "/api/learning/media/media-1/content",
      { method: "PUT", body: file, contentType: "image/png" },
      (wire) => wire,
      async () => {
        throw new Error("unexpected fallback");
      },
    );

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.body).toBe(file);
    expect(new Headers(init.headers).get("content-type")).toBe("image/png");
  });

  it("returns successful Result data for a no-content response", async () => {
    fetchMock.mockResolvedValueOnce({
      status: 204,
      ok: true,
      json: vi.fn().mockRejectedValue(new Error("no body")),
    } as unknown as Response);

    await expect(viaServiceWrite("learning", "/api/learning/co-learning/sessions/s/end", {
      method: "POST",
    }, () => null, async () => {
      throw new Error("unexpected fallback");
    })).resolves.toEqual({ status: "success", data: null });
  });
});


describe("BFF-shaped access-end errors", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("preserves access_revoked / relationship_not_found codes instead of collapsing to SVC_<status>", async () => {
    const { viaService } = await import("../transport");
    for (const [status, code] of [
      [401, "access_revoked"],
      [403, "relationship_not_found"],
      [403, "learner_not_permitted"],
    ] as const) {
      fetchMock.mockResolvedValue({
        status,
        ok: false,
        json: vi.fn().mockResolvedValue({ code, message: `${code} body` }),
      } as unknown as Response);
      const r = await viaService("family", "/learners/l-1/brain/lens", (w) => w, async () => {
        throw new Error("unexpected fallback");
      });
      expect(r.status).toBe("error");
      expect((r as { error?: { code?: string } }).error?.code).toBe(code);
    }
  });
});

describe("learning-experience error envelopes", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const body = {
    error: {
      code: "revision_conflict",
      message: "do not render this",
      retryable: false,
      currentVersion: { revisionId: "theirs" },
      recovery: { actions: ["reconcile"] },
    },
  };

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue({
      status: 409,
      ok: false,
      json: vi.fn().mockResolvedValue(body),
    } as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ["read", () => viaService("learning", "/api/learning/projects/p", (wire) => wire, async () => { throw new Error("unexpected fallback"); }, { contractErrors: true })],
    ["write", () => viaServiceWrite("learning", "/api/learning/projects/p", { method: "POST", body: {}, contractErrors: true }, (wire) => wire, async () => { throw new Error("unexpected fallback"); })],
  ])("preserves the nested code and conflict details for a %s", async (_kind, request) => {
    const result = await request();
    expect(result).toMatchObject({
      status: "error",
      error: {
        code: "revision_conflict",
        details: {
          retryable: false,
          currentVersion: { revisionId: "theirs" },
          recovery: { actions: ["reconcile"] },
          body,
        },
      },
    });
    expect((result as { error?: { message?: string } }).error?.message).not.toBe("do not render this");
  });
});

describe("opt-in contract error parsing", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue({
      status: 409,
      ok: false,
      json: vi.fn().mockResolvedValue({ error: { code: "revision_conflict" } }),
    } as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ["read", () => viaService("legacy", "/items/1", (wire) => wire, async () => { throw new Error("unexpected fallback"); })],
    ["write", () => viaServiceWrite("legacy", "/items/1", { method: "POST", body: {} }, (wire) => wire, async () => { throw new Error("unexpected fallback"); })],
  ])("keeps SVC_409 for a non-opted-in %s caller", async (_kind, request) => {
    const result = await request();
    expect(result).toMatchObject({ status: "error", error: { code: "SVC_409" } });
  });
});

describe("RT-27: 401 recovery through the unauthorized handler", () => {
  const unauthorized = () => ({ status: 401, ok: false, json: vi.fn().mockResolvedValue({}) }) as unknown as Response;
  afterEach(() => {
    setUnauthorizedHandler(null);
    vi.unstubAllGlobals();
  });
  const fail = async () => { throw new Error("unexpected fallback"); };

  it("401 → refresh → 200 runs exactly one refresh and succeeds (read and write)", async () => {
    const refresh = vi.fn().mockResolvedValue(true);
    setUnauthorizedHandler(refresh);
    const fetchMock = vi.fn().mockResolvedValueOnce(unauthorized()).mockResolvedValueOnce(jsonResponse({ ok: 1 }));
    vi.stubGlobal("fetch", fetchMock);
    const r = await viaService("family", "/x", (w) => w, fail);
    expect(r.status).toBe("success");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const writeFetch = vi.fn().mockResolvedValueOnce(unauthorized()).mockResolvedValueOnce(jsonResponse({}));
    vi.stubGlobal("fetch", writeFetch);
    const w = await viaServiceWrite("family", "/x", { method: "POST", body: {} }, (x) => x, fail);
    expect(w.status).toBe("success");
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(writeFetch).toHaveBeenCalledTimes(2);
  });

  it("401 → failed refresh returns SVC_401 with no second request", async () => {
    const refresh = vi.fn().mockResolvedValue(false);
    setUnauthorizedHandler(refresh);
    const fetchMock = vi.fn().mockResolvedValue(unauthorized());
    vi.stubGlobal("fetch", fetchMock);
    const r = await viaService("family", "/x", (w) => w, fail);
    expect(r.status).toBe("error");
    expect(r.status === "error" && r.error?.code).toBe("SVC_401");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("a retried request that 401s again is not retried a second time", async () => {
    const refresh = vi.fn().mockResolvedValue(true);
    setUnauthorizedHandler(refresh);
    const fetchMock = vi.fn().mockResolvedValue(unauthorized());
    vi.stubGlobal("fetch", fetchMock);
    const r = await viaService("family", "/x", (w) => w, fail);
    expect(r.status === "error" && r.error?.code).toBe("SVC_401");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("with no handler set a 401 behaves as today", async () => {
    const fetchMock = vi.fn().mockResolvedValue(unauthorized());
    vi.stubGlobal("fetch", fetchMock);
    const r = await viaService("family", "/x", (w) => w, fail);
    expect(r.status === "error" && r.error?.code).toBe("SVC_401");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
