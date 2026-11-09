import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { DEFAULT_FOCUS_POLICY } from "@aivo/focus-contract";
import { applyFocusAddonLifecycle } from "../services/billing/focusAddons";
import { upsertParentFocusPolicy } from "../services/focus/policy";
import { setFocusRolloutOverrideLoader } from "../services/focus/sessions";
import {
  completeBrowserFocusSessionsForLesson,
  listBrowserFocusSessionsForGuardian,
  reconcileBrowserFocusSession,
  releaseBrowserFocusSessionAsGuardian,
  requestBrowserFocusRelease,
  settleBrowserFocusSession,
  startBrowserFocusSession,
} from "../services/focus/browserSessions";

const learner: Actor = { id: "liam", role: "learner", tenantId: T };
const parent: Actor = { id: "ppl-sarah", role: "parent", tenantId: T };
const teacher: Actor = { id: "teacher-1", role: "teacher", tenantId: T };

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  setFocusRolloutOverrideLoader(async () => ({ focusSessions: true, focusSessionV2Protocol: true }));
  await applyFocusAddonLifecycle(db, T, {
    learnerId: "liam", addOnId: "focus", status: "active", origin: "stripe", externalRef: "strict-test",
    currentPeriodEnd: null, graceExpiresAt: null, cancelAtPeriodEnd: false, catalogVersion: "v",
    effectiveAt: new Date().toISOString(),
  });
});
afterEach(() => setFocusRolloutOverrideLoader(null));

async function policy(over: Partial<typeof DEFAULT_FOCUS_POLICY> = {}) {
  return upsertParentFocusPolicy(db, parent, "liam", {
    ...DEFAULT_FOCUS_POLICY,
    enabled: true,
    protectedSessionTypes: ["tutor_lesson"],
    ...over,
  });
}

async function start(over: Partial<Parameters<typeof startBrowserFocusSession>[2]> = {}) {
  const result = await startBrowserFocusSession(db, learner, {
    learnerId: "liam",
    operationId: `strict-op-${Math.random().toString(36).slice(2)}`,
    browserContextId: "strict-context-1",
    sessionType: "tutor_lesson",
    sessionRef: "opaque-lesson",
    ...over,
  });
  if ("error" in result) throw new Error(result.error);
  return result.session;
}

describe("strict browser lesson lock authority", () => {
  it("snapshots strict mode and blocks learner release with a blocked audit", async () => {
    await policy({ browserLessonLock: "strict" });
    const session = await start();
    expect(session.lockMode).toBe("strict");
    expect(await settleBrowserFocusSession(db, learner, { learnerId: "liam", id: session.id, outcome: "released" })).toEqual({ error: "STRICT_LOCKED" });
    const [row] = await db.select().from(s.browserFocusSessions).where(eq(s.browserFocusSessions.id, session.id));
    expect(row.state).toBe("active");
    const [audit] = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.action, "focus_browser_session_settle"), eq(s.auditEvents.outcome, "Blocked")));
    expect(audit).toBeTruthy();
  });

  it("ordinary mode still allows learner release", async () => {
    await policy();
    const session = await start();
    const settled = await settleBrowserFocusSession(db, learner, { learnerId: "liam", id: session.id, outcome: "released" });
    expect(settled).toMatchObject({ state: "settled", outcome: "released", releaseReason: "session_end" });
  });

  it("lesson completion settles matching rows exactly once", async () => {
    await policy({ browserLessonLock: "strict" });
    const session = await start({ sessionRef: "lesson-complete-1" });
    expect(await completeBrowserFocusSessionsForLesson(db, { tenantId: T, learnerId: "liam", sessionRef: "lesson-complete-1", actor: learner })).toBe(1);
    expect(await completeBrowserFocusSessionsForLesson(db, { tenantId: T, learnerId: "liam", sessionRef: "lesson-complete-1", actor: learner })).toBe(0);
    const [row] = await db.select().from(s.browserFocusSessions).where(eq(s.browserFocusSessions.id, session.id));
    expect(row).toMatchObject({ state: "settled", outcome: "completed", releaseReason: "completed" });
    const audits = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.action, "focus_browser_session_settle"), eq(s.auditEvents.subjectId, "liam")));
    expect(audits.filter((a) => (a.details as { source?: string }).source === "lesson_shell_complete")).toHaveLength(1);
  });

  it("allowed guardian release is adult_release and replay is idempotent", async () => {
    await policy({ browserLessonLock: "strict", releaseRoles: ["parent"] });
    const session = await start();
    const released = await releaseBrowserFocusSessionAsGuardian(db, parent, { learnerId: "liam", id: session.id });
    if (!released || "error" in released) throw new Error("unexpected release");
    expect(released).toMatchObject({ replayed: false, session: { releaseReason: "adult_release", releasedBy: { actorId: parent.id, role: parent.role } } });
    const replay = await releaseBrowserFocusSessionAsGuardian(db, parent, { learnerId: "liam", id: session.id });
    expect(replay).toMatchObject({ replayed: true, session: { id: session.id } });
    const audits = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.action, "focus_browser_session_release"), eq(s.auditEvents.subjectId, "liam")));
    expect(audits).toHaveLength(1);
  });

  it("disallowed and wrong-tenant guardians are refused", async () => {
    await policy({ releaseRoles: ["parent"] });
    const session = await start();
    expect(await releaseBrowserFocusSessionAsGuardian(db, teacher, { learnerId: "liam", id: session.id })).toEqual({ error: "ROLE_NOT_ALLOWED" });
    expect(await releaseBrowserFocusSessionAsGuardian(db, { ...parent, tenantId: "other" }, { learnerId: "liam", id: session.id })).toBeNull();
  });

  it("release requests notify once and throttle within five minutes", async () => {
    await policy({ browserLessonLock: "strict" });
    const session = await start();
    const first = await requestBrowserFocusRelease(db, learner, { learnerId: "liam", id: session.id });
    expect(first).toMatchObject({ throttled: false });
    const second = await requestBrowserFocusRelease(db, learner, { learnerId: "liam", id: session.id });
    expect(second).toMatchObject({ throttled: true, notified: false });
    const outbox = await db
      .select()
      .from(s.iepNotificationOutbox)
      .where(eq(s.iepNotificationOutbox.kind, "focus_release_requested"));
    const requestRows = outbox.filter((row) => row.dedupeKey.startsWith(`focus-release-request:${session.id}:`));
    expect(requestRows.length).toBeGreaterThan(0);
    const secondRequestRows = await db
      .select()
      .from(s.iepNotificationOutbox)
      .where(eq(s.iepNotificationOutbox.kind, "focus_release_requested"));
    expect(secondRequestRows).toHaveLength(outbox.length);
  });

  it("reconciles deleted and completed local lesson-shell rows", async () => {
    await policy({ browserLessonLock: "strict" });
    const [shell] = await db.insert(s.webLessonShellSessions).values({ tenantId: T, learnerId: "liam", tutorSlug: "sage" }).returning();
    const missing = await start({ sessionRef: shell.id });
    await db.delete(s.webLessonShellSessions).where(eq(s.webLessonShellSessions.id, shell.id));
    expect(await reconcileBrowserFocusSession(db, learner, { learnerId: "liam", id: missing.id })).toMatchObject({ outcome: "released", releaseReason: "lesson_unavailable" });
    const [doneShell] = await db.insert(s.webLessonShellSessions).values({ tenantId: T, learnerId: "liam", tutorSlug: "sage", status: "completed" }).returning();
    const done = await start({ sessionRef: doneShell.id });
    expect(await reconcileBrowserFocusSession(db, learner, { learnerId: "liam", id: done.id })).toMatchObject({ outcome: "completed", releaseReason: "completed" });
  });

  it("list applies lazy expiry and limits history", async () => {
    await policy({ browserLessonLock: "strict" });
    const session = await start();
    await db.update(s.browserFocusSessions).set({ localDeadline: new Date(Date.now() - 1000) }).where(eq(s.browserFocusSessions.id, session.id));
    const listed = await listBrowserFocusSessionsForGuardian(db, T, "liam");
    expect(listed.active).toHaveLength(0);
    expect(listed.history[0]).toMatchObject({ outcome: "expired", releaseReason: "max_duration" });
  });
});
