/**
 * /learner/settings redirects to /learner/setup (design handoff D4).
 *
 * The learner-facing settings route used to render an adult-style profile
 * form (name and email, writing to identity-svc). It now sends the learner to
 * My Learning Setup, and it does so unconditionally: the route exists only to
 * keep every existing link, deep link and bookmark resolving.
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const e = new Error("NEXT_REDIRECT") as Error & { digest?: string };
    e.digest = `NEXT_REDIRECT;replace;${url}`;
    throw e;
  },
}));

import LearnerSettingsPage from "../page";

async function redirectTargetOf(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (e) {
    const digest = (e as { digest?: string }).digest ?? "";
    if (!digest.startsWith("NEXT_REDIRECT")) throw e;
    return digest.split(";")[2] ?? "";
  }
}

describe("learner settings route", () => {
  it("redirects to the setup surface", async () => {
    expect(await redirectTargetOf(() => LearnerSettingsPage())).toBe("/learner/setup");
  });

  it("renders no learner profile form", async () => {
    // The redirect happens before anything renders, so there is no name or
    // email field left on this route to submit.
    const source = await import("node:fs").then((fs) =>
      fs.readFileSync(new URL("../page.tsx", import.meta.url), "utf8"),
    );
    expect(source).not.toMatch(/\bimport\b[^\n]*LearnerSettingsClient/);
    expect(source).not.toMatch(/<LearnerSettingsClient/);
  });
});
