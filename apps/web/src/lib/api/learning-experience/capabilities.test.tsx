// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const lxMocks = vi.hoisted(() => ({ lxCall: vi.fn() }));

vi.mock("./transport", () => ({ lxCall: lxMocks.lxCall }));

import { isLxEnabled, useLxCapabilities } from "./capabilities";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Probe({ learnerId }: { learnerId: string }) {
  const read = useLxCapabilities(learnerId);
  return <output>{`${read.status}:${read.caps?.projects.state ?? "none"}:${isLxEnabled(read, "projects")}`}</output>;
}

describe("useLxCapabilities", () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root!.unmount());
    root = null;
    container?.remove();
    container = null;
    lxMocks.lxCall.mockReset();
  });

  it("fails closed after an unavailable capability read", async () => {
    lxMocks.lxCall.mockResolvedValue({ ok: false, kind: "unavailable", status: 404, error: null, body: null });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root!.render(<Probe learnerId="learner-1" />));
    expect(container.textContent).toBe("loading:none:false");

    await act(async () => { await Promise.resolve(); });
    expect(container.textContent).toBe("failed:none:false");
    expect(lxMocks.lxCall).toHaveBeenCalledWith(
      "/api/bff/learning/api/learning/experience-capabilities?learnerId=learner-1",
    );
  });

  it("enables only capabilities explicitly returned as enabled", async () => {
    lxMocks.lxCall.mockResolvedValue({
      ok: true,
      data: {
        contractVersion: "lx.v1",
        projects: { state: "enabled" },
        learnerVoice: { state: "disabled" },
        coLearning: { state: "unsupported" },
        classroom: { state: "disabled" },
        offlinePackages: { state: "disabled", platforms: [] },
      },
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root!.render(<Probe learnerId="learner-1" />));
    await act(async () => { await Promise.resolve(); });

    expect(container.textContent).toBe("ready:enabled:true");
  });
});
