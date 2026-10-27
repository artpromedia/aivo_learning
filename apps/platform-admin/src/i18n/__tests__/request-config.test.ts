import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, LOCALE_COOKIE, SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import {
  ADMIN_LOCALE_COOKIE,
  ADMIN_LOCALE_COOKIE_MAX_AGE,
  htmlAttrsFor,
  resolveAdminLocale,
} from "@/i18n/config";
import { clientMessages, deepMerge, loadMessages } from "@/i18n/messages";

/**
 * Unit contract for the cookie-only locale resolution behind
 * src/i18n/request.ts (the getRequestConfig wrapper only reads the request
 * store and delegates here — the precedence logic is this pure function).
 */
describe("resolveAdminLocale precedence", () => {
  it("cookie wins over Accept-Language", () => {
    expect(resolveAdminLocale("ar", "fr-FR,fr;q=0.9")).toBe("ar");
  });

  it("a bad cookie falls back to Accept-Language negotiation", () => {
    expect(resolveAdminLocale("xx", "de-DE,de;q=0.9,en;q=0.5")).toBe("de");
    expect(resolveAdminLocale("", "de-DE,de;q=0.9")).toBe("de");
    expect(resolveAdminLocale(undefined, "de-DE,de;q=0.9")).toBe("de");
  });

  it("normalizes region/casing variants from both sources", () => {
    expect(resolveAdminLocale("PT-br", null)).toBe("pt");
    expect(resolveAdminLocale(null, "es-419,es;q=0.8")).toBe("es");
  });

  it("negotiates by q-value across the supported set", () => {
    expect(resolveAdminLocale(null, "da-DK;q=1.0,ko;q=0.8,ja;q=0.6")).toBe("ko");
  });

  it("defaults to English when nothing matches", () => {
    expect(resolveAdminLocale(null, null)).toBe(DEFAULT_LOCALE);
    expect(resolveAdminLocale("zz", "da-DK,nb;q=0.5")).toBe("en");
  });

  it("uses the PA-scoped cookie name, never the public one", () => {
    expect(ADMIN_LOCALE_COOKIE).toBe("aivo_admin_locale");
    expect(ADMIN_LOCALE_COOKIE).not.toBe(LOCALE_COOKIE);
    expect(ADMIN_LOCALE_COOKIE_MAX_AGE).toBe(60 * 60 * 24 * 365);
  });
});

describe("htmlAttrsFor (the <html lang dir> pair the root layout applies)", () => {
  it("maps ar to rtl and everything else shipped to ltr", () => {
    expect(htmlAttrsFor("ar")).toEqual({ lang: "ar", dir: "rtl" });
    expect(htmlAttrsFor("en")).toEqual({ lang: "en", dir: "ltr" });
    expect(htmlAttrsFor("hi")).toEqual({ lang: "hi", dir: "ltr" });
  });
});

describe("message loading (English per-key fallback by deep-merge)", () => {
  it("deepMerge keeps English for missing/empty keys and replaces translated ones", () => {
    const base = { a: { x: "EN-X", y: "EN-Y" }, b: "EN-B" };
    const over = { a: { x: "ES-X", y: "" } };
    expect(deepMerge(base, over)).toEqual({ a: { x: "ES-X", y: "EN-Y" }, b: "EN-B" });
  });

  it("loadMessages returns the full English key set for every locale", async () => {
    const flatten = (node: unknown, prefix: string, out: Set<string>) => {
      if (typeof node === "string") out.add(prefix);
      else if (node && typeof node === "object") {
        for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
          flatten(v, prefix ? `${prefix}.${k}` : k, out);
        }
      }
      return out;
    };
    const en = flatten(await loadMessages("en"), "", new Set<string>());
    for (const locale of SUPPORTED_LOCALES) {
      const merged = flatten(await loadMessages(locale), "", new Set<string>());
      expect([...en].filter((k) => !merged.has(k)), locale).toEqual([]);
    }
  });

  it("ships a localized Corrections nav label in every platform catalog", async () => {
    for (const locale of SUPPORTED_LOCALES) {
      const messages = await loadMessages(locale) as { shell: { nav: { items: { corrections?: string } } } };
      expect(messages.shell.nav.items.corrections, locale).toBeTruthy();
    }
  });
});

describe("clientMessages (catalog subset serialised to the browser)", () => {
  it("drops console labels and the login brand panel, keeps the operator-menu Settings label", async () => {
    for (const locale of SUPPORTED_LOCALES) {
      const full = await loadMessages(locale);
      const client = clientMessages(full);
      const shell = client.shell as Record<string, unknown>;
      const fullShell = full.shell as { nav: { items: { settings: string } } };
      expect(shell.nav, locale).toEqual({ items: { settings: fullShell.nav.items.settings } });
      expect(client.auth as Record<string, unknown>, locale).not.toHaveProperty("brand");
      expect(JSON.stringify(client), locale).not.toMatch(/impersonat/i);
    }
  });

  it("keeps every namespace client components translate", async () => {
    const client = clientMessages(await loadMessages("en"));
    const auth = client.auth as Record<string, unknown>;
    const shell = client.shell as Record<string, unknown>;
    for (const ns of ["language", "settings", "errors", "intel", "leads"]) expect(client).toHaveProperty(ns);
    for (const ns of ["signIn", "mfa", "stepUp"]) expect(auth).toHaveProperty(ns);
    for (const ns of ["palette", "notifications", "drawer", "sidebar", "topbar", "operator", "env", "banner"]) {
      expect(shell).toHaveProperty(ns);
    }
  });
});

describe("clientMessages (catalog subset serialised to the browser)", () => {
  it("drops console labels and the login brand panel, keeps the operator-menu Settings label", async () => {
    for (const locale of SUPPORTED_LOCALES) {
      const full = await loadMessages(locale);
      const client = clientMessages(full);
      const shell = client.shell as Record<string, unknown>;
      const fullShell = full.shell as { nav: { items: { settings: string } } };
      expect(shell.nav, locale).toEqual({ items: { settings: fullShell.nav.items.settings } });
      expect(client.auth as Record<string, unknown>, locale).not.toHaveProperty("brand");
      expect(JSON.stringify(client), locale).not.toMatch(/impersonat/i);
    }
  });

  it("keeps every namespace client components translate", async () => {
    const client = clientMessages(await loadMessages("en"));
    const auth = client.auth as Record<string, unknown>;
    const shell = client.shell as Record<string, unknown>;
    for (const ns of ["language", "settings", "errors", "intel", "leads"]) expect(client).toHaveProperty(ns);
    for (const ns of ["signIn", "mfa", "stepUp"]) expect(auth).toHaveProperty(ns);
    for (const ns of ["palette", "notifications", "drawer", "sidebar", "topbar", "operator", "env", "banner"]) {
      expect(shell).toHaveProperty(ns);
    }
  });
});
