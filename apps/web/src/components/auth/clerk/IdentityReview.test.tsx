// @vitest-environment jsdom
/**
 * IdentityReview (screens N1 + N2, spec/08): one server state, two framings.
 * The copy discipline is the enumeration oracle — no "we found an account",
 * no role/tenant names, no counts. The request action is one tap, idempotent
 * at the server, and surfaces the IR- reference for support calls. The Clerk
 * session is kept throughout.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
        messages,
      );
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));
const signOut = vi.fn(() => Promise.resolve());
vi.mock("@clerk/nextjs", () => ({ useClerk: () => ({ signOut }) }));
const trackAuthEvent = vi.fn();
vi.mock("@/lib/auth/analytics", () => ({
  trackAuthEvent: (...args: unknown[]) => trackAuthEvent(...args),
}));

import { IdentityReview } from "./IdentityReview";

let container: HTMLDivElement;
let root: Root;

async function render(variant: "adopt" | "generic") {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(React.createElement(IdentityReview, { variant }));
  });
}

beforeEach(() => {
  trackAuthEvent.mockReset();
  vi.unstubAllGlobals();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("IdentityReview", () => {
  it("N1 adopt framing: badges, trust sentence, three steps, request CTA, learner panel", async () => {
    await render("adopt");
    expect(container.querySelector('[data-testid="auth-identity-review"]')).not.toBeNull();
    expect(container.textContent).toContain("Identity confirmed");
    expect(container.textContent).toContain("Access pending");
    expect(container.textContent).toContain("We need a person to connect this");
    expect(container.textContent).toContain("we won't guess");
    expect(container.textContent).toContain("What happens next");
    expect(container.textContent).toContain("Request access review");
    expect(container.textContent).toContain("Your learner can keep working");
    expect(trackAuthEvent).toHaveBeenCalledWith("auth_identity_review_entered", {
      surface: "exchange",
    });
  });

  it("N2 generic framing offers support + org sign-in and never the adopt steps", async () => {
    await render("generic");
    expect(container.textContent).toContain("Let's finish this with a person");
    expect(container.textContent).toContain("Contact support");
    expect(container.textContent).toContain("School or organization sign-in");
    expect(container.textContent).not.toContain("What happens next");
    expect(trackAuthEvent).toHaveBeenCalledWith("auth_identity_review_entered", {
      surface: "review_route",
    });
  });

  it("copy discipline: no enumeration-oracle phrases anywhere", async () => {
    for (const variant of ["adopt", "generic"] as const) {
      await render(variant);
      const text = container.textContent ?? "";
      expect(text.toLowerCase()).not.toContain("we found an account");
      expect(text.toLowerCase()).not.toContain("already in use");
      expect(text.toLowerCase()).not.toContain("already registered");
      act(() => root.unmount());
      container.remove();
    }
    await render("generic"); // leave one mounted for afterEach
  });

  it("request review posts the surface and shows the reference on success", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ reference: "IR-7Q42-8HDK" }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    await render("adopt");
    const btn = container.querySelector<HTMLButtonElement>(
      '[data-testid="auth-identity-review-request"]',
    )!;
    await act(async () => {
      btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/clerk/review",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ surface: "exchange" }) }),
    );
    expect(container.textContent).toContain("Request received");
    expect(container.textContent).toContain("IR-7Q42-8HDK");
    // The CTA collapses once the request stands — no double queue items.
    expect(
      container.querySelector('[data-testid="auth-identity-review-request"]'),
    ).toBeNull();
  });

  it("a failed request keeps the CTA and reassures nothing was lost", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    await render("adopt");
    const btn = container.querySelector<HTMLButtonElement>(
      '[data-testid="auth-identity-review-request"]',
    )!;
    await act(async () => {
      btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.textContent).toContain("nothing was lost");
    expect(
      container.querySelector('[data-testid="auth-identity-review-request"]'),
    ).not.toBeNull();
  });

  it("switch-method signs the Clerk session out back to the start", async () => {
    await render("adopt");
    const btn = container.querySelector<HTMLButtonElement>(
      '[data-testid="auth-identity-review-switch"]',
    )!;
    const assign = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", {
      value: { ...original, assign },
      writable: true,
    });
    try {
      await act(async () => {
        btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
      expect(signOut).toHaveBeenCalled();
      expect(assign).toHaveBeenCalledWith("/signin");
    } finally {
      Object.defineProperty(window, "location", { value: original, writable: true });
    }
  });

  it("switch-method forgets the unsaved child this account left in the tab", async () => {
    const stored = JSON.stringify({ v: 1, key: "learner-create.3f0c7d52-9f1e-4c55-9d0a-1f6f3d1f2a10", body: { firstName: "Mila", dateOfBirth: "2020-01-15" }, savedAt: Date.now() });
    window.sessionStorage.setItem("aivo.onboarding.pending-learner-create", stored);
    await render("adopt");
    const btn = container.querySelector<HTMLButtonElement>('[data-testid="auth-identity-review-switch"]')!;
    const original = window.location;
    Object.defineProperty(window, "location", { value: { ...original, assign: vi.fn() }, writable: true });
    try {
      await act(async () => {
        btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
      expect(window.sessionStorage.getItem("aivo.onboarding.pending-learner-create")).toBeNull();
    } finally {
      Object.defineProperty(window, "location", { value: original, writable: true });
      window.sessionStorage.clear();
    }
  });
});
