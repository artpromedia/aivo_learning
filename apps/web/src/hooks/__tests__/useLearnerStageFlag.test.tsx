// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLearnerStageFlag } from "../useLearnerStageFlag";

function Probe({ initial, identityKey }: { initial: boolean; identityKey: string }) {
  const enabled = useLearnerStageFlag(initial, identityKey);
  return <div data-testid="flag-value">{String(enabled)}</div>;
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function mount(initial: boolean, identityKey = "learner-1") {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<Probe initial={initial} identityKey={identityKey} />);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

const value = () => container?.querySelector('[data-testid="flag-value"]')?.textContent;

describe("useLearnerStageFlag stability", () => {
  it("keeps initial true when the poll fetch rejects", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network offline")));
    await mount(true);
    expect(value()).toBe("true");
  });

  it("keeps initial true on a non-OK HTTP response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({}) }),
    );
    await mount(true);
    expect(value()).toBe("true");
  });

  it("turns off when the server returns an explicit { learnerStageV1: false }", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ learnerStageV1: false }),
      }),
    );
    await mount(true);
    expect(value()).toBe("false");
  });

  it("retains the last known true across a transient failure on the 30s poll", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ learnerStageV1: true }),
      })
      .mockRejectedValueOnce(new Error("temporary timeout"));
    vi.stubGlobal("fetch", fetchMock);
    await mount(false);
    expect(value()).toBe("true");
    await act(async () => {
      vi.advanceTimersByTime(30_000);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(value()).toBe("true");
  });
});
