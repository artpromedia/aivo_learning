// @vitest-environment jsdom
/**
 * My Learning Setup (design handoff D4, board 3a).
 *
 * The locks this file exists to hold:
 *  1. A LEARNER CANNOT SWITCH OFF A SUPPORT AN ADULT SET. The refusal is a
 *     403 `adult_approval_required`, the server writes nothing, the switch
 *     never moves (it is not applied and then reverted), and the "ask an
 *     adult" affordance appears.
 *  2. ADDING SUPPORT IS INSTANT. The switch reads "on" in the same frame the
 *     learner pressed it, before any network round trip.
 *  3. SESSION CHOICES CLEAR AT SESSION END. A chip chosen today is gone once
 *     the exit path calls clearSessionPrefs.
 *  4. A QUEUED WRITE RECONCILES IDEMPOTENTLY on the next mount, and says
 *     "waiting to save" rather than "saved" while it is queued.
 *  5. The four sections are landmark regions with real switch controls, and
 *     nothing on the surface names a level or a clinical label.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ACCESSIBILITY_DEFAULTS, type AccessibilityProfile } from "@aivo/accessibility-contract";
import type { Result } from "@/lib/contracts/types";
import type {
  AccommodationChangeRequest,
  LearnerPreferencesRead,
  LearnerPreferencesWrite,
} from "@/lib/api/learner-preferences";
import { PREFS_OUTBOX_KEY } from "./prefsOutbox";
import { SESSION_PREFS_KEY, clearSessionPrefs, localDay } from "./sessionPrefs";

/**
 * Only the copy the assertions read. Everything else falls through to its key
 * path, which is what the merge agent will replace with the real catalog.
 */
const FRAGMENT: Record<string, string> = {
  "learner.setup.title": "My Learning Setup",
  "learner.setup.saved": "Saved.",
  "learner.setup.waitingToSave": "Waiting to save. This lands when you are back online.",
  "learner.setup.needsAdult": "An adult needs to say yes to this one.",
  "learner.setup.prefs.on": "On",
  "learner.setup.prefs.off": "Off",
  "learner.setup.prefs.adultSet": "An adult turned this on",
  "learner.setup.prefs.pending": "Waiting to save",
  "learner.setup.prefs.rows.readAloud.label": "Read things to me",
  "learner.setup.prefs.rows.largeText.label": "Bigger text and spacing",
  "learner.setup.adult.ask": "Ask an adult",
  "learner.setup.adult.cancel": "Cancel ask",
  "learner.setup.adult.empty": "Nothing is waiting on an adult right now.",
};

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => {
    const t = (key: string, vals?: Record<string, unknown>) => {
      const full = `${ns ? `${ns}.` : ""}${key}`;
      let s = FRAGMENT[full] ?? full;
      if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    };
    t.raw = (key: string) => key;
    return t;
  },
  useFormatter: () => ({
    dateTime: (value: Date) =>
      new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(value),
  }),
  useLocale: () => "en",
}));

// The language section owns its own reads and routing; it has its own tests.
vi.mock("@/components/learner/LearnerLanguageSection", () => ({
  LearnerLanguageSection: () => <section data-testid="learner-language-section" />,
}));

const tracked: { name: string; props: Record<string, unknown> }[] = [];
vi.mock("@/lib/learner-analytics", () => ({
  trackLearnerEvent: (name: string, props: Record<string, unknown> = {}) => {
    tracked.push({ name, props });
  },
}));

const api = {
  getLearnerPreferences: vi.fn<() => Promise<Result<LearnerPreferencesRead>>>(),
  saveLearnerPreferences:
    vi.fn<(learnerId: string, patch: Partial<AccessibilityProfile>) => Promise<Result<LearnerPreferencesWrite>>>(),
  listAccommodationRequests:
    vi.fn<() => Promise<Result<{ requests: AccommodationChangeRequest[] }>>>(),
  createAccommodationRequest:
    vi.fn<() => Promise<Result<{ id: string; status: string; requestedAt: string | null }>>>(),
  cancelAccommodationRequest:
    vi.fn<() => Promise<Result<{ id: string; status: string; resolvedAt: string | null }>>>(),
};

vi.mock("@/lib/api/learner-preferences", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/learner-preferences")>(
    "@/lib/api/learner-preferences",
  );
  return {
    ...actual,
    getLearnerPreferences: (...args: unknown[]) => api.getLearnerPreferences(...(args as [])),
    saveLearnerPreferences: (learnerId: string, patch: Partial<AccessibilityProfile>) =>
      api.saveLearnerPreferences(learnerId, patch),
    listAccommodationRequests: (...args: unknown[]) => api.listAccommodationRequests(...(args as [])),
    createAccommodationRequest: (...args: unknown[]) => api.createAccommodationRequest(...(args as [])),
    cancelAccommodationRequest: (...args: unknown[]) => api.cancelAccommodationRequest(...(args as [])),
  };
});

const { MyLearningSetup } = await import("./MyLearningSetup");

const LEARNER = "learner-1";

function profile(overrides: Partial<AccessibilityProfile> = {}): AccessibilityProfile {
  return { ...ACCESSIBILITY_DEFAULTS, ...overrides };
}

function ok<T>(data: T): Result<T> {
  return { status: "success", data };
}

let root: Root | null = null;
let host: HTMLElement;

async function mount(): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<MyLearningSetup learnerId={LEARNER} />);
  });
  return host;
}

function switchFor(field: string): HTMLButtonElement {
  const row = host.querySelector(`[data-testid="pref-row-${field}"]`);
  const control = row?.querySelector('button[role="switch"]');
  if (!control) throw new Error(`no switch for ${field}`);
  return control as HTMLButtonElement;
}

async function click(el: HTMLElement): Promise<void> {
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

const notice = () => host.querySelector('[data-testid="setup-notice"]')?.textContent ?? "";

beforeEach(() => {
  tracked.length = 0;
  window.localStorage.clear();
  for (const fn of Object.values(api)) fn.mockReset();
  api.getLearnerPreferences.mockResolvedValue(ok({ prefs: profile() }));
  api.listAccommodationRequests.mockResolvedValue(ok({ requests: [] }));
  api.saveLearnerPreferences.mockImplementation(async (_learnerId, patch) =>
    ok({ status: "updated", learnerId: LEARNER, prefs: profile(patch) }),
  );
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
});

describe("the four sections", () => {
  it("renders each section as a named landmark region", async () => {
    await mount();
    for (const id of ["setup-floor", "setup-prefs", "setup-session", "setup-adult"]) {
      const section = host.querySelector(`[data-testid="${id}"]`);
      expect(section, id).toBeTruthy();
      expect(section!.tagName).toBe("SECTION");
      const labelledBy = section!.getAttribute("aria-labelledby");
      expect(labelledBy, `${id} needs an accessible name to be a landmark`).toBeTruthy();
      expect(host.querySelector(`#${labelledBy}`)?.textContent?.trim().length).toBeGreaterThan(0);
    }
  });

  it("lists the shared support floor as chips, never as controls", async () => {
    await mount();
    const floor = host.querySelector('[data-testid="setup-floor"]')!;
    expect(floor.querySelectorAll("li").length).toBe(9);
    expect(floor.querySelectorAll("button").length).toBe(0);
    // Every chip carries a word, so no meaning rides on an emoji alone.
    for (const chip of Array.from(floor.querySelectorAll("li"))) {
      expect(chip.textContent?.replace(/[^\p{L}]/gu, "").length ?? 0).toBeGreaterThan(1);
    }
  });

  it("uses real switches with their state in words", async () => {
    await mount();
    const control = switchFor("largeText");
    expect(control.getAttribute("role")).toBe("switch");
    expect(control.getAttribute("aria-checked")).toBe("false");
    expect(control.textContent).toContain("Off");
  });

  it("names no support level and no clinical label anywhere in the DOM", async () => {
    await mount();
    const text = (host.textContent ?? "").toLowerCase();
    for (const banned of ["level 1", "level 2", "functioning", "deficit", "disorder"]) {
      expect(text.includes(banned), banned).toBe(false);
    }
  });
});

describe("adding support", () => {
  it("applies in the same frame and then persists", async () => {
    let resolveWrite: ((r: Result<LearnerPreferencesWrite>) => void) | null = null;
    api.saveLearnerPreferences.mockImplementation(
      () => new Promise((resolve) => { resolveWrite = resolve; }),
    );
    await mount();

    await click(switchFor("largeText"));

    // Applied before the write resolved: no waiting for the network.
    expect(switchFor("largeText").getAttribute("aria-checked")).toBe("true");
    expect(api.saveLearnerPreferences).toHaveBeenCalledWith(LEARNER, { largeText: true });
    expect(tracked).toContainEqual({
      name: "pref_changed",
      props: { key: "large_text", state: "on" },
    });

    await act(async () => {
      resolveWrite!(ok({ status: "updated", learnerId: LEARNER, prefs: profile({ largeText: true }) }));
    });
    expect(notice()).toBe("Saved.");
  });

  it("keeps an addition and says it is waiting when the write cannot be delivered", async () => {
    api.saveLearnerPreferences.mockResolvedValue({
      status: "error",
      error: { code: "NETWORK", message: "Network error" },
    });
    await mount();

    await click(switchFor("largeText"));

    expect(switchFor("largeText").getAttribute("aria-checked")).toBe("true");
    expect(notice()).toBe("Waiting to save. This lands when you are back online.");
    // Queued on the device, not lost.
    expect(window.localStorage.getItem(PREFS_OUTBOX_KEY)).toContain("largeText");
    expect(host.querySelector('[data-testid="pref-row-largeText"]')?.textContent).toContain(
      "Waiting to save",
    );
  });
});

describe("a support an adult set", () => {
  beforeEach(() => {
    api.getLearnerPreferences.mockResolvedValue(ok({ prefs: profile({ readAloud: true }) }));
    api.saveLearnerPreferences.mockResolvedValue({
      status: "error",
      error: {
        code: "SVC_403",
        message: "adult_approval_required",
        details: { fields: ["readAloud"] },
      },
    });
  });

  it("cannot be switched off: nothing is written, the switch does not move", async () => {
    await mount();
    expect(switchFor("readAloud").getAttribute("aria-checked")).toBe("true");

    await click(switchFor("readAloud"));

    // The server writes nothing, so the surface changes nothing.
    expect(switchFor("readAloud").getAttribute("aria-checked")).toBe("true");
    expect(api.saveLearnerPreferences).toHaveBeenCalledTimes(1);
    expect(api.saveLearnerPreferences).toHaveBeenCalledWith(LEARNER, { readAloud: false });
    expect(notice()).toBe("An adult needs to say yes to this one.");
    // Nothing is queued for later: this refusal is not a delivery problem.
    expect(window.localStorage.getItem(PREFS_OUTBOX_KEY)).toBeNull();
    // And no pref_changed was reported for a change that did not happen.
    expect(tracked.filter((e) => e.name === "pref_changed")).toEqual([]);
  });

  it("surfaces the ask-an-adult affordance, and filing it creates a cancellable row", async () => {
    api.createAccommodationRequest.mockResolvedValue(
      ok({ id: "req-1", status: "pending", requestedAt: "2026-05-12T09:00:00.000Z" }),
    );
    api.cancelAccommodationRequest.mockResolvedValue(
      ok({ id: "req-1", status: "cancelled", resolvedAt: "2026-05-12T10:00:00.000Z" }),
    );
    await mount();
    await click(switchFor("readAloud"));

    const managed = host.querySelector('[data-testid="adult-managed-readAloud"]');
    expect(managed).toBeTruthy();
    expect(managed!.textContent).toContain("Ask an adult");
    // The row the learner cannot switch off says why, in words, on the row.
    expect(host.querySelector('[data-testid="pref-row-readAloud"]')?.textContent).toContain(
      "An adult turned this on",
    );

    await click(managed!.querySelector("button")!);

    expect(api.createAccommodationRequest).toHaveBeenCalledWith({
      learnerId: LEARNER,
      kind: "remove_support",
      field: "readAloud",
    });
    expect(tracked).toContainEqual({
      name: "adult_request_created",
      props: { kind: "remove_support", key: "read_aloud" },
    });

    const pendingRow = host.querySelector('[data-testid="adult-pending-readAloud"]');
    expect(pendingRow).toBeTruthy();
    expect(pendingRow!.textContent).toContain("Cancel ask");

    await click(pendingRow!.querySelector("button")!);

    expect(api.cancelAccommodationRequest).toHaveBeenCalledWith(LEARNER, "req-1");
    expect(tracked).toContainEqual({
      name: "adult_request_cancelled",
      props: { kind: "remove_support", key: "read_aloud" },
    });
    expect(host.querySelector('[data-testid="adult-pending-readAloud"]')).toBeNull();
  });
});

describe("a refusal that no adult can approve", () => {
  it("says so instead of offering the adult path", async () => {
    api.getLearnerPreferences.mockResolvedValue(ok({ prefs: profile({ readAloud: true }) }));
    api.saveLearnerPreferences.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden" },
    });
    await mount();

    await click(switchFor("readAloud"));

    expect(notice()).toBe("learner.setup.notYours");
    expect(host.querySelector('[data-testid="adult-managed-readAloud"]')).toBeNull();
  });
});

describe("just for today", () => {
  it("chooses a session-only support and clears it at session end", async () => {
    await mount();
    const chip = host.querySelector('[data-testid="session-chip-quietCelebration"]') as HTMLButtonElement;
    expect(chip.getAttribute("aria-pressed")).toBe("false");

    await click(chip);

    expect(
      (host.querySelector('[data-testid="session-chip-quietCelebration"]') as HTMLElement).getAttribute(
        "aria-pressed",
      ),
    ).toBe("true");
    expect(window.localStorage.getItem(SESSION_PREFS_KEY)).toContain("quietCelebration");
    expect(tracked).toContainEqual({
      name: "session_choice",
      props: { key: "quiet_celebration", state: "on" },
    });
    // A session choice never writes to the stored profile.
    expect(api.saveLearnerPreferences).not.toHaveBeenCalled();

    // End of session (the exit screen and sign-out call this).
    clearSessionPrefs();
    act(() => root!.unmount());
    host.remove();

    await mount();
    expect(
      (host.querySelector('[data-testid="session-chip-quietCelebration"]') as HTMLElement).getAttribute(
        "aria-pressed",
      ),
    ).toBe("false");
  });

  it("shows a session choice as on without changing what is stored", async () => {
    window.localStorage.setItem(
      SESSION_PREFS_KEY,
      JSON.stringify({
        schemaVersion: 1,
        learnerId: LEARNER,
        day: localDay(),
        prefs: { reducedMotion: true },
      }),
    );
    await mount();
    expect(switchFor("reducedMotion").getAttribute("aria-checked")).toBe("true");
    expect(api.saveLearnerPreferences).not.toHaveBeenCalled();
  });
});

describe("reconnecting", () => {
  it("replays a queued patch on mount, idempotently, and clears the queue", async () => {
    window.localStorage.setItem(
      PREFS_OUTBOX_KEY,
      JSON.stringify({
        schemaVersion: 1,
        learnerId: LEARNER,
        patch: { largeText: true },
        queuedAt: "2026-05-12T09:00:00.000Z",
      }),
    );

    await mount();

    expect(api.saveLearnerPreferences).toHaveBeenCalledWith(LEARNER, { largeText: true });
    expect(switchFor("largeText").getAttribute("aria-checked")).toBe("true");
    expect(window.localStorage.getItem(PREFS_OUTBOX_KEY)).toBeNull();

    // A second mount has nothing left to replay: the merge already landed.
    const callsAfterFirst = api.saveLearnerPreferences.mock.calls.length;
    act(() => root!.unmount());
    host.remove();
    await mount();
    expect(api.saveLearnerPreferences.mock.calls.length).toBe(callsAfterFirst);
  });

  it("drops the queued fields an adult has to approve and keeps the rest", async () => {
    window.localStorage.setItem(
      PREFS_OUTBOX_KEY,
      JSON.stringify({
        schemaVersion: 1,
        learnerId: LEARNER,
        patch: { readAloud: false, largeText: true },
        queuedAt: "2026-05-12T09:00:00.000Z",
      }),
    );
    api.getLearnerPreferences.mockResolvedValue(ok({ prefs: profile({ readAloud: true }) }));
    let call = 0;
    api.saveLearnerPreferences.mockImplementation(async (_learnerId, patch) => {
      call += 1;
      if (call === 1) {
        return {
          status: "error",
          error: {
            code: "SVC_403",
            message: "adult_approval_required",
            details: { fields: ["readAloud"] },
          },
        };
      }
      return ok({
        status: "updated",
        learnerId: LEARNER,
        prefs: profile({ readAloud: true, ...patch }),
      });
    });

    await mount();

    expect(switchFor("readAloud").getAttribute("aria-checked")).toBe("true");
    expect(switchFor("largeText").getAttribute("aria-checked")).toBe("true");
    expect(window.localStorage.getItem(PREFS_OUTBOX_KEY)).toBeNull();
    expect(host.querySelector('[data-testid="adult-managed-readAloud"]')).toBeTruthy();
  });
});

describe("when the read fails", () => {
  it("says so and offers a retry instead of showing defaults as the learner's setup", async () => {
    api.getLearnerPreferences.mockResolvedValue({
      status: "error",
      error: { code: "NETWORK", message: "Network error" },
    });
    await mount();

    expect(host.querySelector('[data-testid="pref-row-largeText"]')).toBeNull();
    const prefs = host.querySelector('[data-testid="setup-prefs"]')!;
    expect(prefs.textContent).toContain("learner.setup.readFailed");

    api.getLearnerPreferences.mockResolvedValue(ok({ prefs: profile({ largeText: true }) }));
    await click(prefs.querySelector("button")!);
    expect(switchFor("largeText").getAttribute("aria-checked")).toBe("true");
  });
});
