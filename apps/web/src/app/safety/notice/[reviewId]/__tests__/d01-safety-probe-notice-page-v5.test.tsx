/**
 * D01 §4 verification probe, round 5 — the guardian notice page rendered for
 * real over PGlite BEFORE and AFTER a real acknowledgement
 * (services/safety/delivery.ts acknowledgeSafetyNoticeForRecipient, the
 * function the ack route calls).
 *
 * Refutation targets on the fix-5 rule `hadFailure = attempts > 0 && last_error != ''`:
 *   • a queued row with a REAL failed attempt awaiting its retry (attempts 2,
 *     a provider diagnostic, a backoff) must still read "we could not reach
 *     you" after the acknowledgement — the rule must not swallow real failures;
 *   • a queued row HELD with no channel (attempts 0) reads "nothing had been sent";
 *   • a CLAIMED row (lease live, in flight at the click; nothing accepted yet)
 *     is acknowledged too (ACKNOWLEDGEABLE_STATUSES) and, with no sent_at and
 *     no charged attempt, reads "nothing had been sent" — never "still on its
 *     way" after the fact;
 *   • before the acknowledgement all three read "still on its way" and the
 *     control is offered; after it the done box carries the DB's acknowledged_at
 *     on <time dateTime> and the control is gone; the diagnostic never leaks.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import os from "node:os";
import path from "node:path";
import enMessages from "../../../../../../messages/en.json";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));
vi.mock("next-intl/server", () => {
  const lookup = (p: string): unknown =>
    p.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    getLocale: async () => "en",
    getTranslations: async (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const notice = enMessages.safety.notice;
const esc = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
const line = (key: "stateUnsent" | "stateFailed" | "deliveredVia" | "stateQueued" | "stateAccepted" | "stateSuppressed", channel: string) =>
  esc(notice[key].replace("{channel}", channel));
const DIAG = "channel timeout: 504 from provider";

let T: string;
let reviewId: string;
let asGuardian: string;
let db: Awaited<ReturnType<typeof import("@/server/db/client").getDb>>;
let s: typeof import("@/server/db/schema");

async function render(id: string): Promise<string> {
  const { default: SafetyNoticePage } = await import("../page");
  return renderToStaticMarkup(await SafetyNoticePage({ params: Promise.resolve({ reviewId: id }) }));
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-d01-probe-notice-v5-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("@/server/db/client");
  const { DEFAULT_TENANT_ID } = await import("@/server/core/rbac");
  const { SAFETY_NO_CHANNEL_ERROR, safetyBackoffMs } = await import("@/server/services/safety/delivery");
  T = DEFAULT_TENANT_ID;
  db = await getDb();
  s = await import("@/server/db/schema");
  await db
    .insert(s.learners)
    .values({ id: "lrn-p5", tenantId: T, firstName: "Ngozi", lastName: "Eze", grade: "Grade 5", guardianIds: ["ppl-p5-g1"] })
    .onConflictDoNothing();
  await db.insert(s.people).values([{ id: "ppl-p5-g1", tenantId: T, name: "Chidi Eze", email: "chidi@example.com", role: "parent" }]).onConflictDoNothing();
  // The opening instant is pinned. The page renders it as `<time dateTime>`
  // with milliseconds, and a clock that happens to read `.504` is not the
  // diagnostic the cases below forbid.
  const [review] = await db
    .insert(s.guardrailReviews)
    .values({ tenantId: T, learnerId: "lrn-p5", kind: "crisis", status: "open", note: "probe", createdAt: new Date("2026-09-22T01:00:00.000Z") })
    .returning();
  reviewId = review.id;
  const intent = (channel: string, status: string, extra: Record<string, unknown> = {}) => ({
    tenantId: T,
    reviewId,
    learnerId: "lrn-p5",
    recipientId: "ppl-p5-g1",
    recipientRole: "guardian",
    channel,
    status,
    subject: "s",
    body: "b",
    reason: "r",
    dedupeKey: `${T}:lrn-p5:review:${reviewId}:ppl-p5-g1:${channel}`,
    ...extra,
  });
  await db.insert(s.safetyNotifications).values([
    // Exactly what finalizeNonAccepted's TRANSIENT arm leaves behind: queued,
    // attempts charged, the provider diagnostic, a backoff — a real attempt failed.
    intent("email", "queued", { attempts: 2, lastError: DIAG, nextAttemptAt: new Date(Date.now() + safetyBackoffMs(2)) }),
    // Exactly what the `no_channel` arm leaves behind: queued, attempts uncharged.
    intent("push", "queued", { attempts: 0, lastError: SAFETY_NO_CHANNEL_ERROR, nextAttemptAt: new Date(Date.now() + safetyBackoffMs(1)) }),
    // Exactly what claimDueSafetyNotification leaves behind while the worker
    // talks to the provider: claimed, lease live, nothing accepted yet.
    intent("sms", "claimed", { attempts: 0, lastError: "", leaseOwner: "worker-p5", leaseExpiresAt: new Date(Date.now() + 60_000), providerIdempotencyKey: "sn:p5:1" }),
  ]);
  const { sealSession } = await import("@/lib/auth/cookie-crypto");
  asGuardian = await sealSession({ userId: "ppl-p5-g1", role: "parent", tenantId: T });
}, 120_000);

describe("D01 safety probe v5 — before the acknowledgement", () => {
  it("all three own rows read 'still on its way' (queued, held, claimed alike), the control is offered, no done state, no diagnostic", async () => {
    currentCookie = asGuardian;
    const html = await render(reviewId);
    expect(html).toContain(esc(notice.title.replace("{learner}", "Ngozi Eze")));
    for (const channel of [notice.channel.email, notice.channel.push, notice.channel.sms]) {
      expect(html).toContain(line("stateQueued", channel));
      expect(html).not.toContain(line("stateFailed", channel));
      expect(html).not.toContain(line("stateUnsent", channel));
      expect(html).not.toContain(line("deliveredVia", channel));
    }
    expect((html.match(/data-status="queued"/g) ?? []).length).toBe(3);
    expect(html).toContain('data-testid="safety-notice-ack"');
    expect(html).toContain(esc(notice.ackPrompt));
    expect(html).not.toContain('data-testid="safety-notice-ack-done"');
    expect(html).not.toContain(DIAG);
    expect(html).not.toContain("no safety delivery channel configured");
    expect(html).not.toContain("worker-p5");
    expect(html).not.toContain("sn:p5:1");
  });
});

describe("D01 safety probe v5 — after the REAL acknowledgement", () => {
  let ackAt: string;
  beforeAll(async () => {
    const { acknowledgeSafetyNoticeForRecipient } = await import("@/server/services/safety/delivery");
    const res = await acknowledgeSafetyNoticeForRecipient(db, { tenantId: T, reviewId, recipientId: "ppl-p5-g1" });
    // queued + queued(held) + claimed are all acknowledgeable → three rows advanced.
    expect(res.changed).toBe(3);
    expect(res.acknowledgedAt).not.toBeNull();
    ackAt = res.acknowledgedAt!.toISOString();
  });

  it("the DB now carries acknowledged_at on all three rows and the page's done box shows exactly that instant, with no control", async () => {
    const { and, eq } = await import("drizzle-orm");
    const mine = await db
      .select({ status: s.safetyNotifications.status, acknowledgedAt: s.safetyNotifications.acknowledgedAt, attempts: s.safetyNotifications.attempts, lastError: s.safetyNotifications.lastError })
      .from(s.safetyNotifications)
      .where(and(eq(s.safetyNotifications.reviewId, reviewId), eq(s.safetyNotifications.recipientId, "ppl-p5-g1")));
    expect(mine.map((r) => r.status)).toEqual(["acknowledged", "acknowledged", "acknowledged"]);
    expect(mine.every((r) => r.acknowledgedAt?.toISOString() === ackAt)).toBe(true);
    currentCookie = asGuardian;
    const html = await render(reviewId);
    expect(html).toContain('data-testid="safety-notice-ack-done"');
    expect(html).toContain(`<time dateTime="${ackAt}" data-testid="safety-notice-ack-done-time" data-zone="utc">`);
    expect(html).not.toContain('data-testid="safety-notice-ack"');
    expect(html).not.toContain("{when}");
  });

  it("email (a real failed attempt on record) → 'we could not reach you'; push (held, uncharged) and sms (claimed at the click, nothing accepted) → 'nothing had been sent'", async () => {
    currentCookie = asGuardian;
    const html = await render(reviewId);
    const stateOf = (channel: string) =>
      html.includes(line("stateFailed", channel))
        ? "failed"
        : html.includes(line("stateUnsent", channel))
          ? "unsent"
          : html.includes(line("stateQueued", channel))
            ? "queued"
            : html.includes(line("stateAccepted", channel))
              ? "accepted"
              : "other";
    expect({ email: stateOf(notice.channel.email), push: stateOf(notice.channel.push), sms: stateOf(notice.channel.sms) }).toEqual({
      email: "failed",
      push: "unsent",
      sms: "unsent",
    });
    expect((html.match(/data-status="failed"/g) ?? []).length).toBe(1);
    expect((html.match(/data-status="unsent"/g) ?? []).length).toBe(2);
    expect(html).not.toContain('data-status="queued"');
    expect(html).not.toContain('data-status="acknowledged"');
    // The diagnostic is a fact on the line, never its text.
    expect(html).not.toContain(DIAG);
    // Nor its status code, anywhere on the page: text or attribute. One
    // instant on this page comes from the clock, the real acknowledgement's,
    // and it is rendered with milliseconds. A reading of `.504` there is the
    // time, so that one known value is set aside and the rest is searched.
    // (CI run 44458464775 failed on a `<time dateTime="…:23.504Z">`.)
    expect(html).toContain(ackAt);
    expect(html.replaceAll(ackAt, "")).not.toContain("504");
    expect(html).not.toContain("no safety delivery channel configured");
  });

  it("a late provider acceptance of the in-flight sms (facts-only: sent_at lands on the acknowledged row) turns its line into 'handed to our delivery provider' — the acknowledgement stays", async () => {
    const { and, eq } = await import("drizzle-orm");
    // What recordAccepted's facts-only path writes when the row advanced past
    // `claimed` mid-send (C09 §2.1): provider id + sent_at, status preserved.
    await db
      .update(s.safetyNotifications)
      .set({ sentAt: new Date("2026-09-22T01:20:00.000Z"), providerMessageId: "pm-p5-late", leaseOwner: "", leaseExpiresAt: null })
      .where(and(eq(s.safetyNotifications.reviewId, reviewId), eq(s.safetyNotifications.recipientId, "ppl-p5-g1"), eq(s.safetyNotifications.channel, "sms")));
    currentCookie = asGuardian;
    const html = await render(reviewId);
    expect(html).toContain(line("stateAccepted", notice.channel.sms));
    expect(html).not.toContain(line("stateUnsent", notice.channel.sms));
    expect(html).not.toContain(line("deliveredVia", notice.channel.sms));
    expect(html).toContain('data-testid="safety-notice-ack-done"');
    expect(html).toContain(`<time dateTime="${ackAt}" data-testid="safety-notice-ack-done-time" data-zone="utc">`);
    expect(html).not.toContain("pm-p5-late");
  });
});
