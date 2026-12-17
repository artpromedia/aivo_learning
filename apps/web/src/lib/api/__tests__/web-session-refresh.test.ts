import { afterEach, describe, expect, it, vi } from "vitest";
import { getParentOnboardingContext } from "../index";
import { currentUnauthorizedHandler, refreshWebSession } from "../wire/base";

const json = (status: number, body: unknown) =>
  ({ status, ok: status >= 200 && status < 300, json: vi.fn().mockResolvedValue(body) }) as unknown as Response;
const unauthenticated = () => json(401, { status: "error", error: { code: "UNAUTHENTICATED", message: "Sign in" } });
const isBridge = (url: unknown) => String(url) === "/api/auth/clerk/session";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("web 401 recovery through the Clerk session bridge", () => {
  it("is only the default handler in a browser", () => {
    expect(currentUnauthorizedHandler()).toBeNull();
    vi.stubGlobal("window", {});
    expect(currentUnauthorizedHandler()).toBe(refreshWebSession);
  });

  it("an expired session cookie is re-minted once and the call retried once", async () => {
    vi.stubGlobal("window", {});
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(unauthenticated())
      .mockResolvedValueOnce(json(200, { next: "/parent" }))
      .mockResolvedValueOnce(json(200, { status: "success", data: { ok: true } }));
    vi.stubGlobal("fetch", fetchMock);
    const r = await getParentOnboardingContext();
    expect(r.status).toBe("success");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(isBridge(fetchMock.mock.calls[1][0])).toBe(true);
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: "POST", credentials: "same-origin" });
  });

  it("a failed refresh returns the original 401 without retrying", async () => {
    vi.stubGlobal("window", {});
    const fetchMock = vi.fn((url: unknown) =>
      Promise.resolve(isBridge(url) ? json(401, { error: "unauthorized" }) : unauthenticated()),
    );
    vi.stubGlobal("fetch", fetchMock);
    const r = await getParentOnboardingContext();
    expect(r.status === "error" && r.error?.code).toBe("UNAUTHENTICATED");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("concurrent 401s share one refresh", async () => {
    vi.stubGlobal("window", {});
    let release!: (r: Response) => void;
    const bridge = new Promise<Response>((resolve) => (release = resolve));
    const fetchMock = vi.fn((url: unknown) => (isBridge(url) ? bridge : Promise.resolve(unauthenticated())));
    vi.stubGlobal("fetch", fetchMock);
    const both = Promise.all([refreshWebSession(), refreshWebSession()]);
    release(json(200, {}));
    expect(await both).toEqual([true, true]);
    expect(fetchMock.mock.calls.filter(([url]) => isBridge(url))).toHaveLength(1);
  });
});
