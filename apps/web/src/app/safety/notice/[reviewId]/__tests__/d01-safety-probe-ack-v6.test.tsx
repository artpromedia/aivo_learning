// @vitest-environment jsdom
/**
 * D01 §4 verification probe, round 6 — the acknowledge island attacked from
 * the transport side: every 2xx shape that is NOT a server-confirmed
 * `acknowledgedAt` must stay out of the done state (a proxy's HTML 200, an
 * empty-string timestamp, a 200 carrying an error envelope), a repeated
 * failure must re-announce and re-focus the retry each time, a refusal must
 * end the retry path with exactly one POST made, and a failure followed by
 * a real answer must show the ROUTE's instant, not the click's.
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
const SIGN_IN_HREF = `/signin?returnTo=${encodeURIComponent("/safety/notice/rev-6")}`;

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
    root.render(
      <AcknowledgeNotice reviewId="rev-6" acknowledgedAt={acknowledgedAt} labels={labels} locale="en" homeHref="/parent/home" signInHref={SIGN_IN_HREF} />,
    );
  });
const q = <T extends Element = HTMLElement>(sel: string) => host.querySelector<T>(sel);
const button = () => q<HTMLButtonElement>('[data-testid="safety-notice-ack"]');
const done = () => q('[data-testid="safety-notice-ack-done"]');
const failed = () => host.querySelectorAll('[data-testid="safety-notice-ack-failed"]');
const click = () =>
  act(async () => {
    button()!.click();
  });
const errorRes = (status: number, code: string) => ({ ok: false, status, json: async () => ({ status: "error", error: { code, message: code } }) });

describe("D01 safety probe v6 — no 2xx shape other than a server acknowledgedAt is 'done'", () => {
  it("a 200 whose body is not JSON (a proxy's HTML page) is a retryable failure, never done", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError("Unexpected token <");
      },
    });
    await mount(null);
    await click();
    expect(done()).toBeNull();
    expect(failed().length).toBe(1);
    expect(button()).not.toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it("a 200 success whose acknowledgedAt is the empty string is not done", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "success", data: { acknowledged: true, acknowledgedAt: "" } }) });
    await mount(null);
    await click();
    expect(done()).toBeNull();
    expect(failed().length).toBe(1);
    expect(button()).not.toBeNull();
  });

  it("a 200 that carries an error envelope (status:'error') is not done, whatever the HTTP code says", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "error", error: { code: "INTERNAL", message: "x" } }) });
    await mount(null);
    await click();
    expect(done()).toBeNull();
    expect(failed().length).toBe(1);
    expect(button()).not.toBeNull();
  });

  it("a 200 success with a timestamp nested under the wrong key is not done", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "success", data: { acknowledged: true, at: "2026-09-22T08:00:00.000Z" } }) });
    await mount(null);
    await click();
    expect(done()).toBeNull();
    expect(button()).not.toBeNull();
  });
});

describe("D01 safety probe v6 — repeated failure, then the real answer", () => {
  it("a second consecutive failure announces exactly one alert and puts focus back on the retry", async () => {
    fetchMock.mockResolvedValueOnce(errorRes(503, "UPSTREAM_UNAVAILABLE")).mockResolvedValueOnce(errorRes(502, "UPSTREAM_UNAVAILABLE"));
    await mount(null);
    await click();
    expect(failed().length).toBe(1);
    const first = failed()[0];
    // Move focus away, as a keyboard user might, then retry.
    (document.body as HTMLElement).focus?.();
    await click();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(failed().length).toBe(1);
    // The alert is a fresh mount (unmounted during `working`), so it is re-announced.
    expect(failed()[0]).not.toBe(first);
    expect(document.activeElement).toBe(button());
    expect(button()!.getAttribute("aria-describedby")).toContain(failed()[0].id);
    expect(done()).toBeNull();
  });

  it("a failure followed by the route's real answer shows the ROUTE's instant, drops the alert and the button", async () => {
    fetchMock
      .mockResolvedValueOnce(errorRes(503, "UPSTREAM_UNAVAILABLE"))
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "success", data: { acknowledged: true, acknowledgedAt: "2026-09-22T07:45:00.000Z" } }) });
    await mount(null);
    await click();
    expect(failed().length).toBe(1);
    await click();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(done()).not.toBeNull();
    expect(done()!.getAttribute("role")).toBe("status");
    expect(q<HTMLTimeElement>('[data-testid="safety-notice-ack-done-time"]')!.getAttribute("datetime")).toBe("2026-09-22T07:45:00.000Z");
    expect(failed().length).toBe(0);
    expect(button()).toBeNull();
  });
});

describe("D01 safety probe v6 — a refusal ends the retry path with exactly one POST", () => {
  it.each([
    [404, "NOT_FOUND", "safety-notice-ack-gone", "/parent/home"],
    [409, "NOT_ACKNOWLEDGEABLE", "safety-notice-ack-nothing", "/parent/home"],
    [401, "UNAUTHENTICATED", "safety-notice-ack-signed-out", SIGN_IN_HREF],
  ] as const)("%s %s → no button anywhere, the alert has focus, one ≥44px link to %s", async (status, code, testId, href) => {
    fetchMock.mockResolvedValueOnce(errorRes(status, code));
    await mount(null);
    await click();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(host.querySelectorAll("button").length).toBe(0);
    const alert = q(`[data-testid="${testId}"]`)!;
    expect(alert.getAttribute("role")).toBe("alert");
    expect(document.activeElement).toBe(alert);
    const links = Array.from(host.querySelectorAll("a"));
    expect(links.length).toBe(1);
    expect(links[0].getAttribute("href")).toBe(href);
    expect(links[0].className).toContain("min-h-[44px]");
    expect(done()).toBeNull();
    expect(failed().length).toBe(0);
  });
});
