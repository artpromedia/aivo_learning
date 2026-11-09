// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import de from "../../../messages/de.json";
import ar from "../../../messages/ar.json";
import { ADMIN_LOCALE_COOKIE } from "@/i18n/config";
import GlobalError from "../global-error";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
vi.mock("../../../messages/zh.json", () => { throw new Error("chunk unavailable"); });
let root: Root | undefined;
const error = Object.assign(new Error("boom"), { digest: "abc123" });
beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = undefined;
  document.cookie = `${ADMIN_LOCALE_COOKIE}=; Max-Age=0; Path=/`;
  document.cookie = "aivo_locale=; Max-Age=0; Path=/";
  vi.restoreAllMocks();
});
async function mount(cookie?: string, reset = vi.fn(), withDigest = true) {
  if (cookie !== undefined) document.cookie = `${ADMIN_LOCALE_COOKIE}=${cookie}; Path=/`;
  root = createRoot(document);
  await act(async () => { root!.render(<GlobalError error={withDigest ? error : new Error("boom")} reset={reset} />); });
  await act(async () => { await vi.dynamicImportSettled(); });
}
describe("provider-free global error", () => {
  it("renders English from the catalog before effects run", () => {
    document.cookie = `${ADMIN_LOCALE_COOKIE}=ar; Path=/`;
    const html = renderToStaticMarkup(<GlobalError error={error} reset={vi.fn()} />);
    expect(html).toContain('lang="en" dir="ltr"');
    expect(html).toContain(en.errorBoundary.title);
    expect(html).toContain("Reference: abc123");
  });
  it.each([["de", de, "ltr"], ["ar", ar, "rtl"]] as const)("loads only the chosen %s copy without a provider", async (locale, messages, dir) => {
    const reset = vi.fn();
    await mount(locale, reset);
    expect(document.documentElement.lang).toBe(locale);
    expect(document.documentElement.dir).toBe(dir);
    expect(document.querySelector("h1")?.textContent).toBe(messages.errorBoundary.title);
    expect(document.activeElement).toBe(document.querySelector("h1"));
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(messages.errorBoundary.reference.replace("{digest}", "abc123"));
    expect(document.querySelector("a")?.getAttribute("href")).toBe("/platform");
    expect(document.querySelector("a")?.textContent).toBe(messages.errorBoundary.backToOverview);
    await act(async () => document.querySelector("button")!.click());
    expect(reset).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith("platform-global-error", "abc123", error);
  });
  it.each([undefined, "xx", "%", "zh"])("keeps English for an absent, invalid, malformed, or failed locale (%s)", async (cookie) => {
    document.cookie = "aivo_locale=ar; Path=/";
    await mount(cookie, vi.fn(), false);
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    expect(document.querySelector("h1")?.textContent).toBe(en.errorBoundary.title);
    expect(document.body.textContent).not.toContain("Reference:");
  });
});
