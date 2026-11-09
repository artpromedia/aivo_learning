/**
 * Lesson Lock session state machine: locked → completed / overridden /
 * expired. Covers idempotent starts, supersession, passcode + admin override
 * paths (including audited denials), lazy expiry via maxSessionMinutes, and
 * the audit trail every transition leaves.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { PolicyConfig, upsertPolicy } from "../services/devices/policy";
import {
  startLockSession, completeLockSession, overrideLockSession,
  activeLockSession, listLockSessions,
} from "../services/devices/lock-sessions";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
let db: Db;
let pad: s.DeviceRow;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  // Use the un-pooled offline device so the seeded 'locked' session on Maya's
  // Pad doesn't interfere with per-test state.
  [pad] = await db.select().from(s.devices).where(eq(s.devices.serial, "AIVO-0x39c4"));
});

const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));

describe("start", () => {
  it("creates a locked session with the policy's expiry and audits it", async () => {
    const { session, created } = await startLockSession(db, pad, { learnerId: "noah", lessonRef: "lesson-a" });
    expect(created).toBe(true);
    expect(session.state).toBe("locked");
    expect(session.expiresAt).not.toBeNull(); // seeded fleet policy: 45 min cap
    expect((await audits("lock_session_start")).length).toBe(1);
  });

  it("is idempotent per lessonRef and supersedes a stale lock from another lesson", async () => {
    const first = await startLockSession(db, pad, { learnerId: "noah", lessonRef: "lesson-a" });
    const again = await startLockSession(db, pad, { learnerId: "noah", lessonRef: "lesson-a" });
    expect(again.created).toBe(false);
    expect(again.session.id).toBe(first.session.id);

    const next = await startLockSession(db, pad, { learnerId: "noah", lessonRef: "lesson-b" });
    expect(next.created).toBe(true);
    const [old] = await db.select().from(s.lockSessions).where(eq(s.lockSessions.id, first.session.id));
    expect(old.state).toBe("expired"); // superseded — at most one active lock per device
    expect((await activeLockSession(db, pad))!.id).toBe(next.session.id);
  });
});

describe("complete", () => {
  it("locked → completed unlocks and audits; repeat completes are honest no-ops", async () => {
    const { session } = await startLockSession(db, pad, { learnerId: "noah", lessonRef: "lesson-a" });
    const done = await completeLockSession(db, pad, session.id);
    expect("session" in done && done.session.state).toBe("completed");
    expect("session" in done && done.session.endedAt).not.toBeNull();
    expect(await activeLockSession(db, pad)).toBeNull();
    expect((await audits("lock_session_complete")).length).toBe(1);
    const repeat = await completeLockSession(db, pad, session.id);
    expect("session" in repeat && repeat.session.state).toBe("completed");
    expect((await audits("lock_session_complete")).length).toBe(1); // no double audit
  });

  it("unknown session → NOT_FOUND; overridden session cannot be completed", async () => {
    expect(await completeLockSession(db, pad, "nope")).toEqual({ error: "NOT_FOUND" });
    const { session } = await startLockSession(db, pad, { learnerId: "noah", lessonRef: "lesson-a" });
    await overrideLockSession(db, pad, session.id, { actor: admin });
    expect(await completeLockSession(db, pad, session.id)).toEqual({ error: "NOT_LOCKED" });
  });
});

describe("override", () => {
  it("a device:manage actor unlocks without a passcode, recorded as the actor", async () => {
    const { session } = await startLockSession(db, pad, { learnerId: "noah", lessonRef: "lesson-a" });
    const res = await overrideLockSession(db, pad, session.id, { actor: admin });
    expect("session" in res && res.session.state).toBe("overridden");
    expect("session" in res && res.session.overriddenBy).toBe(admin.id);
    expect((await audits("lock_session_override")).length).toBe(1);
  });

  it("the device path needs the policy exitPasscode; wrong codes are audited denials", async () => {
    const { session } = await startLockSession(db, pad, { learnerId: "noah", lessonRef: "lesson-a" });
    const bad = await overrideLockSession(db, pad, session.id, { passcode: "0000" });
    expect(bad).toEqual({ error: "FORBIDDEN" });
    const denied = await audits("lock_session_override");
    expect(denied.length).toBe(1);
    expect(denied[0].outcome).toBe("Blocked");

    const good = await overrideLockSession(db, pad, session.id, { passcode: "2468" }); // seeded passcode
    expect("session" in good && good.session.state).toBe("overridden");
    expect("session" in good && good.session.overriddenBy).toBe("passcode");
  });

  it("passcode override is refused when the policy disallows teacher override", async () => {
    await upsertPolicy(db, admin, "fleet", PolicyConfig.parse({
      kiosk: { enabled: true, exitPasscode: "2468" },
      lessonLock: { enabled: true, allowTeacherOverride: false },
    }));
    const { session } = await startLockSession(db, pad, { learnerId: "noah", lessonRef: "lesson-a" });
    expect(await overrideLockSession(db, pad, session.id, { passcode: "2468" })).toEqual({ error: "FORBIDDEN" });
  });
});

describe("expiry (maxSessionMinutes)", () => {
  it("an overdue locked session expires lazily on read and no longer holds the lock", async () => {
    const { session } = await startLockSession(db, pad, { learnerId: "noah", lessonRef: "lesson-a" });
    await db
      .update(s.lockSessions)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(s.lockSessions.id, session.id));
    expect(await activeLockSession(db, pad)).toBeNull();
    const [row] = await db.select().from(s.lockSessions).where(eq(s.lockSessions.id, session.id));
    expect(row.state).toBe("expired");
    expect(row.endedAt).not.toBeNull();
    expect((await audits("lock_session_expired")).length).toBe(1);
    // Terminal: an expired session can't be completed or overridden.
    expect(await completeLockSession(db, pad, session.id)).toEqual({ error: "NOT_LOCKED" });
    expect(await overrideLockSession(db, pad, session.id, { actor: admin })).toEqual({ error: "NOT_LOCKED" });
  });

  it("no cap in policy → no expiresAt", async () => {
    await upsertPolicy(db, admin, "fleet", PolicyConfig.parse({ lessonLock: { enabled: true, maxSessionMinutes: null } }));
    const { session } = await startLockSession(db, pad, { learnerId: "noah", lessonRef: "lesson-a" });
    expect(session.expiresAt).toBeNull();
  });
});

describe("admin activity feed", () => {
  it("lists tenant sessions newest-first with expiry applied", async () => {
    const all = await listLockSessions(db, admin);
    expect(all.length).toBeGreaterThanOrEqual(2); // seeded completed + locked
    const states = new Set(all.map((s2) => s2.state));
    expect(states.has("completed")).toBe(true);
    expect(states.has("locked")).toBe(true);
    for (let i = 1; i < all.length; i++) {
      expect(new Date(all[i - 1].startedAt).getTime()).toBeGreaterThanOrEqual(new Date(all[i].startedAt).getTime());
    }
  });
});
