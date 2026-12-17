// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import path from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AboutPage from "@/app/(marketing)/about/page";
import ContactPage from "@/app/(marketing)/contact/page";
import BlogPage from "@/app/(marketing)/blog/page";
import BlogPostPage from "@/app/(marketing)/blog/[slug]/page";
import AivoPadPage from "@/app/(marketing)/aivo-pad/page";
import AivoPadReservePage from "@/app/(marketing)/aivo-pad/reserve/page";
import AivoPadThankYouPage from "@/app/(marketing)/aivo-pad/thank-you/page";
import { PAD_FINISH_SWATCHES } from "./PadPages";

const state = vi.hoisted(() => ({ enabled: true, locale: "en" }));

vi.mock("@/lib/one-product/area-flags", () => ({
  oneProductPublicSiteEnabled: () => state.enabled,
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next-intl/server", () => ({
  getLocale: async () => state.locale,
  getTranslations: async (ns?: string) => {
    const fn = (key: string) => `${ns ?? ""}.${key}`;
    fn.raw = (key: string) => {
      if (key === "hero") return { eyebrow: "Eyebrow", title: "Title", sub: "Sub" };
      if (key === "answer") return { eyebrow: "Q", q: "Question?", a: "Answer.", facts: ["Fact 1"] };
      if (key === "principles") return { title: "Principles", sub: "Sub", items: [{ emoji: "", title: "P1", body: "B1" }] };
      if (key === "values") return { title: "Values", sub: "Sub", items: [{ emoji: "", title: "V1", body: "B1" }] };
      if (key === "team") return { title: "Team", sub: "Sub", members: [{ name: "Alex", role: "Co-Founder", image: "/gate3/middle.webp", bio: "Bio" }] };
      if (key === "cta") return { title: "CTA", body: "Body", primary: "Go", primaryHref: "/contact", secondary: "More", secondaryHref: "/about" };
      if (key === "cards") return [{ emoji: "", title: "Support", body: "Help", email: "support@aivolearning.com" }];
      if (key === "why.items") return [{ title: "Calm", body: "Calm body" }];
      if (key === "suite.apps") return [{ id: "explorer", name: "Explorer", body: "Body" }];
      if (key === "stories.items") return [{ kicker: "K", title: "T", body: "B" }];
      if (key === "pricingSection.box.items") return ["Aivo Pad"];
      if (key === "pricingSection.schools.items") return ["School plan"];
      if (key === "pathways.cards") return [{ title: "Waitlist", body: "Body", cta: "Join" }];
      if (key === "faq.items") return [{ q: "Q1", a: "A1" }, { q: "Q2", a: "A2" }];
      return [];
    };
    return fn;
  },
}));

vi.mock("next-intl", () => ({
  useTranslations: () => {
    const fn = (key: string) => key;
    fn.raw = () => [];
    return fn;
  },
  useLocale: () => state.locale,
}));

vi.mock("@/server/db/client", () => ({ getDb: async () => ({}) }));
vi.mock("@/server/services/blog/service", () => ({
  listPublishedPosts: async () => [
    {
      id: "p1",
      slug: "calm-learning",
      tag: "Learning",
      title: "Calm Learning",
      excerpt: "Short excerpt",
      authorName: "Aivo Team",
      readMinutes: 4,
      publishedAt: new Date("2026-12-01T00:00:00Z"),
      createdAt: new Date("2026-12-01T00:00:00Z"),
    },
  ],
  getPublishedPost: async () => ({
    id: "p1",
    slug: "calm-learning",
    tag: "Learning",
    title: "Calm Learning",
    excerpt: "Short excerpt",
    body: "## Heading\n\nParagraph text.",
    authorName: "Aivo Team",
    readMinutes: 4,
    publishedAt: new Date("2026-12-01T00:00:00Z"),
    createdAt: new Date("2026-12-01T00:00:00Z"),
    updatedAt: new Date("2026-12-01T00:00:00Z"),
  }),
}));

vi.mock("@/components/gate3/PublicPages", () => ({
  About: () => <div data-old="gate3" data-gate3="">Old About</div>,
}));
vi.mock("@/components/gate3/Platform", () => ({
  default: () => <div data-old="gate3" data-gate3="">Old Pad</div>,
}));
vi.mock("@/components/marketing/inner-pages/MarketingSurface", () => ({
  MarketingSurface: ({ children, variant }: { children: React.ReactNode; variant: string }) => (
    <div data-marketing-surface={variant}>{children}</div>
  ),
}));
vi.mock("@/components/marketing/ContactForm", () => ({
  ContactForm: () => (
    <form aria-label="Contact form">
      <label>
        Name
        <input type="text" name="name" />
      </label>
      <label>
        Email
        <input type="email" name="email" />
      </label>
      <button type="submit">Send</button>
    </form>
  ),
}));
vi.mock("@/components/marketing/pad/PadReserveFlow", () => ({
  PadReserveFlow: () => (
    <form aria-label="Pad reserve form">
      <label>
        Email
        <input type="email" name="email" />
      </label>
      <button type="submit">Reserve</button>
    </form>
  ),
}));
vi.mock("@/components/marketing/pad/PadThankYou", () => ({
  PadThankYou: () => <div data-testid="pad-thank-you">Thank you</div>,
}));

beforeEach(() => {
  state.enabled = true;
  state.locale = "en";
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Prompt 4: Company, Contact, Blog, and Aivo Pad", () => {
  it.each(["en", "es", "ar"])("/about renders cleanly in %s with #why and #careers", async (locale) => {
    state.locale = locale;
    const { container } = render(await AboutPage());
    expect(container.querySelector("[data-gate3], [data-marketing-surface], [data-old]")).toBeNull();
    expect(container.innerHTML).not.toMatch(/PublicPages_/);
    expect(container.innerHTML).not.toMatch(/\[#[0-9a-f]{3,8}\]/i);
    expect(container.querySelector("#why")).toBeTruthy();
    expect(container.querySelector("#careers")).toBeTruthy();
    expect(container.querySelector("[dir]")?.getAttribute("dir")).toBe(locale === "ar" ? "rtl" : "ltr");
  });

  it.each(["en", "es", "ar"])("/contact renders ContactForm fields cleanly in %s", async (locale) => {
    state.locale = locale;
    const { container } = render(await ContactPage());
    expect(container.querySelector("[data-gate3], [data-marketing-surface], [data-old]")).toBeNull();
    expect(container.innerHTML).not.toMatch(/\[#[0-9a-f]{3,8}\]/i);
    expect(screen.getByRole("textbox", { name: /name/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /send/i })).toBeTruthy();
  });

  it.each(["en", "es", "ar"])("/blog and /blog/[slug] render cleanly and keep JSON-LD in %s", async (locale) => {
    state.locale = locale;
    const { container: indexC } = render(await BlogPage({ searchParams: Promise.resolve({}) }));
    expect(indexC.querySelector("[data-gate3], [data-marketing-surface], [data-old]")).toBeNull();
    expect(indexC.innerHTML).not.toMatch(/\[#[0-9a-f]{3,8}\]/i);
    expect(indexC.querySelector('script[type="application/ld+json"]')).toBeTruthy();
    cleanup();

    const { container: postC } = render(await BlogPostPage({ params: Promise.resolve({ slug: "calm-learning" }) }));
    expect(postC.querySelector("[data-gate3], [data-marketing-surface], [data-old]")).toBeNull();
    expect(postC.innerHTML).not.toMatch(/\[#[0-9a-f]{3,8}\]/i);
    const ld = postC.querySelector('script[type="application/ld+json"]');
    expect(ld).toBeTruthy();
    expect(ld!.textContent).toContain("BlogPosting");
  });

  it.each(["en", "es", "ar"])("/aivo-pad, reserve, and thank-you render cleanly in %s", async (locale) => {
    state.locale = locale;
    const { container: padC } = render(await AivoPadPage());
    expect(padC.querySelector("[data-gate3], [data-marketing-surface], [data-old]")).toBeNull();
    expect(padC.innerHTML).not.toMatch(/\[#[0-9a-f]{3,8}\]/i);
    expect(PAD_FINISH_SWATCHES).toHaveLength(5);
    cleanup();

    const { container: resC } = render(await AivoPadReservePage());
    expect(resC.querySelector("[data-marketing-surface]")).toBeNull();
    expect(resC.innerHTML).not.toMatch(/\[#[0-9a-f]{3,8}\]/i);
    expect(screen.getByRole("button", { name: /reserve/i })).toBeTruthy();
    cleanup();

    const { container: tyC } = render(await AivoPadThankYouPage());
    expect(tyC.querySelector("[data-marketing-surface]")).toBeNull();
    expect(tyC.innerHTML).not.toMatch(/\[#[0-9a-f]{3,8}\]/i);
    expect(screen.getByTestId("pad-thank-you")).toBeTruthy();
  });

  it("preserves flag-off output when oneProductPublicSiteEnabled is false", async () => {
    state.enabled = false;
    state.locale = "en";
    const { container: c1 } = render(await AboutPage());
    expect(c1.querySelector('[data-old="gate3"]')).toBeTruthy();
    cleanup();
    const { container: c2 } = render(await ContactPage());
    expect(c2.querySelector("[data-marketing-surface]")).toBeTruthy();
    cleanup();
    const { container: c3 } = render(await AivoPadPage());
    expect(c3.querySelector('[data-old="gate3"]')).toBeTruthy();
    cleanup();
    const { container: c4 } = render(await AivoPadReservePage());
    expect(c4.querySelector("[data-marketing-surface]")).toBeTruthy();
  });

  it.each([
    "CompanyAbout.module.css",
    "ContactPage.module.css",
    "BlogPages.module.css",
    "PadPages.module.css",
  ])("%s contains no hex literals or retired fonts and uses var(--access-focus)", (file) => {
    const css = readFileSync(path.resolve(__dirname, file), "utf8");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}/i);
    expect(css).not.toMatch(/Manrope|DM Sans|Georgia/i);
    expect(css).toContain("var(--access-focus)");
    expect(css).toContain("var(--access-ink)");
  });
});
