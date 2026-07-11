/**
 * Learner-reachable writes must fail honestly — even in fixture/demo mode.
 *
 * These functions once fabricated success when their backing service was
 * unconfigured/unreachable and NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK was on
 * (fake READY homework, {purchased:true}, invented XP totals, 0-score quiz
 * "results", "we told your grown-up" with no request created). A learner
 * cannot tell an invented confirmation from a real one, so the fixture
 * fallback for a WRITE must be a typed error, never ok(...).
 *
 * Static companion: scripts/check-api-no-fabricated-success.mjs (lint gate).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Result } from "@/lib/contracts/types";
import * as api from "@/lib/api";

const CASES: { name: string; call: () => Promise<Result<unknown>>; code: string }[] = [
  { name: "uploadHomework", call: () => api.uploadHomework("l1", { textInput: "2+2" }), code: "TUTOR_SERVICE_UNCONFIGURED" },
  { name: "purchaseShopItem", call: () => api.purchaseShopItem("l1", "hat-1", "coins"), code: "ENGAGEMENT_SERVICE_UNCONFIGURED" },
  { name: "awardXp", call: () => api.awardXp("l1", "lesson_completed", 12), code: "ENGAGEMENT_SERVICE_UNCONFIGURED" },
  { name: "logBreak", call: () => api.logBreak("l1", "breathing", 60), code: "ENGAGEMENT_SERVICE_UNCONFIGURED" },
  { name: "requestParentUpgrade", call: () => api.requestParentUpgrade("l1", { tutorKey: "nova" }), code: "BILLING_SERVICE_UNCONFIGURED" },
  { name: "submitQuiz", call: () => api.submitQuiz("q1", { answers: [] }), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "requestPinHelp", call: () => api.requestPinHelp("l1"), code: "FAMILY_SERVICE_UNAVAILABLE" },
];

describe("learner-reachable writes fail honestly in fixture mode", () => {
  const originalFlag = process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK = "1";
    fetchMock = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalFlag === undefined) delete process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK;
    else process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK = originalFlag;
  });

  for (const { name, call, code } of CASES) {
    it(`${name} returns a typed error (never fabricated success) when the service is unreachable`, async () => {
      const r = await call();
      expect(fetchMock).toHaveBeenCalled();
      expect(r.status).toBe("error");
      expect(r.error?.code).toBe(code);
      expect((r as { data?: unknown }).data).toBeUndefined();
    });
  }

  it("uploadHomework stays honest with fixture mode OFF too (transport-level error)", async () => {
    delete process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK;
    const r = await api.uploadHomework("l1", { textInput: "2+2" });
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("SERVICE_UNREACHABLE");
  });
});
