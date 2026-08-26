/**
 * Durable-operation vocabulary: invitation state derivation (persistence and
 * delivery separated, worst-known-truth ordering) and the outbox-count →
 * delivery-status aggregation. These are the pure rules every surface that
 * renders an invitation chip or an operation receipt must agree on.
 */
import { describe, expect, it } from "vitest";
import {
  deliveryStatusFromCounts,
  deriveInvitationState,
  INVITATION_STATES,
  type InvitationDeliverySnapshot,
} from "./operation.js";

const NOW = new Date("2026-08-26T12:00:00.000Z");
const FUTURE = "2026-09-02T12:00:00.000Z";
const PAST = "2026-08-01T12:00:00.000Z";

const delivery = (d: Partial<InvitationDeliverySnapshot>): InvitationDeliverySnapshot => ({
  queued: 0,
  accepted: 0,
  failed: 0,
  retryable: false,
  ...d,
});

describe("deriveInvitationState", () => {
  it("treats a bare committed row as persisted — never 'sent'", () => {
    expect(
      deriveInvitationState({
        acceptedAt: null,
        revokedAt: null,
        expiresAt: FUTURE,
        delivery: null,
        now: NOW,
      }),
    ).toBe("persisted");
  });

  it("reports queued delivery distinctly from delivered", () => {
    expect(
      deriveInvitationState({
        acceptedAt: null,
        revokedAt: null,
        expiresAt: FUTURE,
        delivery: delivery({ queued: 1 }),
        now: NOW,
      }),
    ).toBe("email_queued");
    expect(
      deriveInvitationState({
        acceptedAt: null,
        revokedAt: null,
        expiresAt: FUTURE,
        delivery: delivery({ accepted: 1 }),
        now: NOW,
      }),
    ).toBe("email_delivered");
  });

  it("never hides a failed email behind an earlier success (worst truth wins)", () => {
    expect(
      deriveInvitationState({
        acceptedAt: null,
        revokedAt: null,
        expiresAt: FUTURE,
        delivery: delivery({ queued: 1, accepted: 3, failed: 1, retryable: true }),
        now: NOW,
      }),
    ).toBe("email_failed");
  });

  it("prefers a retry in flight over a stale success", () => {
    // Resend enqueued after a delivered original: the row is "queued", not
    // "delivered" — the UI must not claim the NEW email went out.
    expect(
      deriveInvitationState({
        acceptedAt: null,
        revokedAt: null,
        expiresAt: FUTURE,
        delivery: delivery({ queued: 1, accepted: 1 }),
        now: NOW,
      }),
    ).toBe("email_queued");
  });

  it("terminal membership facts outrank delivery: revoked > accepted > expired", () => {
    const base = {
      acceptedAt: "2026-08-20T12:00:00.000Z",
      revokedAt: "2026-08-21T12:00:00.000Z",
      expiresAt: PAST,
      delivery: delivery({ failed: 2 }),
      now: NOW,
    };
    expect(deriveInvitationState(base)).toBe("revoked");
    expect(deriveInvitationState({ ...base, revokedAt: null })).toBe("accepted");
    expect(deriveInvitationState({ ...base, revokedAt: null, acceptedAt: null })).toBe("expired");
  });

  it("an unexpired row with exhausted delivery shows email_failed, not expired", () => {
    expect(
      deriveInvitationState({
        acceptedAt: null,
        revokedAt: null,
        expiresAt: FUTURE,
        delivery: delivery({ failed: 1, retryable: true }),
        now: NOW,
      }),
    ).toBe("email_failed");
  });

  it("every derivable state is in the published vocabulary", () => {
    const seen: string[] = [
      deriveInvitationState({ acceptedAt: null, revokedAt: "x", expiresAt: null, delivery: null }),
      deriveInvitationState({ acceptedAt: "x", revokedAt: null, expiresAt: null, delivery: null }),
      deriveInvitationState({
        acceptedAt: null,
        revokedAt: null,
        expiresAt: PAST,
        delivery: null,
        now: NOW,
      }),
      deriveInvitationState({ acceptedAt: null, revokedAt: null, expiresAt: null, delivery: null }),
      deriveInvitationState({
        acceptedAt: null,
        revokedAt: null,
        expiresAt: null,
        delivery: delivery({ queued: 1 }),
      }),
      deriveInvitationState({
        acceptedAt: null,
        revokedAt: null,
        expiresAt: null,
        delivery: delivery({ accepted: 1 }),
      }),
      deriveInvitationState({
        acceptedAt: null,
        revokedAt: null,
        expiresAt: null,
        delivery: delivery({ failed: 1 }),
      }),
    ];
    for (const s of seen) expect(INVITATION_STATES).toContain(s);
    expect(new Set(seen).size).toBe(INVITATION_STATES.length);
  });
});

describe("deliveryStatusFromCounts", () => {
  const status = (pending: number, delivering: number, delivered: number, dead: number) =>
    deliveryStatusFromCounts({ pending, delivering, delivered, dead });

  it("maps the empty set to none (operation had no side-effects)", () => {
    expect(status(0, 0, 0, 0)).toBe("none");
  });

  it("reports queued only while NOTHING has been attempted", () => {
    expect(status(2, 0, 0, 0)).toBe("queued");
  });

  it("reports delivering once any entry is mid-flight or partially done", () => {
    expect(status(0, 1, 0, 0)).toBe("delivering");
    expect(status(1, 1, 0, 0)).toBe("delivering");
    expect(status(1, 0, 3, 0)).toBe("delivering"); // retrying after partial success
    expect(status(1, 0, 0, 1)).toBe("delivering"); // retrying after a dead-letter
  });

  it("reports delivered only when EVERY entry landed", () => {
    expect(status(0, 0, 4, 0)).toBe("delivered");
  });

  it("splits terminal failure into partial vs failed", () => {
    expect(status(0, 0, 3, 1)).toBe("partial");
    expect(status(0, 0, 0, 2)).toBe("failed");
  });
});
