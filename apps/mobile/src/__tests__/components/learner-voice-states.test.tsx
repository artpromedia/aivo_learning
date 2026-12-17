import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as lx from "@mobile/lib/learning-experience/api";
import { LearnerVoice, mergeKeyedRequests } from "@mobile/screens/LearnerVoice";

/**
 * B14 regression — "LearnerVoice shows errors and advances version after save".
 *
 * The mobile voice screen used to answer every failed write with one generic
 * line and kept the card at the version it was opened with, so the next save
 * raced the server with a stale version forever. Now:
 *   - a successful save advances the card version from the server's answer
 *     and the next save echoes it;
 *   - a stale_version refusal is named, and the live card is reloaded
 *     (never overwritten);
 *   - an unavailable service and a forbidden write each render their own
 *     typed message;
 *   - a stale goal reloads the live goals.
 */

const mockStrings: Record<string, string> = {
  "supportRequests.audiences.teachers": "Teachers",
  "voice.cardSavedVersion": "Your support card is saved (version {version}).",
  "voice.cardStale": "Your support card changed on another device. We loaded the newest version — check it and save again.",
  "voice.cardSaveConflict": "Saving your card didn't finish because it changed somewhere else. Your words are still here — check them, then save again.",
  "voice.cardSaveFailed": "We couldn't save your support card yet.",
  "voice.serviceUnavailable": "My voice isn't reachable right now. Your words are still here — try again in a moment.",
  "voice.notAllowed": "You can't change this from here.",
  "voice.goalStale": "This goal changed on another device. We loaded the newest version — try again.",
  "voice.goalUpdateFailed": "We couldn't update your goal yet.",
  "voice.previewAudience": "This is what {audience} will see",
  "voice.chosenPerson": "your chosen person",
  "voice.cardShared": "Your support card was shared.",
};

jest.mock("@mobile/AppContext", () => ({
  LEARNING_EXPERIENCE_HANDOFF_KEY: "learning-experience-handoff",
  useApp: () => ({ currentUser: { userId: "learner-1" }, activeLearnerId: "learner-1", intent: { params: {}, query: {} }, navigate: jest.fn(), logout: jest.fn() }),
  useSessionUserId: () => "learner-1",
  useLearnerApiId: () => "learner-1",
}));

jest.mock("@mobile/i18n", () => ({
  useTranslations: () => {
    const translate = ((mockKey: string, mockValues?: Record<string, string>) =>
      Object.entries(mockValues ?? {}).reduce((message, [k, v]) => message.replaceAll(`{${k}}`, v), mockStrings[mockKey] ?? mockKey)) as ((mockKey: string, mockValues?: Record<string, string>) => string) & { raw: (mockKey: string) => unknown };
    translate.raw = () => ({ start: "Start with a small step" });
    return translate;
  },
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

jest.mock("@mobile/lib/learning-experience/capabilities", () => ({
  useLearningExperienceAvailability: () => true,
}));

jest.mock("@mobile/lib/learning-experience/api", () => ({
  createLearnerGoal: jest.fn(),
  getLearnerGoals: jest.fn(),
  getSupportAudiences: jest.fn(),
  getSupportCard: jest.fn(),
  previewSupportCardShare: jest.fn(),
  revokeSupportShare: jest.fn(),
  saveReflection: jest.fn(),
  saveSupportCard: jest.fn(),
  shareSupportCard: jest.fn(),
  updateLearnerGoal: jest.fn(),
}));

const api = lx as unknown as Record<string, jest.Mock>;
const ok = <T,>(data: T) => ({ ok: true as const, data });
const failed = (kind: string, error: string | null = null, body: unknown = null) => ({ ok: false as const, kind, status: null, error, body });

const card = { version: 3, revisionId: "rev-3", strengths: ["Curious"], preferences: ["Pictures"], helpfulSupport: ["Time"], requests: [], shares: [] };
const goal = { goalId: "goal-1", version: 1, text: "Finish my map", state: "active", nextStep: null, workloadFit: "fits" };

beforeEach(() => {
  jest.clearAllMocks();
  api.getLearnerGoals.mockResolvedValue(ok({ goals: [goal] }));
  api.getSupportCard.mockResolvedValue(ok(card));
  api.getSupportAudiences.mockResolvedValue(ok({ audiences: [] }));
  api.previewSupportCardShare.mockImplementation(async ({ audienceId, cardVersion }: { audienceId: string; cardVersion: number }) =>
    ok({ audienceId, cardVersion, subjectId: "rev-3", previewDigest: "digest-rev-3", recipients: ["Ms. Rivera"], policyNotice: null }),
  );
});

describe("LearnerVoice shows errors and advances version after save", () => {
  it("advances the card version from the server's answer and echoes it on the next save", async () => {
    api.saveSupportCard
      .mockResolvedValueOnce(ok({ revisionId: "rev-4", card: { revision: 4 }, conflicts: [], authoritativeSupportsChanged: false }))
      .mockResolvedValueOnce(ok({ revisionId: "rev-5", card: { revision: 5 }, conflicts: [], authoritativeSupportsChanged: false }));
    render(<LearnerVoice />);
    await screen.findByLabelText("voice.cardFields.strengths");
    fireEvent.press(screen.getByLabelText("voice.saveCard"));
    await waitFor(() => expect(api.saveSupportCard).toHaveBeenCalledWith(expect.objectContaining({ baseVersion: 3 })));
    expect(await screen.findByText("Your support card is saved (version 4).")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("voice.saveCard"));
    await waitFor(() => expect(api.saveSupportCard).toHaveBeenLastCalledWith(expect.objectContaining({ baseVersion: 4 })));
    expect(await screen.findByText("Your support card is saved (version 5).")).toBeTruthy();
  });

  it("names a stale version, reloads the live card and keeps nothing overwritten", async () => {
    api.saveSupportCard.mockResolvedValueOnce(failed("conflict", "stale_version", { currentVersion: 9, retryable: true }));
    api.getSupportCard.mockResolvedValueOnce(ok(card)).mockResolvedValueOnce(ok({ ...card, version: 9, strengths: ["Curious", "Kind"] }));
    render(<LearnerVoice />);
    await screen.findByLabelText("voice.cardFields.strengths");
    fireEvent.press(screen.getByLabelText("voice.saveCard"));
    expect(await screen.findByText(/changed on another device/)).toBeTruthy();
    await waitFor(() => expect(api.getSupportCard).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByLabelText("voice.cardFields.strengths").props.value).toBe("Curious, Kind"));
    api.saveSupportCard.mockResolvedValueOnce(ok({ revisionId: "rev-10", card: { revision: 10 }, conflicts: [], authoritativeSupportsChanged: false }));
    fireEvent.press(screen.getByLabelText("voice.saveCard"));
    await waitFor(() => expect(api.saveSupportCard).toHaveBeenLastCalledWith(expect.objectContaining({ baseVersion: 9 })));
  });

  it("preserves unsaved learner chip edits on 409 stale_version and supports merging with server changes", async () => {
    api.saveSupportCard.mockResolvedValueOnce(failed("conflict", "stale_version", { currentVersion: 9, retryable: true }));
    api.getSupportCard
      .mockResolvedValueOnce(ok(card))
      .mockResolvedValueOnce(ok({ ...card, version: 9, revisionId: "rev-9", strengths: ["Curious", "Kind"] }))
      .mockResolvedValueOnce(ok({ ...card, version: 10, revisionId: "rev-10", strengths: ["Curious", "Kind", "Brave"] }));

    render(<LearnerVoice />);
    const strengthsField = await screen.findByLabelText("voice.cardFields.strengths");
    fireEvent.changeText(strengthsField, "Curious, Brave");
    fireEvent.press(screen.getByLabelText("voice.saveCard"));

    expect(await screen.findByText(/Your words are still here/)).toBeTruthy();
    await waitFor(() => expect(api.getSupportCard).toHaveBeenCalledTimes(2));
    // Learner's unsaved "Brave" selection is NOT wiped by the server reload:
    expect(screen.getByLabelText("voice.cardFields.strengths").props.value).toBe("Curious, Brave");

    // Merging combines server's "Kind" + learner's unsaved "Brave" and saves against version 9:
    fireEvent.press(screen.getByLabelText("projects.putBothTogether"));
    expect(screen.getByLabelText("voice.cardFields.strengths").props.value).toBe("Curious, Kind, Brave");

    api.saveSupportCard.mockResolvedValueOnce(
      ok({ revisionId: "rev-10", card: { revision: 10 }, conflicts: [], authoritativeSupportsChanged: false }),
    );
    fireEvent.press(screen.getByLabelText("voice.saveCard"));
    await waitFor(() =>
      expect(api.saveSupportCard).toHaveBeenLastCalledWith(
        expect.objectContaining({ baseVersion: 9, strengths: ["Curious", "Kind", "Brave"] }),
      ),
    );
  });

  it("calls server /shares/preview via previewSupportCardShare before enabling shareSupportCard", async () => {
    api.getSupportAudiences.mockResolvedValue(
      // The API labels an audience with its kind; the screen must show the message (design sweep P3).
      ok({ audiences: [{ relationshipId: "teachers", kind: "teachers", label: "teachers", policyRequiredAdult: false }] }),
    );
    api.shareSupportCard.mockResolvedValueOnce(ok({ share: { id: "share-1" } }));

    render(<LearnerVoice />);
    await screen.findByLabelText("Teachers");
    expect(screen.getByLabelText("voice.shareCard").props.accessibilityState?.disabled).toBe(true);

    fireEvent.press(screen.getByLabelText("Teachers"));
    fireEvent.press(screen.getByLabelText("voice.previewBeforeSharing"));
    await waitFor(() =>
      expect(api.previewSupportCardShare).toHaveBeenCalledWith({
        learnerId: "learner-1",
        audienceId: "teachers",
        cardVersion: 3,
        revisionId: "rev-3",
      }),
    );
    expect(await screen.findByText("This is what Ms. Rivera will see")).toBeTruthy();
    expect(screen.getByLabelText("voice.shareCard").props.accessibilityState?.disabled).toBe(false);

    fireEvent.press(screen.getByLabelText("voice.shareCard"));
    await waitFor(() =>
      expect(api.shareSupportCard).toHaveBeenCalledWith({
        learnerId: "learner-1",
        relationshipIds: ["teachers"],
        cardVersion: 3,
        revisionId: "rev-3",
        previewDigest: "digest-rev-3",
      }),
    );
  });

  it("renders an unavailable service and a forbidden write as their own states", async () => {
    api.saveSupportCard.mockResolvedValueOnce(failed("unavailable", "feature_disabled"));
    render(<LearnerVoice />);
    await screen.findByLabelText("voice.cardFields.strengths");
    fireEvent.press(screen.getByLabelText("voice.saveCard"));
    expect(await screen.findByText(/isn't reachable right now/)).toBeTruthy();
    api.saveSupportCard.mockResolvedValueOnce(failed("forbidden", "learner_token_required"));
    fireEvent.press(screen.getByLabelText("voice.saveCard"));
    expect(await screen.findByText("You can't change this from here.")).toBeTruthy();
    expect(api.getSupportCard).toHaveBeenCalledTimes(1);
  });

  it("a stale goal write is named and the live goals are reloaded", async () => {
    api.updateLearnerGoal.mockResolvedValueOnce(failed("conflict", "stale_version", { currentVersion: 2, retryable: true }));
    api.getLearnerGoals.mockResolvedValueOnce(ok({ goals: [goal] })).mockResolvedValueOnce(ok({ goals: [{ ...goal, version: 2, state: "paused" }] }));
    render(<LearnerVoice />);
    await screen.findByText("Finish my map");
    fireEvent.press(screen.getByLabelText("voice.pause"));
    expect(await screen.findByText(/This goal changed on another device/)).toBeTruthy();
    await waitFor(() => expect(api.getLearnerGoals).toHaveBeenCalledTimes(2));
    expect(await screen.findByLabelText("voice.startAgain")).toBeTruthy();
    api.updateLearnerGoal.mockResolvedValueOnce(ok({ ...goal, version: 3, state: "active" }));
    fireEvent.press(screen.getByLabelText("voice.startAgain"));
    await waitFor(() => expect(api.updateLearnerGoal).toHaveBeenLastCalledWith("goal-1", { baseVersion: 2, state: "active" }));
  });
});

describe("LearnerVoice keyed requests are identified by the whole request, not the key", () => {
  const mathTime = { requestKey: "more_time", expression: null, context: "math" };
  const readingTime = { requestKey: "more_time", expression: null, context: "reading" };
  const savedOk = ok({ revisionId: "rev-4", card: { revision: 4 }, conflicts: [], authoritativeSupportsChanged: false });

  it("renders both same-key requests and removing one keeps the other", async () => {
    api.getSupportCard.mockResolvedValue(ok({ ...card, keyedRequests: [mathTime, readingTime] }));
    api.saveSupportCard.mockResolvedValueOnce(savedOk);
    render(<LearnerVoice />);
    await screen.findByLabelText("voice.cardFields.strengths");
    expect(screen.getAllByTestId("keyed-request-more_time")).toHaveLength(2);

    fireEvent.press(screen.getAllByLabelText("voice.removeChip")[0]);
    expect(screen.getAllByTestId("keyed-request-more_time")).toHaveLength(1);

    fireEvent.press(screen.getByLabelText("voice.saveCard"));
    await waitFor(() =>
      expect(api.saveSupportCard).toHaveBeenCalledWith(expect.objectContaining({ keyedRequests: [readingTime] })),
    );
  });

  it("putting both together keeps distinct same-key requests from each side", async () => {
    api.saveSupportCard.mockResolvedValueOnce(failed("conflict", "stale_version", { currentVersion: 9, retryable: true }));
    api.getSupportCard
      .mockResolvedValueOnce(ok({ ...card, keyedRequests: [mathTime] }))
      .mockResolvedValueOnce(ok({ ...card, version: 9, revisionId: "rev-9", keyedRequests: [readingTime, mathTime] }));
    render(<LearnerVoice />);
    await screen.findByLabelText("voice.cardFields.strengths");
    fireEvent.changeText(screen.getByLabelText("voice.cardFields.strengths"), "Curious, Brave");
    fireEvent.press(screen.getByLabelText("voice.saveCard"));
    expect(await screen.findByText(/Your words are still here/)).toBeTruthy();

    fireEvent.press(screen.getByLabelText("projects.putBothTogether"));
    expect(screen.getAllByTestId("keyed-request-more_time")).toHaveLength(2);

    api.saveSupportCard.mockResolvedValueOnce(savedOk);
    fireEvent.press(screen.getByLabelText("voice.saveCard"));
    await waitFor(() =>
      expect(api.saveSupportCard).toHaveBeenLastCalledWith(
        expect.objectContaining({ baseVersion: 9, keyedRequests: [readingTime, mathTime] }),
      ),
    );
  });
});

describe("LearnerVoice merge never restores an adult's stale scribed request", () => {
  const scribed = (value: string) => ({ requestKey: "more_time" as const, expression: { mode: "adult_scribed", value }, context: "math" });
  const learnerOwn = { requestKey: "more_time" as const, expression: { mode: "text", value: "I need longer" }, context: "reading" };

  it("drops a scribed request the adult removed or edited, and keeps the learner's own", () => {
    // The adult edited "wait for me" to "wait for me please"; the draft still holds the old copy.
    const merged = mergeKeyedRequests([scribed("wait for me please")], [scribed("wait for me"), learnerOwn]);
    expect(merged).toEqual([scribed("wait for me please"), learnerOwn]);
    // The adult removed it entirely.
    expect(mergeKeyedRequests([], [scribed("wait for me")])).toEqual([]);
  });

  it("keeps a scribed request that the current revision still holds, once", () => {
    expect(mergeKeyedRequests([scribed("wait for me")], [scribed("wait for me")])).toEqual([scribed("wait for me")]);
  });
});
