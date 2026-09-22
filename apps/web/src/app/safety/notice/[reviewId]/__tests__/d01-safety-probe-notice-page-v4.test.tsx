/**
 * D01 §4 verification probe, round 4 — the guardian notice page rendered for
 * real over PGlite AFTER a real acknowledgement (services/safety/delivery.ts
 * acknowledgeSafetyNoticeForRecipient, the function the ack route calls).
 *
 * Refutation target: an acknowledged row that was only ever HELD — the
 * drainer bounced it without charging an attempt (finalizeNonAccepted
 * `no_channel` → lastError = SAFETY_NO_CHANNEL_ERROR; deferClaimedRow →
 * lastError = "authority deferred: <code>"), nothing was ever handed to a
 * provider — is a "never sent" fact (`stateUnsent`), not "we could not reach
 * you" (`stateFailed`). load.ts derives `hadFailure` as `last_error !== ""`,
 * which cannot tell a hold from a failed attempt. The failing case is quoted
 * in D01-safety-verify-4.md; the green facts stay here.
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
const line = (key: "stateUnsent" | "stateFailed" | "deliveredVia" | "stateQueued" | "stateAccepted", channel: string) =>
  esc(notice[key].replace("{channel}", channel));

let T: string;
let reviewId: string;
let asGuardian: string;
let ackAt: string;

async function render(id: string): Promise<string> {
  const { default: SafetyNoticePage } = await import("../page");
  return renderToStaticMarkup(await SafetyNoticePage({ params: Promise.resolve({ reviewId: id }) }));
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-d01-probe-notice-v4-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("@/server/db/client");
  const { DEFAULT_TENANT_ID } = await import("@/server/core/rbac");
  const { SAFETY_NO_CHANNEL_ERROR, SAFETY_AUTHORITY_DEFERRED_PREFIX, safetyBackoffMs } = await import("@/server/services/safety/delivery");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("@/server/db/schema");
  await db
    .insert(s.learners)
    .values({ id: "lrn-p4", tenantId: T, firstName: "Ife", lastName: "Balogun", grade: "Grade 3", guardianIds: ["ppl-p4-g1"] })
    .onConflictDoNothing();
  await db.insert(s.people).values([{ id: "ppl-p4-g1", tenantId: T, name: "Tunde Balogun", email: "tunde@example.com", role: "parent" }]).onConflictDoNothing();
  const [review] = await db.insert(s.guardrailReviews).values({ tenantId: T, learnerId: "lrn-p4", kind: "crisis", status: "open", note: "probe" }).returning();
  reviewId = review.id;
  const intent = (channel: string, status: string, extra: Record<string, unknown> = {}) => ({
    tenantId: T,
    reviewId,
    learnerId: "lrn-p4",
    recipientId: "ppl-p4-g1",
    recipientRole: "guardian",
    channel,
    status,
    subject: "s",
    body: "b",
    reason: "r",
    dedupeKey: `${T}:lrn-p4:review:${reviewId}:ppl-p4-g1:${channel}`,
    ...extra,
  });
  const backoff = new Date(Date.now() + safetyBackoffMs(1));
  await db.insert(s.safetyNotifications).values([
    // The provider confirmed this one.
    intent("sms", "delivered", { deliveredAt: new Date("2026-09-21T09:00:00.000Z"), sentAt: new Date("2026-09-21T08:59:00.000Z"), providerMessageId: "pm-p4" }),
    // Exactly what finalizeNonAccepted `no_channel` leaves behind (proven on
    // the real drainer by d01-safety-hold-wire.test.ts): queued, attempts
    // uncharged, the hold text, a backoff. Nothing was handed to a provider.
    intent("email", "queued", { attempts: 0, lastError: SAFETY_NO_CHANNEL_ERROR, nextAttemptAt: backoff }),
    // Exactly what deferClaimedRow leaves behind: same shape, authority text.
    intent("push", "queued", { attempts: 0, lastError: `${SAFETY_AUTHORITY_DEFERRED_PREFIX}canonical_unavailable`, nextAttemptAt: backoff }),
  ]);
  // The REAL acknowledgement the ack route performs for this guardian: every
  // acknowledgeable row (queued included) becomes `acknowledged`.
  const { acknowledgeSafetyNoticeForRecipient } = await import("@/server/services/safety/delivery");
  const res = await acknowledgeSafetyNoticeForRecipient(db, { tenantId: T, reviewId, recipientId: "ppl-p4-g1" });
  expect(res.acknowledgedAt).not.toBeNull();
  expect(res.changed).toBe(3);
  ackAt = res.acknowledgedAt!.toISOString();
  const { sealSession } = await import("@/lib/auth/cookie-crypto");
  asGuardian = await sealSession({ userId: "ppl-p4-g1", role: "parent", tenantId: T });
}, 120_000);

describe("D01 safety probe v4 — held-then-acknowledged rows on the notice", () => {
  it("control: the delivered sms keeps its delivery fact, the acknowledgement renders once from the server timestamp, no control", async () => {
    currentCookie = asGuardian;
    const html = await render(reviewId);
    expect(html).toContain(esc(notice.title.replace("{learner}", "Ife Balogun")));
    expect(html).toContain(line("deliveredVia", notice.channel.sms));
    expect(html).toContain('data-testid="safety-notice-ack-done"');
    expect(html).toContain(`<time dateTime="${ackAt}" data-testid="safety-notice-ack-done-time" data-zone="utc">`);
    expect(html).not.toContain('data-testid="safety-notice-ack"');
    expect(html).not.toContain('data-status="acknowledged"');
  });

  it("control: no held row is described as still on its way, handed to the provider, or the one they confirmed on; no hold text leaks", async () => {
    currentCookie = asGuardian;
    const html = await render(reviewId);
    for (const channel of [notice.channel.email, notice.channel.push]) {
      expect(html).not.toContain(line("stateQueued", channel));
      expect(html).not.toContain(line("stateAccepted", channel));
      expect(html).not.toContain(line("deliveredVia", channel));
      expect(html).not.toContain(esc(notice.stateAcknowledged.replace("{channel}", channel)));
    }
    expect(html).not.toContain("no safety delivery channel configured");
    expect(html).not.toContain("authority deferred");
    expect(html).not.toContain("canonical_unavailable");
  });
});

/**
 * The case that FAILED against the source verify-4 reviewed (quoted in
 * D01-safety-verify-4.md F-3), restored verbatim by fix-5 as the regression:
 * load.ts now derives `hadFailure` from the drainer's own attempt accounting
 * (`attempts > 0 && last_error != ''`), so a row that was only ever held
 * (attempt budget uncharged) is a "never sent" fact after the acknowledgement.
 */
describe("D01 safety probe v4 — restored fail-by-design case (fixed in fix-5)", () => {
  it("a row that was only ever HELD (never handed to a provider) reads as 'nothing had been sent', never 'we could not reach you'", async () => {
    currentCookie = asGuardian;
    const html = await render(reviewId);
    const received = {
      email: html.includes(line("stateFailed", notice.channel.email)) ? "stateFailed" : html.includes(line("stateUnsent", notice.channel.email)) ? "stateUnsent" : "other",
      push: html.includes(line("stateFailed", notice.channel.push)) ? "stateFailed" : html.includes(line("stateUnsent", notice.channel.push)) ? "stateUnsent" : "other",
    };
    expect(received).toEqual({ email: "stateUnsent", push: "stateUnsent" });
    expect(html).toContain(line("stateUnsent", notice.channel.email));
    expect(html).toContain(line("stateUnsent", notice.channel.push));
    expect(html).not.toContain(line("stateFailed", notice.channel.email));
    expect(html).not.toContain(line("stateFailed", notice.channel.push));
    expect(html).toContain('data-status="unsent"');
    expect(html).not.toContain('data-status="failed"');
  });
});
