/**
 * E2E-11: the lines a placement card shows while nobody has answered it.
 * Pure logic shared by the web card and the mobile screen.
 */
import { describe, expect, it } from "vitest";
import { placementConsentFacts, placementNoticeLines } from "./placement-in-use";

const FACTS = {
  subjectKey: "math",
  servedBand: "7",
  servedPolicy: "delivery-policy/1",
  proposedBand: "5",
  provisional: true,
  remindersSent: 0,
  lastReminderAt: null,
  nextReminderAt: "2026-11-21T10:00:00.000Z",
  escalatedAt: null,
};

describe("placementConsentFacts", () => {
  it("reads the service's payload", () => {
    expect(placementConsentFacts({ placementConsent: FACTS })).toEqual(FACTS);
  });

  it("is null when the payload carries no placement facts", () => {
    for (const rec of [null, undefined, {}, { placementConsent: null }, { placementConsent: "7" }]) {
      expect(placementConsentFacts(rec as never)).toBeNull();
    }
  });

  it("drops a field that is not what the contract says instead of showing it", () => {
    const facts = placementConsentFacts({
      placementConsent: {
        ...FACTS,
        servedBand: "<img src=x>",
        proposedBand: "13",
        provisional: "yes",
        remindersSent: -2,
        lastReminderAt: "not a date",
        nextReminderAt: 12,
        escalatedAt: {},
      },
    })!;
    expect(facts).toMatchObject({
      servedBand: null,
      proposedBand: null,
      provisional: false,
      remindersSent: 0,
      lastReminderAt: null,
      nextReminderAt: null,
      escalatedAt: null,
    });
  });
});

describe("placementNoticeLines", () => {
  const ids = (facts: Parameters<typeof placementNoticeLines>[0]) => placementNoticeLines(facts).map((line) => line.key);

  it("before any reminder: the level in use, that it is provisional, the proposal and the next reminder", () => {
    expect(placementNoticeLines(FACTS)).toEqual([
      { id: "inUse", key: "placementInUseGrade", values: { level: "7" } },
      { id: "provisional", key: "placementProvisional" },
      { id: "proposed", key: "placementProposedGrade", values: { level: "5" } },
      { id: "nextReminder", key: "placementReminderNext", date: "2026-11-21T10:00:00.000Z" },
    ]);
  });

  it("after one reminder, after two, and after the escalation", () => {
    expect(ids({ ...FACTS, remindersSent: 1, lastReminderAt: "2026-11-21T10:05:00.000Z", nextReminderAt: "2026-11-23T10:00:00.000Z" })).toEqual([
      "placementInUseGrade",
      "placementProvisional",
      "placementProposedGrade",
      "placementReminderOnce",
      "placementReminderNext",
    ]);
    expect(
      ids({ ...FACTS, remindersSent: 2, lastReminderAt: "2026-11-23T10:05:00.000Z", nextReminderAt: null, escalatedAt: "2026-11-23T10:05:00.000Z" }),
    ).toEqual(["placementInUseGrade", "placementProvisional", "placementProposedGrade", "placementReminderTwice", "placementEscalated"]);
  });

  it("names kindergarten, and never guesses a level it was not given", () => {
    expect(ids({ ...FACTS, servedBand: "K", proposedBand: "K" }).slice(0, 3)).toEqual([
      "placementInUseKindergarten",
      "placementProvisional",
      "placementProposedKindergarten",
    ]);
    expect(ids({ ...FACTS, servedBand: null, proposedBand: null, nextReminderAt: null })).toEqual(["placementInUseUnknown", "placementProvisional"]);
  });

  it("shows nothing once the card is answered, or when there are no facts", () => {
    expect(placementNoticeLines({ ...FACTS, provisional: false })).toEqual([]);
    expect(placementNoticeLines(null)).toEqual([]);
  });
});
