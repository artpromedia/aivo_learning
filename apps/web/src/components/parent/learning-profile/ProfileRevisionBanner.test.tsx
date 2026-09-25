// @vitest-environment jsdom
/**
 * ProfileRevisionBanner — every banner kind (D01 03 governance states):
 *   • each kind renders its own copy as a role="status" live region;
 *   • newer-pending and offline name the version they are about, offline
 *     formats its time (never a raw ISO string, never "Invalid Date" — an
 *     unparseable time is left out) and promises no queued send;
 *   • governance banners are amber, never a learner-performance colour;
 *   • every kind resolves in every locale catalog.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as React from "react";
import enMessages from "../../../../messages/en.json";
import { WEB_LOCALES, messagesFor, renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { ProfileRevisionBanner, type ProfileRevisionBannerProps } from "./ProfileRevisionBanner";

const lp = enMessages.parent.learningProfile;

let r: IntlRender | null = null;
afterEach(() => {
  r?.unmount();
  r = null;
});

async function banner(props: ProfileRevisionBannerProps) {
  r?.unmount();
  r = await renderWithIntl(<ProfileRevisionBanner {...props} />);
  const el = r.container.querySelector("[data-banner]") as HTMLElement;
  return { el, text: el.textContent ?? "", errors: r.intlErrors };
}

const KINDS: ProfileRevisionBannerProps[] = [
  { kind: "newerPending", version: 4 },
  { kind: "superseded" },
  { kind: "changesRequested" },
  { kind: "offline", version: 3, syncedAt: "2026-09-20T15:05:00.000Z" },
  { kind: "degraded" },
];

describe("ProfileRevisionBanner — every kind", () => {
  it.each(KINDS)("$kind is a status live region with its own copy", async (props) => {
    const b = await banner(props);
    expect(b.el.getAttribute("role")).toBe("status");
    expect(b.el.getAttribute("data-banner")).toBe(props.kind);
    expect(b.text.trim()).not.toBe("");
    expect(b.errors).toEqual([]);
    // The icon is decorative; the message is the text.
    expect(b.el.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("newer pending names the pending version — the governing one still governs", async () => {
    const b = await banner({ kind: "newerPending", version: 4 });
    expect(b.text).toBe(lp.newerPendingBanner.replace("{version}", "4"));
    expect(b.text).toContain("(v4)");
  });

  it("superseded and changes requested reuse / carry their governance copy", async () => {
    expect((await banner({ kind: "superseded" })).text).toBe(lp.ackSuperseded);
    const changes = await banner({ kind: "changesRequested" });
    expect(changes.text).toBe(lp.banners.changesRequested);
    expect(changes.text).toContain("did not change");
  });

  it("offline names the version and a formatted load time, and promises no queued send", async () => {
    const b = await banner({ kind: "offline", version: 3, syncedAt: "2026-09-20T15:05:00.000Z" });
    expect(b.text).toContain("version 3");
    expect(b.text).toContain("Sep 20, 2026");
    expect(b.text).not.toContain("2026-09-20T");
    expect(b.text).toContain("nothing is sent");
    expect(b.el.className).toContain("var(--session-offline-bg)");
  });

  it("offline with an unparseable load time leaves the time out — never 'Invalid Date'", async () => {
    for (const syncedAt of ["not-a-date", ""]) {
      const b = await banner({ kind: "offline", version: 3, syncedAt });
      expect(b.text).toBe(lp.banners.offlineUndated.replace("{version}", "3"));
      expect(b.text).not.toMatch(/invalid/i);
      expect(b.errors).toEqual([]);
    }
  });

  it("degraded shows nothing rather than stale or guessed data", async () => {
    const b = await banner({ kind: "degraded" });
    expect(b.text).toBe(lp.banners.degraded);
    expect(b.el.className).not.toMatch(/\bred-/);
  });

  it("governance banners are amber; no banner uses a hex literal", async () => {
    for (const props of KINDS) {
      const b = await banner(props);
      if (props.kind === "newerPending" || props.kind === "superseded" || props.kind === "changesRequested") {
        expect(b.el.className).toContain("bg-amber-50");
      }
      expect(b.el.className).not.toMatch(/#[0-9a-f]{3,8}/i);
    }
  });
});

describe("ProfileRevisionBanner — every locale carries every kind", () => {
  it.each(WEB_LOCALES)("%s", async (locale) => {
    const messages = await messagesFor(locale);
    for (const props of [...KINDS, { kind: "offline", version: 3, syncedAt: "not-a-date" } as const]) {
      r = await renderWithIntl(<ProfileRevisionBanner {...props} />, { locale, messages });
      expect(r.intlErrors).toEqual([]);
      const text = r.container.textContent ?? "";
      expect(text.trim()).not.toBe("");
      if (props.kind === "newerPending" || props.kind === "offline") expect(text).toContain(String(props.version));
      r.unmount();
      r = null;
    }
  });
});
