// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useNow } from "./DataFreshnessBadge";

describe("useNow", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("ticks the displayed clock every 30 seconds", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-26T12:00:00Z"));
    const { result } = renderHook(() => useNow());
    expect(result.current.toISOString()).toBe("2026-10-26T12:00:00.000Z");
    act(() => vi.advanceTimersByTime(30_000));
    expect(result.current.toISOString()).toBe("2026-10-26T12:00:30.000Z");
  });
});
