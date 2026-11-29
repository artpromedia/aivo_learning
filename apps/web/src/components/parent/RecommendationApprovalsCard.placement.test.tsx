// @vitest-environment jsdom
/**
 * E2E-11: the parent's placement card (RecommendationApprovalsCard on
 * /parent/learners/[learnerId]) states which level lessons use while the
 * card is unanswered, that the level is provisional, what the card proposes
 * and where the reminders stand.
 *
 * The real card and the real next-intl runtime render the real catalogs, so
 * a missing key, a broken ICU date or a placeholder left on screen fails
 * here. Only the network client is replaced.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import type { Result } from "@/lib/contracts/types";
import type { ProfileRecommendation } from "@/lib/api/recommendation-approvals";
import enMessages from "../../../messages/en.json";
import esMessages from "../../../messages/es.json";
import arMessages from "../../../messages/ar.json";

vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

const list = vi.fn<(learnerId: string, followUps?: boolean) => Promise<Result<ProfileRecommendation[]>>>();
vi.mock("@/lib/api/recommendation-approvals", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recommendation-approvals")>();
  return { ...actual, listPendingProfileRecommendations: (...args: [string, boolean?]) => list(...args) };
});

import { RecommendationApprovalsCard } from "./RecommendationApprovalsCard";

/** A placement card as recommendation-svc sends it (routes/recommendations.ts, placementConsent). */
function placementCard(placementConsent: Record<string, unknown> | undefined): ProfileRecommendation {
  return {
    id: "rec-placement-math",
    learnerId: "learner-1",
    type: "delivery_level_change",
    policyVersion: "delivery-policy/2",
    title: "Update math placement to grade 5 (parent consent required)",
    parentSummary: "Discovery places math at grade 5.",
    currentValue: "7",
    proposedValue: { subjectKey: "math", from: "7", to: "5", changeKind: "baseline_placement_v2_consent", requiresParentConsent: true },
    confidence: 0.8,
    safety: { requiresParentApproval: true, affectsIEP: false, affectsInstructionalAccess: true, reversible: true },
    status: "PENDING",
    createdAt: "2026-11-20T10:00:00.000Z",
    updatedAt: "2026-11-20T10:00:00.000Z",
    ...(placementConsent ? { placementConsent } : {}),
  };
}

const UNANSWERED = {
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

const EN = enMessages as unknown as AbstractIntlMessages;
const ES = esMessages as unknown as AbstractIntlMessages;
const AR = arMessages as unknown as AbstractIntlMessages;

async function show(recs: ProfileRecommendation[], locale = "en", messages: AbstractIntlMessages = EN) {
  list.mockResolvedValue({ status: "success", data: recs });
  render(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      <RecommendationApprovalsCard learnerId="learner-1" />
    </NextIntlClientProvider>,
  );
  return screen.findByTestId("placement-in-use");
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("placement card: the level in use while it is unanswered", () => {
  it("says which level lessons use, that it is provisional, what is proposed and when the reminder is due", async () => {
    const notice = await show([placementCard(UNANSWERED)]);
    expect(notice.getAttribute("role")).toBe("note");
    expect(within(notice).getByTestId("placement-in-use-level").textContent).toBe("Lessons use grade 7 for now.");
    expect(within(notice).getByTestId("placement-in-use-provisional").textContent).toBe(
      "This level is provisional. It stays in use until a parent approves or declines this placement.",
    );
    expect(within(notice).getByTestId("placement-in-use-proposed").textContent).toBe("This card proposes grade 5.");
    expect(within(notice).getByTestId("placement-in-use-nextReminder").textContent).toBe("The next reminder is due on Nov 21, 2026.");
    expect(within(notice).queryByTestId("placement-in-use-reminded")).toBeNull();
    // The decision stays the parent's: the notice adds no control, and the card's own buttons remain.
    expect(within(notice).queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Approve" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Not now" })).toBeTruthy();
    expect(notice.textContent).not.toMatch(/[{}]/);
  });

  it("after both reminders and the escalation, says so with their dates", async () => {
    const notice = await show([
      placementCard({
        ...UNANSWERED,
        remindersSent: 2,
        lastReminderAt: "2026-11-23T10:05:00.000Z",
        nextReminderAt: null,
        escalatedAt: "2026-11-23T10:05:00.000Z",
      }),
    ]);
    expect(within(notice).getByTestId("placement-in-use-reminded").textContent).toBe(
      "Two reminders were sent. The last one was on Nov 23, 2026.",
    );
    expect(within(notice).getByTestId("placement-in-use-escalated").textContent).toBe(
      "On Nov 23, 2026 the other adults on the care team were told this is still waiting. Only a parent can decide.",
    );
    expect(within(notice).queryByTestId("placement-in-use-nextReminder")).toBeNull();
  });

  it("after one reminder, shows it and the next one", async () => {
    const notice = await show([
      placementCard({ ...UNANSWERED, remindersSent: 1, lastReminderAt: "2026-11-21T10:05:00.000Z", nextReminderAt: "2026-11-23T10:00:00.000Z" }),
    ]);
    expect(within(notice).getByTestId("placement-in-use-reminded").textContent).toBe("A reminder was sent on Nov 21, 2026.");
    expect(within(notice).getByTestId("placement-in-use-nextReminder").textContent).toBe("The next reminder is due on Nov 23, 2026.");
  });

  it("names kindergarten, and never guesses a level the service did not send", async () => {
    const k = await show([placementCard({ ...UNANSWERED, servedBand: "K", proposedBand: "1" })]);
    expect(within(k).getByTestId("placement-in-use-level").textContent).toBe("Lessons use kindergarten level for now.");
    cleanup();
    const unknown = await show([placementCard({ ...UNANSWERED, servedBand: "seven", proposedBand: null })]);
    expect(within(unknown).getByTestId("placement-in-use-level").textContent).toBe("Lessons stay at the current level for now.");
    expect(within(unknown).queryByTestId("placement-in-use-proposed")).toBeNull();
  });

  it("renders in the parent's language, with the date in that locale", async () => {
    const es = await show([placementCard(UNANSWERED)], "es", ES);
    expect(within(es).getByTestId("placement-in-use-level").textContent).toBe("Por ahora, las lecciones usan el nivel de grado 7.");
    expect(within(es).getByTestId("placement-in-use-nextReminder").textContent).toMatch(/21 nov(\.|iembre)? (de )?2026/);
    expect(es.textContent).not.toMatch(/[{}]/);
    cleanup();
    const ar = await show([placementCard(UNANSWERED)], "ar", AR);
    expect(within(ar).getByTestId("placement-in-use-level").textContent).toContain("7");
    expect(ar.textContent).not.toMatch(/[{}]/);
  });

  it("shows no notice on a placement card without the facts, or on another kind of card", async () => {
    list.mockResolvedValue({
      status: "success",
      data: [
        placementCard(undefined),
        { ...placementCard(undefined), id: "rec-other", type: "tutor_strategy_change", title: "Try more visual scaffolds", proposedValue: "visual scaffolds" },
      ],
    });
    render(
      <NextIntlClientProvider locale="en" messages={EN} timeZone="UTC">
        <RecommendationApprovalsCard learnerId="learner-1" />
      </NextIntlClientProvider>,
    );
    await screen.findByText("Try more visual scaffolds");
    expect(screen.queryByTestId("placement-in-use")).toBeNull();
  });
});
