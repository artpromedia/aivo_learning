/**
 * D01 §4 verification probe, round 3 — the guardian notice page rendered for
 * real over PGlite AFTER a real acknowledgement (services/safety/delivery.ts
 * acknowledgeSafetyNoticeForRecipient, the function the ack route calls).
 *
 * Refutation target: the board keeps the "How we reached you" lines as
 * delivery FACTS ("Delivered via email", "Sent via push · still on its way")
 * beside the acknowledged box, and the handoff rules "delivered ≠
 * acknowledged" / "each line is the caller's own row only". The page renders
 * each line from `safety_notifications.status`, which the acknowledgement
 * overwrites on every acknowledgeable row (queued/claimed/sent/accepted/
 * delivered/failed), so after the click the lines can no longer say which
 * channel actually reached the adult. The failing case is quoted in
 * D01-safety-verify-3.md; the green facts stay here.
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

let T: string;
let reviewId: string;
let asGuardian: string;
let ackAt: string;

async function render(id: string): Promise<string> {
  const { default: SafetyNoticePage } = await import("../page");
  return renderToStaticMarkup(await SafetyNoticePage({ params: Promise.resolve({ reviewId: id }) }));
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-d01-probe-notice-v3-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("@/server/db/client");
  const { DEFAULT_TENANT_ID } = await import("@/server/core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("@/server/db/schema");
  await db
    .insert(s.learners)
    .values({ id: "lrn-p3", tenantId: T, firstName: "Cam", lastName: "Adeyemi", grade: "Grade 5", guardianIds: ["ppl-p3-g1"] })
    .onConflictDoNothing();
  await db.insert(s.people).values([{ id: "ppl-p3-g1", tenantId: T, name: "Ngozi Adeyemi", email: "ngozi@example.com", role: "parent" }]).onConflictDoNothing();
  const [review] = await db.insert(s.guardrailReviews).values({ tenantId: T, learnerId: "lrn-p3", kind: "crisis", status: "open", note: "probe" }).returning();
  reviewId = review.id;
  const intent = (channel: string, status: string, extra: Record<string, unknown> = {}) => ({
    tenantId: T,
    reviewId,
    learnerId: "lrn-p3",
    recipientId: "ppl-p3-g1",
    recipientRole: "guardian",
    channel,
    status,
    subject: "s",
    body: "b",
    reason: "r",
    dedupeKey: `${T}:lrn-p3:review:${reviewId}:ppl-p3-g1:${channel}`,
    ...extra,
  });
  await db.insert(s.safetyNotifications).values([
    intent("email", "delivered", { deliveredAt: new Date("2026-09-21T09:00:00.000Z"), sentAt: new Date("2026-09-21T08:59:00.000Z"), providerMessageId: "pm-1" }),
    intent("sms", "failed", { attempts: 3, lastError: "channel rejected: 422" }),
  ]);
  // The REAL acknowledgement the ack route performs for this guardian.
  const { acknowledgeSafetyNoticeForRecipient } = await import("@/server/services/safety/delivery");
  const res = await acknowledgeSafetyNoticeForRecipient(db, { tenantId: T, reviewId, recipientId: "ppl-p3-g1" });
  expect(res.acknowledgedAt).not.toBeNull();
  ackAt = res.acknowledgedAt!.toISOString();
  const { sealSession } = await import("@/lib/auth/cookie-crypto");
  asGuardian = await sealSession({ userId: "ppl-p3-g1", role: "parent", tenantId: T });
}, 120_000);

describe("D01 safety probe v3 — the notice after a real acknowledgement", () => {
  it("shows the done state from the server's acknowledged_at only (no control), with the instant on <time dateTime>", async () => {
    currentCookie = asGuardian;
    const html = await render(reviewId);
    expect(html).toContain('data-testid="safety-notice-ack-done"');
    expect(html).not.toContain('data-testid="safety-notice-ack"');
    expect(html).toContain(`<time dateTime="${ackAt}" data-testid="safety-notice-ack-done-time" data-zone="utc">`);
    expect(html).not.toContain("{when}");
  });

  // The verifier's probe (D01-safety-verify-3.md §4 F-2), restored verbatim
  // as the regression: the delivered email keeps "We reached you by email"
  // and the failed sms is never "You confirmed … (text message)".
  it("keeps the delivery FACTS on the 'How we reached you' lines after the acknowledgement", async () => {
    currentCookie = asGuardian;
    const html = await render(reviewId);
    expect(html).toContain(esc(notice.deliveredVia.replace("{channel}", notice.channel.email)));
    expect(html).not.toContain(esc(notice.stateAcknowledged.replace("{channel}", notice.channel.sms)));
  });

  it("states the failed sms as 'could not reach you' (a fact, not its diagnostic) and the acknowledgement once, in the done box", async () => {
    currentCookie = asGuardian;
    const html = await render(reviewId);
    expect(html).toContain(esc(notice.stateFailed.replace("{channel}", notice.channel.sms)));
    expect(html).toContain('data-status="delivered"');
    expect(html).toContain('data-status="failed"');
    expect(html).not.toContain('data-status="acknowledged"');
    expect(html).not.toContain(esc(notice.stateAcknowledged.replace("{channel}", notice.channel.email)));
    expect(html.split('data-testid="safety-notice-ack-done"')).toHaveLength(2);
  });

  it("still never leaks the row's diagnostic, subject, body or reason after the acknowledgement", async () => {
    currentCookie = asGuardian;
    const html = await render(reviewId);
    expect(html).not.toContain("channel rejected");
    expect(html).not.toContain("pm-1");
    expect(html).toContain(esc(notice.title.replace("{learner}", "Cam Adeyemi")));
  });
});
