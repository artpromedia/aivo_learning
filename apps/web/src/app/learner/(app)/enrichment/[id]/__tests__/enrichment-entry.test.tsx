// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ALL_SUBJECT_IDS, ALL_TUTOR_KEYS } from "@aivo/billing-entitlements";
import { todayTargetHrefV2 } from "@aivo/stage-runtime/learner/today";
import type { TodayEnrichmentOffer } from "@aivo/tutor-surface-protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/db/client";
import {
  FIRST_PARTY_ENRICHMENT_CATALOG,
  resolveOptionalSubjectPractice,
} from "@/server/services/adaptive-plan/enrichmentResolver";
import EnrichmentPage from "../page";

const mocks = vi.hoisted(() => ({
  readTodayPlan: vi.fn(),
  replace: vi.fn(),
  resolvePlanAccess: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace }) }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("@/server/core/http", () => ({
  getActor: async () => ({ id: "learner-1", role: "learner", tenantId: "tenant-1" }),
}));
vi.mock("@/server/services/adaptive-plan/composer", () => ({ readTodayPlan: mocks.readTodayPlan }));
vi.mock("@/server/services/lesson-shell/store", () => ({ resolvePlanAccess: mocks.resolvePlanAccess }));
vi.mock("@/server/db/client", () => ({
  getDb: async () => ({
    select: (fields?: unknown) => ({
      from: () => ({ where: () => fields ? [{ grade: "3" }] : { limit: async () => [] } }),
    }),
  }),
}));

const civilDay = "2026-11-22";
const chapter = FIRST_PARTY_ENRICHMENT_CATALOG[1]!;
const readingOffer: TodayEnrichmentOffer = {
  offerId: `enrich:${civilDay}:${chapter.contentId}`,
  kind: chapter.kind,
  title: chapter.title,
  subjectKey: chapter.subjectKey,
  tutorId: chapter.tutorSlug,
  contentId: chapter.contentId,
  contentVersion: chapter.contentVersion,
  narrationAvailable: true,
  savedPosition: { unit: "page", index: 1, updatedAt: `${civilDay}T11:00:00.000Z` },
  finishAnytime: true,
  affectsMastery: false,
  affectsDailyRequirement: false,
};

function launchHref(offer: TodayEnrichmentOffer) {
  return todayTargetHrefV2({
    kind: "enrichment",
    activityKind: offer.kind,
    offerId: offer.offerId,
    subjectKey: offer.subjectKey,
    contentId: offer.contentId,
    tutorId: offer.tutorId,
  })!;
}

async function open(href: string) {
  const url = new URL(href, "https://example.com");
  expect(url.pathname).toMatch(/^\/learner\/enrichment\/[^/]+$/);
  const id = decodeURIComponent(url.pathname.split("/").pop()!);
  return render(await EnrichmentPage({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve(Object.fromEntries(url.searchParams)),
  }));
}

beforeEach(() => {
  mocks.readTodayPlan.mockResolvedValue({ plan: { day: civilDay, dayStatus: "day_complete", dayCompleteConfirmed: true, enrichmentOffer: readingOffer } });
  mocks.resolvePlanAccess.mockResolvedValue({ planId: "free", unlocked: new Set(["nova", "sage"]), active: true });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("learner enrichment entry", () => {
  it("opens the offered chapter at its saved position and uses isolated progress and done endpoints", async () => {
    const post = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", post);
    await open(launchHref(readingOffer));
    expect(screen.getByRole("heading", { name: chapter.title })).toBeTruthy();
    expect(screen.getByText(chapter.bodyPages[1]!.text)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(await screen.findByText(chapter.bodyPages[2]!.text)).toBeTruthy();
    expect(post).toHaveBeenNthCalledWith(1, `/api/learn/enrichment/${chapter.contentId}/progress`, expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ civilDay, offerId: readingOffer.offerId, activityKind: readingOffer.kind, subjectKey: readingOffer.subjectKey, tutorId: readingOffer.tutorId, contentVersion: readingOffer.contentVersion, positionUnit: "page", positionIndex: 2 }),
    }));

    fireEvent.click(screen.getByRole("button", { name: "done" }));
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/learner"));
    expect(post).toHaveBeenNthCalledWith(2, `/api/learn/enrichment/${chapter.contentId}/done`, expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ civilDay }),
    }));
  });

  it("opens the selected practice template from both current and older hrefs without exposing answer keys", async () => {
    const post = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", post);
    const selection = await resolveOptionalSubjectPractice(await getDb(), {
      tenantId: "tenant-1", learnerId: "learner-1", grade: "3", subjectKey: "math", civilDay,
    });
    expect(selection.href).toBe(launchHref(selection.offer!));
    expect(JSON.stringify(selection.pages)).not.toMatch(/"(?:correct|answer|feedbackRight|masteryDelta)":/);

    const { unmount } = await open(selection.href!);
    expect(screen.getByRole("heading", { name: "Same whole, different pieces" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    const choice = await screen.findByRole<HTMLInputElement>("radio", { name: "2/4 is bigger" });
    fireEvent.click(choice);
    expect(choice.checked).toBe(true);
    expect(post).toHaveBeenCalledTimes(1);
    unmount();
    await open(`/learner/enrichment/${encodeURIComponent(selection.offer!.contentId)}?subject=math`);
    expect(screen.getByRole("heading", { name: "Same whole, different pieces" })).toBeTruthy();
  });

  it("has learner-facing practice material for every offered subject", async () => {
    mocks.resolvePlanAccess.mockResolvedValue({ planId: "premium", unlocked: new Set(ALL_TUTOR_KEYS), active: true });
    const db = await getDb();
    for (const subjectKey of ALL_SUBJECT_IDS) {
      const selection = await resolveOptionalSubjectPractice(db, { tenantId: "tenant-1", learnerId: "learner-1", grade: "3", subjectKey, civilDay });
      expect(selection.availability, subjectKey).toBe("available");
      expect(selection.pages.some((page) => page.paragraphs.length > 0), subjectKey).toBe(true);
    }
  });

  it("does not open another activity when an unrecognized offer ID is requested", async () => {
    await open("/learner/enrichment/unrecognized?kind=reading_chapter&subject=reading");
    expect(screen.getByRole("heading", { name: "unavailable" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "backToday" }).getAttribute("href")).toBe("/learner");
  });

  it("does not serve an offer until today's plan is complete", async () => {
    mocks.readTodayPlan.mockResolvedValueOnce({ plan: { day: civilDay, dayStatus: "active", dayCompleteConfirmed: false, enrichmentOffer: readingOffer } });
    await open(launchHref(readingOffer));
    expect(screen.getByRole("heading", { name: "unavailable" })).toBeTruthy();
  });

  it("only opens a post-completion offer once the plan confirms the day is complete", async () => {
    mocks.readTodayPlan.mockResolvedValueOnce({ plan: { day: civilDay, dayStatus: "active", dayCompleteConfirmed: false, enrichmentOffer: readingOffer } });
    await open(launchHref(readingOffer));
    expect(screen.getByRole("heading", { name: "unavailable" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "done" })).toBeNull();
  });
});
