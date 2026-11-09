/** @vitest-environment jsdom */
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useResult } from "../useResult";

describe("useResult timeout", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("settles a never-resolving read as an error after its deadline", async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() =>
      useResult(() => new Promise<never>(() => {}), [], { timeoutMs: 500 }),
    );

    expect(result.current.status).toBe("loading");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(result.current.status).toBe("error");
  });
});
