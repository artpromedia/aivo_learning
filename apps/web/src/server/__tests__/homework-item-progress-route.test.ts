/**
 * Aivo redesign W3 — per-item homework journey progress routes
 * (/api/homework/assignments/:assignmentId/items[...]).
 *
 * Drives the REAL route handlers against an isolated PGlite store:
 *  - learner-self read/write round-trip (server applies the shared
 *    @aivo/lesson-shell nextItemState reducer over the stored row);
 *  - transitions assert what the reducer ACTUALLY does (e.g. `checked` on a
 *    fresh row lands "tried" directly — no phantom "seen" hop);
 *  - cross-learner access 404s (F-15 — existence stays hidden);
 *  - hintStep is monotonic (a lower report never lowers it);
 *  - arbitrary state injection is impossible (the API accepts events, not
 *    states) and GET never fabricates default rows.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined; // aivo_session for the acting user
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const A1 = "hw-assign-1";
const BASE = (assignmentId: string) => `http://localhost/api/homework/assignments/${assignmentId}`;

async function json(res: Response) {
  return res.json() as Promise<{ status: string; data?: unknown; error?: { code: string } }>;
}

type ItemWire = { itemIndex: number; state: string; hintStep: number; updatedAt: string };

async function getItems(assignmentId: string, learnerId: string) {
  const { GET } = await import("../../app/api/homework/assignments/[assignmentId]/items/route");
  return GET(new Request(`${BASE(assignmentId)}/items?learnerId=${encodeURIComponent(learnerId)}`), {
    params: Promise.resolve({ assignmentId }),
  });
}

async function postEvent(assignmentId: string, itemIndex: number | string, body: unknown) {
  const { POST } = await import(
    "../../app/api/homework/assignments/[assignmentId]/items/[itemIndex]/events/route"
  );
  return POST(
    new Request(`${BASE(assignmentId)}/items/${itemIndex}/events`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ assignmentId, itemIndex: String(itemIndex) }) },
  );
}

/** POST an event as the current session and return the updated item (asserting success). */
async function sendOk(assignmentId: string, itemIndex: number, learnerId: string, event: { type: string }, hintStep?: number) {
  const res = await postEvent(assignmentId, itemIndex, { learnerId, event, ...(hintStep !== undefined ? { hintStep } : {}) });
  const body = await json(res);
  expect(body.status).toBe("success");
  return (body.data as { item: ItemWire }).item;
}

let T: string;
let asLea: string; // learner "hw-lea"
let asMia: string; // a DIFFERENT learner
let asParent: string; // guardian of hw-lea
let asStranger: string; // parent guarding NEITHER learner

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-hwj-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values([
      { id: "hw-lea", tenantId: T, firstName: "Lea", lastName: "Stone", grade: "Grade 4", guardianIds: ["hw-parent"] },
      { id: "hw-mia", tenantId: T, firstName: "Mia", lastName: "Reyes", grade: "Grade 4", guardianIds: ["hw-parent"] },
    ])
    .onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  asLea = await sealSession({ userId: "hw-lea", role: "learner", tenantId: T });
  asMia = await sealSession({ userId: "hw-mia", role: "learner", tenantId: T });
  asParent = await sealSession({ userId: "hw-parent", role: "parent", tenantId: T });
  asStranger = await sealSession({ userId: "hw-stranger", role: "parent", tenantId: T });
}, 120_000);

describe("homework item progress — learner-self round-trip through the real reducer", () => {
  it("GET starts EMPTY — no default rows are fabricated", async () => {
    currentCookie = asLea;
    const res = await getItems(A1, "hw-lea");
    expect(res.status).toBe(200);
    expect((await json(res)).data).toEqual({ items: [] });
  });

  it("opened → seen → checked → tried, persisted and read back", async () => {
    currentCookie = asLea;
    let item = await sendOk(A1, 0, "hw-lea", { type: "opened" });
    expect(item).toMatchObject({ itemIndex: 0, state: "seen", hintStep: 0 });

    item = await sendOk(A1, 0, "hw-lea", { type: "checked" });
    expect(item.state).toBe("tried");

    const list = (await json(await getItems(A1, "hw-lea"))).data as { items: ItemWire[] };
    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({ itemIndex: 0, state: "tried", hintStep: 0 });
    expect(typeof list.items[0].updatedAt).toBe("string");
  });

  it("`checked` on a FRESH row lands 'tried' directly (the reducer never inserts a phantom 'seen')", async () => {
    currentCookie = asLea;
    const item = await sendOk(A1, 1, "hw-lea", { type: "checked" });
    expect(item.state).toBe("tried");
  });

  it("help/done/reopen/save transitions follow the reducer exactly", async () => {
    currentCookie = asLea;
    // help on a tried row → got_help; checked afterwards does NOT regress it.
    expect((await sendOk(A1, 1, "hw-lea", { type: "help_opened" })).state).toBe("got_help");
    expect((await sendOk(A1, 1, "hw-lea", { type: "checked" })).state).toBe("got_help");
    // done wins; help on a done row leaves it done; reopened drops it to tried.
    expect((await sendOk(A1, 1, "hw-lea", { type: "marked_done" })).state).toBe("done");
    expect((await sendOk(A1, 1, "hw-lea", { type: "help_opened" })).state).toBe("done");
    expect((await sendOk(A1, 1, "hw-lea", { type: "reopened" })).state).toBe("tried");
    // parking and coming back: saved_for_later, then opened re-opens as seen.
    expect((await sendOk(A1, 1, "hw-lea", { type: "saved_for_later" })).state).toBe("saved_for_later");
    expect((await sendOk(A1, 1, "hw-lea", { type: "opened" })).state).toBe("seen");
  });

  it("items come back ordered by itemIndex", async () => {
    currentCookie = asLea;
    await sendOk(A1, 3, "hw-lea", { type: "opened" });
    await sendOk(A1, 2, "hw-lea", { type: "opened" });
    const list = (await json(await getItems(A1, "hw-lea"))).data as { items: ItemWire[] };
    expect(list.items.map((i) => i.itemIndex)).toEqual([0, 1, 2, 3]);
  });

  it("hintStep is monotonic — a later, lower report never lowers it", async () => {
    currentCookie = asLea;
    expect((await sendOk(A1, 4, "hw-lea", { type: "help_opened" }, 3)).hintStep).toBe(3);
    expect((await sendOk(A1, 4, "hw-lea", { type: "help_opened" }, 1)).hintStep).toBe(3);
    expect((await sendOk(A1, 4, "hw-lea", { type: "opened" })).hintStep).toBe(3);
    expect((await sendOk(A1, 4, "hw-lea", { type: "help_opened" }, 7)).hintStep).toBe(7);
  });
});

describe("homework item progress — the API accepts events, never states", () => {
  it("rejects an unknown event type (a 'state name' is not an event)", async () => {
    currentCookie = asLea;
    const res = await postEvent(A1, 0, { learnerId: "hw-lea", event: { type: "done" } });
    expect(res.status).toBe(400);
    expect((await json(res)).error?.code).toBe("VALIDATION");
  });

  it("rejects an event smuggling a state field alongside its type", async () => {
    currentCookie = asLea;
    const res = await postEvent(A1, 0, { learnerId: "hw-lea", event: { type: "opened", state: "done" } });
    expect(res.status).toBe(400);
  });

  it("rejects an out-of-ladder hintStep and a bad itemIndex", async () => {
    currentCookie = asLea;
    expect((await postEvent(A1, 0, { learnerId: "hw-lea", event: { type: "opened" }, hintStep: 9 })).status).toBe(400);
    expect((await postEvent(A1, "-1", { learnerId: "hw-lea", event: { type: "opened" } })).status).toBe(400);
    expect((await postEvent(A1, "x", { learnerId: "hw-lea", event: { type: "opened" } })).status).toBe(400);
  });
});

describe("homework item progress — scope (F-15)", () => {
  it("a learner cannot READ another learner's items (404 — existence hidden)", async () => {
    currentCookie = asMia;
    const res = await getItems(A1, "hw-lea");
    expect(res.status).toBe(404);
    expect((await json(res)).error?.code).toBe("NOT_FOUND");
  });

  it("a learner cannot WRITE another learner's items (404 — existence hidden)", async () => {
    currentCookie = asMia;
    const res = await postEvent(A1, 0, { learnerId: "hw-lea", event: { type: "marked_done" } });
    expect(res.status).toBe(404);
    // …and the target row is untouched (item 0 stays "tried" from the round-trip above).
    currentCookie = asLea;
    const list = (await json(await getItems(A1, "hw-lea"))).data as { items: ItemWire[] };
    expect(list.items.find((i) => i.itemIndex === 0)?.state).toBe("tried");
  });

  it("a guardian reads their learner's items; a non-guardian parent 404s", async () => {
    currentCookie = asParent;
    const okRes = await getItems(A1, "hw-lea");
    expect(okRes.status).toBe(200);
    const list = (await json(okRes)).data as { items: ItemWire[] };
    expect(list.items.length).toBeGreaterThan(0);

    currentCookie = asStranger;
    expect((await getItems(A1, "hw-lea")).status).toBe(404);
  });

  it("an adult can NEVER write item progress — writes are learner-self only", async () => {
    currentCookie = asParent;
    const res = await postEvent(A1, 0, { learnerId: "hw-lea", event: { type: "marked_done" } });
    expect(res.status).toBe(403);
    expect((await json(res)).error?.code).toBe("FORBIDDEN");
  });

  it("GET requires learnerId; unauthenticated calls are 401", async () => {
    currentCookie = asLea;
    const { GET } = await import("../../app/api/homework/assignments/[assignmentId]/items/route");
    const res = await GET(new Request(`${BASE(A1)}/items`), { params: Promise.resolve({ assignmentId: A1 }) });
    expect(res.status).toBe(400);

    currentCookie = undefined;
    expect((await getItems(A1, "hw-lea")).status).toBe(401);
    expect((await postEvent(A1, 0, { learnerId: "hw-lea", event: { type: "opened" } })).status).toBe(401);
  });
});
