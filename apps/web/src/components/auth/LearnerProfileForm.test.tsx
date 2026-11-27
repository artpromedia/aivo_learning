// @vitest-environment jsdom
/**
 * The learner PIN gate (design handoff D11, board 4f).
 *
 * The locks this file holds:
 *  1. THE PICKER IS A RADIOGROUP. Real role=radio children with aria-checked,
 *     a named group, roving tabindex and arrow keys. aria-pressed (a toggle,
 *     which is what this used to be) must not come back.
 *  2. THE PAD IS OPERABLE WITH NOTHING BUT NATIVE SEMANTICS. Every control is
 *     a real button or link, in DOM order, none removed from the focus order
 *     and none disabled while the learner still needs it, so switch scanning
 *     and keyboard both work without any provider outside a session.
 *  3. TARGETS MATCH THE BOARD. 64px profile targets, 56px pad keys.
 *  4. WRONG ENTRIES STAY CALM. Five tries and the screen offers a grown-up.
 *     No attempt counter, no countdown, no shaming vocabulary, and a paused
 *     gate or an outage never reads as "your PIN is wrong".
 *  5. NO HARDCODED ENGLISH. Every string on the surface comes from a key.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

/** Key paths in, key paths out: anything English left in the DOM is a bug. */
vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => {
    const t = (key: string, vals?: Record<string, unknown>) => {
      const full = `${ns ? `${ns}.` : ""}${key}`;
      if (!vals) return full;
      return `${full}(${Object.entries(vals)
        .map(([k, v]) => `${k}=${String(v)}`)
        .join(",")})`;
    };
    t.has = () => true;
    t.raw = (key: string) => key;
    return t;
  },
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const signIn = vi.fn<(fd: FormData) => Promise<{ ok: false; error: string } | void>>();
const signInBadge = vi.fn<(fd: FormData) => Promise<{ ok: false; error: "invalid_badge" | "unavailable" } | void>>();
vi.mock("@/lib/auth/actions", () => ({
  signInLearner: (fd: FormData) => signIn(fd),
  signInLearnerWithBadge: (fd: FormData) => signInBadge(fd),
}));

import {
  _resetLearnerAnalytics,
  learnerAnalyticsQueueSnapshot,
  validateLearnerEventBatch,
  LEARNER_ANALYTICS_SCHEMA_VERSION,
} from "@/lib/learner-analytics";
import { LearnerProfileForm, type LearnerProfileSummary } from "./LearnerProfileForm";

const PROFILES: readonly LearnerProfileSummary[] = [
  { id: "learner-maya", name: "Maya", initials: "M" },
  { id: "learner-dev", name: "Dev", initials: "D" },
];

let root: Root | null = null;
let host: HTMLElement;

function render(node: React.ReactElement): HTMLElement {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root!.render(node);
  });
  return host;
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

const radios = () => Array.from(host.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
const padKeys = () =>
  Array.from(host.querySelectorAll<HTMLButtonElement>('[role="group"] button'));
const keyLabelled = (label: string) =>
  padKeys().find((b) => (b.textContent ?? "").trim() === label);
const submitButton = () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!;
const hiddenValue = (name: string) =>
  host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!.value;

function press(label: string) {
  act(() => {
    keyLabelled(label)!.click();
  });
}

/** Type a whole PIN through the pad, the way a learner does. */
function typePin(digits: string) {
  for (const d of digits) press(d);
}

async function submitForm() {
  await act(async () => {
    submitButton().click();
    await Promise.resolve();
  });
  await settle();
}

function keydown(el: HTMLElement, key: string) {
  act(() => {
    el.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

/** Every word a learner or a screen reader can reach. */
function readableText(el: HTMLElement): string {
  const attrs: string[] = [];
  el.querySelectorAll("*").forEach((node) => {
    for (const a of Array.from(node.attributes)) {
      if (a.name.startsWith("aria-") || a.name === "alt" || a.name === "title") attrs.push(a.value);
    }
  });
  return `${el.textContent ?? ""} ${attrs.join(" ")}`;
}

const BANNED = [
  "level 1", "level 2", "level 3", "level 4", "level 5",
  "functioning", "deficit", "disorder", "locked down", "streak lost",
  "falling behind", "overdue", "last chance", "too many tries",
];

beforeEach(() => {
  signIn.mockReset().mockResolvedValue(undefined);
  window.localStorage.clear();
  _resetLearnerAnalytics();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  host?.remove();
  _resetLearnerAnalytics();
});

describe("LearnerProfileForm: the profile picker is a radiogroup", () => {
  it("exposes one named group of radios and no toggle semantics", () => {
    render(<LearnerProfileForm profiles={PROFILES} />);

    const group = host.querySelector('[role="radiogroup"]');
    expect(group).not.toBeNull();

    // The group is named by the heading it sits under, so a screen reader
    // announces what is being chosen.
    const labelledBy = group!.getAttribute("aria-labelledby");
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy!)?.textContent).toBe("auth.profile.title");

    expect(radios()).toHaveLength(2);
    expect(radios().map((r) => r.getAttribute("aria-checked"))).toEqual(["true", "false"]);
    // aria-pressed is a toggle. One-of-many is not a toggle.
    expect(host.querySelector("[aria-pressed]")).toBeNull();
  });

  it("keeps the add-profile link OUT of the radiogroup", () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    const group = host.querySelector('[role="radiogroup"]')!;
    expect(group.querySelector("a")).toBeNull();
    expect(host.querySelector('a[href^="/signin"]')).not.toBeNull();
  });

  it("uses roving tabindex so the group is one stop in the focus order", () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    expect(radios().map((r) => r.tabIndex)).toEqual([0, -1]);
  });

  it("moves the choice with arrow keys, Home and End, and carries it into the form", () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    expect(hiddenValue("learnerId")).toBe("learner-maya");

    keydown(radios()[0], "ArrowRight");
    expect(radios().map((r) => r.getAttribute("aria-checked"))).toEqual(["false", "true"]);
    expect(document.activeElement).toBe(radios()[1]);
    expect(hiddenValue("learnerId")).toBe("learner-dev");

    keydown(radios()[1], "Home");
    expect(radios()[0].getAttribute("aria-checked")).toBe("true");
    expect(hiddenValue("learnerId")).toBe("learner-maya");

    keydown(radios()[0], "End");
    expect(radios()[1].getAttribute("aria-checked")).toBe("true");

    // Wraps rather than dead-ending, so a switch user never gets stuck.
    keydown(radios()[1], "ArrowRight");
    expect(radios()[0].getAttribute("aria-checked")).toBe("true");
  });

  it("selects on click, which is what Enter and Space do on a real button", () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    act(() => radios()[1].click());
    expect(radios()[1].getAttribute("aria-checked")).toBe("true");
    expect(hiddenValue("learnerId")).toBe("learner-dev");
  });

  it("gives every profile a 64px target", () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    for (const radio of radios()) {
      // size-16 is 64px in this design system; the avatar is the target.
      expect(radio.querySelector(".size-16")).not.toBeNull();
    }
  });
});

describe("LearnerProfileForm: the pad works with native semantics alone", () => {
  it("is twelve real buttons, none removed from the focus order", () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    const keys = padKeys();
    expect(keys).toHaveLength(12);
    for (const key of keys) {
      expect(key.tagName).toBe("BUTTON");
      expect(key.getAttribute("type")).toBe("button");
      expect(key.disabled).toBe(false);
      expect(key.getAttribute("tabindex")).toBeNull();
      expect(key.className).toContain("focus-visible:ring-2");
    }
    // The pad is announced as one group, not twelve loose buttons.
    expect(host.querySelector('[role="group"]')!.getAttribute("aria-label")).toBe(
      "auth.profile.padLabel",
    );
  });

  it("sizes every key at 56px", () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    for (const key of padKeys()) expect(key.className).toContain("min-h-[56px]");
  });

  it("has no control that is a div listening for clicks", () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    const interactive = Array.from(host.querySelectorAll("*")).filter((el) =>
      ["radio", "group", "radiogroup"].includes(el.getAttribute("role") ?? ""),
    );
    for (const el of interactive) {
      if (el.getAttribute("role") === "radio") expect(el.tagName).toBe("BUTTON");
    }
    expect(host.querySelectorAll("div[onclick], span[onclick]")).toHaveLength(0);
  });

  it("labels the delete key with words, never an icon alone", () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    const del = padKeys().find((b) => b.getAttribute("aria-label"))!;
    expect(del.getAttribute("aria-label")).toBe("auth.profile.deleteDigit");
  });

  it("speaks the entry count, since the dots are decorative", () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    const status = host.querySelector('.sr-only[role="status"]')!;
    expect(status.textContent).toBe("auth.profile.pinProgress(count=0,total=4)");
    typePin("12");
    expect(status.textContent).toBe("auth.profile.pinProgress(count=2,total=4)");
    press("auth.profile.clear");
    expect(status.textContent).toBe("auth.profile.pinProgress(count=0,total=4)");
  });

  it("keeps the sign-in control in the focus order while the PIN is incomplete", async () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    typePin("12");
    expect(submitButton().disabled).toBe(false);

    await submitForm();
    // Nothing was sent: an incomplete PIN is not a wrong PIN.
    expect(signIn).not.toHaveBeenCalled();
    // The live region is present but says nothing: an incomplete PIN is not
    // an error the learner made.
    expect(host.querySelector('[role="alert"]')!.textContent).toBe("");
    expect(host.textContent).toContain("auth.profile.pinIncomplete(total=4)");
  });

  it("says what is missing when this device has no profile yet", async () => {
    render(<LearnerProfileForm profiles={[]} />);
    expect(host.querySelector('[role="radiogroup"]')).toBeNull();
    typePin("1234");
    await submitForm();
    expect(signIn).not.toHaveBeenCalled();
    // Not "that PIN did not work": there is nobody chosen to sign in as, and
    // the way to fix that (a grown-up adds a profile) is on screen.
    expect(host.textContent).toContain("auth.profile.pickFirst");
    expect(host.querySelector('a[href^="/signin"]')).not.toBeNull();
  });

  it("sends the PIN when it is complete", async () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    typePin("1234");
    await submitForm();
    expect(signIn).toHaveBeenCalledTimes(1);
    const fd = signIn.mock.calls[0][0];
    expect(fd.get("pin")).toBe("1234");
    expect(fd.get("learnerId")).toBe("learner-maya");
  });
});

describe("LearnerProfileForm: wrong entries stay calm", () => {
  async function failTimes(n: number, error = "bad_pin") {
    signIn.mockResolvedValue({ ok: false, error });
    for (let i = 0; i < n; i++) {
      typePin("1234");
      await submitForm();
    }
  }

  it("says only that the PIN did not work, and clears for a plain retry", async () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    await failTimes(1);
    expect(host.querySelector('[role="alert"]')!.textContent).toBe("auth.profile.badPin");
    expect(hiddenValue("pin")).toBe("");
    expect(host.querySelector('[data-testid="pin-help-offer"]')).toBeNull();
  });

  it("shows no attempt counter and no countdown anywhere", async () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    await failTimes(4);
    const text = readableText(host);
    expect(text).not.toMatch(/\b\d+\s*(of|\/)\s*5\b/);
    expect(text.toLowerCase()).not.toContain("attempt");
    expect(host.querySelector('[data-testid="pin-help-offer"]')).toBeNull();
  });

  it("offers a grown-up on the fifth try, without shaming", async () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    await failTimes(5);

    const offer = host.querySelector<HTMLElement>('[data-testid="pin-help-offer"]')!;
    expect(offer).not.toBeNull();
    expect(offer.textContent).toContain("auth.profile.help.title");
    expect(offer.textContent).toContain("auth.profile.help.body");
    expect(offer.querySelector("a")!.textContent).toBe("auth.profile.help.cta");

    // The offer arrives inside a live region, so it is announced rather than
    // appearing silently.
    expect(offer.closest('[role="status"]')).not.toBeNull();

    const text = readableText(host).toLowerCase();
    for (const word of BANNED) expect(text).not.toContain(word);
  });

  it("keeps the pad usable after the offer appears", async () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    await failTimes(5);
    for (const key of padKeys()) expect(key.disabled).toBe(false);
    expect(submitButton().disabled).toBe(false);
  });

  it("records pin_help_requested only when the learner actually asks", async () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    await failTimes(5);
    expect(learnerAnalyticsQueueSnapshot().map((e) => e.name)).not.toContain("pin_help_requested");

    // jsdom would try to follow the href; the click still reaches React first.
    const swallowNavigation = (e: Event) => e.preventDefault();
    document.addEventListener("click", swallowNavigation);
    act(() => {
      host.querySelector<HTMLAnchorElement>('[data-testid="pin-help-offer"] a')!.click();
    });
    document.removeEventListener("click", swallowNavigation);

    const events = learnerAnalyticsQueueSnapshot().filter((e) => e.name === "pin_help_requested");
    expect(events).toHaveLength(1);
    expect(events[0].props).toEqual({ attempt: 5 });
    // The event has to survive the real closed-vocabulary validator, since a
    // batch the route refuses is a batch that is dropped whole.
    expect(
      validateLearnerEventBatch({
        schemaVersion: LEARNER_ANALYTICS_SCHEMA_VERSION,
        surface: "web",
        events,
      }).ok,
    ).toBe(true);
  });

  it("does not tell a learner their PIN is wrong when the gate is paused", async () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    await failTimes(1, "locked");
    expect(host.querySelector('[role="alert"]')!.textContent).toBe("auth.profile.lockedTryLater");
    // A paused gate is exactly when a grown-up helps, so the offer is there
    // straight away rather than after five more tries.
    expect(host.querySelector('[data-testid="pin-help-offer"]')).not.toBeNull();

    // And it stays: an offer that flickers away on the next try is worse than
    // one that was never made.
    await failTimes(1, "bad_pin");
    expect(host.querySelector('[data-testid="pin-help-offer"]')).not.toBeNull();
  });

  it("does not tell a learner their PIN is wrong when the service is down", async () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    await failTimes(5, "unavailable");
    expect(host.querySelector('[role="alert"]')!.textContent).toBe("auth.profile.unavailable");
    // An outage is not the learner's doing: it never accumulates against them,
    // and a new PIN would not fix it, so the grown-up offer stays away.
    expect(host.querySelector('[data-testid="pin-help-offer"]')).toBeNull();
  });
});

describe("LearnerProfileForm: no hardcoded English", () => {
  it("renders nothing but key paths, learner names and digits", () => {
    render(<LearnerProfileForm profiles={PROFILES} />);

    const allowed = new Set([
      ...PROFILES.map((p) => p.name),
      ...PROFILES.map((p) => p.initials ?? ""),
      ...["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"],
      "🙋",
      "",
    ]);
    const leftovers: string[] = [];
    const walk = (node: Node) => {
      if (node.nodeType === 3) {
        const value = (node.nodeValue ?? "").trim();
        if (!value || allowed.has(value) || value.startsWith("auth.profile.")) return;
        leftovers.push(value);
        return;
      }
      node.childNodes.forEach(walk);
    };
    host.childNodes.forEach(walk);
    expect(leftovers).toEqual([]);

    for (const el of Array.from(host.querySelectorAll("[aria-label]"))) {
      expect(el.getAttribute("aria-label")!).toMatch(/^auth\.profile\./);
    }
  });

  it("has no em-dash anywhere on the surface", () => {
    render(<LearnerProfileForm profiles={PROFILES} />);
    expect(readableText(host)).not.toContain("—");
  });
});

describe("approved learner PIN entry", () => {
  it.each(["4826", "48261", "482610"])("waits for Done before submitting a %s sample PIN", async pin => {
    render(<LearnerProfileForm profiles={PROFILES} accessV2 />);
    act(() => radios()[1].click());
    typePin(pin);
    expect(signIn).not.toHaveBeenCalled();
    expect(submitButton().textContent).toContain("auth.access.done");
    await submitForm();
    expect(signIn).toHaveBeenCalledTimes(1);
    const data = signIn.mock.calls[0][0];
    expect(data.get("learnerId")).toBe(PROFILES[1].id);
    expect(data.get("pin")).toBe(pin);
  });
});


describe("finding an existing profile on a shared device", () => {
  it.each([false, true])("opens learner ID and PIN on an empty device (accessV2=%s)", async (accessV2) => {
    render(<LearnerProfileForm profiles={[]} accessV2={accessV2} />);
    act(() => host.querySelector<HTMLButtonElement>('[data-testid="existing-learner-pin-toggle"]')!.click());
    const field = host.querySelector<HTMLInputElement>("#existing-learner-id")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "existing-child");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    typePin("416293");
    await submitForm();
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(signIn.mock.calls[0]![0].get("learnerId")).toBe("existing-child");
    expect(signIn.mock.calls[0]![0].get("pin")).toBe("416293");
  });

  it("reads a photographed QR through the same badge exchange and closes the bitmap", async () => {
    const issued = "aivo://badge?t=aivo_badge_v1.photo.signature";
    const bitmap = { close:vi.fn() };
    const detect = vi.fn(async () => [{rawValue:issued}]);
    vi.stubGlobal("BarcodeDetector", class { detect = detect; });
    vi.stubGlobal("createImageBitmap", vi.fn(async () => bitmap));
    try {
      render(<LearnerProfileForm profiles={[]} accessV2 />);
      act(() => host.querySelector<HTMLButtonElement>('[data-testid="school-badge-toggle"]')!.click());
      const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
      Object.defineProperty(input, "files", {value:[new File(["photo"],"badge.png",{type:"image/png"})]});
      await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
      await settle();
      expect(detect).toHaveBeenCalledWith(bitmap);
      expect(signInBadge.mock.calls.at(-1)?.[0].get("badgeToken")).toBe(issued);
      expect(bitmap.close).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); }
  });

  it("keeps teacher-issued badges available when another learner is paired", async () => {
    render(<LearnerProfileForm profiles={PROFILES} accessV2 />);
    act(() => host.querySelector<HTMLButtonElement>('[data-testid="school-badge-toggle"]')!.click());
    const form = host.querySelector<HTMLFormElement>('[data-testid="school-badge-form"]')!;
    const field = form.elements.namedItem("badgeToken") as HTMLInputElement;
    const issued = "aivo://badge?t=aivo_badge_v1.example.signature";
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, issued);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    signInBadge.mockResolvedValueOnce({ ok:false, error:"invalid_badge" });
    await act(async () => form.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
    expect(signInBadge.mock.calls.at(-1)?.[0].get("badgeToken")).toBe(issued);
    expect(form.querySelector('[role="alert"]')?.textContent).toContain("auth.profile.schoolBadgeInvalid");
    expect(signIn).not.toHaveBeenCalled();
  });
});
