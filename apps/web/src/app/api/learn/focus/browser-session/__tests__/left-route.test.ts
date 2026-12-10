/**
 * A-1: POST /api/learn/focus/browser-session/:id/left and reconcile clear.
 *
 * Drives the real route handlers against a migrated PGlite database:
 *  - matching browserContextId on an active session records leftAt without settling
 *  - mismatched browserContextId answers 200 and writes nothing
 *  - settled session answers 200 and writes nothing
 *  - a later same-context reconcile clears leftAt; a mismatched-context reconcile does not
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { DEFAULT_FOCUS_POLICY } from "@aivo/focus-contract";
import type { Db } from "@/server/db/client";
import type { Actor } from "@/server/core/rbac";
import * as s from "@/server/db/schema";

const authState = vi.hoisted(() => ({
  actor: { id: "liam", role: "learner", tenantId: "t-default" } as Actor,
}));

vi.mock("@/server/core/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/core/http")>();
  return {
    ...actual,
    authorize: vi.fn(async () => ({ actor: authState.actor })),
  };
});

import { POST as leftPost } from "../[id]/left/route";
import { POST as reconcilePost } from "../[id]/reconcile/route";
import { applyFocusAddonLifecycle } from "@/server/services/billing/focusAddons";
import { upsertParentFocusPolicy } from "@/server/services/focus/policy";
import { setFocusRolloutOverrideLoader } from "@/server/services/focus/sessions";
import {
  listBrowserFocusSessionsForGuardian,
  releaseBrowserFocusSessionAsGuardian,
  startBrowserFocusSession,
} from "@/server/services/focus/browserSessions";

let db: Db;
let T: string;
let learner: Actor;
let parent: Actor;

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-focus-left-route-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("@/server/db/client");
  const { DEFAULT_TENANT_ID } = await import("@/server/core/rbac");
  db = await getDb();
  T = DEFAULT_TENANT_ID;
  learner = { id: "liam", role: "learner", tenantId: T };
  parent = { id: "ppl-sarah", role: "parent", tenantId: T };
  authState.actor = learner;
}, 120_000);

beforeEach(async () => {
  setFocusRolloutOverrideLoader(async () => ({ focusSessions: true, focusSessionV2Protocol: true }));
  await applyFocusAddonLifecycle(db, T, {
    learnerId: "liam",
    addOnId: "focus",
    status: "active",
    origin: "stripe",
    externalRef: "sub_left_route",
    currentPeriodEnd: null,
    graceExpiresAt: null,
    cancelAtPeriodEnd: false,
    catalogVersion: "v",
    effectiveAt: new Date().toISOString(),
  });
  await upsertParentFocusPolicy(db, parent, "liam", {
    ...DEFAULT_FOCUS_POLICY,
    enabled: true,
    protectedSessionTypes: ["tutor_lesson"],
    browserLessonLock: "strict",
  });
});

afterEach(() => {
  setFocusRolloutOverrideLoader(null);
});

async function startSession(ctx = `ctx-left-${Math.random().toString(36).slice(2)}`) {
  const res = await startBrowserFocusSession(db, learner, {
    learnerId: "liam",
    operationId: `op-left-${Math.random().toString(36).slice(2)}`,
    browserContextId: ctx,
    sessionType: "tutor_lesson",
    sessionRef: "opaque-lesson-left",
  });
  if ("error" in res) throw new Error(res.error);
  return res.session;
}

describe("POST /api/learn/focus/browser-session/:id/left", () => {
  it("records leftAt on an active session without settling, and same-context reconcile clears it", async () => {
    const session = await startSession("ctx-match-0001");

    const leftRes = await leftPost(
      new Request(`http://localhost/api/learn/focus/browser-session/${session.id}/left`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ learnerId: "liam", browserContextId: "ctx-match-0001" }),
      }),
      { params: Promise.resolve({ id: session.id }) },
    );
    expect(leftRes.status).toBe(200);
    const leftJson = (await leftRes.json()) as {
      status: string;
      data: { recorded: boolean; session: { state: string; leftAt: string | null } };
    };
    expect(leftJson.status).toBe("success");
    expect(leftJson.data.recorded).toBe(true);
    expect(leftJson.data.session.state).toBe("active");
    expect(leftJson.data.session.leftAt).toBeTruthy();

    // Verify guardian listing observes leftAt while the session stays active.
    const listedAfterLeft = await listBrowserFocusSessionsForGuardian(db, T, "liam");
    const activeRow = listedAfterLeft.active.find((r) => r.id === session.id);
    expect(activeRow?.leftAt).toBe(leftJson.data.session.leftAt);

    // Mismatched context reconcile does not clear leftAt.
    const mismatchReconcile = await reconcilePost(
      new Request(`http://localhost/api/learn/focus/browser-session/${session.id}/reconcile`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ learnerId: "liam", browserContextId: "ctx-other-9999" }),
      }),
      { params: Promise.resolve({ id: session.id }) },
    );
    expect(mismatchReconcile.status).toBe(200);
    const mismatchJson = (await mismatchReconcile.json()) as {
      data: { session: { leftAt: string | null } };
    };
    expect(mismatchJson.data.session.leftAt).toBe(leftJson.data.session.leftAt);

    // Same-context reconcile clears leftAt.
    const returnedRes = await reconcilePost(
      new Request(`http://localhost/api/learn/focus/browser-session/${session.id}/reconcile`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ learnerId: "liam", browserContextId: "ctx-match-0001" }),
      }),
      { params: Promise.resolve({ id: session.id }) },
    );
    expect(returnedRes.status).toBe(200);
    const returnedJson = (await returnedRes.json()) as {
      data: { session: { state: string; leftAt: string | null } };
    };
    expect(returnedJson.data.session.state).toBe("active");
    expect(returnedJson.data.session.leftAt).toBeNull();

    const listedAfterReturn = await listBrowserFocusSessionsForGuardian(db, T, "liam");
    expect(listedAfterReturn.active.find((r) => r.id === session.id)?.leftAt).toBeNull();
  });

  it("ignores a mismatched browser context with HTTP 200 and no write", async () => {
    const session = await startSession("ctx-owner-0002");
    const beforeAudits = await db
      .select()
      .from(s.auditEvents)
      .where(
        and(
          eq(s.auditEvents.action, "focus_browser_session_left"),
          eq(s.auditEvents.resource, `learner/liam/browser-focus/${session.id}`),
        ),
      );

    const res = await leftPost(
      new Request(`http://localhost/api/learn/focus/browser-session/${session.id}/left`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ learnerId: "liam", browserContextId: "ctx-wrong-0002" }),
      }),
      { params: Promise.resolve({ id: session.id }) },
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { data: { recorded: boolean; session: { leftAt: string | null } } };
    expect(json.data.recorded).toBe(false);
    expect(json.data.session.leftAt).toBeNull();

    const afterAudits = await db
      .select()
      .from(s.auditEvents)
      .where(
        and(
          eq(s.auditEvents.action, "focus_browser_session_left"),
          eq(s.auditEvents.resource, `learner/liam/browser-focus/${session.id}`),
        ),
      );
    expect(afterAudits).toHaveLength(beforeAudits.length);
  });

  it("ignores an already-settled session with HTTP 200 and no write", async () => {
    const session = await startSession("ctx-settled-0003");
    await releaseBrowserFocusSessionAsGuardian(db, parent, { learnerId: "liam", id: session.id });

    const res = await leftPost(
      new Request(`http://localhost/api/learn/focus/browser-session/${session.id}/left`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ learnerId: "liam", browserContextId: "ctx-settled-0003" }),
      }),
      { params: Promise.resolve({ id: session.id }) },
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { data: { recorded: boolean; session: { state: string; leftAt: string | null } } };
    expect(json.data.recorded).toBe(false);
    expect(json.data.session.state).toBe("settled");
    expect(json.data.session.leftAt).toBeNull();

    const afterAudits = await db
      .select()
      .from(s.auditEvents)
      .where(
        and(
          eq(s.auditEvents.action, "focus_browser_session_left"),
          eq(s.auditEvents.resource, `learner/liam/browser-focus/${session.id}`),
        ),
      );
    expect(afterAudits).toHaveLength(0);
  });
});
