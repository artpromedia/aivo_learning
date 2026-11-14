/**
 * listSessions — cursor paging over GET /api/family/learners/:id/sessions.
 *
 * The first page keeps the setup-tolerant empty degrade every listSessions
 * caller has always had (no relationship yet / service not configured reads
 * as "no sessions"). An OLDER page (a cursor is present) must not: there the
 * parent already sees sessions, so an empty answer means "end of the list",
 * and a failed request turned into an empty success would falsely tell them
 * there are no older sessions instead of offering a retry.
 *
 * The real client transport runs against a stubbed BFF (synthetic ids).
 */
import { describe, it, expect, afterEach, vi } from "vitest";

const LEARNER = "0b7a4c52-6f3e-4d1a-9c8e-5a2b1f0e3d47";
const CURSOR = { before: "2026-10-01T14:00:00.000Z", beforeId: "00000000-0000-4000-8000-000000000981" };

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function stub(answer: () => Response) {
  const seen: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) => {
      seen.push(String(input));
      return answer();
    }),
  );
  return seen;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("listSessions paging", () => {
  it("sends limit, before and beforeId as an encoded query string through the BFF", async () => {
    const seen = stub(() => json(200, []));
    const api = await import("./index");
    const res = await api.listSessions(LEARNER, { limit: 21, ...CURSOR });
    expect(res).toEqual({ status: "success", data: [] });
    expect(seen).toHaveLength(1);
    const url = new URL(seen[0], "http://localhost");
    expect(url.pathname).toBe(`/api/bff/family/api/family/learners/${LEARNER}/sessions`);
    expect(url.searchParams.get("limit")).toBe("21");
    expect(url.searchParams.get("before")).toBe(CURSOR.before);
    expect(url.searchParams.get("beforeId")).toBe(CURSOR.beforeId);
  });

  it("no page → no query string (an older client's request, unchanged)", async () => {
    const seen = stub(() => json(200, []));
    const api = await import("./index");
    await api.listSessions(LEARNER);
    expect(new URL(seen[0], "http://localhost").search).toBe("");
  });

  it("the first page keeps the setup-tolerant empty degrade", async () => {
    stub(() => json(404, { error: "not found" }));
    const api = await import("./index");
    expect(await api.listSessions(LEARNER, { limit: 21 })).toEqual({ status: "success", data: [] });
  });

  for (const [label, response] of [
    ["family-svc unreachable (502)", () => json(502, { error: { code: "SERVICE_UNREACHABLE", message: "down" } })],
    ["session expired (401)", () => json(401, { error: "Unauthorized" })],
    ["denied (403)", () => json(403, { error: "Access denied", code: "policy.denied_no_grant" })],
    ["not found (404)", () => json(404, { error: "not found" })],
  ] as const) {
    it(`an older page that fails is an error, never an empty "end of list" success: ${label}`, async () => {
      stub(response);
      const api = await import("./index");
      const res = await api.listSessions(LEARNER, { limit: 21, ...CURSOR });
      expect(res.status).toBe("error");
    });
  }
});
