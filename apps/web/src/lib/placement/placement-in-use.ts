/**
 * E2E-11: what a placement card says while nobody has answered it.
 *
 * After discovery, lessons keep the level they had (delivery-policy/1) until
 * a parent approves the proposed placement. recommendation-svc adds
 * `placementConsent` to that card's payload: the level in use, the proposed
 * level, whether it is provisional, and where the 24 h and 72 h reminders
 * stand. This module turns those facts into the lines the web card and the
 * mobile screen both render, so the two cannot say different things.
 *
 * Pure: no React, no i18n runtime. Each line is a message key of the
 * `difficultyReview` namespace plus its values; the caller translates it and
 * formats the dates for the viewer's locale.
 */

/** Mirrors recommendation-svc's PlacementConsentCard (services/placement-consent-reminders.ts). */
export interface PlacementConsentFacts {
  subjectKey: string | null;
  /** The grade band lessons use now ("K", "1" … "12"); null when the service could not read it. */
  servedBand: string | null;
  servedPolicy: string | null;
  proposedBand: string | null;
  /** True while the card is unanswered. */
  provisional: boolean;
  remindersSent: number;
  lastReminderAt: string | null;
  nextReminderAt: string | null;
  escalatedAt: string | null;
}

const BAND = /^(K|[1-9]|1[0-2])$/;
const band = (value: unknown): string | null => (typeof value === "string" && BAND.test(value) ? value : null);
const isoDate = (value: unknown): string | null =>
  typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;

/**
 * The placement facts on a recommendation, or null when the payload carries
 * none (an older service, or a card that is not a placement). Read
 * defensively: a field that is not what the contract says is dropped, never
 * shown.
 */
export function placementConsentFacts(rec: { placementConsent?: unknown } | null | undefined): PlacementConsentFacts | null {
  const raw = rec?.placementConsent;
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const sent = typeof r.remindersSent === "number" && Number.isInteger(r.remindersSent) && r.remindersSent > 0 ? r.remindersSent : 0;
  return {
    subjectKey: typeof r.subjectKey === "string" && r.subjectKey ? r.subjectKey : null,
    servedBand: band(r.servedBand),
    servedPolicy: typeof r.servedPolicy === "string" && r.servedPolicy ? r.servedPolicy : null,
    proposedBand: band(r.proposedBand),
    provisional: r.provisional === true,
    remindersSent: sent,
    lastReminderAt: isoDate(r.lastReminderAt),
    nextReminderAt: isoDate(r.nextReminderAt),
    escalatedAt: isoDate(r.escalatedAt),
  };
}

export type PlacementNoticeLineId = "inUse" | "provisional" | "proposed" | "reminded" | "nextReminder" | "escalated";

export interface PlacementNoticeLine {
  id: PlacementNoticeLineId;
  /** Message key in the `difficultyReview` namespace. */
  key: string;
  /** Plain values for the message. */
  values?: { level?: string };
  /** An ISO time the caller formats for the viewer's locale and passes as `{date}`. */
  date?: string;
}

/**
 * The lines to show, in order. Nothing is shown for a card that has been
 * answered: the level is then no longer provisional and the card leaves the
 * list.
 */
export function placementNoticeLines(facts: PlacementConsentFacts | null): PlacementNoticeLine[] {
  if (!facts || !facts.provisional) return [];
  const lines: PlacementNoticeLine[] = [];
  if (facts.servedBand === "K") lines.push({ id: "inUse", key: "placementInUseKindergarten" });
  else if (facts.servedBand) lines.push({ id: "inUse", key: "placementInUseGrade", values: { level: facts.servedBand } });
  else lines.push({ id: "inUse", key: "placementInUseUnknown" });
  lines.push({ id: "provisional", key: "placementProvisional" });
  if (facts.proposedBand === "K") lines.push({ id: "proposed", key: "placementProposedKindergarten" });
  else if (facts.proposedBand) lines.push({ id: "proposed", key: "placementProposedGrade", values: { level: facts.proposedBand } });
  if (facts.remindersSent > 0 && facts.lastReminderAt) {
    lines.push({ id: "reminded", key: facts.remindersSent > 1 ? "placementReminderTwice" : "placementReminderOnce", date: facts.lastReminderAt });
  }
  if (facts.nextReminderAt) lines.push({ id: "nextReminder", key: "placementReminderNext", date: facts.nextReminderAt });
  if (facts.escalatedAt) lines.push({ id: "escalated", key: "placementEscalated", date: facts.escalatedAt });
  return lines;
}
