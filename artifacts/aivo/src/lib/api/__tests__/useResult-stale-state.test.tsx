// @vitest-environment jsdom
/**
 * GL-F10 regression suite: stale async state may never win.
 *
 * The four defects this pins, all present in the previous 26-line hook:
 *
 *   1. `reload` dropped its own cleanup, so overlapping manual reloads raced
 *      and the SLOWER response overwrote the newer one.
 *   2. no `.catch()` — a rejection was an unhandled rejection and the hook
 *      sat in `loading` forever: a spinner with no error and no retry.
 *   3. nothing tied a request to the identity it was made for, so learner
 *      A's data could render under learner B after a switch.
 *   4. callers with nothing to fetch yet passed a promise that never settles
 *      (`new Promise<never>(() => {})`) in order to stay in loading.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useResult, type UseResultState } from "../useResult";
import type { Result } from "../../contracts/types";

let root: Root | null = null;
let host: HTMLDivElement | null = null;

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});

/** Mount a probe that exposes the hook's latest state to the test. */
function mount<T>(
  render: () => UseResultState<T>,
): { latest: () => UseResultState<T>; rerender: () => void } {
  let latest: UseResultState<T> | null = null;
  function Probe() {
    latest = render();
    return null;
  }
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(React.createElement(Probe)));
  return {
    latest: () => latest as UseResultState<T>,
    rerender: () => act(() => root!.render(React.createElement(Probe))),
  };
}

/** A promise whose settlement the test controls. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const ok = <T,>(data: T): Result<T> => ({ status: "success", data });

/** Let queued microtasks and the resulting React updates flush. */
async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("useResult — stale responses", () => {
  it("REGRESSION: a slow earlier reload cannot overwrite a newer response", async () => {
    const first = deferred<Result<string>>();
    const second = deferred<Result<string>>();
    const calls: number[] = [];
    let n = 0;
    const fetcher = () => {
      const i = n++;
      calls.push(i);
      return i === 0 ? first.promise : second.promise;
    };

    const probe = mount(() => useResult<string>(fetcher, []));
    // A manual reload while the first request is still in flight. Pre-fix the
    // reload's cleanup was discarded, so BOTH responses were written and the
    // last to arrive won.
    act(() => probe.latest().reload());

    // The newer request answers first...
    second.resolve(ok("second"));
    await flush();
    expect(probe.latest().data).toBe("second");

    // ...and the older one answers late. It must be dropped.
    first.resolve(ok("first"));
    await flush();
    expect(probe.latest().data).toBe("second");
    expect(calls).toEqual([0, 1]);
  });

  it("REGRESSION: an identity change discards the previous identity's in-flight response", async () => {
    const forLearnerA = deferred<Result<string>>();
    const forLearnerB = deferred<Result<string>>();
    let learner = "learner-a";
    const fetcher = () => (learner === "learner-a" ? forLearnerA.promise : forLearnerB.promise);

    let current = learner;
    function Probe() {
      // The caller keyed the request by identity rather than only by deps.
      const r = useResult<string>(fetcher, [], { identity: current });
      state = r;
      return null;
    }
    let state: UseResultState<string> | null = null;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => root!.render(React.createElement(Probe)));

    // Switch learners while A's request is still open.
    learner = "learner-b";
    current = "learner-b";
    act(() => root!.render(React.createElement(Probe)));
    // The switch resets to loading: B's data is not known yet, and A's must
    // not be shown under B.
    expect(state!.status).toBe("loading");

    // A's response lands after the switch. It belongs to nobody now.
    forLearnerA.resolve(ok("learner A private data"));
    await flush();
    expect(state!.data).toBeUndefined();
    expect(state!.status).toBe("loading");

    forLearnerB.resolve(ok("learner B data"));
    await flush();
    expect(state!.data).toBe("learner B data");
  });

  it("aborts the in-flight request when the identity changes", async () => {
    const seen: (AbortSignal | undefined)[] = [];
    const fetcher = (signal?: AbortSignal) => {
      seen.push(signal);
      return new Promise<Result<string>>(() => {});
    };
    let current = "t1";
    function Probe() {
      useResult<string>(fetcher, [], { identity: current });
      return null;
    }
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => root!.render(React.createElement(Probe)));
    // The fetcher is invoked in a microtask (which is what lets a
    // synchronous throw be normalized), so flush before inspecting.
    await flush();
    expect(seen).toHaveLength(1);
    expect(seen[0]?.aborted).toBe(false);

    current = "t2";
    act(() => root!.render(React.createElement(Probe)));
    // The first request's signal is aborted, so a fetcher that honours it
    // stops the HTTP work rather than just having its result ignored.
    expect(seen[0]?.aborted).toBe(true);
    await flush();
    expect(seen).toHaveLength(2);
    expect(seen[1]?.aborted).toBe(false);
  });

  it("drops a response that arrives after unmount", async () => {
    const d = deferred<Result<string>>();
    const probe = mount(() => useResult<string>(() => d.promise, []));
    act(() => root!.unmount());
    root = null;
    // Pre-fix this set state on an unmounted component; now the generation
    // bump in the effect cleanup discards it. No warning, no write.
    d.resolve(ok("late"));
    await flush();
    expect(probe.latest().data).toBeUndefined();
  });
});

describe("useResult — rejections", () => {
  it("REGRESSION: a rejected fetch becomes a retryable error, not a permanent spinner", async () => {
    const d = deferred<Result<string>>();
    const probe = mount(() => useResult<string>(() => d.promise, []));
    expect(probe.latest().status).toBe("loading");

    d.reject(new TypeError("Failed to fetch"));
    await flush();

    // Pre-fix: unhandled rejection, status stuck at "loading" forever.
    expect(probe.latest().status).toBe("error");
    expect(probe.latest().error?.message).toBe("Failed to fetch");
    expect(probe.latest().error?.code).toBe("client_TypeError");
    expect(typeof probe.latest().reload).toBe("function");
  });

  it("normalizes a fetcher that throws SYNCHRONOUSLY", async () => {
    const probe = mount(() =>
      useResult<string>(() => {
        throw new Error("boom");
      }, []),
    );
    await flush();
    expect(probe.latest().status).toBe("error");
    expect(probe.latest().error?.message).toBe("boom");
  });

  it("normalizes a non-Error rejection", async () => {
    const d = deferred<Result<string>>();
    const probe = mount(() => useResult<string>(() => d.promise, []));
    d.reject("just a string");
    await flush();
    expect(probe.latest().status).toBe("error");
    expect(probe.latest().error?.message).toBe("just a string");
    expect(probe.latest().error?.code).toBe("client_exception");
  });

  it("an abort is not shown as an error", async () => {
    const d = deferred<Result<string>>();
    const probe = mount(() => useResult<string>(() => d.promise, []));
    const abort = new Error("aborted");
    abort.name = "AbortError";
    d.reject(abort);
    await flush();
    // The hook cancelled its own request; that is never the user's error.
    expect(probe.latest().status).toBe("loading");
    expect(probe.latest().error).toBeUndefined();
  });

  it("a retry after an error can succeed", async () => {
    let attempt = 0;
    const probe = mount(() =>
      useResult<string>(() => {
        attempt += 1;
        return attempt === 1
          ? Promise.reject(new Error("network down"))
          : Promise.resolve(ok("recovered"));
      }, []),
    );
    await flush();
    expect(probe.latest().status).toBe("error");

    act(() => probe.latest().reload());
    await flush();
    expect(probe.latest().status).toBe("success");
    expect(probe.latest().data).toBe("recovered");
  });
});

describe("useResult — enabled", () => {
  it("REGRESSION: `enabled: false` reports loading WITHOUT issuing a request", async () => {
    const fetcher = vi.fn(() => Promise.resolve(ok("should not be fetched")));
    const probe = mount(() => useResult<string>(fetcher, [], { enabled: false }));
    await flush();
    // The honest replacement for `new Promise<never>(() => {})`: no request,
    // no permanently pending promise, and the caller still sees loading.
    expect(fetcher).not.toHaveBeenCalled();
    expect(probe.latest().status).toBe("loading");
    expect(probe.latest().isEnabled).toBe(false);
    expect(probe.latest().isFetching).toBe(false);
  });

  it("fetches once enabled flips true", async () => {
    const fetcher = vi.fn(() => Promise.resolve(ok("now ready")));
    let ready = false;
    function Probe() {
      state = useResult<string>(fetcher, [], { enabled: ready });
      return null;
    }
    let state: UseResultState<string> | null = null;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => root!.render(React.createElement(Probe)));
    expect(fetcher).not.toHaveBeenCalled();

    ready = true;
    act(() => root!.render(React.createElement(Probe)));
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(state!.data).toBe("now ready");
  });
});

describe("useResult — a refresh does not blank the screen", () => {
  it("REGRESSION: reload over existing data keeps it, so children are not unmounted", async () => {
    let n = 0;
    const probe = mount(() =>
      useResult<string>(() => Promise.resolve(ok(`value-${++n}`)), []),
    );
    await flush();
    expect(probe.latest().status).toBe("success");
    expect(probe.latest().data).toBe("value-1");

    act(() => probe.latest().reload());
    // Still success with the OLD data while the new read is in flight. A drop
    // to "loading" here unmounts everything under the caller's loading
    // branch, destroying local state inside it (the acknowledgment receipt in
    // TeacherLearnerImplementation was lost exactly this way) and flashing a
    // skeleton over a screen that already had content.
    expect(probe.latest().status).toBe("success");
    expect(probe.latest().data).toBe("value-1");
    expect(probe.latest().isFetching).toBe(true);

    await flush();
    expect(probe.latest().data).toBe("value-2");
    expect(probe.latest().isFetching).toBe(false);
  });

  it("a refresh with an immediately-resolving fetcher commits NO loading render", async () => {
    const statuses: string[] = [];
    let latest: UseResultState<string> | null = null;
    function Probe() {
      const r = useResult<string>(() => Promise.resolve(ok("instant")), []);
      latest = r;
      statuses.push(r.status);
      return null;
    }
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => root!.render(React.createElement(Probe)));
    await flush();
    expect(latest!.status).toBe("success");

    // An initial mount legitimately renders loading — there is no data yet.
    // What must never happen is a loading render on a RE-read of data
    // already on screen. From here on, every committed status is success.
    statuses.length = 0;
    act(() => latest!.reload());
    await flush();
    expect(statuses.length).toBeGreaterThan(0);
    expect(statuses).not.toContain("loading");
    expect(latest!.status).toBe("success");
  });

  it("an identity change DOES clear data — a refresh keeps it, a switch must not", async () => {
    let current = "learner-a";
    function Probe() {
      state = useResult<string>(() => Promise.resolve(ok(`data-for-${current}`)), [], {
        identity: current,
      });
      return null;
    }
    let state: UseResultState<string> | null = null;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => root!.render(React.createElement(Probe)));
    await flush();
    expect(state!.data).toBe("data-for-learner-a");

    current = "learner-b";
    act(() => root!.render(React.createElement(Probe)));
    // The distinction that matters: the previous learner's data is gone
    // immediately, before B's read returns.
    expect(state!.status).toBe("loading");
    expect(state!.data).toBeUndefined();
    await flush();
    expect(state!.data).toBe("data-for-learner-b");
  });

  it("a reload after an error resets to loading — there is no data to keep", async () => {
    let attempt = 0;
    const d = deferred<Result<string>>();
    const probe = mount(() =>
      useResult<string>(() => {
        attempt += 1;
        return attempt === 1 ? Promise.reject(new Error("down")) : d.promise;
      }, []),
    );
    await flush();
    expect(probe.latest().status).toBe("error");

    act(() => probe.latest().reload());
    expect(probe.latest().status).toBe("loading");
    expect(probe.latest().error).toBeUndefined();

    d.resolve(ok("back"));
    await flush();
    expect(probe.latest().data).toBe("back");
  });
});

describe("useResult — identity keying", () => {
  it("distinguishes composite identities without collisions", async () => {
    const calls: string[] = [];
    let identity: unknown = ["tenant-1", "learner-a", "parent"];
    function Probe() {
      useResult<string>(
        () => {
          calls.push(JSON.stringify(identity));
          return Promise.resolve(ok("x"));
        },
        [],
        { identity },
      );
      return null;
    }
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => root!.render(React.createElement(Probe)));
    await flush();

    // Same values, re-created array: must NOT refetch (keyed by value).
    identity = ["tenant-1", "learner-a", "parent"];
    act(() => root!.render(React.createElement(Probe)));
    await flush();
    expect(calls.length).toBe(1);

    // A role change with the same tenant and learner IS a different identity:
    // a grant change can change what the same read is allowed to return.
    identity = ["tenant-1", "learner-a", "teacher"];
    act(() => root!.render(React.createElement(Probe)));
    await flush();
    expect(calls.length).toBe(2);

    // Segment boundaries are respected: ["a","b"] is not ["a:b"].
    const joined: string[] = [];
    identity = ["a", "b"];
    function Probe2() {
      useResult<string>(
        () => {
          joined.push(JSON.stringify(identity));
          return Promise.resolve(ok("y"));
        },
        [],
        { identity },
      );
      return null;
    }
    act(() => root!.render(React.createElement(Probe2)));
    await flush();
    identity = ["a:b"];
    act(() => root!.render(React.createElement(Probe2)));
    await flush();
    expect(joined.length).toBe(2);
  });
});
