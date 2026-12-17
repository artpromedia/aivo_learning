// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SUPPORT_REQUEST_KEYS } from "@aivo/aivo-intelligence-contracts";
import { renderWithIntl, type IntlRender, type WebLocale } from "@/test/render-with-intl";

/**
 * Design sweep P3: a support request picked from the closed vocabulary showed
 * as its key (`more_time`, `show_me_first`…) on the learner's voice page and in
 * the adult inbox, and a save turned it into "own words" text. Real catalogs.
 */
const api = vi.hoisted(() => ({
  getLearnerVoiceOverview: vi.fn(),
  getLearnerSupportCard: vi.fn(),
  createSupportCardRevision: vi.fn(),
  listAdultSharedVoice: vi.fn(),
  acknowledgeLearnerVoiceShare: vi.fn(),
}));
vi.mock("@/lib/api/learning-experience/learner-voice", () => ({
  ...api,
  createLearnerVoiceGoal: vi.fn(),
  createLearnerVoiceShare: vi.fn(),
  previewLearnerVoiceShare: vi.fn(),
  revokeLearnerVoiceShare: vi.fn(),
  submitLearnerVoiceReflection: vi.fn(),
  updateLearnerVoiceGoal: vi.fn(),
}));

const { VoiceExperience } = await import("./VoiceExperience");
const { AdultSupportRequests } = await import("./AdultSupportRequests");

const keyedRequests = SUPPORT_REQUEST_KEYS.map((requestKey) => ({ requestKey, expression: null, context: null }));
const card = {
  revisionId: "card-1",
  revision: 2,
  strengths: [{ key: null, expression: { mode: "text" as const, value: "I notice details", symbolRefs: [] } }],
  preferences: [],
  usefulSupports: [],
  requests: keyedRequests,
};

const SNAKE = /\b[a-z]+_[a-z_]+\b/;
const texts = (root: HTMLElement) => {
  const out: string[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.textContent?.trim()) out.push(node.textContent.trim());
  for (const element of root.querySelectorAll("[aria-label]")) out.push(element.getAttribute("aria-label") ?? "");
  return out;
};
async function settle() {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
}

const renders: IntlRender[] = [];
beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset();
  api.getLearnerVoiceOverview.mockResolvedValue({ status: "success", data: { goals: [], shares: [], reviewItems: [], policy: {} } });
  api.getLearnerSupportCard.mockResolvedValue({ status: "success", data: { card, currentRevision: 2 } });
  api.listAdultSharedVoice.mockResolvedValue({
    status: "success",
    data: { shares: [{ id: "share-1", subjectKind: "support_card", status: "active", ackStatus: "pending", createdByKind: "learner", preview: { strengths: card.strengths, requests: keyedRequests } }] },
  });
});
afterEach(() => { while (renders.length) renders.pop()!.unmount(); });

describe.each<WebLocale>(["en", "es", "ar"])("support requests show their message (%s)", (locale) => {
  it("on the learner's voice page", async () => {
    const r = await renderWithIntl(<VoiceExperience learnerId="learner-1" enabled />, { locale });
    renders.push(r);
    await settle();
    const messages = (await import(`../../../messages/${locale}.json`)).default as { learningExperience: { voice: { requestKeys: Record<string, string> } } };
    const requests = r.container.querySelector('[data-section="requests"]')!;
    for (const key of SUPPORT_REQUEST_KEYS.filter((value) => value !== "own_words")) {
      expect(requests.textContent).toContain(messages.learningExperience.voice.requestKeys[key]);
    }
    expect(texts(r.container).filter((text) => SNAKE.test(text))).toEqual([]);
    expect(r.intlErrors).toEqual([]);
  });

  it("in the adult support inbox", async () => {
    const r = await renderWithIntl(<AdultSupportRequests actorId="adult-1" learners={[{ id: "learner-1", name: "Sam" }]} />, { locale });
    renders.push(r);
    await settle();
    await settle();
    const messages = (await import(`../../../messages/${locale}.json`)).default as { learningExperience: { voice: { requestKeys: Record<string, string> } } };
    expect(r.container.textContent).toContain(messages.learningExperience.voice.requestKeys.more_time);
    expect(texts(r.container).filter((text) => SNAKE.test(text))).toEqual([]);
    expect(r.intlErrors).toEqual([]);
  });
});

describe("saving the card", () => {
  it("sends keyed requests back unchanged instead of as the learner's own words", async () => {
    api.createSupportCardRevision.mockResolvedValue({ status: "success", data: { card, revisionId: "card-2", conflicts: [], authoritativeSupportsChanged: false } });
    const r = await renderWithIntl(<VoiceExperience learnerId="learner-1" enabled />);
    renders.push(r);
    await settle();
    await act(async () => r.container.querySelector<HTMLButtonElement>('[data-testid="support-card-save"]')!.click());
    await settle();
    expect(api.createSupportCardRevision).toHaveBeenCalledWith(expect.objectContaining({ requests: keyedRequests, strengths: card.strengths }));
  });
});
