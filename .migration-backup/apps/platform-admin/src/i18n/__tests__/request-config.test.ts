import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_LOCALE, LOCALE_COOKIE, SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import {
  ADMIN_LOCALE_COOKIE,
  ADMIN_LOCALE_COOKIE_MAX_AGE,
  htmlAttrsFor,
  resolveAdminLocale,
} from "@/i18n/config";
import { clientMessages, deepMerge, loadMessages, scopedClientMessages } from "@/i18n/messages";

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
  // The first test to call loadMessages pays for importing and deep-merging
  // every locale catalog (ten ~24k-key JSON files); later calls ride the
  // module cache. On a slow CI runner that first load sits at 3.6–5.1 s and
  // tripped vitest's 5 s per-test limit (PR #361, run 41684051945). Warm the
  // catalogs here, under a hook timeout sized for the load, so each test's
  // clock measures only its own assertions.
  beforeAll(async () => {
    for (const locale of SUPPORTED_LOCALES) await loadMessages(locale);
  }, 60_000);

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

  it("ships only shared platformB copy on every route, never another console's labels", async () => {
    for (const locale of SUPPORTED_LOCALES) {
      const full = await loadMessages(locale);
      const client = clientMessages(full);
      const fullB = full.platformB as Record<string, unknown>;
      expect(client.platformB, locale).toEqual({ common: fullB.common });
      const payload = JSON.stringify(client);
      for (const ns of ["jobs", "padWaitlist", "security", "deal", "seats", "subscriptions"]) {
        const stats = JSON.stringify(fullB[ns]);
        expect(payload.includes(stats), `${locale} ${ns}`).toBe(false);
      }
    }
  });

  it("scopes a console's own namespaces to that console's payload", async () => {
    for (const locale of SUPPORTED_LOCALES) {
      const full = await loadMessages(locale);
      const fullB = full.platformB as Record<string, unknown>;
      const scoped = scopedClientMessages(full, ["jobs"]);
      expect(scoped.platformB, locale).toEqual({ common: fullB.common, jobs: fullB.jobs });
      expect((scoped.shell as Record<string, unknown>).nav, locale).toEqual(
        (clientMessages(full).shell as Record<string, unknown>).nav,
      );
      expect(JSON.stringify(scopedClientMessages(full, ["supportViewState"])), locale).not.toMatch(/impersonat/i);
    }
  });

  it("omits manager-only evidence copy from read-only compliance payloads", async () => {
    for (const locale of SUPPORTED_LOCALES) {
      const full = await loadMessages(locale);
      const scoped = scopedClientMessages(
        full,
        ["compliance", "complianceWork"],
        ["complianceWork.evidence"],
      );
      const scopedB = scoped.platformB as Record<string, Record<string, unknown>>;
      expect(scopedB.complianceWork, locale).not.toHaveProperty("evidence");
      expect(scopedB.complianceWork, locale).toHaveProperty("dependencies");
    }
  });

  it("every client island's platformB namespace is scoped by an ancestor route layout", () => {
    const appRoot = path.resolve(__dirname, "../../app/platform");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== "__tests__") walk(full);
        } else if (/\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name)) files.push(full);
      }
    };
    walk(appRoot);
    const missing: string[] = [];
    for (const file of files) {
      const src = fs.readFileSync(file, "utf8");
      if (!/^["']use client["']/.test(src.trimStart())) continue;
      const namespaces = new Set(
        [...src.matchAll(/useTranslations\("platformB\.([A-Za-z]+)/g)].map((m) => m[1]).filter((ns) => ns !== "common"),
      );
      for (const ns of namespaces) {
        let dir = path.dirname(file);
        let scoped = false;
        while (dir.startsWith(appRoot) && !scoped) {
          const layout = path.join(dir, "layout.tsx");
          scoped = fs.existsSync(layout) && fs.readFileSync(layout, "utf8").includes(`"${ns}"`);
          dir = path.dirname(dir);
        }
        if (!scoped) missing.push(`${path.relative(appRoot, file)} → platformB.${ns}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("keeps every namespace client components translate", async () => {
    const client = clientMessages(await loadMessages("en"));
    const auth = client.auth as Record<string, unknown>;
    const shell = client.shell as Record<string, unknown>;
    for (const ns of ["language", "settings", "errors", "leads"]) expect(client).toHaveProperty(ns);
    expect(client).not.toHaveProperty("intel");
    expect(client.platformB).toHaveProperty("common");
    for (const ns of ["intel", "intelRights", "intelPages", "intelExecution"]) {
      expect(client.platformB).not.toHaveProperty(ns);
    }
    const intel = scopedClientMessages(await loadMessages("de"), ["intel", "intelRights", "intelPages", "intelExecution"]);
    for (const ns of ["intel", "intelRights", "intelPages", "intelExecution"]) {
      expect(intel.platformB).toHaveProperty(ns);
    }
    expect(intel).not.toHaveProperty("intel");
    for (const ns of ["signIn", "mfa", "stepUp"]) expect(auth).toHaveProperty(ns);
    for (const ns of ["palette", "notifications", "drawer", "sidebar", "topbar", "operator", "env", "banner"]) {
      expect(shell).toHaveProperty(ns);
    }
  });
});
