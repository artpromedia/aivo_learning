/**
 * C07 verification round 5 — adversarial probes against the MOUNTED routes
 * on real Postgres (`AIVO_TEST_DATABASE_URL`, skip cleanly when unset).
 *
 *   R1. "Authority changed before the decision" — the IN-FLIGHT variant.
 *       The decision route claims (fix 1) that the learner's plan rows are
 *       held `FOR SHARE` BEFORE decision authority is resolved, so a rights
 *       transfer (`routes/plans.ts` UPDATEs the plan row) that is still
 *       uncommitted when the guardian's grant arrives makes the grant WAIT
 *       and then read the transferred state. The executed test for this
 *       requirement (`consents-reference-binding.test.ts`, "rights
 *       transferred before the decision") commits the transfer first, so
 *       the lock-based claim itself was never exercised. Here the transfer
 *       is held open, the guardian's grant on a plan-bound AND a plan-less
 *       consent must block on the transferring backend (asserted by pid, so
 *       another worker's lock wait cannot satisfy it), and once the transfer
 *       commits both grants must answer 403 `CONSENT_DECISION_DENIED`
 *       (verbatim, no plan id / no "transfer" on the wire), write nothing,
 *       and leave the eligible student able to decide.
 *   R2. Replay under concurrency: two simultaneous grants of the SAME
 *       consent must yield exactly one 200 and one 409 `already_decided`,
 *       exactly one `iep.consent.decided` outbox event and one decided row —
 *       the consent row `FOR UPDATE` is the only thing serializing them.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { learners, spedConsents, spedIepPlans, spedOutbox } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { signJWT } from "@aivo/security";
import { CONSENT_REFUSALS } from "../../lib/consent-binding.js";
import { createDraftVersion, seedIdentity, setupTestStack, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

async function requestConsent(s: TestStack, token: string, learnerId: string, payload: Record<string, unknown>) {
  const res = await s.app.inject({ method: "POST", url: `/api/iep/learners/${learnerId}/consents`, headers: auth(token), payload });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id as string;
}

function decide(s: TestStack, token: string, consentId: string, decision: "granted" | "declined") {
  return s.app.inject({ method: "POST", url: `/api/iep/consents/${consentId}/decision`, headers: auth(token), payload: { decision } });
}

async function decidedEvents(s: TestStack, consentId: string) {
  const rows = await s.db.select().from(spedOutbox).where(eq(spedOutbox.eventType, EVENTS.IEP_CONSENT_DECIDED));
  return rows.map((r) => (r.envelope as { payload?: { consentId?: string; decision?: string } }).payload ?? {}).filter((p) => p.consentId === consentId);
}

async function studentToken(s: TestStack, learnerId: string): Promise<string> {
  const [row] = await s.db.select({ userId: learners.userId, tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId));
  expect(row?.userId).toBeTruthy();
  return signJWT({ sub: row!.userId!, tenantId: row!.tenantId, role: "LEARNER" }, "30m");
}

/** How many backends are currently blocked by backend `pid` (this fixture's own in-flight writer). */
async function blockedBy(s: TestStack, pid: number): Promise<number> {
  const rows = await s.db.execute(sql`SELECT count(*)::int AS n FROM pg_stat_activity WHERE ${pid} = ANY(pg_blocking_pids(pid))`);
  return Number((rows as unknown as { n: number }[])[0]?.n ?? 0);
}

async function waitFor(predicate: () => Promise<boolean>, label: string): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    if (await predicate()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`timed out waiting for: ${label}`);
}

/** Exactly the row write `routes/plans.ts` makes for a rights transfer, held open (uncommitted) until released. */
function holdRightsTransfer(s: TestStack, planId: string) {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let started!: (pid: number) => void;
  const pid = new Promise<number>((resolve) => (started = resolve));
  const tx = s.db.transaction(async (tx) => {
    const pidRows = await tx.execute(sql`SELECT pg_backend_pid()::int AS pid`);
    await tx.update(spedIepPlans).set({ rightsTransferredAt: new Date(), updatedAt: new Date() }).where(eq(spedIepPlans.id, planId));
    started(Number((pidRows as unknown as { pid: number }[])[0]!.pid));
    await held;
  });
  return { pid, release: async () => { release(); await tx; } };
}

describe("C07 probe (verify 5) — decision authority is re-resolved under the plan-row lock", () => {
  it("R1: a rights transfer IN FLIGHT makes the guardian's grant wait (plan-bound and plan-less consent alike) and then refuses it verbatim; nothing written; the eligible student decides", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db, { app: s.app });
    const planId = identity.planId!;
    const versionId = await createDraftVersion(s.app, identity.caseManager.token, planId);
    const planBound = await requestConsent(s, identity.caseManager.token, identity.learnerId, { kind: "amendment", consentText: "Plan-bound.", planId, versionId });
    const planless = await requestConsent(s, identity.caseManager.token, identity.learnerId, { kind: "records_release", consentText: "Plan-less." });

    const transfer = holdRightsTransfer(s, planId);
    const transferPid = await transfer.pid;

    let settled = 0;
    const grantBound = decide(s, identity.guardian.token, planBound, "granted").finally(() => (settled += 1));
    await waitFor(async () => (await blockedBy(s, transferPid)) >= 1, "guardian's grant on the plan-bound consent blocked by the in-flight rights transfer");
    const grantPlanless = decide(s, identity.guardian.token, planless, "granted").finally(() => (settled += 1));
    await waitFor(async () => (await blockedBy(s, transferPid)) >= 2, "guardian's grant on the plan-less consent blocked by the in-flight rights transfer");
    // Neither decision settled while the transfer is uncommitted; both rows are still pending.
    expect(settled).toBe(0);
    const pendingStates = await s.db.select({ id: spedConsents.id, state: spedConsents.state }).from(spedConsents).where(eq(spedConsents.learnerId, identity.learnerId));
    expect(pendingStates.map((r) => r.state)).toEqual(["pending", "pending"]);

    await transfer.release();
    const [resBound, resPlanless] = await Promise.all([grantBound, grantPlanless]);
    for (const denied of [resBound, resPlanless]) {
      expect(denied.statusCode, denied.body).toBe(403);
      expect(denied.json()).toEqual({ error: CONSENT_REFUSALS.CONSENT_DECISION_DENIED.message, code: "CONSENT_DECISION_DENIED" });
      expect(denied.body).not.toContain(planId);
      expect(denied.body).not.toContain("transfer");
    }
    expect(resBound.body).toBe(resPlanless.body);
    const after = await s.db.select({ id: spedConsents.id, state: spedConsents.state, decidedAt: spedConsents.decidedAt }).from(spedConsents).where(eq(spedConsents.learnerId, identity.learnerId));
    expect(after.map((r) => [r.state, r.decidedAt])).toEqual([["pending", null], ["pending", null]]);
    expect(await decidedEvents(s, planBound)).toHaveLength(0);
    expect(await decidedEvents(s, planless)).toHaveLength(0);

    // Decision authority now belongs to the eligible student — plan-bound and plan-less alike.
    const student = await studentToken(s, identity.learnerId);
    const studentBound = await decide(s, student, planBound, "granted");
    expect(studentBound.statusCode, studentBound.body).toBe(200);
    expect(studentBound.json().state).toBe("granted");
    const studentPlanless = await decide(s, student, planless, "declined");
    expect(studentPlanless.statusCode, studentPlanless.body).toBe(200);
    expect(studentPlanless.json().state).toBe("declined");
    expect(await decidedEvents(s, planBound)).toHaveLength(1);
    expect(await decidedEvents(s, planless)).toHaveLength(1);
  }, 90_000);

  it("R2: two simultaneous grants of the same consent — exactly one 200, one 409 already_decided, one decided event, one decided row", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db, { app: s.app });
    const consentId = await requestConsent(s, identity.caseManager.token, identity.learnerId, { kind: "initial_services", consentText: "Begin services.", planId: identity.planId! });

    const [a, b] = await Promise.all([decide(s, identity.guardian.token, consentId, "granted"), decide(s, identity.guardian.token, consentId, "declined")]);
    const statuses = [a.statusCode, b.statusCode].sort((x, y) => x - y);
    expect(statuses, `${a.body} | ${b.body}`).toEqual([200, 409]);
    const loser = a.statusCode === 409 ? a : b;
    const winner = a.statusCode === 200 ? a : b;
    expect(loser.json().code).toBe("already_decided");
    const [row] = await s.db.select({ state: spedConsents.state }).from(spedConsents).where(eq(spedConsents.id, consentId));
    expect(row!.state).toBe(winner.json().state);
    expect(["granted", "declined"]).toContain(row!.state);
    const events = await decidedEvents(s, consentId);
    expect(events).toHaveLength(1);
    expect(events[0]!.decision).toBe(row!.state);
  }, 90_000);
});
