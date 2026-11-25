/**
 * WS /speech-buddy/sessions/:id/stream against the installed
 * @fastify/websocket (v11), whose handler receives the WebSocket itself as
 * its first argument. The handler used to read `conn.socket`, which is
 * undefined on v10+, so every send was swallowed and the first close/on
 * threw. These tests drive the real route through `app.injectWS` with
 * ai-svc (and brain-svc) stubbed at `globalThis.fetch`.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import type { WebSocket } from "@fastify/websocket";

const keyDir = mkdtempSync(join(tmpdir(), "speech-buddy-stream-jwt-"));
process.env.JWT_KEY_DIR ??= keyDir;

const SESSION_ID = "sb-sess-1";
const TENANT_ID = "tenant-sb";
const LEARNER_ID = "learner-sb";

interface SeenCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

const seen: SeenCall[] = [];
const realFetch = globalThis.fetch;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function stubFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const method = (init?.method ?? "GET").toUpperCase();
  const headers = { ...((init?.headers ?? {}) as Record<string, string>) };
  let body: unknown = null;
  if (typeof init?.body === "string") {
    try {
      body = JSON.parse(init.body);
    } catch {
      body = init.body;
    }
  }
  seen.push({ url, method, headers, body });

  // brain-svc: learner not assessed yet; the turn proceeds with no level.
  if (url.includes("/api/brain/")) return json(404, { error: "not found" });

  const sessionPath = `/api/ai/speech-buddy/sessions/${SESSION_ID}`;
  if (method === "GET" && url.includes("/api/ai/speech-buddy/sessions/")) {
    return url.endsWith(sessionPath)
      ? json(200, {
          sessionId: SESSION_ID,
          state: "greet",
          ageBand: "6-9",
          locale: "en",
          targetedSkills: [],
        })
      : json(404, { detail: "session not found" });
  }
  if (method === "POST" && url.endsWith(`${sessionPath}/turn`)) {
    return json(200, {
      buddyText: "Nice! Say it again?",
      buddyAudioBase64: "",
      nextState: "practice",
      ended: false,
      endedReason: null,
      trace: {
        correlation_id: "c1",
        stt_ms: 0,
        safety_in_ms: 0,
        planner_ms: 0,
        safety_out_ms: 0,
        tts_ms: 0,
        total_ms: 0,
      },
      safetyFlags: [],
    });
  }
  return json(500, { error: `unexpected ${method} ${url}` });
}

type Frame = Record<string, unknown>;
interface OpenStream {
  ws: WebSocket;
  frames: Frame[];
  closed: Promise<{ code: number; reason: string }>;
  nextFrame: (pred: (f: Frame) => boolean) => Promise<Frame>;
}

/**
 * Open the stream with listeners attached in `onInit`: the server can send
 * and close before `injectWS` resolves, and a listener attached afterwards
 * would miss those events.
 */
async function streamOpen(app: FastifyInstance, path: string): Promise<OpenStream> {
  const frames: Frame[] = [];
  const waiters: Array<{ pred: (f: Frame) => boolean; resolve: (f: Frame) => void }> = [];
  let resolveClosed!: (v: { code: number; reason: string }) => void;
  const closed = new Promise<{ code: number; reason: string }>((r) => (resolveClosed = r));
  const ws = await app.injectWS(path, {}, {
    onInit(socket) {
      socket.on("message", (raw: Buffer) => {
        const frame = JSON.parse(raw.toString("utf-8")) as Frame;
        frames.push(frame);
        for (const w of [...waiters]) {
          if (w.pred(frame)) {
            waiters.splice(waiters.indexOf(w), 1);
            w.resolve(frame);
          }
        }
      });
      socket.on("close", (code: number, reason: Buffer) =>
        resolveClosed({ code, reason: reason.toString("utf-8") }),
      );
    },
  });
  const nextFrame = (pred: (f: Frame) => boolean) => {
    const hit = frames.find(pred);
    if (hit) return Promise.resolve(hit);
    return new Promise<Frame>((resolve) => waiters.push({ pred, resolve }));
  };
  return { ws, frames, closed, nextFrame };
}

function withTimeout<T>(p: Promise<T>, label: string, ms = 5_000): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => {
      const t = setTimeout(() => reject(new Error(`timed out waiting for ${label}`)), ms);
      t.unref();
    }),
  ]);
}

describe("WS /speech-buddy/sessions/:id/stream (@fastify/websocket v11 handler)", () => {
  let app: FastifyInstance;
  let token: string;

  before(async () => {
    (globalThis as { fetch: typeof fetch }).fetch = stubFetch as typeof fetch;
    const Fastify = (await import("fastify")).default;
    const websocket = (await import("@fastify/websocket")).default;
    const { signJWT } = await import("@aivo/security");
    const { registerSpeechBuddyRoutes } = await import("../src/routes/speechBuddy.js");
    app = Fastify({ logger: false });
    await app.register(websocket);
    await registerSpeechBuddyRoutes(app);
    await app.ready();
    token = await signJWT({ sub: LEARNER_ID, tenantId: TENANT_ID, role: "learner", ageBand: "6-9" });
  });

  after(async () => {
    (globalThis as { fetch: typeof fetch }).fetch = realFetch;
    await app?.close();
    rmSync(keyDir, { recursive: true, force: true });
  });

  it("closes an unauthenticated upgrade with 4401", async () => {
    const s = await streamOpen(app, `/speech-buddy/sessions/${SESSION_ID}/stream`);
    const { code } = await withTimeout(s.closed, "close");
    assert.equal(code, 4401);
    assert.deepEqual(s.frames[0], { type: "error", error: "unauthorized" });
  });

  it("closes a bad token with 4401", async () => {
    const s = await streamOpen(app, `/speech-buddy/sessions/${SESSION_ID}/stream?token=not-a-jwt`);
    const { code } = await withTimeout(s.closed, "close");
    assert.equal(code, 4401);
  });

  it("closes an unknown session with 4404", async () => {
    const s = await streamOpen(app, `/speech-buddy/sessions/no-such-session/stream?token=${token}`);
    const { code } = await withTimeout(s.closed, "close");
    assert.equal(code, 4404);
    assert.deepEqual(s.frames[0], { type: "error", error: "session not found" });
  });

  it("sends ready for a valid session and relays a text_turn to ai-svc /turn", async () => {
    const s = await streamOpen(app, `/speech-buddy/sessions/${SESSION_ID}/stream?token=${token}`);
    try {
      const ready = await withTimeout(s.nextFrame((f) => f.type === "ready"), "ready");
      assert.deepEqual(ready, { type: "ready", sessionId: SESSION_ID });

      // Ownership is checked against ai-svc with the token's tenant/learner.
      const lookup = seen.find(
        (c) => c.method === "GET" && c.url.endsWith(`/api/ai/speech-buddy/sessions/${SESSION_ID}`),
      );
      assert.ok(lookup, "ai-svc getSession was not called");
      assert.equal(lookup.headers["x-aivo-tenant-id"], TENANT_ID);
      assert.equal(lookup.headers["x-aivo-learner-id"], LEARNER_ID);

      s.ws.send(JSON.stringify({ type: "text_turn", text: "rabbit" }));
      const buddy = await withTimeout(s.nextFrame((f) => f.type === "buddy_text"), "buddy_text");
      assert.equal(buddy.text, "Nice! Say it again?");
      assert.equal(buddy.ended, false);

      const turn = seen.find(
        (c) => c.method === "POST" && c.url.endsWith(`/api/ai/speech-buddy/sessions/${SESSION_ID}/turn`),
      );
      assert.ok(turn, "text_turn was not relayed to ai-svc /turn");
      assert.equal((turn.body as { text?: string }).text, "rabbit");
      assert.equal(turn.headers["x-aivo-learner-id"], LEARNER_ID);

      // An unknown frame is answered on the same socket rather than dropped.
      s.ws.send(JSON.stringify({ type: "nope" }));
      const err = await withTimeout(s.nextFrame((f) => f.error === "unknown_frame"), "unknown_frame");
      assert.equal(err.type, "error");
    } finally {
      s.ws.terminate();
    }
  });
});
