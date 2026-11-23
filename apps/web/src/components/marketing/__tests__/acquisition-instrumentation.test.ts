/**
 * M-C4 — the acquisition funnel is instrumented, and only with non-sensitive
 * marketing events. The page view and the assessment-CTA handoff fire through
 * marketing/analytics.ts (consent-gated + payload-safe, proven in
 * consent-behavior.test.ts); these tests pin the call sites so a refactor
 * cannot silently drop an event or slip a sensitive field into one.
 *
 * The deeper in-app onboarding signals (assessment start/complete, results
 * viewed) are deliberately NOT wired to this marketing collector — the pack
 * requires child-assessment surfaces to be kept out of marketing/ad payloads.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const DIR = path.join(process.cwd(), "src/components/marketing");
const read = (rel: string) => fs.readFileSync(path.join(DIR, rel), "utf8");

describe("acquisition instrumentation call sites", () => {
  // The payload of a track({...}) call — asserted to carry no sensitive field.
  const SENSITIVE = /learner|child|answer|email|profile|report/i;
  function trackPayload(src: string): string {
    const m = src.match(/track\(\{[^}]*\}\)/);
    expect(m, "a track({...}) call must exist").toBeTruthy();
    return m![0];
  }

  it("MarketingPageView fires landing_page_viewed with a route label only", () => {
    const src = read("MarketingPageView.tsx");
    expect(src).toContain('track({ name: "landing_page_viewed", route })');
    expect(src).toContain('import { track }');
    expect(trackPayload(src)).not.toMatch(SENSITIVE); // no sensitive field in the payload
  });

  it("AssessmentCta fires family_signup_started with a from label and still navigates", () => {
    const src = read("AssessmentCta.tsx");
    expect(src).toContain('track({ name: "family_signup_started", from })');
    // The event is fire-and-navigate: it hangs off the Cta onClick, never
    // preventDefault, so a declined visitor still reaches signup.
    expect(src).toContain("onClick={() => track(");
    expect(src).not.toContain("preventDefault");
    expect(trackPayload(src)).not.toMatch(SENSITIVE); // no sensitive field in the payload
  });

  it("the homepage mounts the page-view tracker and the FAQ uses the tracked CTA", () => {
    const page = fs.readFileSync(path.join(process.cwd(), "src/app/(approved-marketing)/page.tsx"), "utf8");
    expect(page).toContain("<MarketingPageView route=\"/\" />");
    const faq = read("home/AssessmentFAQ.tsx");
    expect(faq).toContain("<AssessmentCta");
    expect(faq).toContain('from="homepage_faq"');
  });

  it("primary marketing CTAs carry the workspace action token class", () => {
    const cta = read("primitives/Cta.tsx");
    expect(cta).toContain("bg-action");
    expect(cta).toContain("rounded-full");
  });
});
