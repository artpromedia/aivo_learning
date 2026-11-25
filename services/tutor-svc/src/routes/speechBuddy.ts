/**
 * Speech Buddy session API on tutor-svc.
 *
 *   POST /speech-buddy/sessions             → start session (consent-gated)
 *   POST /speech-buddy/sessions/:id/turn    → run one text turn (audio fast path uses WS)
 *   POST /speech-buddy/sessions/:id/end     → end session
 *   WS   /speech-buddy/sessions/:id/stream  → bidirectional event channel
 *
 * Audio frames travel over the WS as JSON messages of type
 * `audio_frame` (base64 payload). The server forwards them to ai-svc
 * `/turn` with `audioBase64`; ai-svc transcribes, runs safety, plans,
 * and synthesises TTS bytes which we relay back as `buddy_audio`. The
 * WS never persists audio bytes.
 *
 * The HTTP endpoints exist for clients that can't use WS (dev tooling,
 * fallback path, integration tests) and emit the same set of events.
 *
 * Discovery release (owner decision: no learning before discovery is
 * complete): start, turn and the stream answer a managed learner whose
 * discovery is not approved 409 { error: "discovery_review_required",
 * state: "missing_brain" } (the stream: that error event, then close 4409)
 * before the plan gate, consent, the brain read or any ai-svc call. An
 * unreadable gate answers 503 discovery_release_unavailable (close 4503).
 * End stays open: it stops a session and delivers no learning.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  verifyJWT,
  isSpeechBuddyEnabled,
  SPEECH_BUDDY_AGE_BANDS,
  type SpeechBuddyAgeBand,
} from "@aivo/security";
import { aiSvc } from "../lib/aiSvc.js";
import { fetchBrainContextDetailed, getFunctioningLevel, type BrainContextFetch } from "../lib/brain.js";
import { registerLiveChannel } from "../realtime/relationship-consumer.js";
import { ConsentError, verifyConsent } from "../lib/familyConsent.js";
import { checkLearnerSessionAccess, sessionDenialPayload } from "../lib/entitlements.js";
import {
  speechBuddySessionsSchema,
  speechBuddySessionsByIdTurnSchema,
  speechBuddySessionsByIdEndSchema,
  getSpeechBuddySessionsByIdStreamSchema,
} from "./schemas.js";
import { tutorRouteLog } from "../lib/route-log.js";
import { discoveryHoldFor, holdUntilDiscoveryReleased } from "../lib/discovery-release.js";

interface ChildJWT {
  sub: string;
  tenantId: string;
  role: string;
  ageBand?: SpeechBuddyAgeBand;
}

// Strongly typed request body schemas. These replace the previous
// `(req.body as any)` casts so the planner / runtime see precisely the
// fields the route accepts.
interface StartSessionBody {
  ageBand?: string;
  locale?: string;
  targetedSkills?: string[];
}
interface TurnBody {
  text?: string;
  audioBase64?: string;
  mimeType?: string;
}
interface EndBody {
  reason?: string;
}

// Discriminated union of every WS frame we accept from the client. Any
// other shape becomes `{ type: "error", error: "unknown_frame" }`.
type StreamInbound =
  | { type: "audio_frame"; audioBase64: string; mimeType?: string }
  | { type: "text_turn"; text: string }
  | { type: "barge_in" }
  | { type: "end"; reason?: string };

function parseInbound(raw: unknown): StreamInbound | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  switch (r.type) {
    case "audio_frame":
      if (typeof r.audioBase64 !== "string") return null;
      return {
        type: "audio_frame",
        audioBase64: r.audioBase64,
        mimeType: typeof r.mimeType === "string" ? r.mimeType : undefined,
      };
    case "text_turn":
      if (typeof r.text !== "string") return null;
      return { type: "text_turn", text: r.text };
    case "barge_in":
      return { type: "barge_in" };
    case "end":
      return { type: "end", reason: typeof r.reason === "string" ? r.reason : undefined };
    default:
      return null;
  }
}

// Augment Fastify's request type so `req.user` is statically known
// once requireChildAuth has populated it.
declare module "fastify" {
  interface FastifyRequest {
    user?: ChildJWT;
  }
}

async function requireChildAuth(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<ChildJWT | undefined> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "Missing authorization header" });
    return undefined;
  }
  try {
    const payload = (await verifyJWT(auth.slice(7))) as unknown as ChildJWT;
    req.user = payload;
    return payload;
  } catch {
    reply.code(401).send({ error: "Invalid token" });
    return undefined;
  }
}

function isAgeBand(v: unknown): v is SpeechBuddyAgeBand {
  return typeof v === "string" && (SPEECH_BUDDY_AGE_BANDS as readonly string[]).includes(v);
}

/**
 * Red-team HW-09: resolve the Speech Buddy support level from the learner's
 * GOVERNED profile (the approved brain revision), so the specialized speech
 * route carries at least the communication-support context homework chat
 * already propagates.
 *
 * Mapping to the Speech Buddy planner's three levels:
 *   STANDARD → STANDARD, SUPPORTED → SUPPORTED,
 *   LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC → INTENSIVE (shortest prompts,
 *   echo starters, one question at a time).
 *
 * Unknown context — no approved profile, an unreadable profile, or an
 * unrecognized level — resolves to SUPPORTED, never silently to the least
 * supported presentation (STANDARD). The source label records why.
 */
/**
 * Red-team G08: the learner's governed communication mode from the approved
 * brain profile (disability_signals.communication_mode). A modality support
 * — never a statement about reasoning capacity. Unknown/unreadable context
 * resolves to "mixed" (choices offered ALONGSIDE speech), never to a
 * speech-only demand.
 */
export function resolveSpeechBuddyCommunicationMode(fetch: BrainContextFetch): string {
  const KNOWN = new Set(["verbal", "low_verbal", "aac", "nonverbal", "mixed"]);
  if (fetch.state === "usable") {
    const signals = fetch.context.disability_signals as { communication_mode?: string } | undefined;
    const raw = String(signals?.communication_mode ?? "").trim().toLowerCase();
    if (KNOWN.has(raw)) return raw;
    if (!raw) return "verbal";
  }
  return "mixed";
}

export function resolveSpeechBuddyFunctioningLevel(fetch: BrainContextFetch): {
  level: "STANDARD" | "SUPPORTED" | "INTENSIVE";
  source: string;
} {
  if (fetch.state === "usable") {
    const raw = getFunctioningLevel(fetch.context);
    switch (raw) {
      case "STANDARD":
        return { level: "STANDARD", source: "governed_profile" };
      case "SUPPORTED":
        return { level: "SUPPORTED", source: "governed_profile" };
      case "LOW_VERBAL":
      case "NON_VERBAL":
      case "PRE_SYMBOLIC":
      case "INTENSIVE":
        return { level: "INTENSIVE", source: "governed_profile" };
      default:
        return { level: "SUPPORTED", source: "unknown_level_safe_default" };
    }
  }
  return { level: "SUPPORTED", source: `profile_${fetch.state}_safe_default` };
}

export async function registerSpeechBuddyRoutes(app: FastifyInstance, db?: any) {
  // ── POST /speech-buddy/sessions ─────────────────────────────────────────
  app.post<{ Body: StartSessionBody }>(
    "/speech-buddy/sessions",
    { schema: speechBuddySessionsSchema },
    async (req, reply) => {
      const user = await requireChildAuth(req, reply);
      if (!user) return;
      // Discovery release, before the plan gate, consent and any ai-svc call.
      if (await holdUntilDiscoveryReleased(db, reply, user.sub, user.tenantId)) return;
      const body: StartSessionBody = req.body ?? {};
      const ageBand = body.ageBand ?? user.ageBand;
      if (!isAgeBand(ageBand)) {
        return reply.code(400).send({ error: "ageBand must be 3-5, 6-9, 10-12 or 13-15" });
      }
      if (!isSpeechBuddyEnabled(user.tenantId, ageBand)) {
        return reply
          .code(403)
          .send({ error: "Speech Buddy is not enabled for this tenant/age band" });
      }
      // Plan gate: Speech (Echo) is a Premium/Enterprise subject. The
      // tenant feature flag alone must not grant a Free or Pro learner
      // speech-tutor time — the per-learner entitlement decides.
      if (db) {
        const gate = await checkLearnerSessionAccess({
          db,
          learnerId: user.sub,
          tenantId: user.tenantId,
          tutorKey: "echo",
          subjectId: "speech",
        });
        if (gate && !gate.access.allowed) {
          return reply.code(403).send(sessionDenialPayload(gate.access));
        }
      }
      let consentRecordId: string;
      try {
        consentRecordId = await verifyConsent({
          tenantId: user.tenantId,
          learnerId: user.sub,
          ageBand,
        });
      } catch (err: any) {
        const status = err instanceof ConsentError ? err.status : 502;
        return reply.code(status).send({ error: err.message || "consent verification failed" });
      }
      const targetedSkills: string[] = Array.isArray(body.targetedSkills)
        ? body.targetedSkills
        : [];
      const locale: string = typeof body.locale === "string" ? body.locale : "en";
      // HW-09: resolve and forward the governed support context. This was the
      // one learner-facing start path that dropped it — ai-svc then defaulted
      // every learner (AAC users included) to the least supported STANDARD
      // presentation.
      const brainFetch = await fetchBrainContextDetailed(user.sub);
      const functioning = resolveSpeechBuddyFunctioningLevel(brainFetch);
      const communicationMode = resolveSpeechBuddyCommunicationMode(brainFetch);
      try {
        const session = await aiSvc.startSession({
          tenantId: user.tenantId,
          learnerId: user.sub,
          ageBand,
          locale,
          consentRecordId,
          targetedSkills,
          functioningLevel: functioning.level,
          functioningLevelSource: functioning.source,
          communicationMode,
        });
        return reply.send(session);
      } catch (err: any) {
        tutorRouteLog.logger.error({ err }, "speech_buddy.start_failed");
        return reply.code(502).send({ error: "Failed to start Speech Buddy session" });
      }
    },
  );

  // ── POST /speech-buddy/sessions/:id/turn ────────────────────────────────
  app.post<{ Params: { id: string }; Body: TurnBody }>(
    "/speech-buddy/sessions/:id/turn",
    { schema: speechBuddySessionsByIdTurnSchema },
    async (req, reply) => {
      const user = await requireChildAuth(req, reply);
      if (!user) return;
      // Discovery release, before the brain read and the ai-svc turn.
      if (await holdUntilDiscoveryReleased(db, reply, user.sub, user.tenantId)) return;
      const { id } = req.params;
      const body: TurnBody = req.body ?? {};
      if (typeof body.text !== "string" && typeof body.audioBase64 !== "string") {
        return reply.code(400).send({ error: "text or audioBase64 required" });
      }
      // Red-team G08: mid-session profile revalidation — resolve the CURRENT
      // governed level each turn; ai-svc ends the session (409
      // profile_changed) if it no longer matches the level it started under.
      const turnFunctioning = resolveSpeechBuddyFunctioningLevel(
        await fetchBrainContextDetailed(user.sub),
      );
      try {
        const out = await aiSvc.runTurn(
          id,
          {
            text: body.text,
            audioBase64: body.audioBase64,
            mimeType: typeof body.mimeType === "string" ? body.mimeType : "audio/webm",
            expectedFunctioningLevel: turnFunctioning.level,
          },
          { tenantId: user.tenantId, learnerId: user.sub },
        );
        return reply.send(out);
      } catch (err) {
        const e = err as { status?: number; message?: string };
        const status = e.status === 404 ? 404 : e.status === 409 ? 409 : 502;
        const profileChanged = status === 409 && String(e.message ?? "").includes("profile_changed");
        return reply.code(status).send({
          error: e.message || "turn failed",
          ...(profileChanged ? { code: "profile_changed" } : {}),
        });
      }
    },
  );

  // ── POST /speech-buddy/sessions/:id/end ─────────────────────────────────
  app.post<{ Params: { id: string }; Body: EndBody }>(
    "/speech-buddy/sessions/:id/end",
    { schema: speechBuddySessionsByIdEndSchema },
    async (req, reply) => {
      const user = await requireChildAuth(req, reply);
      if (!user) return;
      const { id } = req.params;
      const reason: string = req.body?.reason ?? "completed";
      try {
        const out = await aiSvc.endSession(id, reason, {
          tenantId: user.tenantId,
          learnerId: user.sub,
        });
        return reply.send(out);
      } catch (err) {
        const e = err as { status?: number; message?: string };
        const status = e.status === 404 ? 404 : 502;
        return reply.code(status).send({ error: e.message || "end failed" });
      }
    },
  );

  // ── WS /speech-buddy/sessions/:id/stream ────────────────────────────────
  // Audio frames travel as JSON `{ type: "audio_frame", audioBase64 }`.
  // We relay each frame to ai-svc `/turn`, then push back `transcript`,
  // `buddy_text`, and `buddy_audio` (base64) events. Audio bytes are
  // released to the wire and dropped from memory.
  //
  // Auth: the WS upgrade requires the same child JWT as the HTTP routes,
  // either via the `Authorization: Bearer …` header or the `?token=` query
  // (browsers cannot set headers on WS handshakes). Tenant ownership is
  // enforced by checking the start-session record returned by ai-svc.
  // The websocket plugin is now registered eagerly at startup, so we
  // assume it is present and let any registration error fail-fast at
  // boot rather than silently dropping the WS contract here.
  app.get<{ Params: { id: string }; Querystring: { token?: string } }>(
    "/speech-buddy/sessions/:id/stream",
    { schema: getSpeechBuddySessionsByIdStreamSchema, websocket: true },
    async (conn, req) => {
      const { id } = req.params;
      const send = (msg: Record<string, unknown>) => {
        try {
          conn.socket.send(JSON.stringify(msg));
        } catch {
          /* socket closed */
        }
      };
      // ── Auth & tenant check ──────────────────────────────────────────
      const auth = req.headers.authorization;
      const queryToken = req.query?.token;
      const token = auth?.startsWith("Bearer ") ? auth.slice(7) : queryToken;
      if (!token) {
        send({ type: "error", error: "unauthorized" });
        conn.socket.close(4401, "unauthorized");
        return;
      }
      let user: ChildJWT;
      try {
        user = (await verifyJWT(token)) as unknown as ChildJWT;
      } catch {
        send({ type: "error", error: "unauthorized" });
        conn.socket.close(4401, "unauthorized");
        return;
      }
      // Validate session ownership: ai-svc enforces (tenant, learner) match
      // via the x-aivo-tenant-id / x-aivo-learner-id headers. A 404 here
      // means either the session doesn't exist or it belongs to someone
      // else — we deliberately collapse both into "not found" so this
      // endpoint can't be used as an oracle for valid session ids.
      const owner = { tenantId: user.tenantId, learnerId: user.sub };
      // Discovery release, before ai-svc is asked about the session.
      const hold = await discoveryHoldFor(db, user.sub, user.tenantId);
      if (hold) {
        // @fastify/websocket 11 hands the handler the WebSocket itself (older
        // majors wrapped it as `.socket`); the hold is sent either way.
        const ws = ((conn as { socket?: unknown }).socket ?? conn) as { send(data: string): void; close(code: number, reason: string): void };
        try {
          ws.send(JSON.stringify({ type: "error", ...hold.body }));
        } catch {
          /* socket closed */
        }
        ws.close(hold.status === 409 ? 4409 : 4503, hold.status === 409 ? "discovery review required" : "discovery release unavailable");
        return;
      }
      try {
        await aiSvc.getSession(id, owner);
      } catch (err) {
        const e = err as { status?: number };
        if (e?.status === 404) {
          send({ type: "error", error: "session not found" });
          conn.socket.close(4404, "not found");
        } else {
          send({ type: "error", error: "ai-svc unreachable" });
          conn.socket.close(4503, "upstream unavailable");
        }
        return;
      }
      send({ type: "ready", sessionId: id });
      // Register this live socket so a care-team revocation affecting this user
      // drops it at once (the consumer invokes the drop). Keyed by the token's
      // subject + learner so a per-learner revocation only closes the matching
      // stream. Unregistered when the socket closes normally.
      const unregisterLive = registerLiveChannel(user.sub, owner.learnerId, () => {
        try {
          send({ type: "error", error: "access_revoked" });
          conn.socket.close(4403, "access revoked");
        } catch {
          /* already closed */
        }
      });
      conn.socket.on("close", () => unregisterLive());
      // Barge-in: when the child interrupts mid-buddy-TTS, the client sends
      // `{ type: "barge_in" }`. We abort the in-flight ai-svc /turn fetch
      // (cancelling planning + TTS), tell the client to stop playback, and
      // accept the next audio_frame / text_turn immediately. We never wait
      // for the cancelled turn to "finish" — the AbortError just gets
      // caught in the message handler.
      let inFlight: AbortController | null = null;
      const cancelInFlight = (reason: string) => {
        if (inFlight) {
          try {
            inFlight.abort();
          } catch {
            /* noop */
          }
          inFlight = null;
          send({ type: "tts_cancelled", reason });
        }
      };
      conn.socket.on("message", async (raw: Buffer) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw.toString("utf-8"));
        } catch {
          return send({ type: "error", error: "invalid json" });
        }
        const msg = parseInbound(parsed);
        if (!msg) {
          return send({ type: "error", error: "unknown_frame" });
        }
        const emitTurn = (turn: import("../lib/aiSvc.js").TurnResponse) => {
          send({
            type: "buddy_text",
            text: turn.buddyText,
            ended: turn.ended,
            nextState: turn.nextState,
          });
          if (turn.buddyAudioBase64) {
            // Forward TTS audio back to the child. The bytes are released
            // to the wire — we never hold them on the server beyond this
            // synchronous emit. Client decodes & plays via Web Audio.
            send({
              type: "buddy_audio",
              audioBase64: turn.buddyAudioBase64,
              mimeType: "audio/mpeg",
            });
          }
          send({ type: "trace", trace: turn.trace, safetyFlags: turn.safetyFlags });
          if (turn.ended) {
            send({ type: "session_ended", reason: turn.endedReason ?? undefined });
            conn.socket.close();
          }
        };
        if (msg.type === "barge_in") {
          // Child started speaking over the buddy. Cancel the in-flight
          // turn (which is still synthesising or streaming TTS bytes) so
          // the client stops playback and we don't keep generating audio
          // the child won't hear. The next audio_frame will start a fresh
          // turn against the same session.
          cancelInFlight("barge_in");
          send({ type: "barge_in_acked" });
          return;
        }
        // G08: a 409 profile_changed from ai-svc means the governing profile
        // moved mid-session and the session was ended safely — tell the
        // client to restart with the new supports instead of a bare error.
        const handleTurnError = (e: { name?: string; message?: string }, aborted: boolean) => {
          if (e?.name === "AbortError" || aborted) return;
          if (String(e?.message ?? "").includes("profile_changed")) {
            send({ type: "session_ended", reason: "profile_changed" });
            conn.socket.close();
            return;
          }
          send({ type: "error", error: e.message ?? "turn failed" });
        };
        if (msg.type === "audio_frame") {
          // Implicit barge-in: a fresh frame from the child while a turn
          // is in flight means they didn't wait — abort the previous one.
          cancelInFlight("new_audio_frame");
          inFlight = new AbortController();
          const ac = inFlight;
          try {
            // G08: mid-session profile revalidation, per turn.
            const fl = resolveSpeechBuddyFunctioningLevel(await fetchBrainContextDetailed(user.sub));
            const turn = await aiSvc.runTurn(
              id,
              {
                audioBase64: msg.audioBase64,
                mimeType: msg.mimeType ?? "audio/webm",
                expectedFunctioningLevel: fl.level,
              },
              owner,
              { signal: ac.signal },
            );
            if (ac.signal.aborted) return; // raced with barge_in
            emitTurn(turn);
          } catch (err) {
            handleTurnError(err as { name?: string; message?: string }, ac.signal.aborted);
          } finally {
            if (inFlight === ac) inFlight = null;
          }
        } else if (msg.type === "text_turn") {
          cancelInFlight("new_text_turn");
          inFlight = new AbortController();
          const ac = inFlight;
          try {
            // G08: mid-session profile revalidation, per turn.
            const fl = resolveSpeechBuddyFunctioningLevel(await fetchBrainContextDetailed(user.sub));
            const turn = await aiSvc.runTurn(
              id,
              { text: msg.text, expectedFunctioningLevel: fl.level },
              owner,
              { signal: ac.signal },
            );
            if (ac.signal.aborted) return;
            emitTurn(turn);
          } catch (err) {
            handleTurnError(err as { name?: string; message?: string }, ac.signal.aborted);
          } finally {
            if (inFlight === ac) inFlight = null;
          }
        } else if (msg.type === "end") {
          cancelInFlight("session_end");
          try {
            const out = await aiSvc.endSession(id, msg.reason ?? "completed", owner);
            send({
              type: "session_ended",
              reason: out.endedReason,
              summary: {
                durationSeconds: out.durationSeconds,
                turnCount: out.turnCount,
                skillEvidenceTotals: out.skillEvidenceTotals,
                badgesAwarded: out.badgesAwarded,
                questAssigned: out.questAssigned,
              },
            });
          } catch (err) {
            const e = err as { message?: string };
            send({ type: "error", error: e.message ?? "end failed" });
          } finally {
            conn.socket.close();
          }
        }
      });
    },
  );
}
