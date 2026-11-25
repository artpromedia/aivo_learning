/**
 * The Speech Buddy live stream (`WS /speech-buddy/sessions/:id/stream`) over
 * a real WebSocket: the route on a listening Fastify server with
 * @fastify/websocket 11, and Node's own WebSocket client over TCP (the
 * plugin's `injectWS` never ends the server-side stream after a close
 * handshake, so the server's `close` — and the cleanup it runs — would only
 * fire at ws's 30s close timeout there).
 *
 * @fastify/websocket 11 hands the route handler the `ws` WebSocket itself
 * (`(socket, req)`); the handler used the <= 10 `(conn, req)` shape with
 * `conn.socket.send/close/on`, so every send was dropped and the first close
 * or listener threw (the plugin then terminated the socket, 1006). These
 * cases drive the real route end to end:
 *
 *   - a text turn reaches the client (buddy_text, buddy_audio, trace) with
 *     the owner headers and the governed support level sent to ai-svc;
 *   - `end` sends session_ended with the summary and closes cleanly, and the
 *     live-channel registration is gone;
 *   - a frame sent before `ready` (while ownership is still being checked)
 *     is held and served, not lost — and what is held for a sender not yet
 *     authenticated is capped by frame count and by bytes;
 *   - no token / a bad token → error + 4401; a session ai-svc does not
 *     know for this learner (a foreign session) → error + 4404, no turn;
 *   - the discovery hold: error event + 4409 (an unreadable gate: 4503),
 *     ai-svc never asked;
 *   - a care-team revocation drops the stream with 4403;
 *   - the child leaving mid-turn aborts the in-flight ai-svc turn.
 *
 * ai-svc and brain-svc are stubbed at fetch; the discovery gate is read
 * through a fake `execute` (the gate's SQL is the Postgres suite's
 * business: tests/discovery-release-learning-surfaces.test.ts). Synthetic
 * ids only.
 */
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import websocket from "@fastify/websocket";
import { initKeys, signJWT } from "@aivo/security";
import { registerSpeechBuddyRoutes, STREAM_PENDING_BYTES_MAX, STREAM_PENDING_FRAMES_MAX } from "../src/routes/speechBuddy.js";
import { dropLiveChannelsForUser, _resetRelationshipRegistryForTest } from "../src/realtime/relationship-consumer.js";

type GateRow = { managed: boolean; active_revision_id: string | null; active_profile_version: number | null; brain_id: string | null };
const RELEASED: GateRow = { managed: false, active_revision_id: null, active_profile_version: null, brain_id: null };
const IN_DISCOVERY: GateRow = { managed: true, active_revision_id: null, active_profile_version: null, brain_id: randomUUID() };

/** What the fake discovery gate answers next (`"throw"`: the read fails). */
let gate: GateRow | "throw" = RELEASED;
const fakeDb = {
  async execute() {
    if (gate === "throw") throw new Error("gate read failed");
    return [gate];
  },
};

const TENANT = randomUUID();
const LEARNER = randomUUID();
const SESSION = "sb-ws-session-1";

interface Outbound {
  path: string;
  method: string;
  headers: Record<string, string>;
  body: any;
  signal?: AbortSignal | null;
}
let outbound: Outbound[] = [];
/** Held until released: lets a case act while the stream is still checking ownership. */
let getSessionGate: Promise<void> | null = null;
/** Held until aborted: a turn ai-svc never finishes. */
let hangTurns = false;
let turnResponse: Record<string, unknown> = {};

const realFetch = globalThis.fetch;
let app: FastifyInstance;
let token: string;
let baseUrl: string;

function turnBody(over: Record<string, unknown> = {}) {
  return {
    buddyText: "Nice try! Say it again?",
    buddyAudioBase64: "QUJD",
    nextState: "listening",
    ended: false,
    endedReason: null,
    trace: { correlation_id: "c-1", stt_ms: 0, safety_in_ms: 1, planner_ms: 2, safety_out_ms: 1, tts_ms: 3, total_ms: 7 },
    safetyFlags: [],
    skillEvidence: [],
    ...over,
  };
}

before(async () => {
  await initKeys();
  token = await signJWT({ sub: LEARNER, role: "LEARNER", tenantId: TENANT, ageBand: "6-9" }, "10m");
  globalThis.fetch = (async (input: any, init: any = {}) => {
    const url = new URL(String(input?.url ?? input));
    const headers = { ...(init.headers ?? {}) } as Record<string, string>;
    let body: any = null;
    try {
      body = init.body ? JSON.parse(String(init.body)) : null;
    } catch {
      body = init.body;
    }
    outbound.push({ path: url.pathname, method: init.method ?? "GET", headers, body, signal: init.signal });
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
    const sessionPath = `/api/ai/speech-buddy/sessions/${SESSION}`;
    if (url.pathname === sessionPath) {
      if (getSessionGate) await getSessionGate;
      // ai-svc scopes the session to (tenant, learner): anyone else gets 404.
      if (headers["x-aivo-tenant-id"] !== TENANT || headers["x-aivo-learner-id"] !== LEARNER) return json({ detail: "session not found" }, 404);
      return json({ sessionId: SESSION, state: "listening" });
    }
    if (url.pathname === `${sessionPath}/turn`) {
      if (hangTurns) {
        await new Promise<void>((_, reject) => {
          init.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
        });
      }
      return json(turnBody(turnResponse));
    }
    if (url.pathname === `${sessionPath}/end`) {
      return json({ sessionId: SESSION, endedReason: body?.reason ?? "completed", durationSeconds: 42, turnCount: 1, skillEvidenceTotals: { "s-blend": 1 }, badgesAwarded: [], reflectionPrompts: [], questAssigned: null, terminalSafetyFlag: null, transcriptCiphertext: null });
    }
    if (url.pathname.startsWith("/api/ai/speech-buddy/sessions/")) return json({ detail: "session not found" }, 404);
    // brain-svc and anything else: unavailable (the stream resolves the safe default level).
    return json({ error: "unavailable in test" }, 503);
  }) as typeof fetch;
  app = Fastify({ logger: false });
  await app.register(websocket);
  await registerSpeechBuddyRoutes(app, fakeDb);
  const address = await app.listen({ host: "127.0.0.1", port: 0 });
  baseUrl = address.replace(/^http/, "ws");
});

after(async () => {
  globalThis.fetch = realFetch;
  await app?.close();
});

beforeEach(() => {
  outbound = [];
  gate = RELEASED;
  getSessionGate = null;
  hangTurns = false;
  turnResponse = {};
  _resetRelationshipRegistryForTest();
});

interface Stream {
  ws: WebSocket;
  events: any[];
  /** Resolves with the close code the client saw. */
  closed: Promise<number>;
  /** Resolves with the first event matching `pred` (rejects after 3s). */
  next(pred: (e: any) => boolean, label: string): Promise<any>;
}

/** Server-side sockets still open (ws drops one from the set when its `close` fires). */
const openServerSockets = () => app.websocketServer.clients.size;

async function open(path: string, opts: { onOpen?: (ws: WebSocket) => void } = {}): Promise<Stream> {
  const events: any[] = [];
  const waiters: Array<{ pred: (e: any) => boolean; resolve: (e: any) => void }> = [];
  let resolveClosed: (code: number) => void = () => {};
  const closed = new Promise<number>((r) => {
    resolveClosed = r;
  });
  // Node's own WebSocket client over real TCP; listeners go on before the
  // upgrade completes (the server may answer at once).
  const ws = new WebSocket(`${baseUrl}${path}`);
  ws.addEventListener("message", (ev) => {
    const event = JSON.parse(String(ev.data));
    events.push(event);
    for (const w of waiters.splice(0)) {
      if (w.pred(event)) w.resolve(event);
      else waiters.push(w);
    }
  });
  ws.addEventListener("close", (ev) => resolveClosed(ev.code));
  await new Promise<void>((resolve, reject) => {
    ws.addEventListener("open", () => {
      opts.onOpen?.(ws);
      resolve();
    });
    ws.addEventListener("error", () => reject(new Error(`upgrade failed for ${path}`)));
  });
  return {
    ws,
    events,
    closed,
    next(pred, label) {
      const seen = events.find(pred);
      if (seen) return Promise.resolve(seen);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`timed out waiting for ${label}; saw ${JSON.stringify(events)}`)), 3000);
        waiters.push({
          pred,
          resolve: (e) => {
            clearTimeout(timer);
            resolve(e);
          },
        });
      });
    },
  };
}

const streamPath = (t: string | null, session = SESSION) =>
  `/speech-buddy/sessions/${session}/stream${t === null ? "" : `?token=${encodeURIComponent(t)}`}`;
const turnCalls = () => outbound.filter((o) => o.path.endsWith("/turn"));
const aiCalls = () => outbound.filter((o) => o.path.startsWith("/api/ai/"));

test("a text turn reaches the client and `end` closes the session cleanly", async () => {
  const s = await open(streamPath(token));
  assert.deepEqual(await s.next((e) => e.type === "ready", "ready"), { type: "ready", sessionId: SESSION });

  s.ws.send(JSON.stringify({ type: "text_turn", text: "sun" }));
  const text = await s.next((e) => e.type === "buddy_text", "buddy_text");
  assert.deepEqual(text, { type: "buddy_text", text: "Nice try! Say it again?", ended: false, nextState: "listening" });
  assert.deepEqual(await s.next((e) => e.type === "buddy_audio", "buddy_audio"), { type: "buddy_audio", audioBase64: "QUJD", mimeType: "audio/mpeg" });
  const trace = await s.next((e) => e.type === "trace", "trace");
  assert.equal(trace.trace.correlation_id, "c-1");
  // ai-svc was asked for the turn as this learner, with the governed level
  // (brain-svc unavailable → the safe SUPPORTED default, never STANDARD).
  const [turn] = turnCalls();
  assert.ok(turn, JSON.stringify(outbound.map((o) => o.path)));
  assert.equal(turn.headers["x-aivo-tenant-id"], TENANT);
  assert.equal(turn.headers["x-aivo-learner-id"], LEARNER);
  assert.deepEqual(turn.body, { text: "sun", expectedFunctioningLevel: "SUPPORTED" });

  s.ws.send(JSON.stringify({ type: "end", reason: "completed" }));
  const ended = await s.next((e) => e.type === "session_ended", "session_ended");
  assert.deepEqual(ended, {
    type: "session_ended",
    reason: "completed",
    summary: { durationSeconds: 42, turnCount: 1, skillEvidenceTotals: { "s-blend": 1 }, badgesAwarded: [], questAssigned: null },
  });
  // A normal close (no status code sent → 1005), not the 1006 terminate an
  // exception in the handler produces.
  assert.equal(await s.closed, 1005);
  // The live-channel registration went with the socket.
  await waitFor(() => openServerSockets() === 0, "the server-side socket closed");
  assert.equal(dropLiveChannelsForUser(LEARNER, LEARNER), 0);
  assert.ok(!s.events.some((e) => e.type === "error"), JSON.stringify(s.events));
});

test("a turn that ends the session sends session_ended and closes", async () => {
  turnResponse = { ended: true, endedReason: "goal_reached", nextState: "done" };
  const s = await open(streamPath(token));
  await s.next((e) => e.type === "ready", "ready");
  s.ws.send(JSON.stringify({ type: "audio_frame", audioBase64: "AAAA", mimeType: "audio/webm" }));
  assert.deepEqual(await s.next((e) => e.type === "session_ended", "session_ended"), { type: "session_ended", reason: "goal_reached" });
  assert.equal(await s.closed, 1005);
  assert.deepEqual(turnCalls()[0].body, { audioBase64: "AAAA", mimeType: "audio/webm", expectedFunctioningLevel: "SUPPORTED" });
});

test("a frame sent before `ready` is held while ownership is checked, then served", async () => {
  let release: () => void = () => {};
  getSessionGate = new Promise<void>((r) => {
    release = r;
  });
  const s = await open(streamPath(token), {
    onOpen(ws) {
      ws.send(JSON.stringify({ type: "text_turn", text: "early" }));
      // Let the frame reach the server while getSession is still held.
      setTimeout(release, 50);
    },
  });
  await s.next((e) => e.type === "buddy_text", "buddy_text for the early frame");
  const readyAt = s.events.findIndex((e) => e.type === "ready");
  const textAt = s.events.findIndex((e) => e.type === "buddy_text");
  assert.ok(readyAt >= 0 && readyAt < textAt, JSON.stringify(s.events));
  assert.equal(turnCalls()[0].body.text, "early");
  s.ws.close();
  await s.closed;
});

test("frames held before `ready` are capped by count and by bytes; the rest are dropped unread", async () => {
  let release: () => void = () => {};
  getSessionGate = new Promise<void>((r) => {
    release = r;
  });
  const s = await open(streamPath(token), {
    onOpen(ws) {
      // Over the byte cap on its own: dropped, never forwarded.
      ws.send(JSON.stringify({ type: "text_turn", text: "x".repeat(STREAM_PENDING_BYTES_MAX) }));
      // Then one more frame than the count cap.
      for (let i = 0; i <= STREAM_PENDING_FRAMES_MAX; i++) ws.send(JSON.stringify({ type: "barge_in" }));
      setTimeout(release, 100);
    },
  });
  await s.next((e) => e.type === "ready", "ready");
  await waitFor(() => s.events.filter((e) => e.type === "barge_in_acked").length >= STREAM_PENDING_FRAMES_MAX, "held frames served");
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(s.events.filter((e) => e.type === "barge_in_acked").length, STREAM_PENDING_FRAMES_MAX);
  assert.deepEqual(turnCalls(), []);
  s.ws.close();
  await s.closed;
});

test("no token, or a token that does not verify, is refused with 4401", async () => {
  for (const t of [null, "not-a-jwt"]) {
    const s = await open(streamPath(t));
    assert.equal(await s.closed, 4401);
    assert.deepEqual(s.events, [{ type: "error", error: "unauthorized" }]);
  }
  assert.deepEqual(aiCalls(), []);
});

test("a foreign session (ai-svc does not know it for this learner) is refused with 4404 and no turn runs", async () => {
  const otherLearner = await signJWT({ sub: randomUUID(), role: "LEARNER", tenantId: TENANT, ageBand: "6-9" }, "10m");
  const s = await open(streamPath(otherLearner));
  assert.equal(await s.closed, 4404);
  assert.deepEqual(s.events, [{ type: "error", error: "session not found" }]);
  // A session id that does not exist answers the same.
  const missing = await open(streamPath(token, "sb-ws-no-such-session"));
  assert.equal(await missing.closed, 4404);
  assert.deepEqual(missing.events, [{ type: "error", error: "session not found" }]);
  assert.deepEqual(turnCalls(), []);
});

test("the discovery hold sends its error event and closes 4409 before ai-svc is asked", async () => {
  gate = IN_DISCOVERY;
  const s = await open(streamPath(token));
  assert.equal(await s.closed, 4409);
  assert.deepEqual(s.events, [{ type: "error", error: "discovery_review_required", state: "missing_brain" }]);
  assert.deepEqual(aiCalls(), []);
});

test("an unreadable discovery gate closes 4503 with the retryable body, ai-svc never asked", async () => {
  gate = "throw";
  const s = await open(streamPath(token));
  assert.equal(await s.closed, 4503);
  assert.deepEqual(s.events, [
    { type: "error", error: "Learning could not be opened right now. Please try again.", code: "discovery_release_unavailable", retryable: true },
  ]);
  assert.deepEqual(aiCalls(), []);
});

test("a care-team revocation drops the live stream with 4403", async () => {
  const s = await open(streamPath(token));
  await s.next((e) => e.type === "ready", "ready");
  assert.equal(dropLiveChannelsForUser(LEARNER, LEARNER), 1);
  assert.equal(await s.closed, 4403);
  assert.deepEqual(s.events.at(-1), { type: "error", error: "access_revoked" });
  await waitFor(() => openServerSockets() === 0, "the server-side socket closed");
  assert.equal(dropLiveChannelsForUser(LEARNER, LEARNER), 0);
});

test("barge_in cancels the in-flight turn; the child leaving mid-turn aborts it", async () => {
  hangTurns = true;
  const s = await open(streamPath(token));
  await s.next((e) => e.type === "ready", "ready");
  s.ws.send(JSON.stringify({ type: "text_turn", text: "one" }));
  await waitFor(() => turnCalls().length === 1, "first turn call");
  s.ws.send(JSON.stringify({ type: "barge_in" }));
  assert.deepEqual(await s.next((e) => e.type === "tts_cancelled", "tts_cancelled"), { type: "tts_cancelled", reason: "barge_in" });
  await s.next((e) => e.type === "barge_in_acked", "barge_in_acked");
  assert.equal(turnCalls()[0].signal?.aborted, true);

  s.ws.send(JSON.stringify({ type: "text_turn", text: "two" }));
  await waitFor(() => turnCalls().length === 2, "second turn call");
  const second = turnCalls()[1].signal!;
  assert.equal(second.aborted, false);
  s.ws.close();
  await s.closed;
  await waitFor(() => second.aborted, "the in-flight turn aborted on close");
  assert.ok(!s.events.some((e) => e.type === "buddy_text"), JSON.stringify(s.events));
});

test("bad frames answer typed errors and keep the stream open", async () => {
  const s = await open(streamPath(token));
  await s.next((e) => e.type === "ready", "ready");
  s.ws.send("{not json");
  assert.deepEqual(await s.next((e) => e.type === "error", "invalid json"), { type: "error", error: "invalid json" });
  s.ws.send(JSON.stringify({ type: "teleport" }));
  assert.deepEqual(await s.next((e) => e.error === "unknown_frame", "unknown_frame"), { type: "error", error: "unknown_frame" });
  s.ws.send(JSON.stringify({ type: "text_turn", text: "still here" }));
  await s.next((e) => e.type === "buddy_text", "buddy_text");
  s.ws.close();
  await s.closed;
});

async function waitFor(cond: () => boolean, label: string): Promise<void> {
  const deadline = Date.now() + 3000;
  while (!cond()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${label}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}
