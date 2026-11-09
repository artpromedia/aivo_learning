// @vitest-environment jsdom
/**
 * D01 §4 verification probes — the acknowledge island. Tries to refute:
 *   • "done only from a server-confirmed acknowledgedAt": a 2xx whose body is
 *     an error envelope, or whose timestamp is an empty string, must not be done;
 *   • "no duplicate submissions": a second click while the first request is
 *     still pending must not send a second POST, and the pending state must
 *     never read as done;
 *   • a second failure re-announces (alert remounts) and re-focuses the retry.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../../../messages/en.json";
import { AcknowledgeNotice, type AcknowledgeNoticeLabels } from "../AcknowledgeNotice";

const N = enMessages.safety.notice;
const labels: AcknowledgeNoticeLabels = {
  prompt: N.ackPrompt,
  button: N.ackButton,
  working: N.ackWorking,
  done: N.ackDone,
  doneAt: N.ackDoneAt,
  failed: N.ackFailed,
  gone: N.ackGone,
  nothing: N.ackNothing,
  signedOut: N.ackSignedOut,
  signIn: N.ackSignIn,
  backHome: N.backHome,
};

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
const mount = () =>
  act(() => {
    root.render(
      <AcknowledgeNotice reviewId="rev-p" acknowledgedAt={null} labels={labels} locale="en" homeHref="/parent/home" signInHref="/signin?returnTo=%2Fsafety%2Fnotice%2Frev-p" />,
    );
  });
const q = (sel: string) => host.querySelector<HTMLElement>(sel);
const button = () => q('[data-testid="safety-notice-ack"]') as HTMLButtonElement | null;
const click = () =>
  act(async () => {
    button()!.click();
  });

describe("D01 safety probe — AcknowledgeNotice done state is server-only", () => {
  it("a 200 carrying an error envelope is not done", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "error", error: { code: "WEIRD" } }) });
    await mount();
    await click();
    expect(q('[data-testid="safety-notice-ack-done"]')).toBeNull();
    expect(q('[data-testid="safety-notice-ack-failed"]')).not.toBeNull();
  });

  it("a 200 with an empty-string acknowledgedAt is not done", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "success", data: { acknowledged: true, acknowledgedAt: "" } }) });
    await mount();
    await click();
    expect(q('[data-testid="safety-notice-ack-done"]')).toBeNull();
    expect(q('[data-testid="safety-notice-ack-failed"]')).not.toBeNull();
  });

  it("a 200 with an unparseable body is not done", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => { throw new Error("bad json"); } });
    await mount();
    await click();
    expect(q('[data-testid="safety-notice-ack-done"]')).toBeNull();
    expect(q('[data-testid="safety-notice-ack-failed"]')).not.toBeNull();
  });
});

describe("D01 safety probe — no duplicate submission, pending is never done", () => {
  it("while the first POST is pending the button is disabled/busy, a second click sends nothing, and nothing reads as done", async () => {
    let resolve!: (v: unknown) => void;
    fetchMock.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    await mount();
    await click();
    const b = button()!;
    expect(b.hasAttribute("disabled")).toBe(true);
    expect(b.getAttribute("aria-busy")).toBe("true");
    expect(b.textContent).toBe(labels.working);
    await act(async () => {
      b.click();
      b.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(q('[data-testid="safety-notice-ack-done"]')).toBeNull();
    await act(async () => {
      resolve({ ok: true, status: 200, json: async () => ({ status: "success", data: { acknowledgedAt: "2026-09-21T10:00:00.000Z" } }) });
    });
    expect(q('[data-testid="safety-notice-ack-done"]')).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("a second consecutive failure re-mounts the alert and re-focuses the retry button", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({ status: "error", error: { code: "UPSTREAM_UNAVAILABLE" } }) });
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({ status: "error", error: { code: "INTERNAL" } }) });
    await mount();
    await click();
    const first = q('[data-testid="safety-notice-ack-failed"]')!;
    expect(document.activeElement).toBe(button());
    (document.activeElement as HTMLElement | null)?.blur();
    await click();
    const second = q('[data-testid="safety-notice-ack-failed"]')!;
    expect(second).not.toBe(first); // the alert was unmounted during "working" and mounted again → announced again
    expect(second.getAttribute("role")).toBe("alert");
    expect(document.activeElement).toBe(button());
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
