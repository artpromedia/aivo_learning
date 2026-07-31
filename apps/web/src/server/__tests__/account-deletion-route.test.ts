/**
 * Route contract for /api/account/deletion-request (store compliance — Apple
 * 5.1.1(v) + Play account-deletion policy). Drives the REAL handlers against
 * an isolated PGlite store with sealed session cookies (same harness as
 * learner-profiles-route.test.ts): any adult account owner can POST/GET/DELETE
 * their own request; learner sessions get a clear 403; unauthenticated → 401.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined; // aivo_session
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined,
  }),
  headers: async () => ({ get: () => null }),
}));

const post = (body: unknown = {}) =>
  new Request("http://localhost/api/account/deletion-request", { method: "POST", body: JSON.stringify(body) });
async function json(res: Response) {
  return res.json() as Promise<{ status: string; data?: Record<string, unknown> | null; error?: { code: string; message: string } }>;
}

let T: string;
let sealFor: (userId: string, role: string) => Promise<string>;
beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-adr-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  await getDb(); // migrate + demo seed (ppl-sarah guards the demo learners)
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  sealFor = (userId, role) => sealSession({ userId, role: role as never, tenantId: T });
}, 120_000);

describe("/api/account/deletion-request", () => {
  it("401 when unauthenticated", async () => {
    currentCookie = undefined;
    const { GET } = await import("../../app/api/account/deletion-request/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("403 with a clear reason for learner sessions", async () => {
    currentCookie = await sealFor("liam", "learner");
    const { POST } = await import("../../app/api/account/deletion-request/route");
    const res = await POST(post());
    expect(res.status).toBe(403);
    const body = await json(res);
    expect(body.error?.code).toBe("FORBIDDEN");
    expect(body.error?.message).toMatch(/parent/i);
  });

  it("parent lifecycle: GET null → POST creates → GET pending → DELETE cancels → DELETE 404", async () => {
    currentCookie = await sealFor("ppl-sarah", "parent");
    const { GET, POST, DELETE } = await import("../../app/api/account/deletion-request/route");

    expect((await json(await GET())).data).toBeNull();

    let body = await json(await POST(post({ reason: "leaving" })));
    expect(body.status).toBe("success");
    expect(body.data?.status).toBe("pending");
    expect(body.data?.alreadyRequested).toBe(false);

    // Idempotent re-POST returns the same open request.
    const again = await json(await POST(post()));
    expect(again.data?.alreadyRequested).toBe(true);
    expect(again.data?.id).toBe(body.data?.id);

    // Status is read back from the store, not echoed optimistically.
    body = await json(await GET());
    expect(body.data?.status).toBe("pending");
    expect(body.data?.reason).toBe("leaving");

    const cancelled = await json(await DELETE());
    expect(cancelled.status).toBe("success");
    expect(cancelled.data?.status).toBe("cancelled");
    expect((await json(await GET())).data).toBeNull();

    const res = await DELETE();
    expect(res.status).toBe(404);
  });

  it("400 on a malformed body (validation fails closed)", async () => {
    currentCookie = await sealFor("ppl-sarah", "parent");
    const { POST } = await import("../../app/api/account/deletion-request/route");
    const res = await POST(post({ reason: 42 }));
    expect(res.status).toBe(400);
  });
});
