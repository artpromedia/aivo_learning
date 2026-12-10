/**
 * A-4 (D2): A new browser Focus start in the same tab context settles the open
 * session with outcome: "superseded" (never silently "released"), while adult
 * releases still write "released" / "adult_release" and the learner terminal
 * route in strict mode still answers HTTP 409 STRICT_LOCKED.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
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

import { POST as terminalPost } from "@/app/api/learn/focus/browser-session/[id]/terminal/route";
import { applyFocusAddonLifecycle } from "../../billing/focusAddons";
import { upsertParentFocusPolicy } from "../policy";
import { setFocusRolloutOverrideLoader } from "../sessions";
import {
  listBrowserFocusSessionsForGuardian,
  releaseBrowserFocusSessionAsGuardian,
  startBrowserFocusSession,
} from "../browserSessions";

let db: Db;
let T: string;
let learner: Actor;
let parent: Actor;

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-focus-supersede-${Date.now()}-${Math.random().toString(36).slice(2)}`,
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
    externalRef: "sub_supersede",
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
    releaseRoles: ["parent"],
  });
});

afterEach(() => {
  setFocusRolloutOverrideLoader(null);
});

describe("strict browser Focus supersede contract (A-4 / D2)", () => {
  it("a new start in the same tab over an open strict session settles the predecessor as superseded", async () => {
    const first = await startBrowserFocusSession(db, learner, {
      learnerId: "liam",
      operationId: `op-sup-1-${Math.random().toString(36).slice(2)}`,
      browserContextId: "ctx-supersede-1",
      sessionType: "tutor_lesson",
      sessionRef: "lesson-sup-1",
    });
    if ("error" in first) throw new Error(first.error);
    expect(first.session.lockMode).toBe("strict");

    const second = await startBrowserFocusSession(db, learner, {
      learnerId: "liam",
      operationId: `op-sup-2-${Math.random().toString(36).slice(2)}`,
      browserContextId: "ctx-supersede-1",
      sessionType: "tutor_lesson",
      sessionRef: "lesson-sup-2",
    });
    if ("error" in second) throw new Error(second.error);
    expect(second.session.state).toBe("active");
    expect(second.session.lockMode).toBe("strict");

    const [predecessor] = await db
      .select()
      .from(s.browserFocusSessions)
      .where(eq(s.browserFocusSessions.id, first.session.id));
    expect(predecessor).toMatchObject({
      state: "settled",
      outcome: "superseded",
      releaseReason: "session_end",
    });

    const listed = await listBrowserFocusSessionsForGuardian(db, T, "liam");
    expect(listed.history.find((row) => row.id === first.session.id)).toMatchObject({
      state: "settled",
      outcome: "superseded",
      releaseReason: "session_end",
    });
  });

  it("an adult release still writes outcome: released and releaseReason: adult_release", async () => {
    const started = await startBrowserFocusSession(db, learner, {
      learnerId: "liam",
      operationId: `op-adult-${Math.random().toString(36).slice(2)}`,
      browserContextId: "ctx-adult-release-1",
      sessionType: "tutor_lesson",
      sessionRef: "lesson-adult-1",
    });
    if ("error" in started) throw new Error(started.error);

    const released = await releaseBrowserFocusSessionAsGuardian(db, parent, {
      learnerId: "liam",
      id: started.session.id,
    });
    if (!released || "error" in released) throw new Error("unexpected release error");
    expect(released.session).toMatchObject({
      state: "settled",
      outcome: "released",
      releaseReason: "adult_release",
      releasedBy: { actorId: parent.id, role: parent.role },
    });
  });

  it("the learner terminal route in strict mode still answers HTTP 409 STRICT_LOCKED", async () => {
    const started = await startBrowserFocusSession(db, learner, {
      learnerId: "liam",
      operationId: `op-term-${Math.random().toString(36).slice(2)}`,
      browserContextId: "ctx-strict-term-1",
      sessionType: "tutor_lesson",
      sessionRef: "lesson-term-1",
    });
    if ("error" in started) throw new Error(started.error);

    const res = await terminalPost(
      new Request(`http://localhost/api/learn/focus/browser-session/${started.session.id}/terminal`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ learnerId: "liam", outcome: "released" }),
      }),
      { params: Promise.resolve({ id: started.session.id }) },
    );
    expect(res.status).toBe(409);
    const json = (await res.json()) as { status: string; error?: { code?: string } };
    expect(json.status).toBe("error");
    expect(json.error?.code).toBe("STRICT_LOCKED");
  });
});
