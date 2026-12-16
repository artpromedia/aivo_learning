import { beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/index.js";
import { InMemoryReportsRepository } from "../src/repository.js";
import { prepareRun } from "../src/runners/engine.js";
import { enrollmentBySchool } from "../src/registry/district.reports.js";
import {
  renderReportHtml,
  reportLocaleFromAcceptLanguage,
  resolveReportLocale,
} from "../src/runners/pdf.js";

// F7 (#607 review): a report PDF renders in the reader's language, and only
// in a language the PDF template has a font for. Anything else is English.

const hdr = { "x-actor-id": "admin-1", "x-actor-role": "district_admin", "x-tenant-id": "tenant-springfield" };

let app: FastifyInstance;
let repo: InMemoryReportsRepository;
beforeEach(async () => {
  repo = new InMemoryReportsRepository();
  app = await buildApp({ db: null, repository: repo });
});

async function runPdf(acceptLanguage?: string) {
  const run = await app.inject({
    method: "POST",
    url: "/api/reports/enrollment-by-school/run",
    headers: { ...hdr, ...(acceptLanguage ? { "accept-language": acceptLanguage } : {}) },
    payload: { params: { tenantId: "tenant-springfield" }, format: "pdf" },
  });
  expect(run.statusCode).toBe(202);
  const runId = run.json().runId as string;
  const dl = await app.inject({ method: "GET", url: `/api/reports/runs/${runId}/download`, headers: hdr });
  expect(dl.statusCode).toBe(200);
  return { runId, cached: run.json().cached as boolean, body: dl.body };
}

describe("the PDF's language", () => {
  it("an Arabic request renders lang=ar dir=rtl", async () => {
    const { body } = await runPdf("ar-SA,ar;q=0.9,en;q=0.5");
    expect(body).toContain('<html lang="ar" dir="rtl">');
  });

  it("an unknown or unsupported language renders English", async () => {
    for (const header of ["xx-YY", "tlh;q=1, *;q=0.5", "", "ar;q=0"]) {
      const { body } = await runPdf(header || undefined);
      expect(body, header).toContain('<html lang="en" dir="ltr">');
    }
  });

  it("the same report in two languages is two cache entries; the same language is one", async () => {
    const en = await runPdf("en-US");
    const ar = await runPdf("ar");
    expect(ar.cached).toBe(false);
    expect(ar.body).toContain('lang="ar"');
    const arAgain = await runPdf("ar-EG");
    expect(arAgain.cached).toBe(true);
    expect(arAgain.body).toContain('lang="ar"');
    const enAgain = await runPdf("en");
    expect(enAgain.cached).toBe(true);
    expect(enAgain.body).toContain('lang="en"');
    expect(en.body).not.toEqual(ar.body);
  });
});

describe("locale validation", () => {
  it("accepts only the PDF template's locales", () => {
    expect(resolveReportLocale("AR-sa")).toBe("ar");
    expect(resolveReportLocale("zh_Hant")).toBe("zh");
    for (const bad of [undefined, null, 42, "", "xx", "__proto__", "constructor", "../ar"]) {
      expect(resolveReportLocale(bad), String(bad)).toBe("en");
    }
    expect(renderReportHtml("T", [], [], { locale: "__proto__" })).toContain('<html lang="en" dir="ltr">');
  });

  it("picks the highest-weighted supported tag from Accept-Language", () => {
    expect(reportLocaleFromAcceptLanguage("xx, fr;q=0.4, es;q=0.8")).toBe("es");
    expect(reportLocaleFromAcceptLanguage("ar;q=0.5, hi;q=0.5")).toBe("ar");
    expect(reportLocaleFromAcceptLanguage(["ko"])).toBe("ko");
    expect(reportLocaleFromAcceptLanguage(undefined)).toBe("en");
  });

  it("puts the language in the cache key for PDF only", () => {
    const base = {
      def: enrollmentBySchool,
      rawParams: { tenantId: "tenant-springfield" },
      tenantId: "tenant-springfield",
      allowedTenantIds: ["tenant-springfield"],
      callerScope: "district" as const,
      requestedBy: "u1",
    };
    const key = (format: "pdf" | "csv", locale: string) => {
      const p = prepareRun({ ...base, format, locale });
      if (!p.ok) throw new Error(p.code);
      return p.cacheKey;
    };
    expect(key("pdf", "ar")).not.toBe(key("pdf", "en"));
    expect(key("pdf", "xx")).toBe(key("pdf", "en"));
    expect(key("csv", "ar")).toBe(key("csv", "en"));
  });
});
