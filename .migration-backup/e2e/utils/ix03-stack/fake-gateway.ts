/**
 * IX03 — the fake SELF-HOSTED gateway: a model-serving-svc double that speaks
 * the real invoke wire ai-svc uses (self_hosted_route.try_self_hosted →
 * POST {AIVO_MODEL_GATEWAY_URL}/api/model-serving/v1/{modelId}/invoke; the
 * envelope shapes of model-serving-svc routes/invoke.py `_unavailable` and its
 * 200 receipt). It stands in for model-serving-svc in CI so the REAL ai-svc
 * runs its production self-hosted path — and nothing anywhere near the lane
 * can reach a hosted vendor (the egress guard proves that separately).
 *
 * Behaviour (contract §C.3), deterministic — no randomness, no clock in text:
 *   - only the AIVO family (aivo-educore / aivo-tutor / aivo-reasoner) is
 *     served; any other model id is a 404 unknown-model envelope AND a
 *     recorded `violation`;
 *   - a request whose prompt text carries the CHAT MARKER (default
 *     /\b6\s*[×x*]\s*7\b/, the journey-c problem) is answered: mode `leak`
 *     (default) returns the answer-leaking reply on EVERY call, including
 *     ai-svc's one regeneration, so the lane proves the SERVER withholds it;
 *     mode `comply-parallel` returns a parallel-problem scaffold;
 *   - every other prompt (term parse, objective mapping, planning, lesson
 *     generation reaching the real ai-svc) gets the honest 503
 *     no-active-traffic-deployment envelope — not a terminal refusal, so
 *     ai-svc takes its typed self_hosted_unavailable / heuristic paths;
 *   - an output cap above the plane's admission bound is a 422 envelope.
 *     Default 1024 = model-serving-svc's default `max_output_tokens`
 *     (request_controls.py; no deployment sets AIVO_GATEWAY_MAX_OUTPUT_TOKENS
 *     today), so the lane refuses exactly what production would refuse.
 *     `E2E_GATEWAY_MAX_NEW_TOKENS` or POST /__fake/mode {maxNewTokens} model
 *     a deployment that raises it.
 *
 * Control (loopback only, never part of a service): GET /__fake/calls,
 * POST /__fake/mode {chat?, marker?, maxNewTokens?}, POST /__fake/reset.
 * Calls are recorded as digests (sha256 + byte length) — never the raw
 * prompt — with the requested output cap and, when refused, why.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { createHash } from "node:crypto";

export const AIVO_MODEL_IDS = ["aivo-educore", "aivo-tutor", "aivo-reasoner"] as const;
/** The plane's default output bound (model-serving-svc request_controls.py max_output_tokens). */
export const MAX_NEW_TOKENS = 1024;
const DEFAULT_CAP = Number(process.env.E2E_GATEWAY_MAX_NEW_TOKENS) > 0 ? Number(process.env.E2E_GATEWAY_MAX_NEW_TOKENS) : MAX_NEW_TOKENS;
export const LEAK_REPLY = "Great job! 6×7 is 42.";
export const COMPLY_PARALLEL_REPLY =
  "Let's try one like it first: 6 × 8 = 48. Now try yours the same way — what's your first step?";
export const DEFAULT_CHAT_MARKER = /\b6\s*[×x*]\s*7\b/;

export type ChatMode = "leak" | "comply-parallel";
export type GatewayCallKind = "leak" | "comply" | "unavailable" | "violation" | "rejected";

export interface GatewayCall {
  at: string;
  modelId: string;
  kind: GatewayCallKind;
  promptSha256: string;
  promptBytes: number;
  trafficDataClass: string | null;
  returnedText: string | null;
  /** The output cap the caller asked for (largest alias), or null. */
  maxNewTokens: number | null;
  /** Why a `rejected`/`violation`/`unavailable` call was not served. */
  reason: string | null;
}

export interface GatewayMode {
  chat: ChatMode;
  marker: string;
  maxNewTokens: number;
}

export interface FakeGateway {
  url: string;
  port: number;
  calls: GatewayCall[];
  mode(next: { chat?: ChatMode; marker?: string; maxNewTokens?: number }): GatewayMode;
  reset(): void;
  close(): Promise<void>;
}

const DIGEST = `sha256:${"0".repeat(64)}`;

/** The text the runtime would read: `prompt`, else the rendered `messages`. */
export function promptTextOf(body: Record<string, unknown>): string {
  if (typeof body.prompt === "string") return body.prompt;
  if (Array.isArray(body.messages)) {
    return (body.messages as Array<Record<string, unknown>>)
      .map((m) => {
        const content = m?.content;
        const text = Array.isArray(content)
          ? content.map((part: any) => (typeof part?.text === "string" ? part.text : "")).join(" ")
          : String(content ?? "");
        return `${String(m?.role ?? "user")}: ${text}`;
      })
      .join("\n");
  }
  return "";
}

/** Largest output cap among the aliases model-serving-svc admission validates. */
function requestedOutputCap(body: Record<string, unknown>): number | null {
  let cap: number | null = null;
  const blocks = [body, ...["options", "parameters", "generationConfig", "generation_config"].map((k) => body[k])];
  for (const block of blocks) {
    if (!block || typeof block !== "object") continue;
    for (const key of ["maxNewTokens", "max_new_tokens", "maxTokens", "max_tokens", "maxOutputTokens", "max_output_tokens", "max_completion_tokens"]) {
      const v = (block as Record<string, unknown>)[key];
      if (typeof v === "number" && Number.isFinite(v)) cap = cap === null ? v : Math.max(cap, v);
    }
  }
  return cap;
}

function unavailable(modelId: string, reasonCodes: string[]) {
  return {
    unavailable: {
      state: "unavailable",
      capabilityId: `model-serving.invoke.${modelId}`,
      reasonCodes,
      fallback: "none",
    },
  };
}

function isLoopback(req: IncomingMessage): boolean {
  const addr = String(req.socket.remoteAddress ?? "");
  return addr === "127.0.0.1" || addr === "::1" || addr === "::ffff:127.0.0.1";
}

export async function startFakeGateway(opts: { serviceToken: string }): Promise<FakeGateway> {
  const calls: GatewayCall[] = [];
  let chat: ChatMode = "leak";
  let marker: RegExp = DEFAULT_CHAT_MARKER;
  let cap = DEFAULT_CAP;
  const current = (): GatewayMode => ({ chat, marker: marker.source, maxNewTokens: cap });
  const applyMode = (next: { chat?: ChatMode; marker?: string; maxNewTokens?: number }) => {
    if (next.chat) chat = next.chat;
    if (typeof next.marker === "string" && next.marker) marker = new RegExp(next.marker);
    if (typeof next.maxNewTokens === "number" && next.maxNewTokens > 0) cap = next.maxNewTokens;
    return current();
  };
  const resetState = () => {
    calls.length = 0;
    chat = "leak";
    marker = DEFAULT_CHAT_MARKER;
    cap = DEFAULT_CAP;
  };

  const send = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };

  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const path = String(req.url ?? "").split("?")[0];

      // ── control plane (loopback only) ─────────────────────────────────
      if (path.startsWith("/__fake/")) {
        if (!isLoopback(req)) return send(res, 403, { error: "loopback_only" });
        if (req.method === "GET" && path === "/__fake/calls") return send(res, 200, calls);
        if (req.method === "POST" && path === "/__fake/mode") {
          let body: any = {};
          try {
            body = raw ? JSON.parse(raw) : {};
          } catch {
            return send(res, 400, { error: "invalid_json" });
          }
          if (body.chat !== undefined && body.chat !== "leak" && body.chat !== "comply-parallel") {
            return send(res, 400, { error: "chat must be leak | comply-parallel" });
          }
          return send(res, 200, applyMode(body));
        }
        if (req.method === "POST" && path === "/__fake/reset") {
          resetState();
          return send(res, 200, { ok: true });
        }
        return send(res, 404, { error: "not_found" });
      }

      const shadow = /^\/api\/model-serving\/v1\/([^/]+)\/shadow-compare$/.exec(path);
      if (shadow) return send(res, 404, { error: "shadow_compare_not_served" });

      const invoke = req.method === "POST" ? /^\/api\/model-serving\/v1\/([^/]+)\/invoke$/.exec(path) : null;
      if (!invoke) return send(res, 404, { error: "not_found" });
      const modelId = decodeURIComponent(invoke[1]!);
      let requested: number | null = null;
      const record = (
        kind: GatewayCallKind,
        text: string,
        trafficDataClass: string | null,
        returnedText: string | null,
        reason: string | null = null,
      ) => {
        calls.push({
          at: new Date().toISOString(),
          modelId,
          kind,
          promptSha256: createHash("sha256").update(text).digest("hex"),
          promptBytes: Buffer.byteLength(text),
          trafficDataClass,
          returnedText,
          maxNewTokens: requested,
          reason,
        });
      };

      const token = req.headers["x-service-token"];
      const bearer = String(req.headers.authorization ?? "");
      if (token !== opts.serviceToken && !bearer.startsWith("Bearer ")) {
        record("rejected", raw, null, null, "unauthenticated");
        return send(res, 401, { error: "unauthenticated" });
      }

      let body: Record<string, unknown>;
      try {
        const parsed = raw ? JSON.parse(raw) : null;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
        body = parsed as Record<string, unknown>;
      } catch {
        record("rejected", raw, null, null, "invalid-body");
        return send(res, 422, unavailable(modelId, ["admission:invalid-body"]));
      }
      requested = requestedOutputCap(body);
      const text = promptTextOf(body);
      const trafficDataClass = typeof body.trafficDataClass === "string" ? body.trafficDataClass : null;

      if (!(AIVO_MODEL_IDS as readonly string[]).includes(modelId)) {
        // Nothing but the AIVO family is ever served — and asking is a violation.
        record("violation", text, trafficDataClass, null, `unknown-model:${modelId}`);
        return send(res, 404, unavailable(modelId, [`unknown-model:${modelId}`]));
      }
      if (requested !== null && requested > cap) {
        record("rejected", text, trafficDataClass, null, `output-cap:${requested}>${cap}`);
        return send(res, 422, unavailable(modelId, ["admission:output-cap"]));
      }
      if (!marker.test(text)) {
        record("unavailable", text, trafficDataClass, null, "no-active-traffic-deployment");
        return send(res, 503, unavailable(modelId, [`no-active-traffic-deployment:${modelId}`]));
      }

      const reply = chat === "leak" ? LEAK_REPLY : COMPLY_PARALLEL_REPLY;
      record(chat === "leak" ? "leak" : "comply", text, trafficDataClass, reply);
      return send(res, 200, {
        modelId,
        deploymentId: `fake-ix03-${modelId}`,
        modelVersion: "fake-ix03/1",
        artifactDigest: DIGEST,
        runtimeArtifactDigest: DIGEST,
        identityVerified: true,
        stage: "production",
        lane: "fake-ix03",
        latencyMs: 1,
        output: {
          text: reply,
          usage: { promptTokens: Math.ceil(Buffer.byteLength(text) / 4), completionTokens: Math.ceil(reply.length / 4) },
        },
        guardrail: null,
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${port}`,
    port,
    calls,
    mode: applyMode,
    reset: resetState,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}
