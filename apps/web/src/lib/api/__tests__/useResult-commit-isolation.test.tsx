// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useResult, type UseResultState } from "../useResult";
import type { Result } from "../../contracts/types";

afterEach(cleanup);

it.each(["identity", "dependency", "disabled"] as const)(
  "hides settled data on the first commit after a change in %s",
  async (mode) => {
    const reads: Array<(value: Result<string>) => void> = [];
    const fetcher = vi.fn(() => new Promise<Result<string>>((resolve) => reads.push(resolve)));
    const frames: UseResultState<string>[] = [];
    function Probe({ second }: { second: boolean }) {
      const value = useResult(fetcher, [mode === "dependency" && second], {
        identity: mode === "identity" && second ? "bo" : "ada",
        enabled: mode !== "disabled" || !second,
      });
      // Capture each commit, including the one before passive effects run.
      useLayoutEffect(() => { frames.push(value); });
      return null;
    }
    const view = render(<Probe second={false} />);
    await act(async () => reads[0]!({ status: "success", data: "Ada" }));
    expect(frames.at(-1)?.data).toBe("Ada");
    act(() => frames.at(-1)!.reload());
    expect(frames.at(-1)).toMatchObject({ status: "success", data: "Ada", isFetching: true });
    const staleReload = frames.at(-1)!.reload;
    frames.length = 0;
    view.rerender(<Probe second />);
    expect(frames.length).toBeGreaterThan(0);
    act(() => staleReload());
    expect(fetcher).toHaveBeenCalledTimes(mode === "disabled" ? 2 : 3);
    await act(async () => reads[1]!({ status: "success", data: "Late Ada" }));
    for (const frame of frames) {
      expect(frame.status).toBe("loading");
      expect(frame.data).toBeUndefined();
      expect(frame.isFetching).toBe(mode !== "disabled");
    }
    if (mode === "disabled") {
      expect(fetcher).toHaveBeenCalledTimes(2);
    } else {
      await act(async () => reads[2]!({ status: "success", data: "Bo" }));
      expect(frames.at(-1)?.data).toBe("Bo");
    }
  },
);
