/**
 * /learner/classwork redirects to /learner/work (design handoff D10).
 *
 * Classwork stopped being its own learner destination when the merged work
 * surface landed: three lists answering one question was the executive-load
 * problem the merge exists to remove. The route stays as an alias so every
 * link already sent, saved or deep-linked still resolves, and it redirects
 * unconditionally rather than rendering the old feed to some sessions.
 *
 * The item detail (/learner/classwork/[itemId]) is deliberately NOT part of
 * this: it is where every feed row still goes.
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const e = new Error("NEXT_REDIRECT") as Error & { digest?: string };
    e.digest = `NEXT_REDIRECT;replace;${url}`;
    throw e;
  },
}));

import LearnerClassworkPage from "../page";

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

describe("learner classwork route", () => {
  it("redirects to the merged work surface", async () => {
    expect(await redirectTargetOf(() => LearnerClassworkPage())).toBe("/learner/work");
  });

  it("renders no feed of its own any more", async () => {
    const source = await import("node:fs").then((fs) =>
      fs.readFileSync(new URL("../page.tsx", import.meta.url), "utf8"),
    );
    expect(source).not.toMatch(/\bimport\b[^\n]*ClassworkFeedClient/);
    expect(source).not.toMatch(/<ClassworkFeedClient/);
  });

  it("keeps the item detail route reachable (it is where feed rows go)", async () => {
    const fs = await import("node:fs");
    expect(fs.existsSync(new URL("../[itemId]/page.tsx", import.meta.url))).toBe(true);
  });
});
