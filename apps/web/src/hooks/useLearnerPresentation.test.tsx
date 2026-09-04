// @vitest-environment jsdom
/**
 * useLearnerPresentation, the D0 client seam.
 *
 * The locks:
 *  1. A pending, failed or forbidden profile read NEVER resolves to the least
 *     supported presentation. There is no "standard" and no numeric level on
 *     any failure path.
 *  2. A successful read persists the non-clinical envelope, and the next
 *     mount degrades to cached_safe with THAT profile instead of
 *     safe_unknown.
 *  3. The envelope holds four fields and no clinical data.
 *  4. Every storage access is guarded: a throwing localStorage cannot break a
 *     learner surface.
 *  5. safe_unknown runs at the 72px, zero-motion density floor.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { learnerPresentationCacheKey } from "@aivo/learner-ui/presentation";
import type { Learner, Result } from "@/lib/contracts/types";

const getLearner = vi.fn<(id: string) => Promise<Result<Learner | undefined>>>();
vi.mock("@/lib/api", () => ({ getLearner: (id: string) => getLearner(id) }));

const tracked: { name: string; props: Record<string, unknown> }[] = [];
vi.mock("@/lib/learner-analytics", () => ({
  trackLearnerEvent: (name: string, props: Record<string, unknown>) => {
    tracked.push({ name, props });
  },
}));

const { useLearnerPresentation } = await import("./useLearnerPresentation");

type Handle = ReturnType<typeof useLearnerPresentation>;

let root: Root | null = null;
let host: HTMLElement;

function Probe({ learnerId, onHandle }: { learnerId: string; onHandle: (h: Handle) => void }) {
  const handle = useLearnerPresentation(learnerId);
  onHandle(handle);
  return <span data-testid="mode">{handle.resolution.mode}</span>;
}

async function mount(learnerId = "learner-1"): Promise<{ handle: () => Handle; el: HTMLElement }> {
  let latest: Handle | null = null;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<Probe learnerId={learnerId} onHandle={(h) => (latest = h)} />);
  });
  return { handle: () => latest as unknown as Handle, el: host };
}

function learner(level: 1 | 2 | 3 | 4 | 5, gradeBand = "3-5"): Learner {
  return {
    id: "learner-1",
    firstName: "Sam",
    lastName: "R",
    age: 9,
    gradeBand,
    functioningLevel: level,
    status: "active",
    streakDays: 0,
    hasIep: false,
    guardianIds: [],
  } as unknown as Learner;
}

beforeEach(() => {
  window.localStorage.clear();
  tracked.length = 0;
  getLearner.mockReset();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  host?.remove();
});

describe("a successful read", () => {
  it("resolves to the read profile and persists the non-clinical envelope", async () => {
    getLearner.mockResolvedValue({ status: "success", data: learner(4, "6-8") });
    const { handle } = await mount();
    expect(handle().resolution.state).toBe("known");
    expect(handle().resolution.mode).toBe("non_verbal");

    const raw = window.localStorage.getItem(learnerPresentationCacheKey("learner-1"));
    expect(raw).not.toBeNull();
    const envelope = JSON.parse(raw as string) as Record<string, unknown>;
    expect(Object.keys(envelope).sort()).toEqual(
      ["ageBand", "cachedAt", "profile", "schemaVersion"].sort(),
    );
    expect(envelope.profile).toBe("non_verbal");
    // No numeric level, no clinical field, ever.
    expect(JSON.stringify(envelope)).not.toContain("functioningLevel");
    expect(JSON.stringify(envelope)).not.toMatch(/iep|diagnos|assessment/i);
  });
});

describe("a failed read", () => {
  it("resolves to safe_unknown, never to the least supported presentation", async () => {
    getLearner.mockResolvedValue({
      status: "error",
      error: { code: "NETWORK", message: "Network error" },
    });
    const { handle, el } = await mount();
    expect(handle().resolution.state).toBe("safe_unknown");
    expect(handle().resolution.mode).toBe("safe_unknown");
    expect(handle().resolution.profile).toBeNull();
    expect(el.textContent).not.toContain("standard");
  });

  it("runs at the safe density floor: 72px targets and zero motion", async () => {
    getLearner.mockResolvedValue({ status: "error", error: { code: "NETWORK", message: "x" } });
    const { handle } = await mount();
    expect(handle().density.hitTarget).toBeGreaterThanOrEqual(72);
    expect(handle().density.motionBudget).toBe(0);
    expect(handle().density.showSecondary).toBe(false);
    const p = handle().homePresentation();
    expect(p.recCount).toBe(0);
    expect(p.showJourney).toBe(false);
    expect(p.mode).toBe("safe_unknown");
  });

  it("degrades to the cached profile when a fresh envelope is on the device", async () => {
    window.localStorage.setItem(
      learnerPresentationCacheKey("learner-1"),
      JSON.stringify({
        schemaVersion: 1,
        profile: "low_verbal",
        ageBand: "g68",
        cachedAt: new Date().toISOString(),
      }),
    );
    getLearner.mockResolvedValue({ status: "error", error: { code: "NETWORK", message: "x" } });
    const { handle } = await mount();
    expect(handle().resolution.state).toBe("cached_safe");
    expect(handle().resolution.mode).toBe("low_verbal");
    expect(handle().ageBand).toBe("g68");
  });

  it("ignores a corrupt or older-schema cached value", async () => {
    window.localStorage.setItem(learnerPresentationCacheKey("learner-1"), "{not json");
    getLearner.mockResolvedValue({ status: "error", error: { code: "NETWORK", message: "x" } });
    const { handle } = await mount();
    expect(handle().resolution.mode).toBe("safe_unknown");
  });

  it("reports the failure and the resolution without leaking a reason string", async () => {
    getLearner.mockResolvedValue({
      status: "error",
      error: { code: "SVC_500", message: "boom" },
    });
    await mount();
    const failed = tracked.find((e) => e.name === "profile_read_failed");
    expect(failed?.props.reason).toBe("server");
    expect(tracked.some((e) => e.name === "safe_unknown_entered")).toBe(true);
    const resolution = tracked.find((e) => e.name === "profile_resolution");
    expect(resolution?.props.state).toBe("safe_unknown");
    expect(JSON.stringify(tracked)).not.toContain("boom");
  });
});

describe("an authoritative refusal", () => {
  it("resolves to unavailable and ignores the cache", async () => {
    window.localStorage.setItem(
      learnerPresentationCacheKey("learner-1"),
      JSON.stringify({
        schemaVersion: 1,
        profile: "standard",
        ageBand: "g35",
        cachedAt: new Date().toISOString(),
      }),
    );
    getLearner.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden" },
    });
    const { handle } = await mount();
    expect(handle().resolution.state).toBe("unavailable");
    expect(handle().resolution.mode).toBe("safe_unknown");
    expect(handle().resolution.profile).toBeNull();
  });
});

describe("storage hostility", () => {
  it("survives a localStorage that throws on every access", async () => {
    const original = Object.getOwnPropertyDescriptor(window, "localStorage");
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("storage disabled");
      },
    });
    try {
      getLearner.mockResolvedValue({ status: "success", data: learner(1) });
      const { handle } = await mount();
      expect(handle().resolution.state).toBe("known");
      expect(handle().resolution.mode).toBe("standard");
    } finally {
      if (original) Object.defineProperty(window, "localStorage", original);
    }
  });
});

describe("a read that succeeds without a usable level", () => {
  it("does not become standard by default", async () => {
    getLearner.mockResolvedValue({ status: "success", data: undefined });
    const { handle } = await mount();
    expect(handle().resolution.mode).toBe("safe_unknown");
    expect(handle().resolution.profile).toBeNull();
  });
});
