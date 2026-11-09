// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * AuthRouteReentryGuard (red-team §E): a /signin document restored from the
 * back-forward cache under a LIVE session must replace itself forward — the
 * server guard never sees a navigation that issues no request. Pins:
 *   - a pageshow with persisted=true queries the no-store status probe and
 *     performs a FULL document replacement to the probe's next path;
 *   - an unauthenticated answer navigates nowhere;
 *   - a non-same-site or schemeless-protocol next ("//evil") is refused;
 *   - probe failures are silent (the server guards own fresh loads).
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import * as React from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";

const docReplace = vi.fn();
vi.mock("@/lib/auth/document-navigation", () => ({
  documentNavigation: { replace: (url: string) => docReplace(url) },
}));

import { AuthRouteReentryGuard } from "./AuthRouteReentryGuard";

const fetchMock = vi.fn();

let container: HTMLDivElement;
let root: Root;

function firePageShow(persisted: boolean) {
  const event = new Event("pageshow") as Event & { persisted?: boolean };
  Object.defineProperty(event, "persisted", { value: persisted });
  window.dispatchEvent(event);
}

async function mountAndRestore(persisted = true) {
  await act(async () => {
    root.render(React.createElement(AuthRouteReentryGuard));
  });
  await act(async () => {
    firePageShow(persisted);
    // Let the fetch → json → navigate chain settle.
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  docReplace.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  vi.unstubAllGlobals();
});

function statusResponse(body: unknown, ok = true) {
  return { ok, json: async () => body };
}

describe("AuthRouteReentryGuard", () => {
  it("BFCache restore under a live session → no-store probe → full document replacement", async () => {
    fetchMock.mockResolvedValue(statusResponse({ authenticated: true, next: "/parent/home" }));
    await mountAndRestore(true);

    expect(fetchMock).toHaveBeenCalledWith("/api/auth/session/status", {
      credentials: "same-origin",
      cache: "no-store",
    });
    expect(docReplace).toHaveBeenCalledTimes(1);
    expect(docReplace).toHaveBeenCalledWith("/parent/home");
  });

  it("unauthenticated restore stays put", async () => {
    fetchMock.mockResolvedValue(statusResponse({ authenticated: false }));
    await mountAndRestore(true);
    expect(docReplace).not.toHaveBeenCalled();
  });

  it("refuses a protocol-relative or non-path next", async () => {
    fetchMock.mockResolvedValueOnce(statusResponse({ authenticated: true, next: "//evil.example" }));
    await mountAndRestore(true);
    expect(docReplace).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(
      statusResponse({ authenticated: true, next: "https://evil.example/x" }),
    );
    await act(async () => {
      firePageShow(true);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(docReplace).not.toHaveBeenCalled();
  });

  it("a failed probe is silent — the server guards own fresh loads", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    await mountAndRestore(true);
    expect(docReplace).not.toHaveBeenCalled();
  });
});
