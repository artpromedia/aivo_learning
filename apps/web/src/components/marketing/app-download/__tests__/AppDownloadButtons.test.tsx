// @vitest-environment jsdom
/**
 * App-download surfaces — availability matrix + privacy-safe analytics.
 *   • both verified links → two actions; one → one; none → NO wrapper,
 *     heading, divider or spacing artifact on any surface;
 *   • every action is a real anchor: target=_blank, rel="noopener noreferrer",
 *     an unambiguous accessible name that names the destination store;
 *   • exactly one `app_download_click { store, surface, locale }` per click,
 *     with no other property (no url, token, returnTo, ids).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../../messages/en.json";

const track = vi.fn();
vi.mock("@/lib/marketing/analytics", () => ({ track: (e: unknown) => track(e) }));
vi.mock("next-intl", () => ({ useLocale: () => "de", useTranslations: () => (k: string) => k }));

import { AppDownloadButtons } from "../AppDownloadButtons";
import { AppDownloadSection } from "../AppDownloadSection";
import { MarketingFooterAppLinks } from "../MarketingFooterAppLinks";
import { MobileNavAppLink } from "../MobileNavAppLink";
import { AuthAppDownloadPrompt } from "../AuthAppDownloadPrompt";
import { appDownloadLabels } from "../labels";

const en = (enMessages as { marketing: { appDownload: Record<string, string> } }).marketing.appDownload;
const labels = appDownloadLabels((k) => en[k]);
const APPLE = { store: "apple" as const, url: "https://apps.apple.com/us/app/aivo-learning/id6740000001" };
const GOOGLE = { store: "google" as const, url: "https://play.google.com/store/apps/details?id=com.aivo.mobile" };

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  track.mockReset();
});

async function render(node: React.ReactNode) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(node);
  });
}

describe("AppDownloadButtons — availability matrix", () => {
  it("both → two actions in Apple, Google order with correct attributes and names", async () => {
    await render(<AppDownloadButtons links={[APPLE, GOOGLE]} variant="dark" surface="homepage_final_cta" labels={labels} />);
    const anchors = [...container!.querySelectorAll("a")];
    expect(anchors.map((a) => a.dataset.store)).toEqual(["apple", "google"]);
    for (const a of anchors) {
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("rel")).toBe("noopener noreferrer");
      expect(a.getAttribute("href")!.startsWith("https://")).toBe(true);
      expect(a.getAttribute("onclick")).toBeNull(); // CSP: no inline handler attributes
    }
    expect(anchors[0].getAttribute("aria-label")).toBe(en.appStoreAria);
    expect(anchors[1].getAttribute("aria-label")).toBe(en.playStoreAria);
    expect(anchors[0].textContent).toContain(en.appStoreShort);
    expect(anchors[1].textContent).toContain(en.playStoreShort);
  });

  it("Apple only / Google only → exactly that action", async () => {
    await render(<AppDownloadButtons links={[APPLE]} variant="light" surface="marketing_footer" labels={labels} />);
    expect([...container!.querySelectorAll("a")].map((a) => a.dataset.store)).toEqual(["apple"]);
    await act(async () => {
      root!.render(<AppDownloadButtons links={[GOOGLE]} variant="compact" surface="marketing_footer" labels={labels} />);
    });
    expect([...container!.querySelectorAll("a")].map((a) => a.dataset.store)).toEqual(["google"]);
  });

  it("none → renders nothing at all (no wrapper) on every surface", async () => {
    await render(
      <>
        <AppDownloadButtons links={[]} variant="dark" surface="homepage_final_cta" labels={labels} />
        <AppDownloadSection links={[]} prompt={en.prompt} labels={labels} />
        <MarketingFooterAppLinks links={[]} heading={en.footerHeading} labels={labels} />
        <MobileNavAppLink links={[]} heading={en.drawerHeading} labels={labels} />
        <AuthAppDownloadPrompt links={[]} title="t" subtitle="s" labels={labels} />
      </>,
    );
    expect(container!.innerHTML).toBe("");
  });
});

describe("surface wrappers", () => {
  it("homepage section: prompt + dark pills under a divider, only when a store is live", async () => {
    await render(<AppDownloadSection links={[APPLE, GOOGLE]} prompt={en.prompt} labels={labels} />);
    const section = container!.querySelector('[data-testid="app-download-section"]')!;
    expect(section.textContent).toContain(en.prompt);
    expect(section.querySelectorAll("a[data-surface='homepage_final_cta']").length).toBe(2);
  });

  it("footer column and drawer group carry their headings and 44px-class rows", async () => {
    await render(
      <>
        <MarketingFooterAppLinks links={[GOOGLE]} heading={en.footerHeading} labels={labels} />
        <MobileNavAppLink links={[APPLE, GOOGLE]} heading={en.drawerHeading} labels={labels} />
      </>,
    );
    expect(container!.querySelector('[data-testid="footer-app-links"] h2')!.textContent).toBe(en.footerHeading);
    expect(container!.querySelectorAll('[data-testid="footer-app-links"] a').length).toBe(1);
    const drawer = container!.querySelector('[data-testid="drawer-app-links"]')!;
    expect(drawer.querySelector("h2")!.textContent).toBe(en.drawerHeading);
    const rows = [...drawer.querySelectorAll("a")];
    expect(rows.length).toBe(2);
    for (const r of rows) {
      expect(r.className).toContain("hit-target");
      expect(r.dataset.surface).toBe("mobile_nav");
    }
  });

  it("auth prompt: title, subtitle and store pills; identical module for any shell", async () => {
    await render(<AuthAppDownloadPrompt links={[APPLE]} title="Prefer the AIVO app?" subtitle="Continue on iPhone, iPad, or Android." labels={labels} />);
    const aside = container!.querySelector('[data-testid="auth-app-prompt"]')!;
    expect(aside.tagName).toBe("ASIDE");
    expect(aside.getAttribute("aria-label")).toBe("Prefer the AIVO app?");
    expect(aside.textContent).toContain("Continue on iPhone, iPad, or Android.");
    expect(aside.querySelectorAll("a[data-surface='auth']").length).toBe(1);
  });
});

describe("analytics", () => {
  it("emits exactly one privacy-safe app_download_click per click — store, surface, locale and nothing else", async () => {
    await render(<AppDownloadButtons links={[APPLE, GOOGLE]} variant="auth" surface="auth" labels={labels} />);
    const [apple, google] = [...container!.querySelectorAll("a")];
    await act(async () => {
      apple.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenLastCalledWith({ name: "app_download_click", store: "apple", surface: "auth", locale: "de" });
    await act(async () => {
      google.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    expect(track).toHaveBeenCalledTimes(2);
    const payload = track.mock.calls[1][0] as Record<string, unknown>;
    expect(Object.keys(payload).sort()).toEqual(["locale", "name", "store", "surface"]);
    expect(JSON.stringify(payload)).not.toMatch(/https?:|token|returnTo|@/);
  });

  it("never prevents the browser's own navigation (no dead click when a pop-up is blocked)", async () => {
    await render(<AppDownloadButtons links={[APPLE]} variant="dark" surface="homepage_final_cta" labels={labels} />);
    const a = container!.querySelector("a")!;
    const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
    await act(async () => {
      a.dispatchEvent(ev);
    });
    expect(ev.defaultPrevented).toBe(false);
  });
});
