import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bffMutate } from "@/lib/platform-api/client";

/**
 * Step-up marker contract (command-center follow-up). The fleet's step-up
 * refusals are inconsistent on the wire:
 *
 *   · most admin-svc routes:  401 { error: "step_up_required" }        (no code)
 *   · evidence routes:        401/403 { error, code: "step_up_required" }
 *   · legacy shape:           401 { code: "STEP_UP_REQUIRED" }          (uppercase)
 *
 * bffMutate must normalize EVERY variant to the `step_up_required` Result so
 * useStepUp opens the dialog — matching `code` OR `error`, case-insensitively,
 * on any error status. A 403 refusal whose human text drifts must keep opening
 * the dialog via `code`; ordinary 401s/403s without the marker must not.
 */
function mockFetchOnce(status: number, body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })),
  );
}

describe("bffMutate step-up marker normalization", () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.unstubAllGlobals());

  it("401 with error-only marker (feature flags / config / suspend / seat-limit shape)", async () => {
    mockFetchOnce(401, { error: "step_up_required", scope: "config:update" });
    expect(await bffMutate("PATCH", "admin/x", {})).toEqual({ status: "error", error: "step_up_required", httpStatus: 401, scope: "config:update" });
  });

  it("401 with code-only marker, legacy uppercase", async () => {
    mockFetchOnce(401, { code: "STEP_UP_REQUIRED", error: "Step-up rejected" });
    expect(await bffMutate("POST", "admin/x", {})).toEqual({ status: "error", error: "step_up_required", httpStatus: 401 });
  });

  it("403 invalid/expired-token refusal (evidence shape) still opens the dialog", async () => {
    mockFetchOnce(403, { error: "step_up_required", code: "step_up_required", scope: "data:export", reason: "expired" });
    expect(await bffMutate("POST", "admin/x", {})).toEqual({ status: "error", error: "step_up_required", httpStatus: 403, scope: "data:export" });
  });

  it("403 whose human error text drifts keeps working via code", async () => {
    mockFetchOnce(403, { error: "Step-up rejected", code: "step_up_required" });
    expect(await bffMutate("POST", "admin/x", {})).toEqual({ status: "error", error: "step_up_required", httpStatus: 403 });
  });

  it("a plain 401 without the marker stays an opaque HTTP_401", async () => {
    mockFetchOnce(401, { error: "invalid_token" });
    expect(await bffMutate("POST", "admin/x", {})).toEqual({ status: "error", error: "HTTP_401", httpStatus: 401 });
  });

  it("retains registered operation and scope hints without overriding the call site", async () => {
    mockFetchOnce(401, { error: "step_up_required", code: "other", operation: "integration.provider.create", scope: "config:update" });
    expect(await bffMutate("POST", "admin/x", {})).toMatchObject({
      error: "step_up_required", operation: "integration.provider.create", scope: "config:update",
    });
  });

  it("preserves the existing SESSION_EXPIRED handling instead of requesting elevation", async () => {
    mockFetchOnce(401, { error: "session_expired", code: "SESSION_EXPIRED" });
    expect(await bffMutate("POST", "admin/x", {})).toEqual({ status: "error", error: "SESSION_EXPIRED", httpStatus: 401 });
  });

  it("a plain 403 without the marker surfaces the backend's real reason", async () => {
    mockFetchOnce(403, { error: "forbidden", code: "forbidden" });
    const res = await bffMutate("POST", "admin/x", {});
    expect(res).toMatchObject({ status: "error", error: "forbidden", httpStatus: 403 });
  });
});
