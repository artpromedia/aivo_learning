import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const script = readFileSync(new URL("../../../public/sw-lesson-reserve.js", import.meta.url), "utf8");
const origin = "https://app.example.test";
const scope = { learnerId: "learner-a", tenantId: "tenant-a" };
const basePath = "/es/learner";
type WorkerReply = {
  ok: boolean;
  cachedCount?: number;
  envelope?: { envelopeId: string } | null;
};

function harness() {
  const stores = new Map<string, Map<string, Response>>();
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    open: async (name: string) => {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return {
        put: async (key: string | Request, value: Response) => { store.set(typeof key === "string" ? key : key.url, value.clone()); },
        match: async (key: string | Request) => store.get(typeof key === "string" ? key : key.url)?.clone(),
        keys: async () => [...store.keys()].map(url => ({ url })),
        delete: async (key: string | Request) => store.delete(typeof key === "string" ? key : key.url),
      };
    },
  };

  const network = vi.fn(async (input: Request | URL | string) => {
    const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
    if (url.pathname.startsWith("/_next/static/")) return new Response("static chunk");
    return new Response(
      `<script src="/_next/static/chunks/learner.js"></script><div data-offline-learner-scope="${scope.tenantId}:${scope.learnerId}">${url.pathname}</div>`,
      { headers: { "Content-Type": "text/html" } },
    );
  });

  function start() {
    const listeners = new Map<string, (event: unknown) => void>();
    runInNewContext(script, {
      self: {
        location: { origin },
        addEventListener: (type: string, handler: (event: unknown) => void) => listeners.set(type, handler),
      },
      caches,
      Response,
      Headers,
      URL,
      fetch: network,
    });
    return {
      async message(data: Record<string, unknown>): Promise<WorkerReply> {
        let operation: Promise<unknown> | undefined;
        let result: unknown;
        listeners.get("message")!({
          data,
          source: { url: origin + basePath },
          ports: [{ postMessage: (body: unknown) => { result = body; } }],
          waitUntil: (promise: Promise<unknown>) => { operation = promise; },
        });
        await operation;
        return result as WorkerReply;
      },
      async navigate(path: string): Promise<Response | undefined> {
        let operation: Promise<unknown> | undefined;
        let response: Promise<Response> | undefined;
        listeners.get("fetch")!({
          request: { url: origin + path, method: "GET", mode: "navigate", headers: new Headers() },
          respondWith: (promise: Promise<Response>) => { response = promise; },
          waitUntil: (promise: Promise<unknown>) => { operation = promise; },
        });
        await operation;
        return response;
      },
    };
  }
  return { start, network };
}

function envelope(envelopeId: string, overrides: Record<string, unknown> = {}) {
  return {
    ...scope,
    envelopeId,
    expiresAt: new Date(Date.now() + 360_000).toISOString(),
    tutorSlug: "nova",
    gateReceipts: { allPassed: true },
    ...overrides,
  };
}

describe("offline reserve service worker", () => {
  it("claims a different envelope per open across restarts and doesn't reintroduce completed claims on refill", async () => {
    const { start } = harness();
    let worker = start();
    expect(await worker.message({ type: "WARM_LEARNER_RESERVE_SHELL", ...scope, basePath })).toEqual({ ok: true });
    const envelopes = [
      envelope("one"),
      envelope("two"),
      envelope("foreign", { learnerId: "another-learner" }),
      envelope("wrong-tenant", { tenantId: "another-tenant" }),
      envelope("expired", { expiresAt: new Date(0).toISOString() }),
      envelope("ungated", { gateReceipts: { allPassed: false } }),
    ];
    expect(await worker.message({ type: "CACHE_RESERVE_ENVELOPES", ...scope, envelopes })).toEqual({ ok: true, cachedCount: 2 });
    const open = { type: "GET_CACHED_RESERVE_ENVELOPE", ...scope };
    const [first, second] = await Promise.all([
      worker.message({ ...open, claimId: "open-1" }),
      worker.message({ ...open, claimId: "open-2" }),
    ]);
    expect(first.envelope?.envelopeId).toBe("one");
    expect(second.envelope?.envelopeId).toBe("two");

    worker = start();
    expect((await worker.message({ ...open, claimId: "open-1" })).envelope?.envelopeId).toBe("one");
    expect(await worker.message({ type: "CACHE_RESERVE_ENVELOPES", ...scope, envelopes })).toEqual({ ok: true, cachedCount: 0 });
    expect((await worker.message({ ...open, claimId: "open-3" })).envelope).toBeNull();
  });

  it("serves only authenticated scoped documents on network failure and clears them on learner exit", async () => {
    const { start, network } = harness();
    let worker = start();
    expect(await worker.message({ type: "WARM_LEARNER_RESERVE_SHELL", ...scope, learnerId: "unknown-learner", basePath }))
      .toEqual({ ok: false });
    expect(await worker.message({ type: "WARM_LEARNER_RESERVE_SHELL", ...scope, basePath })).toEqual({ ok: true });
    expect(network).toHaveBeenCalledWith(origin + "/_next/static/chunks/learner.js", expect.anything());
    worker = start();
    network.mockRejectedValue(new TypeError("offline"));
    expect(await (await worker.navigate(basePath))?.text()).toContain(`>${basePath}</div>`);
    expect(await (await worker.navigate(`${basePath}/studio/ordinary-lesson`))?.text()).toContain("offline-reserve");
    await expect(worker.navigate("/learner")).rejects.toThrow("offline");
    await worker.navigate(`${basePath}/exit`);
    await expect(worker.navigate(basePath)).rejects.toThrow("offline");
  });

  it("respects an online permission refusal even when a shell is cached", async () => {
    const { start, network } = harness();
    const worker = start();
    await worker.message({ type: "WARM_LEARNER_RESERVE_SHELL", ...scope, basePath });
    network.mockResolvedValue(new Response("denied", { status: 403 }));
    expect((await worker.navigate(basePath))?.status).toBe(403);
  });

  it("does not restore the learner shell when a warm finishes after sign-out begins", async () => {
    const { start, network } = harness();
    const worker = start();
    const respond = network.getMockImplementation()!;
    let release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; });
    network.mockImplementation(async (...args) => {
      await hold;
      return respond(...args);
    });
    const warming = worker.message({ type: "WARM_LEARNER_RESERVE_SHELL", ...scope, basePath });
    await vi.waitFor(() => expect(network).toHaveBeenCalled());
    const signingOut = worker.navigate("/signout");
    release();
    expect(await warming).toEqual({ ok: false });
    await signingOut;
    network.mockRejectedValue(new TypeError("offline"));
    await expect(worker.navigate(basePath)).rejects.toThrow("offline");
  });
});
