// @vitest-environment jsdom
/**
 * D01 §4 verification probes, round 1 — the acknowledge island. Refutation
 * attempts on the "done only from a server-confirmed acknowledgedAt" claim
 * with odd inputs, and on the refusal → no-retry states:
 *   • an empty-string row timestamp mounts idle, not done;
 *   • a 2xx whose acknowledgedAt is not a string is not done;
 *   • a 409 whose body cannot be parsed is still "nothing to record" by status alone;
 *   • after a refusal (gone / nothing / signed-out) no further POST can be sent;
 *   • the recorded-at line is formatted from the server time in the given locale.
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
const mount = (acknowledgedAt: string | null, locale = "en") =>
  act(() => {
    root.render(
      <AcknowledgeNotice reviewId="rev-p1" acknowledgedAt={acknowledgedAt} labels={labels} locale={locale} homeHref="/parent/home" signInHref="/signin?returnTo=%2Fsafety%2Fnotice%2Frev-p1" />,
    );
  });
const q = (sel: string) => host.querySelector<HTMLElement>(sel);
const button = () => q('[data-testid="safety-notice-ack"]') as HTMLButtonElement | null;
const click = () =>
  act(async () => {
    button()!.click();
  });

describe("D01 safety probe v1 — done only from a real server timestamp", () => {
  it("an empty-string row timestamp mounts idle (control offered), never done", async () => {
    await mount("");
    expect(q('[data-testid="safety-notice-ack-done"]')).toBeNull();
    expect(button()).not.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a 2xx whose acknowledgedAt is a number is not done", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "success", data: { acknowledged: true, acknowledgedAt: 1758450000000 } }) });
    await mount(null);
    await click();
    expect(q('[data-testid="safety-notice-ack-done"]')).toBeNull();
    expect(q('[data-testid="safety-notice-ack-failed"]')).not.toBeNull();
  });

  it("the recorded-at line is the SERVER time formatted for the page locale (de-DE), not the click time", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2030-01-01T00:00:00.000Z"));
    try {
      fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "success", data: { acknowledgedAt: "2026-09-21T10:00:00.000Z" } }) });
      await mount(null, "de-DE");
      await click();
      const at = q('[data-testid="safety-notice-ack-done-at"]')!.textContent!;
      expect(at).toContain("2026");
      expect(at).not.toContain("2030");
      expect(at).toBe(N.ackDoneAt.replace("{when}", new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(new Date("2026-09-21T10:00:00.000Z"))));
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("D01 safety probe v1 — refusals end the retry path", () => {
  it.each([
    [404, "NOT_FOUND", "safety-notice-ack-gone"],
    [409, "NOT_ACKNOWLEDGEABLE", "safety-notice-ack-nothing"],
    [401, "UNAUTHENTICATED", "safety-notice-ack-signed-out"],
  ] as const)("after a %s %s refusal there is no button, no second POST, and the alert holds focus", async (status, code, testid) => {
    fetchMock.mockResolvedValueOnce({ ok: false, status, json: async () => ({ status: "error", error: { code, message: code } }) });
    await mount(null);
    await click();
    expect(q(`[data-testid="${testid}"]`)).not.toBeNull();
    expect(document.activeElement).toBe(q(`[data-testid="${testid}"]`));
    expect(button()).toBeNull();
    expect(host.querySelectorAll("button")).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(q('[data-testid="safety-notice-ack-done"]')).toBeNull();
  });

  it("a 409 whose body cannot be parsed is still 'nothing to record' by status alone (no retry that would 409 again)", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 409, json: async () => { throw new Error("bad json"); } });
    await mount(null);
    await click();
    expect(q('[data-testid="safety-notice-ack-nothing"]')).not.toBeNull();
    expect(button()).toBeNull();
  });
});
