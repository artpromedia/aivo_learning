// @vitest-environment jsdom
/**
 * D01 safety verify-2 probe — the acknowledge island's "done from the row"
 * state is server-rendered by page.tsx (a client island inside a server page)
 * and then hydrated in the browser. "Recorded {when}." is formatted with
 * Intl.DateTimeFormat(locale) and NO explicit time zone, so the server (UTC in
 * production) and the guardian's browser (their local zone) render different
 * text for the same acknowledged_at. React must not report a hydration
 * mismatch for the one state the handoff calls "done" — the timestamp is the
 * only thing that makes it done, and it must read the same on both sides.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { renderToString } from "react-dom/server";
import { hydrateRoot, type Root } from "react-dom/client";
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

let host: HTMLDivElement;
let root: Root | null = null;
const originalTz = process.env.TZ;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  host.remove();
  process.env.TZ = originalTz;
  vi.restoreAllMocks();
});

const island = (acknowledgedAt: string | null) => (
  <AcknowledgeNotice reviewId="rev 1" acknowledgedAt={acknowledgedAt} labels={labels} locale="en" homeHref="/parent/home" signInHref="/signin?returnTo=%2Fsafety%2Fnotice%2Frev%25201" />
);

/** SSR in one zone (the server), hydrate in another (the guardian's browser). */
function ssrThenHydrate(acknowledgedAt: string | null): { serverText: string | null; clientText: string | null; recoverable: string[]; consoleErrors: string[] } {
  process.env.TZ = "UTC";
  host.innerHTML = renderToString(island(acknowledgedAt));
  const serverText = host.querySelector('[data-testid="safety-notice-ack-done-at"]')?.textContent ?? null;
  process.env.TZ = "America/Los_Angeles";
  const recoverable: string[] = [];
  const consoleErrors: string[] = [];
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    consoleErrors.push(args.map((a) => (a instanceof Error ? a.message : String(a))).join(" "));
  });
  act(() => {
    root = hydrateRoot(host, island(acknowledgedAt), {
      onRecoverableError: (e) => recoverable.push(e instanceof Error ? e.message : String(e)),
    });
  });
  const clientText = host.querySelector('[data-testid="safety-notice-ack-done-at"]')?.textContent ?? null;
  return { serverText, clientText, recoverable, consoleErrors };
}

describe("D01 safety probe v2 — done-from-row state across server/browser time zones", () => {
  it("control: with no acknowledgedAt the island hydrates cleanly (no time is rendered)", () => {
    const r = ssrThenHydrate(null);
    expect(r.serverText).toBeNull();
    expect(r.recoverable).toEqual([]);
    expect(r.consoleErrors.filter((m) => /hydrat/i.test(m))).toEqual([]);
    expect(host.querySelector('[data-testid="safety-notice-ack"]')).not.toBeNull();
  });

  // verify-2 F-1 (major), restored: the "done from the row" case (server
  // acknowledged_at rendered on a UTC server, hydrated in a Los Angeles
  // browser) FAILED before fix-3 with "Hydration failed because the server
  // rendered text didn't match the client" (+ "Recorded Sep 21, 2026,
  // 2:30 AM." / − "Recorded Sep 21, 2026, 9:30 AM."). Fix-3 renders the time
  // through LocalTime: UTC (zone named) on the server and in the hydrating
  // pass, the browser's zone in the page's usual form once hydrated — the
  // verifier's option (b) — so the two sides never disagree during hydration
  // and the guardian still reads their own local time afterwards.
  it("the row's acknowledged_at rendered on a UTC server and hydrated in a Los Angeles browser must not produce a hydration mismatch", () => {
    const r = ssrThenHydrate("2026-09-21T09:30:00.000Z");
    expect(r.serverText).toMatch(/^Recorded .+\.$/);
    expect(r.recoverable, `recoverable errors: ${r.recoverable.join(" | ")}`).toEqual([]);
    expect(r.consoleErrors.filter((m) => /hydrat/i.test(m))).toEqual([]);
    // The server text is honest without JavaScript: the instant in UTC, zone named.
    expect(r.serverText).toContain("9:30");
    expect(r.serverText).toContain("UTC");
    // After hydration the guardian reads it in THEIR zone (the exact text the
    // island rendered before fix-3) — a deliberate post-hydration update, not
    // a mismatch.
    expect(r.clientText).toBe("Recorded Sep 21, 2026, 2:30 AM.");
    expect(r.serverText).toBe("Recorded Sep 21, 2026, 9:30 AM UTC.");
    const time = host.querySelector<HTMLTimeElement>('[data-testid="safety-notice-ack-done-time"]')!;
    expect(time.tagName).toBe("TIME");
    expect(time.getAttribute("datetime")).toBe("2026-09-21T09:30:00.000Z");
    expect(time.getAttribute("data-zone")).toBe("local");
  });

  it("the server-rendered markup carries the machine-readable instant and says it is UTC", () => {
    process.env.TZ = "UTC";
    host.innerHTML = renderToString(island("2026-09-21T09:30:00.000Z"));
    const time = host.querySelector<HTMLTimeElement>('[data-testid="safety-notice-ack-done-time"]')!;
    expect(time.getAttribute("datetime")).toBe("2026-09-21T09:30:00.000Z");
    expect(time.getAttribute("data-zone")).toBe("utc");
    expect(time.textContent).toContain("UTC");
  });
});
