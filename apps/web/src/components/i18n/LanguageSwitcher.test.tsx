// @vitest-environment jsdom
/**
 * LanguageSwitcher + useLocalePreferences — the option-source, commit, announcement and
 * keyboard contracts the unified language system is built on:
 *
 *   • a 401 from the account endpoint means ANONYMOUS OPTIONS, never an empty picker;
 *   • the trigger label is the static registry endonym — identical before and after any
 *     fetch resolves (no hydration reflow);
 *   • an authenticated commit writes the account FIRST; cookie, document and route move only
 *     after success; a failed write reverts, does not navigate, and explains itself;
 *   • an org-disabled or unpublished row explains itself and cannot commit;
 *   • the family cascade is offered ONLY with the server-computed guardianship capability;
 *   • exactly one live-region announcement per outcome — polite success in the new
 *     language, assertive failure in the old;
 *   • APG keyboard behavior with focus restored to the trigger by identity;
 *   • diacritic-insensitive search; per-row lang metadata; ≥44px target contract.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { publicLocaleOptions, LOCALE_COOKIE } from "@aivo/i18n-contract";
import enMessages from "../../../messages/en.json";

/* ------------------------------------------------------------------ module mocks */

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
  usePathname: () => "/parent",
}));

let activeLocale = "en";
vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
        enMessages as Record<string, unknown>,
      );
  return {
    useLocale: () => activeLocale,
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)(?:,[^}]*)?\}/g, (_, name: string) =>
        String(vals?.[name] ?? `{${name}}`),
      );
    },
  };
});

// The cascade dialog's own behavior is tested elsewhere; here only its GATING matters.
vi.mock("./FamilyCascadeDialog", () => ({
  FamilyCascadeDialog: () => <div data-testid="lp-cascade-dialog" />,
}));

import { LanguageSwitcher } from "./LanguageSwitcher";
import {
  LocaleLiveRegion,
  __resetDeviceSeedForTests,
} from "@/hooks/useLocalePreferences";

/* ------------------------------------------------------------------ fetch control */

type Handler = (url: string, init?: RequestInit) => { status: number; body: unknown } | null;
let handlers: Handler[] = [];

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

beforeEach(() => {
  handlers = [];
  push.mockClear();
  refresh.mockClear();
  activeLocale = "en";
  __resetDeviceSeedForTests();
  // Clean cookie jar between tests.
  document.cookie = `${LOCALE_COOKIE}=; path=/; max-age=0`;
  document.documentElement.lang = "en";
  document.documentElement.dir = "ltr";
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    for (const h of handlers) {
      const res = h(url, init);
      if (res) return jsonResponse(res.status, res.body);
    }
    throw new Error(`Unhandled fetch in test: ${init?.method ?? "GET"} ${url}`);
  });
});

const OPTIONS = publicLocaleOptions("en");

function accountPayload(overrides: Record<string, unknown> = {}) {
  return {
    stored: true,
    preferences: {
      uiLocale: "en",
      notificationLocale: null,
      preferredContentLocale: null,
      source: "self",
      explicit: true,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    effective: {
      uiLocale: "en",
      notificationLocale: "en",
      preferredContentLocale: "en",
      direction: "ltr",
      sources: { ui: "user", notification: "user", content: "user" },
      fallbackApplied: false,
    },
    organizationPolicy: null,
    options: OPTIONS,
    capabilities: { canManageFamilyLanguage: false },
    ...overrides,
  };
}

/** Default network: anonymous account (401) + live public endpoint. */
function anonymousNetwork() {
  handlers.push((url, init) => {
    if (url.includes("/api/account/language-preferences")) {
      return { status: 401, body: { status: "error", code: "UNAUTHENTICATED" } };
    }
    if (url.includes("/api/public/locale-options")) {
      return { status: 200, body: { status: "ok", data: { options: OPTIONS } } };
    }
    return null;
  });
}

function authenticatedNetwork(payload = accountPayload(), patch?: Handler) {
  handlers.push((url, init) => {
    if (url.includes("/api/account/language-preferences")) {
      if ((init?.method ?? "GET") === "PATCH") {
        return patch
          ? patch(url, init)
          : { status: 200, body: { status: "ok", data: payload } };
      }
      return { status: 200, body: { status: "ok", data: payload } };
    }
    if (url.includes("/api/public/locale-options")) {
      return { status: 200, body: { status: "ok", data: { options: OPTIONS } } };
    }
    return null;
  });
}

/* ------------------------------------------------------------------ render harness */

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.unstubAllGlobals();
});

async function render(el: React.ReactElement) {
  if (root) {
    act(() => root!.unmount());
    container?.remove();
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root!.render(el));
  // Let the mount-effects (account + public fetch) settle.
  await act(async () => {});
}

const byTestId = (id: string) => container!.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const allByTestId = (id: string) => container!.querySelectorAll(`[data-testid="${id}"]`);
const trigger = () => byTestId("lp-trigger")!;
const openPicker = async () => {
  await act(async () => trigger().click());
};

function Subject() {
  return (
    <LocaleLiveRegion>
      <LanguageSwitcher />
    </LocaleLiveRegion>
  );
}

/* ---------------------------------------------------------------------- tests */

describe("anonymous option source (the 401 contract)", () => {
  it("a 401 from the account endpoint still yields all public locale options", async () => {
    anonymousNetwork();
    await render(<Subject />);
    await openPicker();
    const rows = container!.querySelectorAll('[role="option"]');
    expect(rows.length).toBe(OPTIONS.length);
    expect(byTestId("lp-option-es")!.textContent).toContain("Español");
    expect(byTestId("lp-option-ar")!.textContent).toContain("العربية");
  });

  it("with the public endpoint ALSO failing, the bundled registry still fills the picker", async () => {
    handlers.push((url) => {
      if (url.includes("/api/account/language-preferences")) {
        return { status: 401, body: { status: "error", code: "UNAUTHENTICATED" } };
      }
      if (url.includes("/api/public/locale-options")) {
        return { status: 503, body: { status: "error", code: "UNKNOWN" } };
      }
      return null;
    });
    await render(<Subject />);
    await openPicker();
    expect(container!.querySelectorAll('[role="option"]').length).toBe(OPTIONS.length);
  });

  it("an anonymous commit writes the cookie and re-issues the locale-prefixed route", async () => {
    anonymousNetwork();
    await render(<Subject />);
    await openPicker();
    await act(async () => byTestId("lp-option-es")!.click());
    expect(document.cookie).toContain(`${LOCALE_COOKIE}=es`);
    expect(document.documentElement.lang).toBe("es");
    expect(push).toHaveBeenCalledWith("/es/parent");
    expect(refresh).toHaveBeenCalled();
    // Anonymous: no cascade offer regardless of target locale.
    expect(byTestId("lp-cascade-dialog")).toBeNull();
  });

  it("fetchAccount={false} never calls /api/account/language-preferences while keeping public options usable", async () => {
    const accountCalls: string[] = [];
    handlers.push((url) => {
      if (url.includes("/api/account/language-preferences")) {
        accountCalls.push(url);
        return { status: 401, body: { status: "error", code: "UNAUTHENTICATED" } };
      }
      if (url.includes("/api/public/locale-options")) {
        return { status: 200, body: { status: "ok", data: { options: OPTIONS } } };
      }
      return null;
    });
    await render(
      <LocaleLiveRegion>
        <LanguageSwitcher fetchAccount={false} />
      </LocaleLiveRegion>,
    );
    expect(accountCalls).toEqual([]);
    await openPicker();
    expect(container!.querySelectorAll('[role="option"]').length).toBe(OPTIONS.length);
  });
});

describe("trigger label stability", () => {
  it("shows the registry endonym before any fetch resolves and the SAME text after", async () => {
    // A never-resolving account fetch: the label must not depend on it.
    let resolveAccount: (() => void) | null = null;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/account/language-preferences")) {
        await new Promise<void>((r) => (resolveAccount = r));
        return jsonResponse(401, { status: "error", code: "UNAUTHENTICATED" });
      }
      return jsonResponse(200, { status: "ok", data: { options: OPTIONS } });
    });
    await render(<Subject />);
    const before = trigger().textContent;
    expect(before).toContain("English");
    await act(async () => resolveAccount?.());
    expect(trigger().textContent).toBe(before);
  });
});

describe("authenticated commit order", () => {
  it("a successful save PATCHes the account, then cookie + document + route move", async () => {
    const patched: Array<Record<string, unknown>> = [];
    const nextPayload = accountPayload({
      preferences: {
        uiLocale: "es", notificationLocale: null, preferredContentLocale: null,
        source: "self", explicit: true, updatedAt: "2026-01-02T00:00:00.000Z",
      },
      effective: {
        uiLocale: "es", notificationLocale: "es", preferredContentLocale: "es",
        direction: "ltr", sources: { ui: "user", notification: "user", content: "user" },
        fallbackApplied: false,
      },
    });
    authenticatedNetwork(accountPayload(), (_url, init) => {
      patched.push(JSON.parse(String(init?.body ?? "{}")));
      return { status: 200, body: { status: "ok", data: nextPayload } };
    });
    await render(<Subject />);
    await openPicker();
    await act(async () => byTestId("lp-option-es")!.click());
    expect(patched).toEqual([{ uiLocale: "es" }]);
    expect(document.cookie).toContain(`${LOCALE_COOKIE}=es`);
    expect(document.documentElement.lang).toBe("es");
    expect(push).toHaveBeenCalledWith("/es/parent");
  });

  it("a failed save reverts, does not navigate, keeps the panel open, and explains", async () => {
    authenticatedNetwork(accountPayload(), () => ({
      status: 409,
      body: { status: "error", code: "LOCALE_NOT_ENABLED_FOR_ORG" },
    }));
    await render(<Subject />);
    await openPicker();
    await act(async () => byTestId("lp-option-de")!.click());
    expect(push).not.toHaveBeenCalled();
    expect(document.documentElement.lang).toBe("en");
    expect(document.cookie).not.toContain(`${LOCALE_COOKIE}=de`);
    // Panel stays open on the tried row, with the catalog sentence for the code.
    expect(byTestId("lp-panel")).not.toBeNull();
    const alert = container!.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("hasn't turned that language on");
  });

  it("an organization-disabled option is rendered disabled and cannot be committed", async () => {
    const options = OPTIONS.map((o) =>
      o.tag === "ko" ? { ...o, enabledForOrg: false, disabledReason: "org" as const } : o,
    );
    authenticatedNetwork(accountPayload({ options }));
    await render(<Subject />);
    await openPicker();
    const ko = byTestId("lp-option-ko") as HTMLButtonElement;
    expect(ko.disabled).toBe(true);
    expect(ko.textContent).toContain("Not available for your school yet");
    await act(async () => ko.click());
    expect(push).not.toHaveBeenCalled();
    expect(document.documentElement.lang).toBe("en");
  });

  it("an unpublished locale renders a worded chip and cannot be committed", async () => {
    const options = OPTIONS.map((o) =>
      o.tag === "hi" ? { ...o, disabledReason: "released" as const } : o,
    );
    authenticatedNetwork(accountPayload({ options }));
    await render(<Subject />);
    await openPicker();
    const hi = byTestId("lp-option-hi") as HTMLButtonElement;
    expect(hi.disabled).toBe(true);
    expect(hi.textContent).toContain(
      (enMessages as { language: { status: { notReleased: string } } }).language.status
        .notReleased,
    );
    await act(async () => hi.click());
    expect(push).not.toHaveBeenCalled();
  });
});

describe("family cascade gating (server capability, never client inference)", () => {
  it("no capability → no cascade offer after a successful change", async () => {
    authenticatedNetwork(
      accountPayload({ capabilities: { canManageFamilyLanguage: false } }),
    );
    await render(<Subject />);
    await openPicker();
    await act(async () => byTestId("lp-option-es")!.click());
    expect(byTestId("lp-cascade-dialog")).toBeNull();
  });

  it("with the capability, a guardian is OFFERED the cascade after a change", async () => {
    authenticatedNetwork(
      accountPayload({ capabilities: { canManageFamilyLanguage: true } }),
    );
    await render(<Subject />);
    await openPicker();
    await act(async () => byTestId("lp-option-es")!.click());
    expect(byTestId("lp-cascade-dialog")).not.toBeNull();
  });

  it("an absent capabilities block is deny-all, not permission", async () => {
    const payload = accountPayload();
    delete (payload as Record<string, unknown>).capabilities;
    authenticatedNetwork(payload);
    await render(<Subject />);
    await openPicker();
    await act(async () => byTestId("lp-option-es")!.click());
    expect(byTestId("lp-cascade-dialog")).toBeNull();
  });
});

describe("live region announcements — exactly one per outcome", () => {
  it("success announces once, politely, in the NEW language", async () => {
    const nextPayload = accountPayload({
      effective: {
        uiLocale: "es", notificationLocale: "es", preferredContentLocale: "es",
        direction: "ltr", sources: { ui: "user", notification: "user", content: "user" },
        fallbackApplied: false,
      },
    });
    authenticatedNetwork(accountPayload(), () => ({
      status: 200,
      body: { status: "ok", data: nextPayload },
    }));
    await render(<Subject />);
    await openPicker();
    await act(async () => byTestId("lp-option-es")!.click());
    const polite = byTestId("lp-live-polite")!;
    const assertive = byTestId("lp-live-assertive")!;
    expect(polite.textContent).toContain("Español");
    expect(polite.getAttribute("lang")).toBe("es");
    expect(assertive.textContent).toBe("");
    // Exactly one polite region in the document, so it is spoken exactly once.
    expect(allByTestId("lp-live-polite").length).toBe(1);
  });

  it("failure announces once, assertively, in the language STILL in effect", async () => {
    authenticatedNetwork(accountPayload(), () => ({
      status: 500,
      body: { status: "error", code: "UNKNOWN" },
    }));
    await render(<Subject />);
    await openPicker();
    await act(async () => byTestId("lp-option-de")!.click());
    const polite = byTestId("lp-live-polite")!;
    const assertive = byTestId("lp-live-assertive")!;
    expect(assertive.textContent).toContain("English");
    expect(assertive.getAttribute("lang")).toBe("en");
    expect(polite.textContent).toBe("");
    expect(allByTestId("lp-live-assertive").length).toBe(1);
  });
});

describe("keyboard interaction and focus", () => {
  const key = (target: Element, key: string) =>
    act(async () => {
      target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    });

  it("ArrowDown/Home/End move the active option; Enter commits it", async () => {
    anonymousNetwork();
    await render(<Subject />);
    await openPicker();
    const panel = byTestId("lp-panel")!;
    const input = panel.querySelector('input[role="combobox"]')!;
    // Focus lives in the search input; activedescendant starts on row 0.
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute("aria-activedescendant")).toContain("-en");
    await key(input, "ArrowDown");
    expect(input.getAttribute("aria-activedescendant")).toContain("-es");
    await key(input, "End");
    expect(input.getAttribute("aria-activedescendant")).toContain("-hi");
    await key(input, "Home");
    expect(input.getAttribute("aria-activedescendant")).toContain("-en");
    await key(input, "ArrowUp"); // wraps
    expect(input.getAttribute("aria-activedescendant")).toContain("-hi");
    await key(input, "ArrowDown"); // wraps back
    await key(input, "ArrowDown");
    expect(input.getAttribute("aria-activedescendant")).toContain("-es");
    await key(input, "Enter");
    expect(push).toHaveBeenCalledWith("/es/parent");
  });

  it("Escape closes without committing and restores focus to the trigger by identity", async () => {
    anonymousNetwork();
    await render(<Subject />);
    await openPicker();
    const input = byTestId("lp-panel")!.querySelector('input[role="combobox"]')!;
    await key(input, "Escape");
    expect(byTestId("lp-panel")).toBeNull();
    expect(push).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger());
  });

  it("search is diacritic-insensitive: 'espanol' finds Español", async () => {
    anonymousNetwork();
    await render(<Subject />);
    await openPicker();
    const input = byTestId("lp-panel")!.querySelector<HTMLInputElement>(
      'input[role="combobox"]',
    )!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!;
      setter.call(input, "espanol");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const rows = container!.querySelectorAll('[role="option"]');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain("Español");
  });
});

describe("row metadata and target-size contract", () => {
  it("every option row carries lang={tag}, its endonym, and an LTR-pinned tag line", async () => {
    anonymousNetwork();
    await render(<Subject />);
    await openPicker();
    for (const option of OPTIONS) {
      const row = byTestId(`lp-option-${option.tag}`)!;
      expect(row.getAttribute("lang")).toBe(option.tag);
      expect(row.textContent).toContain(option.nativeName);
      const tagLine = row.querySelector('[dir="ltr"]');
      expect(tagLine?.textContent).toContain(option.tag);
    }
  });

  it("trigger and rows declare the ≥44px minimum target (min-h-11 contract)", async () => {
    anonymousNetwork();
    await render(<Subject />);
    expect(trigger().className).toContain("min-h-11");
    await openPicker();
    for (const row of container!.querySelectorAll('[role="option"]')) {
      expect((row as HTMLElement).className).toContain("min-h-11");
    }
  });
});
