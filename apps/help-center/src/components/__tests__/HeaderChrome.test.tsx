// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { HeaderTools } from "../HeaderTools";
import { ConsentBanner } from "../Analytics";

const route = vi.hoisted(() => ({ pathname: "/", locale: "en" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));
vi.mock("next-intl", () => ({
  useLocale: () => route.locale,
  useTranslations: () => (key: keyof typeof messages.help.consent) => messages.help.consent[key],
}));
vi.mock("../SearchBox", () => ({ SearchBox: () => <input aria-label="Header search" /> }));
vi.mock("../i18n/LanguageSwitcher", () => ({ LanguageSwitcher: () => <button>Language</button> }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLDivElement;
let resize: () => void;
let disconnect: ReturnType<typeof vi.fn>;
let height: number;

beforeEach(() => {
  route.pathname = "/";
  route.locale = "en";
  height = 68;
  disconnect = vi.fn();
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect = disconnect;
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ height }) as DOMRect);
  document.cookie = "aivo_help_consent=; max-age=0; path=/";
  document.body.style.removeProperty("--help-consent-height");
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.cookie = "aivo_help_consent=; max-age=0; path=/";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("help header tools", () => {
  it.each(["/", "/en", "/en/", "/fr", "/fr/"])("omits header search on home %s", pathname => {
    route.pathname = pathname;
    route.locale = pathname.startsWith("/fr") ? "fr" : "en";
    act(() => root.render(<HeaderTools label="Help Center">Local links</HeaderTools>));
    expect(host.querySelector("input")).toBeNull();
    expect(host.firstElementChild?.className).toContain("hidden min-[834px]:block");
  });

  it.each(["/search", "/articles/create-an-aivo-account", "/fr/search"])("keeps header search on %s", pathname => {
    route.pathname = pathname;
    act(() => root.render(<HeaderTools label="Help Center">Local links</HeaderTools>));
    expect(host.querySelector("input")).not.toBeNull();
    expect(host.firstElementChild?.className).not.toContain("hidden");
  });
});

describe("help consent layout", () => {
  it("reserves measured space, tracks resize, and releases it on unmount", () => {
    act(() => root.render(<ConsentBanner />));
    expect(document.body.style.getPropertyValue("--help-consent-height")).toBe("68px");
    height = 72;
    act(() => resize());
    expect(document.body.style.getPropertyValue("--help-consent-height")).toBe("72px");
    act(() => root.render(null));
    expect(disconnect).toHaveBeenCalled();
    expect(document.body.style.getPropertyValue("--help-consent-height")).toBe("");
  });

  it.each(["granted", "denied"])("preserves %s storage and gating with equal outline actions", choice => {
    act(() => root.render(<ConsentBanner />));
    const buttons = host.querySelectorAll("button");
    expect(buttons[0].className).toBe(buttons[1].className);
    expect(host.querySelector('[aria-modal="true"]')).toBeNull();
    act(() => buttons[choice === "denied" ? 0 : 1].click());
    expect(document.cookie).toContain(`aivo_help_consent=${choice}`);
    expect((window as unknown as { __aivoConsent: boolean }).__aivoConsent).toBe(choice === "granted");
    expect(host.childElementCount).toBe(0);
    expect(document.body.style.getPropertyValue("--help-consent-height")).toBe("");
  });

  it.each(["granted", "denied"])("does not reserve space for a stored %s choice", choice => {
    document.cookie = `aivo_help_consent=${choice}; path=/`;
    act(() => root.render(<ConsentBanner />));
    expect(host.childElementCount).toBe(0);
    expect(document.body.style.getPropertyValue("--help-consent-height")).toBe("");
  });
});
