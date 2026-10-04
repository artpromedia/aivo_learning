import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { viaServiceWrite } from "../transport";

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
});
