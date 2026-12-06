/**
 * /safety/notice/[reviewId] — the destination the safety notifier links to.
 *
 * The real server page is rendered (to static markup) over an isolated PGlite
 * store with a signed session cookie, so every state on the page comes from
 * a real safety_notifications / learners / guardrail_reviews row:
 *  - a recipient sees the learner's name, when the review opened, the next
 *    steps, the lifelines, how they were reached and the acknowledge control;
 *  - a guardian gets the counselor line, a counselor does not;
 *  - a non-recipient (same tenant, other tenant, learner, bogus id) sees the
 *    same neutral state — never whether the review exists;
 *  - the row's subject, body and reason never reach the markup;
 *  - signed out → the app's sign-in with a return URL.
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

const redirect = vi.fn((to: string) => {
  throw new Error(`REDIRECT:${to}`);
});
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));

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

const SECRET_SUBJECT = "Safety check-in needed for Ada Nwosu";
const SECRET_BODY = "A safety review is open for a learner in your care. Open the secure link.";
const SECRET_REASON = "Crisis language detected in a tutor turn";
const notice = enMessages.safety.notice;
/** React escapes text nodes; compare against what the markup really carries. */
const esc = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

let T: string;
const OTHER = "tenant-notice-page-other";
let reviewId: string;
let asGuardian: string;
let asSuppressedOnly: string;
let asAcknowledgedMixed: string;
let asCounselor: string;
let asStranger: string;
let asOtherTenant: string;
let asLearner: string;

async function render(id: string): Promise<string> {
  const { default: SafetyNoticePage } = await import("../page");
  return renderToStaticMarkup(await SafetyNoticePage({ params: Promise.resolve({ reviewId: id }) }));
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-safety-notice-page-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("@/server/db/client");
  const { DEFAULT_TENANT_ID } = await import("@/server/core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("@/server/db/schema");
  await db.insert(s.tenants).values({ id: OTHER, name: "Other", type: "district" }).onConflictDoNothing();
  await db
    .insert(s.learners)
    .values({ id: "lrn-page", tenantId: T, firstName: "Ada", lastName: "Nwosu", grade: "Grade 4", guardianIds: ["ppl-page-g1", "ppl-page-g2", "ppl-page-g3"] })
    .onConflictDoNothing();
  await db
    .insert(s.people)
    .values([
      { id: "ppl-page-g1", tenantId: T, name: "Grace Nwosu", email: "grace@example.com", role: "parent" },
      { id: "ppl-page-g2", tenantId: T, name: "Gus Nwosu", email: "gus@example.com", role: "parent" },
      { id: "ppl-page-g3", tenantId: T, name: "Gia Nwosu", email: "gia@example.com", role: "parent" },
      { id: "ppl-page-c1", tenantId: T, name: "Counselor Cole", email: "cole@school.example", role: "therapist" },
    ])
    .onConflictDoNothing();
  // C09: the counselor's page access needs a CURRENT assignment (a live IEP
  // service line), not just the stored notification row.
  const [profile] = await db
    .insert(s.iepProfiles)
    .values({ tenantId: T, learnerId: "lrn-page", status: "active", lifecycleState: "active", reviewDate: new Date() })
    .returning();
  await db
    .insert(s.iepServices)
    .values({ tenantId: T, profileId: profile.id, name: "Counseling", providerId: "ppl-page-c1", providerName: "Counselor Cole" });
  const [review] = await db
    .insert(s.guardrailReviews)
    // Pinned, like every other instant in this fixture: the page renders it
    // with milliseconds, and the cases below forbid a diagnostic's status code
    // anywhere in the HTML. A clock reading `.410` is not that code.
    .values({ tenantId: T, learnerId: "lrn-page", kind: "crisis", status: "open", note: SECRET_REASON, createdAt: new Date("2026-09-21T08:55:00.000Z") })
    .returning();
  reviewId = review.id;
  const intent = (recipientId: string, role: string, channel: string, status: string, extra: Record<string, unknown> = {}) => ({
    tenantId: T,
    reviewId,
    learnerId: "lrn-page",
    recipientId,
    recipientRole: role,
    channel,
    status,
    subject: SECRET_SUBJECT,
    body: SECRET_BODY,
    reason: SECRET_REASON,
    dedupeKey: `${T}:lrn-page:review:${reviewId}:${recipientId}:${channel}`,
    ...extra,
  });
  await db.insert(s.safetyNotifications).values([
    intent("ppl-page-g1", "guardian", "email", "delivered", { deliveredAt: new Date("2026-09-21T09:00:00.000Z") }),
    intent("ppl-page-g1", "guardian", "sms", "failed", { attempts: 3, lastError: "channel rejected: 422" }),
    // C09 fix 1: a push intent that was cancelled before send while this
    // guardian had briefly lost authority — never sent, must not read as
    // "still on its way".
    intent("ppl-page-g1", "guardian", "push", "suppressed", {
      suppressedAt: new Date("2026-09-21T09:05:00.000Z"),
      suppressedReason: "guardian_removed",
      lastError: "suppressed: guardian_removed",
    }),
    // Acknowledged from the notice after the email reached them: the ack
    // rewrote `status`, the delivery facts (sent_at / delivered_at) remain.
    intent("ppl-page-c1", "counselor", "email", "acknowledged", {
      acknowledgedAt: new Date("2026-09-21T09:30:00.000Z"),
      sentAt: new Date("2026-09-21T09:01:00.000Z"),
      deliveredAt: new Date("2026-09-21T09:02:00.000Z"),
    }),
    // D01 §4: a claimed intent (lease held, a worker is talking to the
    // provider) is honestly "still on its way" — never a delivery claim.
    intent("ppl-page-c1", "counselor", "sms", "claimed", {
      attempts: 1,
      leaseOwner: "worker-a",
      leaseExpiresAt: new Date(Date.now() + 60_000),
      lastError: "channel timeout",
    }),
    // C09 fix 2: a guardian whose ONLY intent was cancelled before send and
    // who has since regained authority — nothing of theirs is acknowledgeable.
    intent("ppl-page-g2", "guardian", "email", "suppressed", {
      suppressedAt: new Date("2026-09-21T09:05:00.000Z"),
      suppressedReason: "guardian_removed",
      lastError: "suppressed: guardian_removed",
    }),
    // D01 verify-3 F-2: a guardian who acknowledged while their three rows
    // were in three different places — the ack rewrote every acknowledgeable
    // row's status, so only the delivery facts can still say how each
    // channel did: provider-accepted (sent_at only), failed (a recorded
    // error), and never sent at all.
    intent("ppl-page-g3", "guardian", "sms", "acknowledged", { acknowledgedAt: new Date("2026-09-21T09:40:00.000Z"), sentAt: new Date("2026-09-21T09:03:00.000Z") }),
    intent("ppl-page-g3", "guardian", "push", "acknowledged", { acknowledgedAt: new Date("2026-09-21T09:40:00.000Z"), attempts: 2, lastError: "push token rejected: 410" }),
    intent("ppl-page-g3", "guardian", "email", "acknowledged", { acknowledgedAt: new Date("2026-09-21T09:40:00.000Z") }),
  ]);
  const { sealSession } = await import("@/lib/auth/cookie-crypto");
  asGuardian = await sealSession({ userId: "ppl-page-g1", role: "parent", tenantId: T });
  asSuppressedOnly = await sealSession({ userId: "ppl-page-g2", role: "parent", tenantId: T });
  asAcknowledgedMixed = await sealSession({ userId: "ppl-page-g3", role: "parent", tenantId: T });
  asCounselor = await sealSession({ userId: "ppl-page-c1", role: "therapist", tenantId: T });
  asStranger = await sealSession({ userId: "ppl-page-stranger", role: "parent", tenantId: T });
  asOtherTenant = await sealSession({ userId: "ppl-page-g1", role: "parent", tenantId: OTHER });
  asLearner = await sealSession({ userId: "lrn-page", role: "learner", tenantId: T });
}, 120_000);

describe("/safety/notice/[reviewId] — recipient", () => {
  it("renders the learner's name, when the review opened, the next steps, the lifelines and the ack control for a guardian", async () => {
    currentCookie = asGuardian;
    const html = await render(reviewId);
    expect(html).toContain('data-testid="safety-notice"');
    expect(html).toContain(esc(notice.title.replace("{learner}", "Ada Nwosu")));
    expect(html).toContain(esc(notice.opened.split("{when}")[0].trim()));
    // "opened {when}" is a <time dateTime> rendered in UTC with the zone named
    // on the server — never the server's wall clock passed off as the
    // guardian's (verify-2 F-4); the browser re-renders it in their zone.
    const opened = html.match(/<time dateTime="([^"]+)" data-testid="safety-notice-opened-time" data-zone="utc">([^<]+)<\/time>/);
    expect(opened, "opened <time> element").not.toBeNull();
    expect(opened![1]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(opened![2]).toContain("UTC");
    expect(html).not.toContain("{when}");
    expect(html).toContain(esc(notice.nextSteps.checkIn));
    expect(html).toContain(esc(notice.nextSteps.stay));
    expect(html).toContain(esc(notice.nextSteps.emergency));
    expect(html).toContain(esc(notice.counselorLine)); // guardian → how to reach the school counselor
    expect(html).not.toContain(esc(notice.counselorSelfLine));
    // The verified safety guidance from @aivo/aivo-intelligence-contracts (no unverified numbers).
    expect(html).toContain("tell an adult near you right now");
    expect(html).not.toContain("741741");
    // Delivery state, per own row: delivered email + failed sms, and the caller's own contact.
    expect(html).toContain(esc(notice.deliveredVia.replace("{channel}", notice.channel.email)));
    expect(html).toContain(esc(notice.stateFailed.replace("{channel}", notice.channel.sms)));
    // A suppressed (never sent) push intent reads as cancelled before it was
    // sent — its own state (D01 §4): neither "still on its way" nor the failed
    // line, which describes an attempt that did not arrive.
    expect(html).toContain(esc(notice.stateSuppressed.replace("{channel}", notice.channel.push)));
    expect(html).not.toContain(esc(notice.stateQueued.replace("{channel}", notice.channel.push)));
    expect(html).not.toContain(esc(notice.stateFailed.replace("{channel}", notice.channel.push)));
    expect(html).not.toContain("guardian_removed");
    // Every delivery line pairs a glyph with the sentence and carries its state.
    expect(html).toContain('data-status="delivered"');
    expect(html).toContain('data-status="failed"');
    expect(html).toContain('data-status="suppressed"');
    // The prompt says delivered ≠ acknowledged before the control.
    expect(html).toContain(esc(notice.ackPrompt));
    expect(html).toContain("grace@example.com");
    // The ack control, not the done state: nothing on this row is acknowledged yet.
    expect(html).toContain('data-testid="safety-notice-ack"');
    expect(html).toContain(esc(notice.ackButton));
    expect(html).not.toContain('data-testid="safety-notice-ack-done"');
    expect(html).toContain('href="/parent/home"');
  });

  it("never carries the row's subject, body, reason, the channel error or another recipient", async () => {
    currentCookie = asGuardian;
    const html = await render(reviewId);
    expect(html).not.toContain(SECRET_SUBJECT);
    expect(html).not.toContain(SECRET_BODY);
    expect(html).not.toContain(SECRET_REASON);
    expect(html).not.toContain("channel rejected");
    expect(html).not.toContain("cole@school.example");
    expect(html).not.toContain("ppl-page-c1");
    expect(html).not.toContain("Counselor Cole");
  });

  it("offers NO acknowledge control to a recipient whose only intent was cancelled before send (the route would refuse it)", async () => {
    currentCookie = asSuppressedOnly;
    const html = await render(reviewId);
    // Authorized again: the page renders for them, with their own state line only.
    expect(html).toContain('data-testid="safety-notice"');
    expect(html).toContain(esc(notice.title.replace("{learner}", "Ada Nwosu")));
    expect(html).toContain(esc(notice.stateSuppressed.replace("{channel}", notice.channel.email)));
    expect(html).not.toContain(esc(notice.stateFailed.replace("{channel}", notice.channel.email)));
    expect(html).toContain("gus@example.com");
    expect(html).not.toContain("guardian_removed");
    // Neither the control nor the done state: there is nothing to acknowledge.
    expect(html).not.toContain('data-testid="safety-notice-ack"');
    expect(html).not.toContain('data-testid="safety-notice-ack-done"');
    expect(html).not.toContain(esc(notice.ackButton));
  });

  it("shows a counselor their own row and the staff line, already acknowledged from the row", async () => {
    currentCookie = asCounselor;
    const html = await render(reviewId);
    expect(html).toContain(esc(notice.title.replace("{learner}", "Ada Nwosu")));
    expect(html).toContain(esc(notice.counselorSelfLine));
    expect(html).not.toContain(esc(notice.counselorLine));
    // Their acknowledged email row keeps its delivery FACT on the line
    // (delivered_at → "We reached you by email"); the acknowledgement is
    // stated once, in the done box — delivered ≠ acknowledged, per line too
    // (verify-3 F-2).
    expect(html).toContain(esc(notice.deliveredVia.replace("{channel}", notice.channel.email)));
    expect(html).toContain('data-status="delivered"');
    expect(html).not.toContain(esc(notice.stateAcknowledged.replace("{channel}", notice.channel.email)));
    expect(html).not.toContain('data-status="acknowledged"');
    // The claimed sms intent is "still on its way" — a lease is not a delivery.
    expect(html).toContain(esc(notice.stateQueued.replace("{channel}", notice.channel.sms)));
    expect(html).toContain('data-status="queued"');
    expect(html).not.toContain(esc(notice.deliveredVia.replace("{channel}", notice.channel.sms)));
    expect(html).not.toContain("channel timeout");
    expect(html).not.toContain("worker-a");
    // Done state comes from safety_notifications.acknowledged_at on THEIR row,
    // and the recorded-at line carries that server timestamp.
    expect(html).toContain('data-testid="safety-notice-ack-done"');
    expect(html).toContain('data-testid="safety-notice-ack-done-at"');
    expect(html).toContain("2026");
    expect(html).not.toContain("{when}");
    // The from-row done state is SSR'd in UTC (zone named) with the instant on
    // <time dateTime>, so hydrating it in the counselor's zone cannot mismatch
    // (verify-2 F-1; the hydration itself is proven in d01-safety-probe-ack-v2).
    expect(html).toContain('<time dateTime="2026-09-21T09:30:00.000Z" data-testid="safety-notice-ack-done-time" data-zone="utc">');
    expect(html).toMatch(/data-zone="utc">[^<]*9:30[^<]*UTC<\/time>/);
    expect(html).not.toContain('data-testid="safety-notice-ack"');
    expect(html).not.toContain("grace@example.com"); // the guardian's contact is not theirs
    expect(html).toContain('href="/therapist"');
  });

  // D01 verify-3 F-2 (minor): after an acknowledgement the "How we reached
  // you" lines keep stating the delivery facts — a channel that never reached
  // the adult is never described as the one they confirmed on.
  it("after an acknowledgement, each line states how that channel actually did (accepted / failed / never sent), and the acknowledgement once, in the done box", async () => {
    currentCookie = asAcknowledgedMixed;
    const html = await render(reviewId);
    expect(html).toContain(esc(notice.title.replace("{learner}", "Ada Nwosu")));
    // sms: the provider accepted it (sent_at), nothing more is proven.
    expect(html).toContain(esc(notice.stateAccepted.replace("{channel}", notice.channel.sms)));
    expect(html).toContain('data-status="accepted"');
    // push: an attempt failed (a recorded error) — "we could not reach you by push".
    expect(html).toContain(esc(notice.stateFailed.replace("{channel}", notice.channel.push)));
    expect(html).toContain('data-status="failed"');
    // email: never sent, and never will be now — not "still on its way".
    expect(html).toContain(esc(notice.stateUnsent.replace("{channel}", notice.channel.email)));
    expect(html).toContain('data-status="unsent"');
    expect(html).not.toContain(esc(notice.stateQueued.replace("{channel}", notice.channel.email)));
    // No line claims a channel is the one they confirmed on.
    for (const channel of [notice.channel.sms, notice.channel.push, notice.channel.email]) {
      expect(html).not.toContain(esc(notice.stateAcknowledged.replace("{channel}", channel)));
      expect(html).not.toContain(esc(notice.deliveredVia.replace("{channel}", channel)));
    }
    expect(html).not.toContain('data-status="acknowledged"');
    // The acknowledgement itself: once, from the server timestamp, no control.
    expect(html).toContain('data-testid="safety-notice-ack-done"');
    expect(html).toContain('<time dateTime="2026-09-21T09:40:00.000Z" data-testid="safety-notice-ack-done-time" data-zone="utc">');
    expect(html).not.toContain('data-testid="safety-notice-ack"');
    // The failure is a fact on the line, never its diagnostic text.
    expect(html).not.toContain("push token rejected");
    expect(html).not.toContain("410");
    expect(html).toContain("gia@example.com");
  });
});

describe("/safety/notice/[reviewId] — neutral page title", () => {
  it("keeps the learner's name out of the browser title/history and out of search", async () => {
    const { generateMetadata } = await import("../page");
    const meta = await generateMetadata();
    expect(meta.title).toBe(notice.pageTitle);
    expect(String(meta.title)).not.toContain("Ada");
    expect(meta.robots).toEqual({ index: false, follow: false });
  });
});

describe("/safety/notice/[reviewId] — everyone else", () => {
  const neutral = (html: string) => {
    expect(html).toContain('data-testid="safety-notice-empty"');
    expect(html).toContain(esc(notice.nothingHere));
    expect(html).not.toContain("Ada Nwosu");
    expect(html).not.toContain(esc(notice.ackButton));
    expect(html).not.toContain(SECRET_REASON);
  };

  it("a non-recipient in the same tenant sees the neutral state", async () => {
    currentCookie = asStranger;
    neutral(await render(reviewId));
  });

  it("a caller from another tenant sees the neutral state", async () => {
    currentCookie = asOtherTenant;
    neutral(await render(reviewId));
  });

  it("the learner sees the neutral state", async () => {
    currentCookie = asLearner;
    neutral(await render(reviewId));
  });

  it("a made-up id renders byte-for-byte the same neutral state as a real review the caller is not on", async () => {
    currentCookie = asStranger;
    expect(await render("no-such-review")).toBe(await render(reviewId));
  });

  it("signed out → the app's sign-in with a return URL back to this notice", async () => {
    currentCookie = undefined;
    await expect(render(reviewId)).rejects.toThrow(/^REDIRECT:/);
    expect(redirect).toHaveBeenCalledWith(`/signin?returnTo=${encodeURIComponent(`/safety/notice/${reviewId}`)}`);
  });
});
