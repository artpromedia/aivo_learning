// @vitest-environment jsdom
/**
 * A-1: pagehide beacon for browser-owned Focus sessions.
 *
 * The tab sends exactly one navigator.sendBeacon to
 * POST /api/learn/focus/browser-session/:id/left with its browserContextId
 * when it owns an active session, and sends none when it owns no session
 * (denied start, inactive, settled, or conflicted).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { BrowserFocusSessionViewWire } from "@/lib/api/wire/focus";

const apiMock = vi.hoisted(() => ({
  startBrowserFocusSession: vi.fn(),
  reconcileBrowserFocusSession: vi.fn(),
  settleBrowserFocusSession: vi.fn(),
  requestBrowserFocusRelease: vi.fn(),
}));

vi.mock("@/lib/api", () => apiMock);

import { useBrowserFocusSession } from "./useBrowserFocusSession";

function makeSession(over: Partial<BrowserFocusSessionViewWire> = {}): BrowserFocusSessionViewWire {
  return {
    id: "bfs-pagehide-1",
    learnerId: "liam",
    operationId: "op-pagehide-1",
    browserContextId: "ctx-pagehide-1",
    sessionType: "tutor_lesson",
    sessionRef: "lesson-1",
    scope: "tab",
    state: "active",
    outcome: null,
    releaseReason: null,
    lockMode: "strict",
    releaseRequestedAt: null,
    releasedBy: null,
    startedAt: new Date(Date.now() - 10_000).toISOString(),
    localDeadline: new Date(Date.now() + 30 * 60_000).toISOString(),
    lastSeenAt: new Date().toISOString(),
    settledAt: null,
    ...over,
  };
}

function Harness(props: {
  learnerId: string | null;
  sessionType: string;
  sessionRef: string | null;
  active: boolean;
}) {
  useBrowserFocusSession(props);
  return null;
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;
let sendBeaconMock: ReturnType<typeof vi.fn>;
const originalSendBeacon = navigator.sendBeacon;

beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  sendBeaconMock = vi.fn().mockReturnValue(true);
  Object.defineProperty(navigator, "sendBeacon", {
    configurable: true,
    writable: true,
    value: sendBeaconMock,
  });
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  Object.defineProperty(navigator, "sendBeacon", {
    configurable: true,
    writable: true,
    value: originalSendBeacon,
  });
});

function mount(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}

async function readBeaconBody(body: unknown): Promise<Record<string, unknown>> {
  if (typeof body === "string") return JSON.parse(body) as Record<string, unknown>;
  if (body instanceof Blob) {
    const text =
      typeof body.text === "function"
        ? await body.text()
        : await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? ""));
            reader.onerror = () => reject(reader.error);
            reader.readAsText(body);
          });
    return JSON.parse(text) as Record<string, unknown>;
  }
  throw new Error(`Unexpected beacon body: ${String(body)}`);
}

describe("useBrowserFocusSession pagehide beacon", () => {
  it("sends exactly one sendBeacon per pagehide for the active session it owns", async () => {
    let capturedCtx = "";
    apiMock.startBrowserFocusSession.mockImplementation(async (input: { browserContextId: string }) => {
      capturedCtx = input.browserContextId;
      return {
        status: "success",
        data: { session: makeSession({ browserContextId: input.browserContextId }), replayed: false },
      };
    });

    mount(<Harness learnerId="liam" sessionType="tutor_lesson" sessionRef="lesson-1" active />);
    await act(async () => {});

    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });

    expect(sendBeaconMock).toHaveBeenCalledTimes(1);
    const [url, body] = sendBeaconMock.mock.calls[0] as [string, unknown];
    expect(url).toBe("/api/learn/focus/browser-session/bfs-pagehide-1/left");
    const parsed = await readBeaconBody(body);
    expect(parsed).toEqual({ learnerId: "liam", browserContextId: capturedCtx });
  });

  it("sends no beacon when the hook owns no session (denied start or inactive)", async () => {
    apiMock.startBrowserFocusSession.mockResolvedValue({
      status: "error",
      error: { code: "POLICY_DISABLED", message: "off", ref: "ref" },
    });

    mount(<Harness learnerId="liam" sessionType="tutor_lesson" sessionRef="lesson-1" active />);
    await act(async () => {});

    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(sendBeaconMock).not.toHaveBeenCalled();
  });

  it("sends no beacon when the owned session is already settled", async () => {
    apiMock.startBrowserFocusSession.mockImplementation(async (input: { browserContextId: string }) => ({
      status: "success",
      data: {
        session: makeSession({
          browserContextId: input.browserContextId,
          state: "settled",
          outcome: "released",
          settledAt: new Date().toISOString(),
        }),
        replayed: true,
      },
    }));

    mount(<Harness learnerId="liam" sessionType="tutor_lesson" sessionRef="lesson-1" active />);
    await act(async () => {});

    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(sendBeaconMock).not.toHaveBeenCalled();
  });
});
