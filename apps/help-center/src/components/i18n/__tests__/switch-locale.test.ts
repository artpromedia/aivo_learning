/**
 * Contract tests for the switch commit: cookie persistence, route+query+hash preservation,
 * and the announce-EXACTLY-ONCE rule (success announced in the NEW language).
 */
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  LOCALE_NATIVE_NAMES,
  publicLocaleOptions,
  type LocaleOption,
} from "@aivo/i18n-contract";
import { commitLocaleChange, type LocaleCommitContext } from "../switch-locale";

const MESSAGES_DIR = join(__dirname, "../../../../messages");

function expectedAnnouncement(tag: string): string {
  const catalog = JSON.parse(readFileSync(join(MESSAGES_DIR, `${tag}.json`), "utf8"));
  const template: string = catalog.language.switcher.announceChanged;
  return template.split("{locale}").join(LOCALE_NATIVE_NAMES[tag as keyof typeof LOCALE_NATIVE_NAMES]);
}

function ctx(overrides: Partial<LocaleCommitContext> = {}) {
  const persist = vi.fn();
  const navigate = vi.fn();
  const announce = vi.fn();
  const context: LocaleCommitContext = {
    activeLocale: DEFAULT_LOCALE,
    pathname: "/articles/getting-started",
    search: "?q=setup&page=2",
    hash: "#steps",
    persist,
    navigate,
    announce,
    ...overrides,
  };
  return { context, persist, navigate, announce };
}

// Derive a committable non-default target from the registry — no literal locale lists.
const options = publicLocaleOptions(DEFAULT_LOCALE);
const target = options.find((o) => o.tag !== DEFAULT_LOCALE && o.enabledForOrg && !o.disabledReason);
if (!target) throw new Error("registry has no committable non-default locale");

describe("commitLocaleChange", () => {
  it("pins the aivo_locale cookie with the existing semantics", async () => {
    const { context, persist } = ctx();
    await commitLocaleChange(target, context);
    expect(persist).toHaveBeenCalledTimes(1);
    const cookie = persist.mock.calls[0][0] as string;
    expect(cookie).toContain(`${LOCALE_COOKIE}=${target.tag}`);
    expect(cookie).toContain("path=/");
    expect(cookie).toContain("max-age=31536000");
    expect(cookie).toContain("samesite=lax");
  });

  it("navigates to the locale-prefixed URL preserving route, query, and hash", async () => {
    const { context, navigate } = ctx();
    await commitLocaleChange(target, context);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(
      `/${target.tag}/articles/getting-started?q=setup&page=2#steps`,
    );
  });

  it("strips an existing locale prefix and serves the default locale unprefixed", async () => {
    const defaultOption = options.find((o) => o.tag === DEFAULT_LOCALE)!;
    const { context, navigate } = ctx({
      activeLocale: target.tag,
      pathname: `/${target.tag}/contact`,
      search: "?topic=billing",
      hash: "",
    });
    await commitLocaleChange(defaultOption, context);
    expect(navigate).toHaveBeenCalledWith("/contact?topic=billing");
  });

  it("announces EXACTLY once per commit, in the NEW language, from that locale's catalog", async () => {
    const { context, announce } = ctx();
    await commitLocaleChange(target, context);
    expect(announce).toHaveBeenCalledTimes(1);
    const announcement = announce.mock.calls[0][0];
    expect(announcement.lang).toBe(target.tag);
    expect(announcement.assertive).toBe(false);
    expect(announcement.text).toBe(expectedAnnouncement(target.tag));
    // A second commit announces once more — one announcement per completed change.
    await commitLocaleChange(target, context);
    expect(announce).toHaveBeenCalledTimes(2);
  });

  it("re-selecting the current language re-pins the cookie and announces without navigating", async () => {
    const current = options.find((o) => o.tag === DEFAULT_LOCALE)!;
    const { context, persist, navigate, announce } = ctx();
    await commitLocaleChange(current, context);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it("a disabled-with-reason row never commits: no cookie, no navigation, no announcement", async () => {
    const disabled: LocaleOption = { ...target, disabledReason: "released" };
    const { context, persist, navigate, announce } = ctx();
    await commitLocaleChange(disabled, context);
    expect(persist).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(announce).not.toHaveBeenCalled();
  });

  it("an org-disabled row never commits either", async () => {
    const orgDisabled: LocaleOption = { ...target, enabledForOrg: false };
    const { context, persist, navigate, announce } = ctx();
    await commitLocaleChange(orgDisabled, context);
    expect(persist).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(announce).not.toHaveBeenCalled();
  });
});
