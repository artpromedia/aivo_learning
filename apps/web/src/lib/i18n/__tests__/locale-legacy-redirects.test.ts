import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import nextConfig from "../../../../next.config.mjs";
import { coreMiddleware } from "@/middleware";

type RedirectRule = {
  source: string;
  destination: string;
  permanent?: boolean;
  has?: Array<{ type: string; key: string; value?: string }>;
  missing?: Array<{ type: string; key?: string; value?: string }>;
};

const NON_DEFAULT_LOCALES = SUPPORTED_LOCALES.filter((l) => l !== DEFAULT_LOCALE);

/** Match a request pathname + query against a Next.js redirect rule (supports `:locale(a|b|...)`). */
function matchRedirect(rule: RedirectRule, pathname: string, query: Record<string, string> = {}): string | null {
  if (rule.has) {
    for (const cond of rule.has) {
      if (cond.type === "query" && query[cond.key] !== cond.value) return null;
    }
  }
  const localeMatch = rule.source.match(/^\/:locale\(([^)]+)\)(\/.*)$/);
  if (localeMatch) {
    const allowed = new Set(localeMatch[1]!.split("|"));
    const rest = localeMatch[2]!;
    const seg = pathname.split("/")[1] ?? "";
    const tail = pathname.slice(seg.length + 1);
    if (!allowed.has(seg) || tail !== rest) return null;
    return rule.destination.replace(/^\/:locale/, `/${seg}`);
  }
  if (rule.source === pathname) return rule.destination;
  return null;
}

describe("Prompt 7: locale-prefixed legacy marketing redirects", () => {
  it("applies every unprefixed permanent marketing redirect under all nine non-default locales", async () => {
    const rules = (await nextConfig.redirects!()) as RedirectRule[];

    // Unprefixed permanent public marketing redirects (excludes /help/* and /admin/district).
    const unprefixedMarketing = rules.filter(
      (r) =>
        r.permanent === true &&
        !r.source.startsWith("/help") &&
        !r.source.startsWith("/admin/") &&
        !r.source.startsWith("/:locale"),
    );

    expect(unprefixedMarketing.length).toBeGreaterThanOrEqual(40);
    expect(NON_DEFAULT_LOCALES).toHaveLength(9);

    for (const base of unprefixedMarketing) {
      for (const locale of NON_DEFAULT_LOCALES) {
        const query: Record<string, string> = {};
        for (const h of base.has ?? []) {
          if (h.type === "query" && h.value) query[h.key] = h.value;
        }
        const localizedPath = `/${locale}${base.source}`;
        const expectedDestination = `/${locale}${base.destination}`;

        const matched = rules.find((r) => matchRedirect(r, localizedPath, query) !== null);
        expect(matched, `Expected redirect for ${localizedPath}`).toBeDefined();
        expect(matched!.permanent).toBe(true);
        expect(matchRedirect(matched!, localizedPath, query)).toBe(expectedDestination);
      }
    }
  });

  it("keeps the query-conditional /<locale>/pricing?for=schools rule ahead of plain /<locale>/pricing", async () => {
    const rules = (await nextConfig.redirects!()) as RedirectRule[];
    for (const locale of NON_DEFAULT_LOCALES) {
      const schoolsMatch = rules.find((r) => matchRedirect(r, `/${locale}/pricing`, { for: "schools" }) !== null);
      expect(schoolsMatch).toBeDefined();
      expect(matchRedirect(schoolsMatch!, `/${locale}/pricing`, { for: "schools" })).toBe(
        `/${locale}/institutions/schools-districts#cost`,
      );

      const familyMatch = rules.find((r) => matchRedirect(r, `/${locale}/pricing`) !== null);
      expect(familyMatch).toBeDefined();
      expect(matchRedirect(familyMatch!, `/${locale}/pricing`)).toBe(`/${locale}/families/pricing`);
    }
  });

  it("resolves /es/careers in next.config.mjs redirects before middleware can rewrite it to a page", async () => {
    // Next.js evaluates `next.config.mjs` `redirects()` BEFORE `middleware.ts` on apex hosts
    // (see next.config.mjs NOT_WWW_HOST comment). Verify both halves:
    // 1. Apex `/es/careers` matches the permanent redirect to `/es/about#careers` before middleware.
    const rules = (await nextConfig.redirects!()) as RedirectRule[];
    const matched = rules.find((r) => matchRedirect(r, "/es/careers") !== null);
    expect(matched).toBeDefined();
    expect(matched!.permanent).toBe(true);
    expect(matchRedirect(matched!, "/es/careers")).toBe("/es/about#careers");

    // 2. On `www.aivolearning.com`, middleware canonicalizes to apex (308 redirect, not a page rewrite),
    //    and the resulting apex request is then intercepted by the redirect rule above.
    const wwwRes = coreMiddleware(
      new NextRequest("https://www.aivolearning.com/es/careers", {
        headers: { host: "www.aivolearning.com" },
      }),
    );
    expect(wwwRes.status).toBe(308);
    expect(wwwRes.headers.get("location")).toBe("https://aivolearning.com/es/careers");
  });
});
