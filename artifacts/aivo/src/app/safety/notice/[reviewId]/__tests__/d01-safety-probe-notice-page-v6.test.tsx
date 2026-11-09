/**
 * D01 §4 verification probe, round 6 — the guardian notice page rendered for
 * real over PGlite, with the REAL acknowledge (the function the ack route
 * calls), on the shape C09's send gate produces when an adult lost authority
 * mid-case and holds it again now:
 *
 *   guardian G1: email `accepted` (provider id + sent_at), push `suppressed`
 *                (guardian_removed at the push send; G1 is a guardian again);
 *   guardian G2: email `delivered` — ANOTHER recipient on the same review.
 *
 * Refutation targets:
 *   • "How we reached you" is G1's OWN rows only — G2's delivered line, name
 *     and address never appear on G1's page (no "we reached you by …" at all);
 *   • the accepted line says "handed to our delivery provider", never
 *     "reached you" (accepted ≠ delivered), before and after the ack;
 *   • the suppressed line survives the ack unchanged (the ack advances only
 *     acknowledgeable rows: changed = 1; the reason code stays in the DB and
 *     never reaches the HTML);
 *   • the done box carries exactly the DB's acknowledged_at and nothing else
 *     claims an acknowledgement.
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
const line = (key: "stateUnsent" | "stateFailed" | "deliveredVia" | "stateQueued" | "stateAccepted" | "stateSuppressed" | "stateAcknowledged", channel: string) =>
  esc(notice[key].replace("{channel}", channel));

let T: string;
let reviewId: string;
let asG1: string;
let db: Awaited<ReturnType<typeof import("@/server/db/client").getDb>>;
let s: typeof import("@/server/db/schema");

async function render(id: string): Promise<string> {
  const { default: SafetyNoticePage } = await import("../page");
  return renderToStaticMarkup(await SafetyNoticePage({ params: Promise.resolve({ reviewId: id }) }));
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-d01-probe-notice-v6-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("@/server/db/client");
  const { DEFAULT_TENANT_ID } = await import("@/server/core/rbac");
  T = DEFAULT_TENANT_ID;
  db = await getDb();
  s = await import("@/server/db/schema");
  // Both adults are CURRENT guardians now (G1 was removed at the push send and re-added since).
  await db
    .insert(s.learners)
    .values({ id: "lrn-p6", tenantId: T, firstName: "Ifeoma", lastName: "Okafor", grade: "Grade 4", guardianIds: ["ppl-p6-g1", "ppl-p6-g2"] })
    .onConflictDoNothing();
  await db
    .insert(s.people)
    .values([
      { id: "ppl-p6-g1", tenantId: T, name: "Ngozi Okafor", email: "ngozi@example.com", role: "parent" },
      { id: "ppl-p6-g2", tenantId: T, name: "Emeka Okafor", email: "emeka@example.com", role: "parent" },
    ])
    .onConflictDoNothing();
  const [review] = await db.insert(s.guardrailReviews).values({ tenantId: T, learnerId: "lrn-p6", kind: "crisis", status: "open", note: "probe v6 SECRET-REASON" }).returning();
  reviewId = review.id;
  const intent = (recipientId: string, channel: string, status: string, extra: Record<string, unknown> = {}) => ({
    tenantId: T,
    reviewId,
    learnerId: "lrn-p6",
    recipientId,
    recipientRole: "guardian",
    channel,
    status,
    subject: "SECRET-SUBJECT",
    body: "SECRET-BODY",
    reason: "SECRET-REASON",
    dedupeKey: `${T}:lrn-p6:review:${reviewId}:${recipientId}:${channel}`,
    ...extra,
  });
  await db.insert(s.safetyNotifications).values([
    // recordAccepted's shape: provider id + sent_at, one attempt charged.
    intent("ppl-p6-g1", "email", "accepted", { attempts: 1, lastError: "", sentAt: new Date("2026-09-22T06:00:00.000Z"), providerMessageId: "pm-p6-g1-email" }),
    // suppressClaimedRow's shape: cancelled before send, reason code, no attempt charged.
    intent("ppl-p6-g1", "push", "suppressed", {
      attempts: 0,
      lastError: "suppressed: guardian_removed",
      suppressedAt: new Date("2026-09-22T06:01:00.000Z"),
      suppressedReason: "guardian_removed",
    }),
    // Another recipient's row on the same review — delivered.
    intent("ppl-p6-g2", "email", "delivered", { attempts: 1, lastError: "", sentAt: new Date("2026-09-22T06:00:10.000Z"), providerMessageId: "pm-p6-g2-email", deliveredAt: new Date("2026-09-22T06:02:00.000Z") }),
  ]);
  const { sealSession } = await import("@/lib/auth/cookie-crypto");
  asG1 = await sealSession({ userId: "ppl-p6-g1", role: "parent", tenantId: T });
}, 120_000);

describe("D01 safety probe v6 — before the acknowledgement: own rows only, accepted ≠ delivered", () => {
  it("G1 sees an accepted email line and a suppressed push line, never G2's delivered row, name or address", async () => {
    currentCookie = asG1;
    const html = await render(reviewId);
    expect(html).toContain(esc(notice.title.replace("{learner}", "Ifeoma Okafor")));
    expect(html).toContain(line("stateAccepted", notice.channel.email));
    expect(html).toContain('data-status="accepted"');
    expect(html).toContain(line("stateSuppressed", notice.channel.push));
    expect(html).toContain('data-status="suppressed"');
    // Another recipient's delivery never becomes "we reached you" on this page.
    for (const channel of [notice.channel.email, notice.channel.push, notice.channel.sms]) expect(html).not.toContain(line("deliveredVia", channel));
    expect(html).not.toContain('data-status="delivered"');
    expect(html).not.toContain("Emeka");
    expect(html).not.toContain("emeka@example.com");
    expect(html).toContain("ngozi@example.com");
    expect((html.match(/<li class="flex gap-2 break-words"/g) ?? []).length).toBe(2);
    // The acknowledgeable email row makes the control available; nothing is done yet.
    expect(html).toContain('data-testid="safety-notice-ack"');
    expect(html).not.toContain('data-testid="safety-notice-ack-done"');
    // Privacy: reason code, provider ids, subject/body/reason never leave the server.
    for (const secret of ["guardian_removed", "pm-p6-g1-email", "pm-p6-g2-email", "SECRET-SUBJECT", "SECRET-BODY", "SECRET-REASON"]) expect(html).not.toContain(secret);
  });
});

describe("D01 safety probe v6 — after the REAL acknowledgement", () => {
  let ackAt: string;
  beforeAll(async () => {
    const { acknowledgeSafetyNoticeForRecipient } = await import("@/server/services/safety/delivery");
    const res = await acknowledgeSafetyNoticeForRecipient(db, { tenantId: T, reviewId, recipientId: "ppl-p6-g1" });
    // Only the accepted email row is acknowledgeable; the suppressed push row is untouched.
    expect(res.changed).toBe(1);
    expect(res.acknowledgedAt).not.toBeNull();
    ackAt = res.acknowledgedAt!.toISOString();
  });

  it("the DB: email acknowledged with the timestamp, push still suppressed with its reason, G2's row untouched", async () => {
    const { and, eq } = await import("drizzle-orm");
    const rows = await db
      .select({
        recipientId: s.safetyNotifications.recipientId,
        channel: s.safetyNotifications.channel,
        status: s.safetyNotifications.status,
        acknowledgedAt: s.safetyNotifications.acknowledgedAt,
        suppressedReason: s.safetyNotifications.suppressedReason,
        sentAt: s.safetyNotifications.sentAt,
      })
      .from(s.safetyNotifications)
      .where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));
    const by = (r: string, c: string) => rows.find((x) => x.recipientId === r && x.channel === c)!;
    expect(by("ppl-p6-g1", "email").status).toBe("acknowledged");
    expect(by("ppl-p6-g1", "email").acknowledgedAt?.toISOString()).toBe(ackAt);
    expect(by("ppl-p6-g1", "email").sentAt?.toISOString()).toBe("2026-09-22T06:00:00.000Z");
    expect(by("ppl-p6-g1", "push")).toMatchObject({ status: "suppressed", acknowledgedAt: null, suppressedReason: "guardian_removed" });
    expect(by("ppl-p6-g2", "email")).toMatchObject({ status: "delivered", acknowledgedAt: null });
  });

  it("the page: done box with exactly the DB instant; the email line still says 'handed to our delivery provider' (never 'reached you'); the push line still 'cancelled before it was sent'; no control", async () => {
    currentCookie = asG1;
    const html = await render(reviewId);
    expect(html).toContain('data-testid="safety-notice-ack-done"');
    expect(html).toContain(`<time dateTime="${ackAt}" data-testid="safety-notice-ack-done-time" data-zone="utc">`);
    expect(html).not.toContain('data-testid="safety-notice-ack"');
    expect(html).not.toContain("{when}");
    // Delivered ≠ acknowledged, per line: an accepted row the adult acknowledged is still only "handed to the provider".
    expect(html).toContain(line("stateAccepted", notice.channel.email));
    expect(html).toContain('data-status="accepted"');
    for (const channel of [notice.channel.email, notice.channel.push, notice.channel.sms]) {
      expect(html).not.toContain(line("deliveredVia", channel));
      expect(html).not.toContain(line("stateAcknowledged", channel));
    }
    expect(html).not.toContain('data-status="delivered"');
    expect(html).not.toContain('data-status="acknowledged"');
    // The suppressed line is unchanged by the acknowledgement.
    expect(html).toContain(line("stateSuppressed", notice.channel.push));
    expect(html).toContain('data-status="suppressed"');
    // Still own rows only, still no secrets.
    expect(html).not.toContain("Emeka");
    expect(html).not.toContain("emeka@example.com");
    for (const secret of ["guardian_removed", "pm-p6-g1-email", "pm-p6-g2-email", "SECRET-SUBJECT", "SECRET-BODY", "SECRET-REASON"]) expect(html).not.toContain(secret);
  });

  it("a repeat acknowledgement is idempotent: changed 0, the same instant, the page unchanged", async () => {
    const { acknowledgeSafetyNoticeForRecipient } = await import("@/server/services/safety/delivery");
    const again = await acknowledgeSafetyNoticeForRecipient(db, { tenantId: T, reviewId, recipientId: "ppl-p6-g1" });
    expect(again.changed).toBe(0);
    expect(again.acknowledgedAt?.toISOString()).toBe(ackAt);
    currentCookie = asG1;
    const html = await render(reviewId);
    expect((html.match(/data-testid="safety-notice-ack-done"/g) ?? []).length).toBe(1);
    expect(html).toContain(`<time dateTime="${ackAt}"`);
  });
});
