// @vitest-environment jsdom
/**
 * The parent-to-learner PIN gate (/onboarding/pin-gate) and the three ways
 * signInLearner can refuse: a wrong PIN, a gate that is locked after too many
 * tries, and a PIN service that cannot be reached.
 *
 * The page used to set one flag for any refusal and show the wrong-PIN line
 * for all three. A child who typed the right PIN during an outage was told it
 * was wrong, and kept trying against a lock that was already on.
 *
 * Pinned: each refusal shows its own line (the same lines the learner profile
 * form shows, from the same catalog keys), in every locale, and only a wrong
 * PIN highlights the dots with a static ring. No refusal shakes them.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, messagesFor, WEB_LOCALES, type IntlRender } from "@/test/render-with-intl";

const signInLearner = vi.fn();
vi.mock("@/lib/auth/actions", () => ({ signInLearner: (...a: unknown[]) => signInLearner(...a) }));
vi.mock("@/lib/api", () => ({
  listLearnersForParent: vi.fn(async () => ({ status: "success", data: [] })),
  requestPinHelp: vi.fn(async () => ({ status: "success" })),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams("learnerId=learner-1&name=Mila"),
}));

import PinGatePage from "../page";

type Catalog = { onboarding: { pinGate: Record<string, string> }; auth: { profile: Record<string, string> } };

let view: IntlRender | null = null;

const key = (digit: string) =>
  Array.from(view!.container.querySelectorAll("button")).find((b) => b.textContent?.trim() === digit) as HTMLButtonElement;
const errorLine = () => view!.container.querySelector('[data-testid="pin-gate-error"]');
const dots = () => view!.container.querySelector('[aria-hidden="true"].flex.justify-center') as HTMLElement;

/** Type a full PIN and wait for the refusal to be shown. */
async function enterPin(digits = "4821") {
  for (const d of digits) await act(async () => key(d).click());
  await act(async () => new Promise((r) => setTimeout(r, 0)));
}

async function gateRefusing(error: string, locale: (typeof WEB_LOCALES)[number] = "en") {
  signInLearner.mockResolvedValue({ ok: false, error });
  const messages = await messagesFor(locale);
  view = await renderWithIntl(<PinGatePage />, { locale, messages });
  await enterPin();
  return messages as unknown as Catalog;
}

beforeEach(() => {
  signInLearner.mockReset();
});
afterEach(() => {
  view?.unmount();
  view = null;
});

describe("PIN gate: what a refused sign-in says", () => {
  it("sends the PIN for the learner in the link", async () => {
    await gateRefusing("bad_pin");
    expect(signInLearner).toHaveBeenCalledTimes(1);
    const fd = signInLearner.mock.calls[0]![0] as FormData;
    expect(fd.get("learnerId")).toBe("learner-1");
    expect(fd.get("pin")).toBe("4821");
  });

  it("a wrong PIN shows the localized error and a static ring without shaking", async () => {
    const en = await gateRefusing("bad_pin");
    expect(errorLine()?.textContent).toBe(en.onboarding.pinGate.error);
    expect(dots().classList.contains("ring-2")).toBe(true);
    expect(dots().className).not.toContain("animate-shake");
    expect(view!.intlErrors).toEqual([]);
  });

  it("a locked gate says sign-in is paused, not that the PIN is wrong", async () => {
    const en = await gateRefusing("locked");
    expect(errorLine()?.textContent).toBe(en.auth.profile.lockedTryLater);
    expect(errorLine()?.textContent).toBe("Sign-in is paused for a little while. You can try again soon, or ask a grown-up.");
    expect(errorLine()?.textContent).not.toBe(en.onboarding.pinGate.error);
    expect(dots().className).not.toContain("animate-shake");
    expect(dots().classList.contains("ring-2")).toBe(false);
    expect(view!.intlErrors).toEqual([]);
  });

  it("an unreachable PIN service says so, and that it is not about the PIN", async () => {
    const en = await gateRefusing("unavailable");
    expect(errorLine()?.textContent).toBe(en.auth.profile.unavailable);
    expect(errorLine()?.textContent).toBe("We can’t sign you in right now. That is not about your PIN. Try again soon.");
    expect(errorLine()?.textContent).not.toBe(en.onboarding.pinGate.error);
    expect(dots().className).not.toContain("animate-shake");
    expect(dots().classList.contains("ring-2")).toBe(false);
    expect(view!.intlErrors).toEqual([]);
  });

  it("a refusal the page does not know is treated as a wrong PIN, as before", async () => {
    const en = await gateRefusing("something_new");
    expect(errorLine()?.textContent).toBe(en.onboarding.pinGate.error);
  });

  it("typing again clears the line, and the next refusal shows its own", async () => {
    const en = await gateRefusing("unavailable");
    expect(errorLine()?.textContent).toBe(en.auth.profile.unavailable);
    await act(async () => key("1").click());
    expect(errorLine()).toBeNull();
    signInLearner.mockResolvedValue({ ok: false, error: "locked" });
    await enterPin("234");
    expect(errorLine()?.textContent).toBe(en.auth.profile.lockedTryLater);
  });

  it.each(WEB_LOCALES)("shows three different lines in %s, each from the catalog", async (locale) => {
    const seen: string[] = [];
    for (const [error, pick] of [
      ["bad_pin", (m: Catalog) => m.onboarding.pinGate.error],
      ["locked", (m: Catalog) => m.auth.profile.lockedTryLater],
      ["unavailable", (m: Catalog) => m.auth.profile.unavailable],
    ] as const) {
      const messages = await gateRefusing(error, locale);
      expect(errorLine()?.textContent).toBe(pick(messages));
      expect(view!.intlErrors).toEqual([]);
      seen.push(errorLine()!.textContent!);
      view!.unmount();
      view = null;
    }
    expect(new Set(seen).size).toBe(3);
  });
});
