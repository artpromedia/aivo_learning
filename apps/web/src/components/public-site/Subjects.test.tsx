// @vitest-environment jsdom
import { renderToReadableStream } from "react-dom/server";
import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadCatalog } from "@/i18n/catalog";
import { dirForLocale, locales, localePath, type Locale } from "@/i18n/config";
import { TUTORS } from "@/lib/tutors";
import { localizedTutors } from "@/lib/tutors-i18n";
import * as reads from "@/lib/marketing/public-site-reads";
import { SITE_URL } from "@/lib/seo";
import Overview, { generateMetadata as overviewMeta } from "@/app/(marketing)/platform/page";
import Directory, { generateMetadata as directoryMeta } from "@/app/(marketing)/tutors/page";
import Detail, { generateMetadata as detailMeta } from "@/app/(marketing)/tutors/[slug]/page";

let enabled = false;
let locale: Locale = "en";
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductPublicSiteEnabled: () => enabled }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => locale,
  getTranslations: async (namespace: string) =>
    createTranslator({ locale, messages: await loadCatalog(locale), namespace, timeZone: "UTC" }),
}));
vi.mock("next/navigation", () => ({ notFound() { throw new Error("not found"); } }));
vi.mock("next/link", () => ({ default: "a" }));

const paramsFor = (slug: string) => ({ params: Promise.resolve({ slug }) });
async function render(page: React.ReactNode) {
  const doc = new DOMParser().parseFromString(await new Response(await renderToReadableStream(page)).text(), "text/html");
  // The JSON-LD contains real URL slugs and list positions. Check its labels
  // separately from visitor-visible copy, where neither should appear.
  const script = doc.querySelector('script[type="application/ld+json"]')!;
  const data = JSON.parse(script.textContent!);
  script.remove();
  return { doc, graph: data["@graph"] as Record<string, unknown>[] };
}

beforeEach(() => {
  locale = "en";
  enabled = true;
});

afterEach(() => { vi.restoreAllMocks(); });

describe("public subject help", () => {
  it("keeps the current directory, profile and metadata with the switch off", async () => {
    enabled = false;
    const { doc } = await render(await Directory());
    expect(doc.querySelector("h1")?.textContent).toContain("Aivo tutors");
    expect((await render(await Detail(paramsFor("nova")))).doc.querySelector("h1")?.textContent).toContain("Nova");
    expect((await directoryMeta()).description).toContain("subject tutors");
    expect((await detailMeta(paramsFor("nova"))).title).toEqual({ absolute: expect.stringContaining("Nova") });
  });

  it("retains the existing translated cards with the switch off", async () => {
    locale = "ar";
    enabled = false;
    const { doc } = await render(await Directory());
    expect(doc.querySelector('img[src="/assets/tutors/nova.png"]')).toBeTruthy();
    const details = await render(await Detail(paramsFor("nova")));
    expect(details.doc.querySelector("h1")?.textContent).toBe("Nova");
  });

  it.each([false, true])("retains missing subject handling with the switch %s", async (value) => {
    enabled = value;
    await expect(Detail(paramsFor("unknown"))).rejects.toThrow("not found");
    expect(await detailMeta(paramsFor("unknown"))).toEqual({});
  });

  it.each(locales)("offers subject links and examples in %s without exposing characters or stale claims", async (lang) => {
    locale = lang;
    const { doc, graph } = await render(await Directory());
    const tutors = await localizedTutors();
    expect(doc.querySelectorAll("h1")).toHaveLength(1);
    expect(doc.querySelector("h1")?.closest("[dir]")?.getAttribute("dir")).toBe(dirForLocale(locale));
    const labels = tutors.map(({ subject }) => subject);
    const items = graph.find((entry) => entry["@type"] === "ItemList");
    expect(items?.itemListElement).toMatchObject(labels.map((name) => ({ name })));
    for (const tutor of tutors) {
      const target = localePath(locale, "/tutors/" + tutor.slug);
      expect(doc.querySelector('a[href="' + target + '"]')?.textContent).toContain(tutor.subject);
    }
    expect(doc.querySelector('img[src="/assets/cloud-coach/presenting.svg"]')).toBeTruthy();
    expect(doc.querySelector('a[href="#examples"]')).toBeTruthy();
    expect(doc.querySelector('a[href="' + localePath(locale, "/platform/tour") + '"]')).toBeTruthy();
    const meta = await directoryMeta();
    expect(meta.title).toEqual({ absolute: expect.stringContaining("Aivo Learning") });
    expect(meta.alternates?.canonical).toBe(SITE_URL + localePath(locale, "/tutors"));
    expect([doc.body.textContent, meta.description].join(" ")).not.toMatch(/\b(14|16|Nova|Sage|Spark)\b/i);

    const math = tutors.find((tutor) => tutor.slug === "nova")!;
    const details = await render(await Detail(paramsFor(math.slug)));
    expect(details.doc.querySelector("h1")?.textContent).toBe(math.subject);
    expect(details.doc.querySelector('a[href="' + localePath(locale, "/tutors") + '"]')).toBeTruthy();
    const metadata = await detailMeta(paramsFor(math.slug));
    expect(metadata.title).toEqual({ absolute: expect.stringContaining(math.subject) });
    expect(metadata.openGraph?.description).toBe(metadata.description);
    expect(details.graph.find((entry) => entry["@type"] === "Course"))
      .toMatchObject({ name: math.subject, description: metadata.description });
    if (lang === "en") {
      expect(doc.body.textContent).toContain("How do I place a fraction on a line?");
      expect(details.doc.body.textContent).toContain("What does each space stand for?");
    }
  });

  it("renders the approved wording and disclosures only from the live record", async () => {
    const text = "In Homework help, learners ask the Cloud Coach a question. Subject tutors work behind the scenes to guide the next step.";
    const subjectText = "Start with a subject, then choose a skill. In math, try placing fractions on a number line.";
    const read = vi.spyOn(reads, "readGovernedPublicClaim").mockImplementation((claimId) => ({
      status: "available", claimId, text: claimId === "tutor-count" ? text : subjectText,
      disclosure: "Approved disclosure", figures: undefined, verifiedAt: null, nextReviewAt: null, pastReview: false,
    }));
    const { doc } = await render(await Directory());
    expect(doc.body.textContent).toContain(text);
    expect(doc.querySelector("#examples")?.textContent).toContain(subjectText);
    expect(doc.body.textContent).toContain("Approved disclosure");
    read.mockReturnValue({ status: "unavailable", claimId: "tutor-count", reason: "not_renderable" });
    const unavailable = await render(await Directory());
    expect(unavailable.doc.body.textContent).not.toContain(text);
    expect(unavailable.doc.body.textContent).not.toContain(subjectText);
  });

  it("keeps each old slug, the speech limitation and the plan-specific course metadata", async () => {
    for (const tutor of TUTORS) {
      const { doc, graph } = await render(await Detail(paramsFor(tutor.slug)));
      expect(doc.querySelector("h1")?.textContent).toBe(tutor.subject);
      expect(doc.querySelector('img[src*="/tutors/"]')).toBeNull();
      const course = graph.find((entry) => entry["@type"] === "Course");
      expect(course).not.toHaveProperty("educationalLevel");
      if (tutor.slug === "nova") expect(course?.isAccessibleForFree).toBe(true);
      if (tutor.slug === "pixel") expect(course).not.toHaveProperty("isAccessibleForFree");
      if (tutor.slug === "echo") expect(doc.body.textContent).toContain("score your pronunciation");
    }
  });
});

describe("public platform overview", () => {
  it("preserves the English overview and its metadata with the switch off", async () => {
    enabled = false;
    const { doc } = await render(await Overview());
    expect(doc.body.textContent).toContain("Meet the tutors");
    expect((await overviewMeta()).description).toContain("fourteen specialist tutors");
  });

  it.each(locales)("keeps the five platform anchors and uses subject-first navigation in %s", async (lang) => {
    locale = lang;
    const { doc, graph } = await render(await Overview());
    const heading = doc.querySelector("h1");
    expect(heading?.closest("[dir]")?.getAttribute("dir")).toBe(dirForLocale(lang));
    expect(doc.querySelectorAll("h1")).toHaveLength(1);
    for (const id of ["learner-profile", "insights", "teams", "iep-support", "focus"]) {
      expect(doc.querySelectorAll("#" + id)).toHaveLength(1);
      expect(doc.querySelector('a[href="#' + id + '"]')?.textContent).toBeTruthy();
    }
    for (const path of [
      "/platform/tour", "/tutors", "/trust/ai-governance", "/families#observations",
      "/institutions/schools-districts", "/trust/privacy-child-data",
      "/institutions/special-education", "/families#iep",
    ]) {
      expect(doc.querySelector('a[href="' + localePath(lang, path) + '"]')?.textContent).toBeTruthy();
    }
    expect(doc.querySelector('a[href="https://help.aivolearning.com/contact"]')).toBeTruthy();
    const meta = await overviewMeta();
    expect(meta.title).toEqual({ absolute: expect.stringContaining("Aivo Learning") });
    expect(meta.alternates?.canonical).toBe(SITE_URL + localePath(lang, "/platform"));
    expect(graph.find((entry) => entry["@type"] === "WebPage")?.description).toBe(meta.description);
    expect([doc.body.textContent, meta.description].join(" ")).not.toMatch(/Meet the tutors|fourteen specialist tutors|14 tutors|16 subjects/i);
  });
});
