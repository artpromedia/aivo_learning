/**
 * Canonical IEP plane client — transport contract tests. These exercise
 * `callCanonical` (private) indirectly through the exported functions,
 * against a stubbed `fetch` standing in for
 * app/api/iep-canonical/[...path]/route.ts, so they cover exactly what a
 * screen sees for each proxy outcome: flag-off, a typed 410, a raw iep-svc
 * error shape, and a plain successful passthrough.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  getVersion,
  isCanonicalNotEnabled,
  isCanonicalRetired,
  listLearnerPlans,
} from "./iepCanonical";

afterEach(() => {
  vi.restoreAllMocks();
});

function stubFetch(status: number, body: unknown, ok = status >= 200 && status < 300) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok, status, json: async () => body }) as unknown as Response),
  );
}

describe("callCanonical — flag-off honest state", () => {
  it("maps the proxy's 403 IEP_CANONICAL_NOT_ENABLED envelope to a recognizable error code", async () => {
    stubFetch(403, {
      status: "error",
      error: {
        code: "IEP_CANONICAL_NOT_ENABLED",
        message: "The canonical IEP plane is not enabled for this tenant yet.",
        ref: "AIVO-IEP-CANONICAL-OFF",
      },
    });
    const result = await listLearnerPlans("l1");
    expect(result.status).toBe("error");
    expect(isCanonicalNotEnabled(result.error)).toBe(true);
    expect(result.error?.message).toMatch(/not enabled/i);
  });

  it("isCanonicalNotEnabled is false for unrelated errors", () => {
    expect(isCanonicalNotEnabled({ code: "SVC_500" })).toBe(false);
    expect(isCanonicalNotEnabled(undefined)).toBe(false);
  });
});

describe("callCanonical — 410-aware error surface", () => {
  it("renders the retirement message for a 410 from the proxy's own envelope", async () => {
    stubFetch(410, { error: "iep-legacy-write-retired", canonical: "GET /api/iep/versions/v1", detail: "This route has been retired." });
    const result = await getVersion("v1");
    expect(result.status).toBe("error");
    expect(isCanonicalRetired(result.error)).toBe(true);
    expect(result.error?.code).toBe("IEP_CANONICAL_RETIRED");
    expect(result.error?.message).toBe("This route has been retired.");
  });

  it("still renders a distinct retirement message even with no body", async () => {
    stubFetch(410, null);
    const result = await getVersion("v1");
    expect(isCanonicalRetired(result.error)).toBe(true);
    expect(result.error?.message).toMatch(/retired/i);
  });

  it("a 410 never gets flattened into a generic SVC_410 code", async () => {
    stubFetch(410, { error: "Gone" });
    const result = await getVersion("v1");
    expect(result.error?.code).not.toBe("SVC_410");
    expect(result.error?.code).toBe("IEP_CANONICAL_RETIRED");
  });
});

describe("callCanonical — iep-svc raw error passthrough", () => {
  it("surfaces iep-svc's own { error, code } shape without a wrapper", async () => {
    stubFetch(403, { error: "Forbidden" });
    const result = await listLearnerPlans("l1");
    expect(result.status).toBe("error");
    expect(result.error?.message).toBe("Forbidden");
    expect(result.error?.code).toBe("SVC_403");
  });

  it("preserves a service-supplied error code when present", async () => {
    stubFetch(400, { error: "Learner has no school assignment.", code: "no_school_assignment" });
    const result = await listLearnerPlans("l1");
    expect(result.error?.code).toBe("no_school_assignment");
  });
});

describe("callCanonical — success passthrough", () => {
  it("returns the raw upstream body as data on 2xx", async () => {
    const plans = [{ id: "p1", learnerId: "l1", lifecycleState: "active", activeVersionId: "v1" }];
    stubFetch(200, plans);
    const result = await listLearnerPlans("l1");
    expect(result.status).toBe("success");
    expect(result.data).toEqual(plans);
  });

  it("network failure resolves to a typed unreachable error, never throws", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network down"); }));
    const result = await listLearnerPlans("l1");
    expect(result.status).toBe("error");
    expect(result.error?.code).toBe("SERVICE_UNREACHABLE");
  });
});
