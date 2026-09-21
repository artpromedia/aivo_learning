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
    .values({ id: "lrn-page", tenantId: T, firstName: "Ada", lastName: "Nwosu", grade: "Grade 4", guardianIds: ["ppl-page-g1"] })
    .onConflictDoNothing();
  await db
    .insert(s.people)
    .values([
      { id: "ppl-page-g1", tenantId: T, name: "Grace Nwosu", email: "grace@example.com", role: "parent" },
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
    .values({ tenantId: T, learnerId: "lrn-page", kind: "crisis", status: "open", note: SECRET_REASON })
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
    intent("ppl-page-c1", "counselor", "email", "acknowledged", { acknowledgedAt: new Date("2026-09-21T09:30:00.000Z") }),
  ]);
  const { sealSession } = await import("@/lib/auth/cookie-crypto");
  asGuardian = await sealSession({ userId: "ppl-page-g1", role: "parent", tenantId: T });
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
    expect(html).toContain(esc(notice.nextSteps.checkIn));
    expect(html).toContain(esc(notice.nextSteps.stay));
    expect(html).toContain(esc(notice.nextSteps.emergency));
    expect(html).toContain(esc(notice.counselorLine)); // guardian → how to reach the school counselor
    expect(html).not.toContain(esc(notice.counselorSelfLine));
    // The same lifelines the learner sees (brain/crisisResources.ts).
    expect(html).toContain("988 Suicide &amp; Crisis Lifeline");
    expect(html).toContain("741741");
    // Delivery state, per own row: delivered email + failed sms, and the caller's own contact.
    expect(html).toContain(esc(notice.deliveredVia.replace("{channel}", notice.channel.email)));
    expect(html).toContain(esc(notice.stateFailed.replace("{channel}", notice.channel.sms)));
    // A suppressed (never sent) push intent reads as not arrived, never as "still on its way".
    expect(html).toContain(esc(notice.stateFailed.replace("{channel}", notice.channel.push)));
    expect(html).not.toContain(esc(notice.stateQueued.replace("{channel}", notice.channel.push)));
    expect(html).not.toContain("guardian_removed");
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

  it("shows a counselor their own row and the staff line, already acknowledged from the row", async () => {
    currentCookie = asCounselor;
    const html = await render(reviewId);
    expect(html).toContain(esc(notice.title.replace("{learner}", "Ada Nwosu")));
    expect(html).toContain(esc(notice.counselorSelfLine));
    expect(html).not.toContain(esc(notice.counselorLine));
    expect(html).toContain(esc(notice.stateAcknowledged.replace("{channel}", notice.channel.email)));
    // Done state comes from safety_notifications.acknowledged_at on THEIR row.
    expect(html).toContain('data-testid="safety-notice-ack-done"');
    expect(html).not.toContain('data-testid="safety-notice-ack"');
    expect(html).not.toContain("grace@example.com"); // the guardian's contact is not theirs
    expect(html).toContain('href="/therapist"');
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
