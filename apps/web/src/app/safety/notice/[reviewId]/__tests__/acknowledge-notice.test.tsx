// @vitest-environment jsdom
/**
 * The notice page's acknowledge island, rendered for real with the transport
 * mocked: the done state appears only once the ack route has answered with a
 * server acknowledgedAt — never from the click — and a failed call leaves the
 * button in place with an honest error. D01 §4 adds: the recorded-at time is
 * the server's; a retryable failure moves focus to the ≥44px retry button;
 * 403/404 (authority gone) and 409 NOT_ACKNOWLEDGEABLE are told apart from
 * a transient failure and offer no retry that would only refuse again; a 401
 * (session ended mid-page) offers sign-in with a return to this notice; the
 * prompt states delivered ≠ acknowledged; long labels wrap.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../../../messages/en.json";
import { AcknowledgeNotice, type AcknowledgeNoticeLabels } from "../AcknowledgeNotice";

const N = enMessages.safety.notice;
/** Exactly what page.tsx hands the island (the `{when}` slot stays for the server time). */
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
const stretch = (s: string) => `${s} ${s.replace(/\s+/g, "-")} ${s}`;
const longLabels: AcknowledgeNoticeLabels = {
  prompt: stretch(labels.prompt),
  button: stretch(labels.button),
  working: stretch(labels.working),
  done: stretch(labels.done),
  doneAt: stretch(labels.doneAt),
  failed: stretch(labels.failed),
  gone: stretch(labels.gone),
  nothing: stretch(labels.nothing),
  signedOut: stretch(labels.signedOut),
  signIn: stretch(labels.signIn),
  backHome: stretch(labels.backHome),
};
/** What page.tsx passes: the app's sign-in with a return to THIS notice. */
const SIGN_IN_HREF = `/signin?returnTo=${encodeURIComponent("/safety/notice/rev%201")}`;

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

const mount = (acknowledgedAt: string | null, l: AcknowledgeNoticeLabels = labels) =>
  act(() => {
    root.render(
      <AcknowledgeNotice reviewId="rev 1" acknowledgedAt={acknowledgedAt} labels={l} locale="en" homeHref="/parent/home" signInHref={SIGN_IN_HREF} />,
    );
  });

const q = <T extends Element = HTMLElement>(sel: string) => host.querySelector<T>(sel);
const button = () => q<HTMLButtonElement>('[data-testid="safety-notice-ack"]');
const click = () =>
  act(async () => {
    button()!.click();
  });
const errorRes = (status: number, code: string) => ({ ok: false, status, json: async () => ({ status: "error", error: { code, message: code } }) });

describe("AcknowledgeNotice", () => {
  it("starts in the done state only when the row already carries an acknowledgedAt, and shows the server's time", async () => {
    await mount("2026-09-21T09:30:00.000Z");
    const done = q('[data-testid="safety-notice-ack-done"]')!;
    expect(done.getAttribute("role")).toBe("status");
    expect(done.textContent).toContain(labels.done);
    const at = q('[data-testid="safety-notice-ack-done-at"]')!.textContent!;
    expect(at).not.toContain("{when}");
    expect(at).toMatch(/^Recorded .+\.$/);
    expect(at).toContain("2026");
    // Glyph + word, never colour alone.
    expect(done.querySelector('[aria-hidden="true"]')?.textContent?.trim()).toBe("✓");
    expect(button()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("the recorded-at time is a <time dateTime> of the server instant, shown in the reader's zone in the page's usual form (verify-2 F-1)", async () => {
    await mount("2026-09-21T09:30:00.000Z");
    const time = q<HTMLTimeElement>('[data-testid="safety-notice-ack-done-time"]')!;
    expect(time.tagName).toBe("TIME");
    expect(time.getAttribute("datetime")).toBe("2026-09-21T09:30:00.000Z");
    // A client render owns the tree from the start: the reader's zone, the usual form.
    expect(time.getAttribute("data-zone")).toBe("local");
    const expected = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date("2026-09-21T09:30:00.000Z"));
    expect(time.textContent).toBe(expected);
    expect(q('[data-testid="safety-notice-ack-done-at"]')!.textContent).toBe(labels.doneAt.replace("{when}", expected));
  });

  it("posts to the ack route and shows done only from the server's acknowledgedAt", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: "success", data: { reviewId: "rev 1", acknowledged: true, acknowledgedAt: "2026-09-21T10:00:00.000Z" } }),
    });
    await mount(null);
    expect(button()?.textContent).toBe(labels.button);
    // Delivered ≠ acknowledged is said before the click, and the button is described by it.
    const prompt = q('[data-testid="safety-notice-ack-prompt"]')!;
    expect(prompt.textContent).toBe(labels.prompt);
    expect(button()!.getAttribute("aria-describedby")).toBe(prompt.id);
    await click();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/safety/notice/rev%201/ack");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "POST" });
    expect(q('[data-testid="safety-notice-ack-done"]')?.textContent).toContain(labels.done);
    expect(q('[data-testid="safety-notice-ack-done-at"]')?.textContent).toContain("2026");
    expect(button()).toBeNull();
  });

  it("a success without acknowledgedAt is NOT a done state — the click proves nothing", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "success", data: { acknowledged: true, acknowledgedAt: null } }) });
    await mount(null);
    await click();
    expect(q('[data-testid="safety-notice-ack-done"]')).toBeNull();
    expect(q('[data-testid="safety-notice-ack-failed"]')).not.toBeNull();
    expect(button()).not.toBeNull();
  });

  it("a transient failure keeps the ≥44px retry button, announces once, and moves focus to the retry", async () => {
    fetchMock.mockResolvedValueOnce(errorRes(503, "UPSTREAM_UNAVAILABLE"));
    await mount(null);
    await click();
    expect(q('[data-testid="safety-notice-ack-done"]')).toBeNull();
    const alert = q('[data-testid="safety-notice-ack-failed"]')!;
    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.textContent).toContain(labels.failed);
    expect(alert.querySelector('[aria-hidden="true"]')?.textContent?.trim()).toBe("⚠");
    const retry = button()!;
    expect(document.activeElement).toBe(retry);
    expect(retry.hasAttribute("disabled")).toBe(false);
    expect(retry.className).toContain("min-h-[44px]");
    // The retry is described by the prompt AND the alert.
    expect(retry.getAttribute("aria-describedby")).toContain(alert.id);
  });

  it("a network failure keeps the button and reports it", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await mount(null);
    await click();
    expect(q('[data-testid="safety-notice-ack-done"]')).toBeNull();
    expect(q('[data-testid="safety-notice-ack-failed"]')?.textContent).toContain(labels.failed);
    expect(button()).not.toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it("P08: the route's 503 UNAVAILABLE (authority could not be confirmed right now) is retryable — never 'no longer available', never done", async () => {
    fetchMock.mockResolvedValueOnce(errorRes(503, "UNAVAILABLE"));
    await mount(null);
    await click();
    expect(q('[data-testid="safety-notice-ack-done"]')).toBeNull();
    expect(q('[data-testid="safety-notice-ack-gone"]')).toBeNull();
    expect(q('[data-testid="safety-notice-ack-failed"]')?.textContent).toContain(labels.failed);
    expect(document.activeElement).toBe(button());
    // The retry succeeds once the authority answers again.
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "success", data: { acknowledgedAt: "2026-09-23T10:00:00.000Z" } }) });
    await click();
    expect(q('[data-testid="safety-notice-ack-done"]')).not.toBeNull();
  });

  it("a 429 is a transient failure too: retry offered, no done state", async () => {
    fetchMock.mockResolvedValueOnce(errorRes(429, "RATE_LIMITED"));
    await mount(null);
    await click();
    expect(q('[data-testid="safety-notice-ack-failed"]')).not.toBeNull();
    expect(button()).not.toBeNull();
  });

  it("a 404 (authority gone since the page loaded) is told apart from a failure: no retry, focus on the alert, a way home", async () => {
    fetchMock.mockResolvedValueOnce(errorRes(404, "NOT_FOUND"));
    await mount(null);
    await click();
    expect(q('[data-testid="safety-notice-ack-done"]')).toBeNull();
    expect(q('[data-testid="safety-notice-ack-failed"]')).toBeNull();
    const gone = q('[data-testid="safety-notice-ack-gone"]')!;
    expect(gone.getAttribute("role")).toBe("alert");
    expect(gone.textContent).toContain(labels.gone);
    expect(document.activeElement).toBe(gone);
    expect(button()).toBeNull();
    const home = host.querySelector<HTMLAnchorElement>("a")!;
    expect(home.getAttribute("href")).toBe("/parent/home");
    expect(home.textContent).toBe(labels.backHome);
    expect(home.className).toContain("min-h-[44px]");
  });

  it("a 403 is the same 'no longer available' state as a 404", async () => {
    fetchMock.mockResolvedValueOnce(errorRes(403, "FORBIDDEN"));
    await mount(null);
    await click();
    expect(q('[data-testid="safety-notice-ack-gone"]')).not.toBeNull();
    expect(button()).toBeNull();
  });

  it("a 401 (the session ended while the page was open) is NOT 'no longer available': it offers sign-in with a return to this notice", async () => {
    fetchMock.mockResolvedValueOnce(errorRes(401, "UNAUTHENTICATED"));
    await mount(null);
    await click();
    expect(q('[data-testid="safety-notice-ack-done"]')).toBeNull();
    expect(q('[data-testid="safety-notice-ack-failed"]')).toBeNull();
    expect(q('[data-testid="safety-notice-ack-gone"]')).toBeNull();
    expect(host.textContent).not.toContain(labels.gone);
    const signedOut = q('[data-testid="safety-notice-ack-signed-out"]')!;
    expect(signedOut.getAttribute("role")).toBe("alert");
    expect(signedOut.textContent).toContain(labels.signedOut);
    expect(document.activeElement).toBe(signedOut);
    // No retry that would only 401 again; the ≥44px way forward is sign-in, returning here.
    expect(button()).toBeNull();
    const signIn = q<HTMLAnchorElement>('[data-testid="safety-notice-ack-sign-in"]')!;
    expect(signIn.getAttribute("href")).toBe(SIGN_IN_HREF);
    expect(signIn.getAttribute("href")).toContain("returnTo=");
    expect(signIn.textContent).toBe(labels.signIn);
    expect(signIn.className).toContain("min-h-[44px]");
    expect(host.querySelectorAll("a")).toHaveLength(1);
  });

  it("a 409 NOT_ACKNOWLEDGEABLE says there is nothing to record — not a failure, not done, no retry", async () => {
    fetchMock.mockResolvedValueOnce(errorRes(409, "NOT_ACKNOWLEDGEABLE"));
    await mount(null);
    await click();
    expect(q('[data-testid="safety-notice-ack-done"]')).toBeNull();
    expect(q('[data-testid="safety-notice-ack-failed"]')).toBeNull();
    expect(q('[data-testid="safety-notice-ack-gone"]')).toBeNull();
    const nothing = q('[data-testid="safety-notice-ack-nothing"]')!;
    expect(nothing.getAttribute("role")).toBe("alert");
    expect(nothing.textContent).toContain(labels.nothing);
    expect(document.activeElement).toBe(nothing);
    expect(button()).toBeNull();
  });

  it("D01 long-translation check: ~3× labels render in full on the button, the prompt and the done state; the button may wrap", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "success", data: { acknowledgedAt: "2026-09-21T10:00:00.000Z" } }) });
    await mount(null, longLabels);
    expect(longLabels.button.length).toBeGreaterThan(labels.button.length * 2.5);
    const b = button()!;
    expect(b.textContent).toBe(longLabels.button);
    expect(b.className).toContain("!whitespace-normal");
    expect(b.className).toContain("!h-auto");
    expect(q('[data-testid="safety-notice-ack-prompt"]')!.className).not.toMatch(/truncate|whitespace-nowrap|overflow-hidden/);
    await click();
    const done = q('[data-testid="safety-notice-ack-done"]')!;
    expect(done.textContent).toContain(longLabels.done);
    expect(done.className).not.toMatch(/truncate|whitespace-nowrap|overflow-hidden/);
  });
});
