import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cancelInvitation, removeCaseload } from "../access";

describe("access body-less DELETE requests", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: vi.fn().mockResolvedValue({ ok: true }),
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ["cancelling an invitation", () => cancelInvitation("invite-1")],
    ["removing a caseload entry", () => removeCaseload("caseload-1")],
  ])("%s omits content-type when there is no request body", async (_label, remove) => {
    await remove();

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(new Headers(init.headers).has("content-type")).toBe(false);
    expect(init.body).toBeUndefined();
  });
});
