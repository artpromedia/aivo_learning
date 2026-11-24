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

type ItemWire = { itemIndex: number; state: string; hintStep: number; updatedAt: string; checks?: number };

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

describe("C1 — done is a self-report, never a try", () => {
  const A3 = "hw-assign-c1";

  it("five open → mark-done rows: five self-reports, zero tries, and reopening one gives seen", async () => {
    currentCookie = asLea;
    const { summarizeItems } = await import("@aivo/lesson-shell");
    for (let i = 0; i < 5; i += 1) {
      await sendOk(A3, i, "hw-lea", { type: "opened" });
      const done = await sendOk(A3, i, "hw-lea", { type: "marked_done" });
      expect(done).toMatchObject({ state: "done", checks: 0 });
    }
    const list = (await json(await getItems(A3, "hw-lea"))).data as { items: ItemWire[] };
    expect(list.items.map((i) => i.checks)).toEqual([0, 0, 0, 0, 0]);
    expect(summarizeItems(list.items as never, 5)).toMatchObject({ selfReportedDone: 5, done: 5, tried: 0 });
    // Un-doing a row that was never checked does not turn it into a try.
    expect(await sendOk(A3, 0, "hw-lea", { type: "reopened" })).toMatchObject({ state: "seen", checks: 0 });
  });

  it("a recorded check stays on record through done and reopen, with or without an event id", async () => {
    currentCookie = asLea;
    const { summarizeItems } = await import("@aivo/lesson-shell");
    // Item 5: checked without a client event id (sendOk sends none).
    await sendOk(A3, 5, "hw-lea", { type: "checked" });
    expect(await sendOk(A3, 5, "hw-lea", { type: "marked_done" })).toMatchObject({ state: "done", checks: 1 });
    // Item 6: checked with one, retried — the retry is not a second check.
    const body = { learnerId: "hw-lea", event: { type: "checked" }, clientEventId: "evt-c1-check-01" };
    await postEvent(A3, 6, body);
    const retried = (await json(await postEvent(A3, 6, body))).data as { item: ItemWire; ack: { replayed: boolean } };
    expect(retried.ack.replayed).toBe(true);
    expect(retried.item.checks).toBe(1);
    await sendOk(A3, 6, "hw-lea", { type: "marked_done" });

    const list = (await json(await getItems(A3, "hw-lea"))).data as { items: ItemWire[] };
    const rows = list.items.filter((i) => i.itemIndex >= 5);
    expect(rows.map((i) => [i.state, i.checks])).toEqual([["done", 1], ["done", 1]]);
    expect(summarizeItems(rows as never, 2)).toMatchObject({ selfReportedDone: 2, tried: 2 });
    expect((await sendOk(A3, 5, "hw-lea", { type: "reopened" })).state).toBe("tried");
  });
});

describe("B07 — event acknowledgements, replay and revisions", () => {
  const A2 = "hw-assign-b07";
  type Ack = { eventId: string | null; revision: number; state: string; replayed: boolean };
  async function send(itemIndex: number, body: Record<string, unknown>) {
    const res = await postEvent(A2, itemIndex, { learnerId: "hw-lea", ...body });
    return { status: res.status, body: await json(res) };
  }

  it("acknowledges each event with the revision it produced", async () => {
    currentCookie = asLea;
    const a = await send(0, { event: { type: "opened" }, clientEventId: "evt-b07-0001" });
    const b = await send(0, { event: { type: "checked" }, clientEventId: "evt-b07-0002" });
    expect((a.body.data as { ack: Ack }).ack).toEqual({ eventId: "evt-b07-0001", revision: 1, state: "seen", replayed: false });
    expect((b.body.data as { ack: Ack }).ack).toEqual({ eventId: "evt-b07-0002", revision: 2, state: "tried", replayed: false });
    const list = (await json(await getItems(A2, "hw-lea"))).data as { items: Array<ItemWire & { revision: number }> };
    expect(list.items.find((i) => i.itemIndex === 0)?.revision).toBe(2);
  });

  it("a retried event id is answered from the ledger and never applied twice", async () => {
    currentCookie = asLea;
    // C1: a done row returns to "tried" only when a check is on record, so the
    // row is checked first (this setup used to be marked_done alone, and the
    // revisions below were 2).
    await send(1, { event: { type: "checked" }, clientEventId: "evt-b07-0100" });
    await send(1, { event: { type: "marked_done" }, clientEventId: "evt-b07-0101" });
    // `reopened` is not idempotent: done → tried, and a second apply would give seen.
    const first = await send(1, { event: { type: "reopened" }, clientEventId: "evt-b07-0102" });
    const retry = await send(1, { event: { type: "reopened" }, clientEventId: "evt-b07-0102" });
    expect((first.body.data as { item: ItemWire }).item.state).toBe("tried");
    expect(retry.status).toBe(200);
    expect((retry.body.data as { ack: Ack }).ack).toEqual({ eventId: "evt-b07-0102", revision: 3, state: "tried", replayed: true });
    expect((retry.body.data as { item: ItemWire & { revision: number } }).item).toMatchObject({ state: "tried", revision: 3 });
  });

  it("an older replay reports its own revision while the row shows newer work", async () => {
    currentCookie = asLea;
    await send(2, { event: { type: "opened" }, clientEventId: "evt-b07-0201" });
    await send(2, { event: { type: "help_opened" }, clientEventId: "evt-b07-0202" });
    const replay = await send(2, { event: { type: "opened" }, clientEventId: "evt-b07-0201" });
    const data = replay.body.data as { item: ItemWire & { revision: number }; ack: Ack };
    expect(data.ack).toMatchObject({ revision: 1, state: "seen", replayed: true });
    expect(data.item).toMatchObject({ state: "got_help", revision: 2 });
  });

  it("an event id reused for a different event is a 409, not a silent replay", async () => {
    currentCookie = asLea;
    await send(3, { event: { type: "opened" }, clientEventId: "evt-b07-0301" });
    const reused = await send(4, { event: { type: "opened" }, clientEventId: "evt-b07-0301" });
    expect(reused.status).toBe(409);
    expect(reused.body.error?.code).toBe("EVENT_ID_REUSED");
  });

  it("concurrent events on one item serialize: every event lands, each with its own revision", async () => {
    currentCookie = asLea;
    const ids = Array.from({ length: 5 }, (_, i) => `evt-b07-05${String(i).padStart(2, "0")}`);
    const results = await Promise.all(ids.map((clientEventId) => send(5, { event: { type: "opened" }, clientEventId })));
    const revisions = results.map((r) => (r.body.data as { ack: Ack }).ack.revision).sort();
    expect(revisions).toEqual([1, 2, 3, 4, 5]);
  });

  it("the same id sent concurrently is applied once", async () => {
    currentCookie = asLea;
    const results = await Promise.all([1, 2, 3].map(() => send(6, { event: { type: "opened" }, clientEventId: "evt-b07-0601" })));
    const acks = results.map((r) => (r.body.data as { ack: Ack }).ack);
    expect(acks.filter((a) => !a.replayed)).toHaveLength(1);
    expect(new Set(acks.map((a) => a.revision))).toEqual(new Set([1]));
    const list = (await json(await getItems(A2, "hw-lea"))).data as { items: Array<ItemWire & { revision: number }> };
    expect(list.items.find((i) => i.itemIndex === 6)?.revision).toBe(1);
  });

  it("rejects a malformed event id and still hides other learners", async () => {
    currentCookie = asLea;
    expect((await send(7, { event: { type: "opened" }, clientEventId: "bad id!" })).status).toBe(400);
    currentCookie = asMia;
    const foreign = await postEvent(A2, 0, { learnerId: "hw-lea", event: { type: "opened" }, clientEventId: "evt-b07-0701" });
    expect(foreign.status).toBe(404);
    currentCookie = asLea;
    const listRes = await getItems(A2, "hw-lea");
    expect(listRes.headers.get("cache-control")).toBe("no-store");
  });
});
