/**
 * D01 §4 verification probes, round 1 — the guardian notice page rendered for
 * real over PGlite. Drives the "How we reached you" states the existing page
 * test does not: an `accepted`-only recipient, a `queued`-only recipient, a
 * recipient whose rows are delivered + acknowledged (done from the row's own
 * timestamp), and a recipient whose rows exist but whose authority ended
 * (nothing of the notice — not the learner's name — may render).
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

const SECRET_SUBJECT = "Safety check-in needed for Bea Okafor";
const SECRET_BODY = "A safety review is open for a learner in your care.";
const SECRET_REASON = "Crisis language detected in a tutor turn";
const notice = enMessages.safety.notice;
const esc = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

let T: string;
let reviewId: string;
let asAccepted: string;
let asQueued: string;
let asDone: string;
let asRemoved: string;

async function render(id: string): Promise<string> {
  const { default: SafetyNoticePage } = await import("../page");
  return renderToStaticMarkup(await SafetyNoticePage({ params: Promise.resolve({ reviewId: id }) }));
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-d01-safety-probe-notice-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("@/server/db/client");
  const { DEFAULT_TENANT_ID } = await import("@/server/core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("@/server/db/schema");
  // ppl-probe-g4 is NOT a current guardian: their rows are provenance only.
  await db
    .insert(s.learners)
    .values({ id: "lrn-probe", tenantId: T, firstName: "Bea", lastName: "Okafor", grade: "Grade 5", guardianIds: ["ppl-probe-g1", "ppl-probe-g2", "ppl-probe-g3"] })
    .onConflictDoNothing();
  await db
    .insert(s.people)
    .values([
      { id: "ppl-probe-g1", tenantId: T, name: "Ama Okafor", email: "ama@example.com", role: "parent" },
      { id: "ppl-probe-g2", tenantId: T, name: "Kofi Okafor", email: "kofi@example.com", role: "parent" },
      { id: "ppl-probe-g3", tenantId: T, name: "Efua Okafor", email: "efua@example.com", role: "parent" },
      { id: "ppl-probe-g4", tenantId: T, name: "Former Guardian", email: "former@example.com", role: "parent" },
    ])
    .onConflictDoNothing();
  const [review] = await db
    .insert(s.guardrailReviews)
    .values({ tenantId: T, learnerId: "lrn-probe", kind: "crisis", status: "open", note: SECRET_REASON })
    .returning();
  reviewId = review.id;
  const intent = (recipientId: string, channel: string, status: string, extra: Record<string, unknown> = {}) => ({
    tenantId: T,
    reviewId,
    learnerId: "lrn-probe",
    recipientId,
    recipientRole: "guardian",
    channel,
    status,
    subject: SECRET_SUBJECT,
    body: SECRET_BODY,
    reason: SECRET_REASON,
    dedupeKey: `${T}:lrn-probe:review:${reviewId}:${recipientId}:${channel}`,
    ...extra,
  });
  await db.insert(s.safetyNotifications).values([
    intent("ppl-probe-g1", "email", "accepted", { providerMessageId: "pm-accepted-1", sentAt: new Date("2026-09-21T09:00:00.000Z") }),
    intent("ppl-probe-g2", "email", "queued", { attempts: 0 }),
    intent("ppl-probe-g3", "email", "delivered", { deliveredAt: new Date("2026-09-21T09:00:00.000Z") }),
    intent("ppl-probe-g3", "push", "acknowledged", { acknowledgedAt: new Date("2026-09-21T09:45:00.000Z") }),
    intent("ppl-probe-g4", "email", "delivered", { deliveredAt: new Date("2026-09-21T09:00:00.000Z") }),
  ]);
  const { sealSession } = await import("@/lib/auth/cookie-crypto");
  asAccepted = await sealSession({ userId: "ppl-probe-g1", role: "parent", tenantId: T });
  asQueued = await sealSession({ userId: "ppl-probe-g2", role: "parent", tenantId: T });
  asDone = await sealSession({ userId: "ppl-probe-g3", role: "parent", tenantId: T });
  asRemoved = await sealSession({ userId: "ppl-probe-g4", role: "parent", tenantId: T });
}, 120_000);

describe("D01 safety probe v1 — notice page states from real rows", () => {
  it("an accepted-only row reads as handed to the provider (not delivered), with the control offered and no done state", async () => {
    currentCookie = asAccepted;
    const html = await render(reviewId);
    expect(html).toContain(esc(notice.stateAccepted.replace("{channel}", notice.channel.email)));
    expect(html).toContain('data-status="accepted"');
    expect(html).not.toContain(esc(notice.deliveredVia.replace("{channel}", notice.channel.email)));
    expect(html).not.toContain("pm-accepted-1");
    expect(html).toContain('data-testid="safety-notice-ack"');
    expect(html).not.toContain('data-testid="safety-notice-ack-done"');
    expect(html).toContain(esc(notice.ackPrompt));
    expect(html).toContain("ama@example.com");
    expect(html).not.toContain("kofi@example.com");
  });

  it("a queued-only row reads as still on its way, with the control offered", async () => {
    currentCookie = asQueued;
    const html = await render(reviewId);
    expect(html).toContain(esc(notice.stateQueued.replace("{channel}", notice.channel.email)));
    expect(html).toContain('data-status="queued"');
    expect(html).toContain('data-testid="safety-notice-ack"');
    expect(html).not.toContain('data-testid="safety-notice-ack-done"');
  });

  it("delivered + acknowledged rows: done renders from the row's acknowledged_at, both own lines listed, no button", async () => {
    currentCookie = asDone;
    const html = await render(reviewId);
    expect(html).toContain(esc(notice.deliveredVia.replace("{channel}", notice.channel.email)));
    // D01 verify-3 F-2 (fix-4): the acknowledged push row — no delivered_at,
    // no sent_at, no failure — states its delivery FACT (never sent, and it
    // never will be now) rather than "You confirmed … (push notification)";
    // the acknowledgement is stated once, in the done box below.
    expect(html).toContain(esc(notice.stateUnsent.replace("{channel}", notice.channel.push)));
    expect(html).not.toContain(esc(notice.stateAcknowledged.replace("{channel}", notice.channel.push)));
    expect(html).toContain('data-status="delivered"');
    expect(html).toContain('data-status="unsent"');
    expect(html).not.toContain('data-status="acknowledged"');
    expect(html).toContain('data-testid="safety-notice-ack-done"');
    expect(html).toContain('data-testid="safety-notice-ack-done-at"');
    expect(html).not.toContain("{when}");
    expect(html).not.toContain('data-testid="safety-notice-ack"');
    expect(html).not.toContain(esc(notice.ackButton));
    // Only the caller's own rows: the other guardians' lines/contacts are absent.
    expect(html).not.toContain("ama@example.com");
    expect(html).not.toContain("kofi@example.com");
    expect(html).not.toContain("former@example.com");
  });

  it("rows exist but authority ended (no longer a guardian): the neutral page — no learner name, no lines, no control", async () => {
    currentCookie = asRemoved;
    const html = await render(reviewId);
    expect(html).toContain('data-testid="safety-notice-empty"');
    expect(html).not.toContain("Bea Okafor");
    expect(html).not.toContain('data-testid="safety-notice-deliveries"');
    expect(html).not.toContain(esc(notice.deliveredVia.replace("{channel}", notice.channel.email)));
    expect(html).not.toContain(esc(notice.ackButton));
    expect(html).not.toContain(SECRET_REASON);
  });

  it("no rendering ever carries the crisis text, the reason or the provider id", async () => {
    for (const cookie of [asAccepted, asQueued, asDone, asRemoved]) {
      currentCookie = cookie;
      const html = await render(reviewId);
      expect(html).not.toContain(SECRET_SUBJECT);
      expect(html).not.toContain(SECRET_BODY);
      expect(html).not.toContain(SECRET_REASON);
      expect(html).not.toContain("pm-accepted-1");
    }
  });
});
