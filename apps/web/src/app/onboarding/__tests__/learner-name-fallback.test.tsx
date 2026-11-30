// @vitest-environment jsdom
/**
 * Onboarding pages reached without a `name` in the link.
 *
 * Each page fell back to the English literal "your child", in every locale
 * ("Crea un PIN para your child", "¡Hola, your child!"), and then put that
 * literal into the next page's link as if it were the learner's name, so the
 * rest of the flow showed it too.
 *
 * Pinned: the fallback is the catalog's `onboarding.yourChild` in the page's
 * locale; a link to the next step carries a name only when the page has a
 * real one; and no file under app/onboarding holds the literal any more.
 */
import * as React from "react";
import { act } from "react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, messagesFor, WEB_LOCALES, type IntlRender, type WebLocale } from "@/test/render-with-intl";
import { learnerNameParam } from "@/lib/onboarding/learner-name";
import { baselineTargetUrl } from "@/lib/onboarding/baseline-routing";
import { officialRecordStationUrl } from "@/lib/onboarding/official-record-station";

let search = "";
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search),
}));
vi.mock("@/lib/auth/actions", () => ({ signInLearner: vi.fn() }));
vi.mock("@/lib/api", () => {
  const brainProfileResult = {
    status: "success" as const,
    data: {
      superpowers: [],
      supportAreas: [],
      evidence: [],
      attention: { breakStyle: "movement", focusWindowMin: 10 },
      sensory: { pattern: "typical", sensitivities: [] },
      tutorPersona: "calm",
    },
  };
  return {
    listLearnersForParent: vi.fn(async () => ({ status: "success", data: [] })),
    requestPinHelp: vi.fn(async () => ({ status: "success" })),
    setLearnerPin: vi.fn(async () => ({ status: "success" })),
    getBrainProfile: vi.fn(async () => brainProfileResult),
    getParentBrainReviewProfile: vi.fn(async () => brainProfileResult),
  };
});
vi.mock("@/lib/api/onboarding-projection", () => ({
  getAdaptiveOnboardingProjection: vi.fn(async () => ({ status: "success", data: null })),
}));
vi.mock("@/components/brain-clone/BrainCloneWatch", () => ({ BrainCloneWatch: () => null }));
// The brain-review page now opens through the generated-discovery review
// gate; a learner with no discovery report ("not_started") falls through to
// the legacy review this suite pins.
vi.mock("@/components/discovery/player/service", () => {
  const notStarted = async () => ({ status: "not_started" });
  return {
    browserDiscoveryClient: () => ({
      state: notStarted,
      start: notStarted,
      answer: notStarted,
      pause: notStarted,
      report: notStarted,
      approve: notStarted,
      correct: notStarted,
    }),
  };
});
vi.mock("@/components/onboarding/BaselineResultCards", () => ({
  BaselineResultCards: ({ name }: { name: string }) => <div data-testid="baseline-cards-name">{name}</div>,
}));

import CreatePinPage from "../create-pin/page";
import PinGatePage from "../pin-gate/page";
import BrainBuildPage from "../brain-build/page";
import BrainReviewPage from "../brain-review/page";

type Catalog = {
  onboarding: {
    yourChild: string;
    createPin: Record<string, string>;
    pinGate: Record<string, string>;
    brainReview: Record<string, string>;
  };
};

let view: IntlRender | null = null;
const text = () => view!.container.textContent ?? "";
const hrefs = () => Array.from(view!.container.querySelectorAll("a")).map((a) => a.getAttribute("href") ?? "");
const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));

async function show(page: React.ReactElement, locale: WebLocale, query: string): Promise<Catalog> {
  search = query;
  const messages = await messagesFor(locale);
  view = await renderWithIntl(page, { locale, messages });
  await settle();
  return messages as unknown as Catalog;
}

beforeEach(() => {
  push.mockReset();
});
afterEach(() => {
  view?.unmount();
  view = null;
});

describe("onboarding.yourChild", () => {
  it.each(WEB_LOCALES)("%s has a translated fallback name", async (locale) => {
    const messages = (await messagesFor(locale)) as unknown as Catalog;
    const en = (await messagesFor("en")) as unknown as Catalog;
    expect(typeof messages.onboarding.yourChild).toBe("string");
    expect(messages.onboarding.yourChild.trim()).not.toBe("");
    if (locale === "en") expect(messages.onboarding.yourChild).toBe("your child");
    else expect(messages.onboarding.yourChild).not.toBe(en.onboarding.yourChild);
  });
});

describe("create PIN without a name in the link", () => {
  it("Spanish reads in Spanish, with no English fallback", async () => {
    const es = await show(<CreatePinPage />, "es", "learnerId=learner-1");
    expect(view!.container.querySelector("h1")?.textContent).toBe(`Crea un PIN para ${es.onboarding.yourChild}`);
    expect(text()).not.toContain("your child");
    expect(view!.intlErrors).toEqual([]);
  });

  it("an empty name in the link is no name", async () => {
    const es = await show(<CreatePinPage />, "es", "learnerId=learner-1&name=");
    expect(view!.container.querySelector("h1")?.textContent).toBe(`Crea un PIN para ${es.onboarding.yourChild}`);
  });

  it("a name in the link is shown as given", async () => {
    await show(<CreatePinPage />, "es", "learnerId=learner-1&name=Mila");
    expect(view!.container.querySelector("h1")?.textContent).toBe("Crea un PIN para Mila");
  });
});

describe("PIN gate without a name in the link", () => {
  it.each(WEB_LOCALES)("%s greets with the catalog fallback", async (locale) => {
    const messages = await show(<PinGatePage />, locale, "learnerId=learner-1");
    const hi = messages.onboarding.pinGate.hi.replace("{name}", messages.onboarding.yourChild);
    expect(text()).toContain(hi);
    if (locale !== "en") expect(text()).not.toContain("your child");
    expect(view!.intlErrors).toEqual([]);
  });
});

describe("brain review without a name in the link", () => {
  it("uses the fallback in its copy and passes no name to the next steps", async () => {
    const es = await show(<BrainReviewPage />, "es", "learnerId=learner-1");
    expect(text()).not.toContain("your child");
    expect(view!.container.querySelector('[data-testid="baseline-cards-name"]')?.textContent).toBe(es.onboarding.yourChild);
    const links = hrefs().filter((h) => h.startsWith("/onboarding/"));
    expect(links).toContain("/onboarding/assessment?learnerId=learner-1");
    expect(links).toContain("/onboarding/baseline-adaptive?learnerId=learner-1");
    for (const href of links) expect(href).not.toContain("name=");
    expect(view!.intlErrors).toEqual([]);
  });

  it("keeps a real name in the links", async () => {
    await show(<BrainReviewPage />, "es", "learnerId=learner-1&name=Mila%20Rose");
    expect(hrefs()).toContain("/onboarding/assessment?learnerId=learner-1&name=Mila%20Rose");
  });
});

describe("brain build without a name in the link", () => {
  it("hands off to PIN setup without inventing a name", async () => {
    await show(<BrainBuildPage />, "es", "learnerId=learner-1");
    expect(hrefs()).toContain("/onboarding/create-pin?learnerId=learner-1");
  });

  it("keeps a real name in the hand-off", async () => {
    await show(<BrainBuildPage />, "es", "learnerId=learner-1&name=Mila");
    expect(hrefs()).toContain("/onboarding/create-pin?learnerId=learner-1&name=Mila");
  });
});

describe("links between onboarding steps", () => {
  it("learnerNameParam adds the name only when there is one", () => {
    expect(learnerNameParam("Mila Rose")).toBe("&name=Mila%20Rose");
    expect(learnerNameParam("")).toBe("");
    expect(learnerNameParam(null)).toBe("");
    expect(learnerNameParam(undefined)).toBe("");
  });

  it("the shared step links leave an absent name out", () => {
    expect(officialRecordStationUrl("l-1", "Mila")).toBe("/onboarding/official-record?learnerId=l-1&name=Mila");
    expect(officialRecordStationUrl("l-1", "")).toBe("/onboarding/official-record?learnerId=l-1");
    expect(baselineTargetUrl("/onboarding/baseline-adaptive", "l-1", "Mila")).toBe("/onboarding/baseline-adaptive?learnerId=l-1&name=Mila");
    expect(baselineTargetUrl("/onboarding/baseline-adaptive", "l-1", "")).toBe("/onboarding/baseline-adaptive?learnerId=l-1");
  });
});

describe("no onboarding page holds the English fallback", () => {
  const root = join(process.cwd(), "src", "app", "onboarding");
  const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((entry) => {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) return entry === "__tests__" ? [] : sources(path);
      return /\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry) ? [path] : [];
    });

  it("no source file under app/onboarding contains the literal", () => {
    const files = sources(root);
    expect(files.length).toBeGreaterThan(10);
    const offenders = files.filter((file) => /["'`]your (child|learner)["'`]/.test(readFileSync(file, "utf8")));
    expect(offenders.map((f) => f.slice(root.length + 1))).toEqual([]);
  });
});
