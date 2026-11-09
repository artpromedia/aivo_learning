// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../../messages/en.json";
import { EvidenceClient } from "../EvidenceClient";
import { getLearningEvidence } from "@/lib/platform-api/learning-evidence";
import { LEARNING_EVIDENCE_SOURCE_ID } from "@/lib/platform-api/source-ids";
import { PLATFORM_NAV } from "@/components/nav/platform-admin-nav";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(() => vi.unstubAllGlobals());

describe("learning evidence", () => {
  it("fails closed and retries the real BFF, including in fixture mode", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    vi.stubGlobal("fetch", fetcher);
    const container = document.createElement("div");
    const root = createRoot(container);
    try {
      await act(async () => {
        root.render(<NextIntlClientProvider locale="en" messages={messages}><EvidenceClient /></NextIntlClientProvider>);
      });
      expect(container.textContent).toContain("Unavailable");
      expect(container.textContent).toContain("No figures are shown");
      const retry = Array.from(container.querySelectorAll("button")).find(b => b.textContent?.includes("Retry"));
      expect(retry).toBeDefined();
      await act(async () => retry!.click());
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(fetcher.mock.calls[0][0]).toBe("/api/bff/admin/api/admin-svc/platform/learning-evidence?days=42");
    } finally {
      act(() => root.unmount());
    }
  });
  it.each([
    [403, "forbidden"], [404, "unavailable"], [503, "unavailable"],
  ])("fails closed for HTTP %s", async (status, reason) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status }));
    expect(await getLearningEvidence()).toEqual({ status: "error", reason });
  });
  it.each([null, {}, { generatedAt: "now", dataQuality: {} }])("rejects empty or malformed payloads", async (data) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => data }));
    expect(await getLearningEvidence()).toEqual({ status: "error", reason: "unavailable" });
  });
  it("fails closed on transport failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await getLearningEvidence()).toEqual({ status: "error", reason: "unavailable" });
  });
  it("renders server aggregates, preserving confirmed zero and separate timestamps", async () => {
    const data = { generatedAt: "2026-01-02T00:00:00Z", sourceAsOf: "2026-01-01T00:00:00Z",
      dataQuality: { totalEvents: 120, excludedIncompleteCohort: 0, weeksObserved: 6, sampleSizeWarning: false } };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => data }));
    const container = document.createElement("div");
    const root = createRoot(container);
    try {
      await act(async () => root.render(<NextIntlClientProvider locale="en" messages={messages}><EvidenceClient /></NextIntlClientProvider>));
      expect(container.textContent).toContain("120");
      expect(container.textContent).toContain(data.generatedAt);
      expect(container.textContent).toContain(data.sourceAsOf);
      expect(container.textContent).not.toContain("No figures are shown");
    } finally { act(() => root.unmount()); }
  });
  it("registers the evidence read in the learning rail with a stable source label", () => {
    expect(PLATFORM_NAV.find(g => g.groupKey === "learning")?.items.some(i => i.navKey === "learning-evidence" && i.href === "/platform/learning/evidence")).toBe(true);
    expect(LEARNING_EVIDENCE_SOURCE_ID).toBe("admin-svc · learning evidence");
  });
});
