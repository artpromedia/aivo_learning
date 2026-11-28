/**
 * Owned handwriting reader slot (LJ-D6, INK-04).
 *
 * The rule-based recognizer cannot read ink. This module is the ONE place a
 * qualified, owned handwriting/ink model may be bound, and it is off
 * everywhere by default:
 *
 *   AIVO_HANDWRITING_PROVIDER = none (default) | owned
 *   AIVO_HANDWRITING_MODEL_URL         in-cluster invoke URL of the model
 *   AIVO_HANDWRITING_QUALIFICATION_ID  id of the passing eval run on the
 *                                      synthetic handwriting set
 *
 * Hard rules, enforced here and not by convention:
 *   - Children's handwriting never goes to a hosted model. The model URL must
 *     name an in-cluster service (a single-label service name, `*.svc` or
 *     `*.svc.cluster.local`). Public hosts, IP literals and credentials in
 *     the URL are refused, and redirects are not followed, so a model
 *     endpoint cannot bounce strokes to the internet.
 *   - Only strokes leave this service. No learner id, tenant, prompt or
 *     expected answer is sent to the model.
 *   - A reading is a PROPOSAL for the learner to confirm. It never carries
 *     correctness and is never usable for scoring on its own: the scored
 *     answer is the one the learner confirms (LJ-D6).
 *   - Off, misconfigured or failing all report `not_available` with a reason.
 *     Nothing is guessed.
 *
 * Who may turn it on and the qualification bar:
 * docs/runbooks/owned-handwriting-reader.md.
 */
import type { InkStrokeLike } from "./stroke-feature-extractor.js";

export const HANDWRITING_PROVIDER_ENV = "AIVO_HANDWRITING_PROVIDER";
export const HANDWRITING_MODEL_URL_ENV = "AIVO_HANDWRITING_MODEL_URL";
export const HANDWRITING_QUALIFICATION_ENV = "AIVO_HANDWRITING_QUALIFICATION_ID";
export const HANDWRITING_TIMEOUT_ENV = "AIVO_HANDWRITING_TIMEOUT_MS";

export const HANDWRITING_PROVIDER_MODES = ["none", "owned"] as const;
export type HandwritingProviderMode = (typeof HANDWRITING_PROVIDER_MODES)[number];

/** Request schema the owned model endpoint must accept. */
export const HANDWRITING_REQUEST_SCHEMA = "aivo.handwriting-read/1";

const DEFAULT_TIMEOUT_MS = 5_000;
const MAX_TIMEOUT_MS = 10_000;
const MAX_STROKES = 2_000;
const MAX_POINTS = 50_000;

export type HandwritingUnavailableReason =
  | "provider_off"
  | "unknown_provider"
  | "model_url_missing"
  | "model_url_not_in_cluster"
  | "qualification_missing"
  | "no_strokes"
  | "strokes_minimized"
  | "too_much_ink"
  | "model_unreachable"
  | "model_timeout"
  | "model_error"
  | "invalid_model_response";

export interface HandwritingReadInput {
  strokes?: InkStrokeLike[];
  subject?: string;
  /** BCP-47 tag of the learner's writing language, when known. */
  locale?: string;
}

export interface HandwritingModelIdentity {
  id: string;
  version: string;
}

export type HandwritingReadResult =
  | {
      status: "proposed";
      /** What the model thinks was written. The learner must confirm it. */
      reading: { text: string; latex?: string };
      confidence: number;
      model: HandwritingModelIdentity;
      qualificationId: string;
      needsConfirmation: true;
      usableForScoring: false;
    }
  | {
      status: "not_available";
      reason: HandwritingUnavailableReason;
      needsConfirmation: true;
      usableForScoring: false;
    };

export interface HandwritingReader {
  read(input: HandwritingReadInput): Promise<HandwritingReadResult>;
}

export type EndpointCheck =
  | { ok: true; url: URL }
  | { ok: false; reason: "model_url_missing" | "model_url_not_in_cluster"; detail: string };

const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function prodLike(nodeEnv: string | undefined): boolean {
  return nodeEnv === "production" || nodeEnv === "staging";
}

/**
 * Accept only an in-cluster model endpoint. `localhost` is accepted outside
 * production and staging so the slot can be exercised against a local model
 * server; it is refused where the cluster is the only owned plane.
 */
export function checkInClusterModelEndpoint(
  raw: string | undefined,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): EndpointCheck {
  const value = raw?.trim();
  if (!value) return { ok: false, reason: "model_url_missing", detail: `${HANDWRITING_MODEL_URL_ENV} is unset` };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, reason: "model_url_not_in_cluster", detail: `${HANDWRITING_MODEL_URL_ENV} is not a URL` };
  }
  const refuse = (detail: string): EndpointCheck => ({ ok: false, reason: "model_url_not_in_cluster", detail });
  if (url.protocol !== "http:" && url.protocol !== "https:") return refuse("only http(s) model endpoints are allowed");
  if (url.username || url.password) return refuse("credentials in the model URL are refused");
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") {
    return prodLike(nodeEnv)
      ? refuse("localhost is not an in-cluster model endpoint in production or staging")
      : { ok: true, url };
  }
  if (IPV4_RE.test(host) || host.startsWith("[")) {
    return refuse("IP literals are refused: name the in-cluster Service instead");
  }
  const labels = host.split(".");
  if (!labels.every((l) => LABEL_RE.test(l))) return refuse(`"${host}" is not a valid service host name`);
  const inCluster =
    labels.length === 1 || host.endsWith(".svc") || host.endsWith(".svc.cluster.local");
  if (!inCluster) {
    return refuse(
      `"${host}" is not an in-cluster service; children's handwriting is never sent to a hosted model`,
    );
  }
  return { ok: true, url };
}

function notAvailable(reason: HandwritingUnavailableReason): HandwritingReadResult {
  return { status: "not_available", reason, needsConfirmation: true, usableForScoring: false };
}

function timeoutMs(env: NodeJS.ProcessEnv): number {
  const n = Number.parseInt(env[HANDWRITING_TIMEOUT_ENV] ?? "", 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_TIMEOUT_MS) : DEFAULT_TIMEOUT_MS;
}

export interface OwnedReaderOptions {
  url: URL;
  qualificationId: string;
  timeoutMs?: number;
  serviceToken?: string;
  fetchImpl?: typeof fetch;
}

/** Strokes as the model receives them: geometry and timing only. */
function strokesForModel(strokes: InkStrokeLike[]):
  | { ok: true; strokes: Array<{ tool?: string; points: Array<{ x: number; y: number; t?: number }> }> }
  | { ok: false; reason: HandwritingUnavailableReason } {
  const ink = strokes.filter((s) => s.tool !== "eraser");
  if (ink.length === 0) return { ok: false, reason: "no_strokes" };
  if (ink.some((s) => typeof s.points === "number")) return { ok: false, reason: "strokes_minimized" };
  if (ink.length > MAX_STROKES) return { ok: false, reason: "too_much_ink" };
  let total = 0;
  const out = ink.map((s) => {
    const pts = s.points as Array<{ x: number; y: number; t?: number }>;
    total += pts.length;
    return {
      ...(s.tool ? { tool: s.tool } : {}),
      points: pts.map((p) => (typeof p.t === "number" ? { x: p.x, y: p.y, t: p.t } : { x: p.x, y: p.y })),
    };
  });
  if (total === 0) return { ok: false, reason: "no_strokes" };
  if (total > MAX_POINTS) return { ok: false, reason: "too_much_ink" };
  return { ok: true, strokes: out };
}

function parseModelResponse(body: unknown):
  | { text: string; latex?: string; confidence: number; model: HandwritingModelIdentity }
  | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const model = b.model as Record<string, unknown> | undefined;
  if (typeof b.text !== "string" || b.text.trim() === "") return null;
  if (typeof b.confidence !== "number" || !Number.isFinite(b.confidence) || b.confidence < 0 || b.confidence > 1) {
    return null;
  }
  if (!model || typeof model.id !== "string" || typeof model.version !== "string") return null;
  return {
    text: b.text,
    ...(typeof b.latex === "string" && b.latex.trim() !== "" ? { latex: b.latex } : {}),
    confidence: b.confidence,
    model: { id: model.id, version: model.version },
  };
}

export class OwnedHandwritingReader implements HandwritingReader {
  private readonly opts: OwnedReaderOptions;

  constructor(opts: OwnedReaderOptions) {
    this.opts = opts;
  }

  get endpointHost(): string {
    return this.opts.url.host;
  }

  async read(input: HandwritingReadInput): Promise<HandwritingReadResult> {
    const prepared = strokesForModel(input.strokes ?? []);
    if (!prepared.ok) return notAvailable(prepared.reason);
    const fetchImpl = this.opts.fetchImpl ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    try {
      const res = await fetchImpl(this.opts.url.toString(), {
        method: "POST",
        // A redirect could send the strokes off-cluster; treat it as an error.
        redirect: "error",
        signal: controller.signal,
        headers: {
          "content-type": "application/json",
          ...(this.opts.serviceToken ? { authorization: `Bearer ${this.opts.serviceToken}` } : {}),
        },
        body: JSON.stringify({
          schema: HANDWRITING_REQUEST_SCHEMA,
          subject: input.subject ?? "math",
          ...(input.locale ? { locale: input.locale } : {}),
          strokes: prepared.strokes,
        }),
      });
      if (!res.ok) return notAvailable("model_error");
      let json: unknown;
      try {
        json = await res.json();
      } catch {
        return notAvailable("invalid_model_response");
      }
      const parsed = parseModelResponse(json);
      if (!parsed) return notAvailable("invalid_model_response");
      return {
        status: "proposed",
        reading: { text: parsed.text, ...(parsed.latex ? { latex: parsed.latex } : {}) },
        confidence: parsed.confidence,
        model: parsed.model,
        qualificationId: this.opts.qualificationId,
        needsConfirmation: true,
        usableForScoring: false,
      };
    } catch {
      return notAvailable(controller.signal.aborted ? "model_timeout" : "model_unreachable");
    } finally {
      clearTimeout(timer);
    }
  }
}

export type HandwritingResolution =
  | {
      mode: "none";
      state: "not_available";
      reason: "provider_off";
      reader: null;
    }
  | {
      mode: "owned";
      state: "configured";
      reader: HandwritingReader;
      endpointHost: string;
      qualificationId: string;
    }
  | {
      mode: HandwritingProviderMode | "invalid";
      requested: string;
      state: "not_available";
      reason: Exclude<HandwritingUnavailableReason, "provider_off">;
      detail: string;
      reader: null;
    };

export interface ResolveHandwritingOptions {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}

export function resolveHandwritingReader(options: ResolveHandwritingOptions = {}): HandwritingResolution {
  const env = options.env ?? process.env;
  const requested = (env[HANDWRITING_PROVIDER_ENV] ?? "").trim().toLowerCase() || "none";
  if (requested === "none") {
    return { mode: "none", state: "not_available", reason: "provider_off", reader: null };
  }
  if (requested !== "owned") {
    return {
      mode: "invalid",
      requested,
      state: "not_available",
      reason: "unknown_provider",
      detail: `${HANDWRITING_PROVIDER_ENV}="${requested}" is not one of ${HANDWRITING_PROVIDER_MODES.join(", ")}`,
      reader: null,
    };
  }
  const endpoint = checkInClusterModelEndpoint(env[HANDWRITING_MODEL_URL_ENV], env.NODE_ENV);
  if (!endpoint.ok) {
    return { mode: "owned", requested, state: "not_available", reason: endpoint.reason, detail: endpoint.detail, reader: null };
  }
  const qualificationId = (env[HANDWRITING_QUALIFICATION_ENV] ?? "").trim();
  if (!qualificationId) {
    return {
      mode: "owned",
      requested,
      state: "not_available",
      reason: "qualification_missing",
      detail: `${HANDWRITING_QUALIFICATION_ENV} must name the passing handwriting eval run before the owned reader binds`,
      reader: null,
    };
  }
  const reader = new OwnedHandwritingReader({
    url: endpoint.url,
    qualificationId,
    timeoutMs: timeoutMs(env),
    serviceToken: env.INTERNAL_SERVICE_TOKEN || undefined,
    fetchImpl: options.fetchImpl,
  });
  return { mode: "owned", state: "configured", reader, endpointHost: endpoint.url.host, qualificationId };
}

/**
 * Boot problems for the handwriting slot. Off is never a problem. Asking for
 * `owned` without a valid in-cluster endpoint and a qualification id is, so a
 * half-configured turn-on fails the rollout instead of silently serving
 * `not_available`.
 */
export function handwritingBootProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  const resolution = resolveHandwritingReader({ env });
  if (resolution.state === "not_available" && resolution.reason !== "provider_off") {
    return [resolution.detail];
  }
  return [];
}

/** Capability view (no secrets; host only). */
export function describeHandwriting(resolution: HandwritingResolution): Record<string, unknown> {
  if (resolution.state === "configured") {
    return {
      env: HANDWRITING_PROVIDER_ENV,
      mode: resolution.mode,
      state: "configured",
      endpointHost: resolution.endpointHost,
      qualificationId: resolution.qualificationId,
      proposalsOnly: true,
    };
  }
  return {
    env: HANDWRITING_PROVIDER_ENV,
    mode: resolution.mode,
    state: "not_available",
    reason: resolution.reason,
    proposalsOnly: true,
  };
}
