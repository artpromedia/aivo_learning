// @vitest-environment jsdom
/**
 * The notice page's acknowledge island, rendered for real with the transport
 * mocked: the done state appears only once the ack route has answered with a
 * server acknowledgedAt — never from the click — and a failed call leaves the
 * button in place with an honest error.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AcknowledgeNotice } from "../AcknowledgeNotice";

const labels = { button: "I have seen this and I am checking in", working: "Recording…", done: "Thank you — your check-in is recorded.", failed: "We could not record that just now. Please try again." };

let root: Root;
let host: HTMLDivElement;
const fetchMock = vi.fn();

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const mount = (acknowledgedAt: string | null) =>
  act(() => {
    root.render(<AcknowledgeNotice reviewId="rev 1" acknowledgedAt={acknowledgedAt} labels={labels} />);
  });

const click = () =>
  act(async () => {
    host.querySelector<HTMLButtonElement>('[data-testid="safety-notice-ack"]')!.click();
  });

describe("AcknowledgeNotice", () => {
  it("starts in the done state only when the row already carries an acknowledgedAt", async () => {
    await mount("2026-09-21T09:30:00.000Z");
    expect(host.querySelector('[data-testid="safety-notice-ack-done"]')?.textContent).toBe(labels.done);
    expect(host.querySelector('[data-testid="safety-notice-ack"]')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts to the ack route and shows done only from the server's acknowledgedAt", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ status: "success", data: { reviewId: "rev 1", acknowledged: true, acknowledgedAt: "2026-09-21T10:00:00.000Z" } }),
    });
    await mount(null);
    expect(host.querySelector('[data-testid="safety-notice-ack"]')?.textContent).toBe(labels.button);
    await click();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/safety/notice/rev%201/ack");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "POST" });
    expect(host.querySelector('[data-testid="safety-notice-ack-done"]')?.textContent).toBe(labels.done);
    expect(host.querySelector('[data-testid="safety-notice-ack"]')).toBeNull();
  });

  it("a 404 (not a recipient) or a success without acknowledgedAt is not a done state", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({ status: "error", error: { code: "NOT_FOUND" } }) });
    await mount(null);
    await click();
    expect(host.querySelector('[data-testid="safety-notice-ack-done"]')).toBeNull();
    expect(host.querySelector('[data-testid="safety-notice-ack-failed"]')?.textContent).toBe(labels.failed);
    expect(host.querySelector('[data-testid="safety-notice-ack"]')).not.toBeNull();

    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ status: "success", data: { acknowledged: true, acknowledgedAt: null } }) });
    await click();
    expect(host.querySelector('[data-testid="safety-notice-ack-done"]')).toBeNull();
    expect(host.querySelector('[data-testid="safety-notice-ack-failed"]')).not.toBeNull();
  });

  it("a network failure keeps the button and reports it", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await mount(null);
    await click();
    expect(host.querySelector('[data-testid="safety-notice-ack-done"]')).toBeNull();
    expect(host.querySelector('[data-testid="safety-notice-ack-failed"]')?.textContent).toBe(labels.failed);
    expect(host.querySelector('[data-testid="safety-notice-ack"]')).not.toBeNull();
  });
});
