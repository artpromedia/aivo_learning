/**
 * Distributed event transport (P4). The in-process bus (events/bus.ts) stays the durable spine —
 * every event is persisted to event_log and dispatched to local subscribers. This adds an OPTIONAL
 * cross-instance fan-out: when NATS_URL is set, each published event is mirrored to NATS so other
 * app/service instances can react live (websocket pushes, downstream consumers) without polling.
 *
 * Zero new dependencies + green CI: the `nats` client is loaded via a bundler-/typechecker-invisible
 * dynamic import that only runs when NATS_URL is configured. To enable in a deploy:
 *   pnpm --filter @aivo/web add nats   &&   NATS_URL=nats://nats:4222
 * Default (no NATS_URL) → null transport → behaviour identical to before.
 */
import type { AivoEvent, EventName } from "./types";

/**
 * C10 — the transport CONTRACT is modelled separately from the network
 * connection. `required` is what the deployment declared (NATS_JETSTREAM=on is
 * an explicit JetStream requirement); `active` is what actually connected. A
 * Core-NATS fallback under a JetStream requirement is `durable_degraded`,
 * never `durable_active`.
 */
export type TransportContract = "in_process" | "core_nats" | "jetstream";

export type TransportConnectionEvent = {
  type: "disconnect" | "reconnect" | "closed" | "error" | "ldm";
  detail?: string;
};

export interface EventTransport {
  readonly name: string;
  /** The contract this transport actually provides. */
  readonly contract: TransportContract;
  publish(subject: string, data: Uint8Array): Promise<void>;
  /**
   * Bind a subscription. MUST reject when the server-side subscription (stream
   * / durable consumer) could not be bound — `durable_active` is only declared
   * after every bind resolved. The handler's rejection means "retryable work
   * remains": a durable transport negative-acks so the broker redelivers.
   */
  subscribe(subject: string, handler: (data: Uint8Array) => void | Promise<void>): Promise<void>;
  /** Observe later disconnection / reconnection of the underlying connection. */
  watch?(listener: (event: TransportConnectionEvent) => void): void;
  close(): Promise<void>;
}

/** Subject namespace. Event names already use dotted segments (NATS hierarchy), e.g.
 *  aivo.events.brain.mastery.updated */
export function subjectFor(type: EventName): string {
  return `aivo.events.${type}`;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function encodeEvent(event: AivoEvent): Uint8Array {
  return encoder.encode(JSON.stringify({ ...event, occurredAt: event.occurredAt.toISOString() }));
}

export function decodeEvent(data: Uint8Array): AivoEvent {
  const o = JSON.parse(decoder.decode(data)) as Omit<AivoEvent, "occurredAt"> & { occurredAt: string };
  return { ...o, occurredAt: new Date(o.occurredAt) };
}

/**
 * Import a package by a non-literal specifier so neither the TypeScript checker nor the Next/webpack
 * bundler tries to resolve it at build time. Only invoked at runtime when the feature is enabled.
 */
const optionalImport = new Function("specifier", "return import(specifier);") as (
  specifier: string,
) => Promise<unknown>;

/** Loader for the `nats` client module. Injectable so the contract logic is testable without a broker. */
export type NatsModuleLoader = () => Promise<unknown>;
const defaultNatsLoader: NatsModuleLoader = () => optionalImport("nats");

/** Subset of the `nats` client's connection-status stream we track. */
interface NatsStatusLike {
  status?(): AsyncIterable<{ type: string; data?: unknown }>;
  closed?(): Promise<unknown>;
}

function watchNatsConnection(nc: NatsStatusLike, listener: (event: TransportConnectionEvent) => void): void {
  if (typeof nc.status === "function") {
    const iter = nc.status();
    void (async () => {
      try {
        for await (const s of iter) {
          const detail = typeof s.data === "string" ? s.data : s.data == null ? undefined : JSON.stringify(s.data);
          if (s.type === "disconnect") listener({ type: "disconnect", detail });
          else if (s.type === "reconnect") listener({ type: "reconnect", detail });
          else if (s.type === "error") listener({ type: "error", detail });
          else if (s.type === "ldm") listener({ type: "ldm", detail });
        }
      } catch (err) {
        listener({ type: "error", detail: err instanceof Error ? err.message : String(err) });
      }
    })();
  }
  if (typeof nc.closed === "function") {
    void nc
      .closed()
      .then((err) => listener({ type: "closed", detail: err instanceof Error ? err.message : undefined }))
      .catch((err: unknown) => listener({ type: "closed", detail: err instanceof Error ? err.message : String(err) }));
  }
}

/** Connect a Core-NATS-backed transport (requires the optional `nats` dependency + a reachable server). */
export async function createNatsTransport(
  url: string,
  loadNats: NatsModuleLoader = defaultNatsLoader,
): Promise<EventTransport> {
  const nats = (await loadNats()) as {
    connect(opts: { servers: string }): Promise<
      {
        publish(subject: string, data: Uint8Array): void;
        subscribe(subject: string): AsyncIterable<{ data: Uint8Array }>;
        drain(): Promise<void>;
      } & NatsStatusLike
    >;
  };
  const nc = await nats.connect({ servers: url });
  return {
    name: "nats",
    contract: "core_nats",
    async publish(subject, data) {
      nc.publish(subject, data);
    },
    async subscribe(subject, handler) {
      const sub = nc.subscribe(subject);
      void (async () => {
        for await (const m of sub) {
          try {
            await handler(m.data);
          } catch (err) {
            // Core NATS has no redelivery: the durable-consumer layer keeps the
            // retryable claim (events/durable.ts) and the recovery sweep re-runs it.
            console.error(`[events] nats handler for ${subject} failed (claim retained for recovery):`, err);
          }
        }
      })();
    },
    watch(listener) {
      watchNatsConnection(nc, listener);
    },
    async close() {
      await nc.drain();
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// JetStream (A3): durable streams + durable consumers.
//
// Plain core NATS (createNatsTransport above) is fire-and-forget fan-out: if no
// instance is subscribed when an event is published, it is gone. JetStream adds
// server-side persistence — events are retained in a stream and a *durable*
// consumer resumes from its last ack on reconnect, so a consumer that was down
// (deploy, crash, network blip) still receives everything it missed.
//
// This pairs with the app-level durability in events/durable.ts: JetStream
// guarantees the event reaches the instance at-least-once across restarts, and
// subscribeDurable() guarantees the handler runs once logically (atomic claim +
// one transaction) and never silently drops (dead-letter).
//
// Enabled with NATS_JETSTREAM=on (requires NATS_URL + a JetStream-enabled
// server). C10: this is an EXPLICIT requirement. A Core-NATS fallback keeps
// best-effort fan-out alive but is reported as durable_degraded; readiness
// refuses while the declared mode is not active.
// ─────────────────────────────────────────────────────────────────────────────

export interface JetStreamConfig {
  /** Stream name. Default "AIVO_EVENTS". */
  streamName: string;
  /** Subjects captured by the stream. Default ["aivo.events.>"]. */
  subjects: string[];
  /** Max age of retained messages, in nanoseconds. Default 7 days. 0 = unlimited. */
  maxAgeNanos: number;
  /** Durable-consumer name prefix. Default "aivo-web". */
  durablePrefix: string;
}

const DEFAULT_JETSTREAM: JetStreamConfig = {
  streamName: "AIVO_EVENTS",
  subjects: ["aivo.events.>"],
  maxAgeNanos: 7 * 24 * 60 * 60 * 1_000_000_000, // 7 days in ns (JetStream uses ns)
  durablePrefix: "aivo-web",
};

/** Build the JetStream stream/consumer config from the environment (pure; testable without a server). */
export function jetStreamConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): JetStreamConfig {
  const days = Number(env.NATS_JETSTREAM_MAX_AGE_DAYS);
  return {
    streamName: env.NATS_JETSTREAM_STREAM?.trim() || DEFAULT_JETSTREAM.streamName,
    subjects: env.NATS_JETSTREAM_SUBJECTS?.split(",").map((s) => s.trim()).filter(Boolean) ||
      DEFAULT_JETSTREAM.subjects,
    maxAgeNanos:
      Number.isFinite(days) && days > 0
        ? Math.floor(days * 24 * 60 * 60 * 1_000_000_000)
        : DEFAULT_JETSTREAM.maxAgeNanos,
    durablePrefix: env.NATS_JETSTREAM_DURABLE_PREFIX?.trim() || DEFAULT_JETSTREAM.durablePrefix,
  };
}

/**
 * Derive a stable, NATS-legal durable-consumer name for a subject. JetStream durable names may not
 * contain `.`, `>`, `*`, or whitespace, so the dotted subject is slugified. The name must be STABLE
 * across restarts (it is the server-side cursor) and UNIQUE per (prefix, subject) so each subject
 * gets its own resumable cursor. Pure + deterministic so it can be unit-tested.
 */
export function jetStreamDurableName(prefix: string, subject: string): string {
  const slug = subject
    .replace(/[.>*]/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  return `${prefix}_${slug}`;
}

/**
 * Minimal structural type for the bits of the `nats` client we use. The client is an optional,
 * runtime-only dependency (loaded via optionalImport), so we type just the surface we call rather
 * than depend on its published types at build time.
 */
interface JsMsg {
  readonly data: Uint8Array;
  /** nats.js JsMsg.info — `redeliveryCount` is 1 on the first delivery. */
  readonly info?: { redeliveryCount?: number };
  ack(): void;
  /** nats.js JsMsg.nak(millis?) — a delay asks the server to wait before redelivering. */
  nak?(millis?: number): void;
}

const clampInt = (raw: unknown, fallback: number, min: number, max: number): number => {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
};

/**
 * Redelivery delay for a nak'd JetStream message (C10 fix round 3). A bare `nak()` makes the
 * server redeliver at once, so during a database outage every delivery (claim_persist_failed →
 * bridge rejects → nak) spun at network speed per message for the whole outage. The delay is a
 * bounded exponential backoff on the server's own redelivery count: base EVENTS_JS_NAK_BASE_MS
 * (default 5 s) doubling per redelivery up to EVENTS_JS_NAK_MAX_MS (default 30 s). Work is never
 * dropped — the durable claim / reconcile sweep keep it retryable regardless of the delay.
 */
export function jetStreamNakDelayMs(
  redeliveryCount: number | undefined,
  env: Record<string, string | undefined> = process.env,
): number {
  const base = clampInt(env.EVENTS_JS_NAK_BASE_MS, 5_000, 250, 300_000);
  const max = Math.max(base, clampInt(env.EVENTS_JS_NAK_MAX_MS, 30_000, 250, 3_600_000));
  const count = Number.isFinite(redeliveryCount) ? Math.max(1, Math.floor(redeliveryCount as number)) : 1;
  const exponent = Math.min(20, count - 1);
  return Math.min(max, base * 2 ** exponent);
}
interface ConsumerOptsBuilder {
  durable(name: string): void;
  ackExplicit(): void;
  manualAck(): void;
  deliverTo(inbox: string): void;
  bind(stream: string, durable: string): void;
}
interface JetStreamManager {
  streams: {
    add(spec: unknown): Promise<unknown>;
    update(name: string, spec: unknown): Promise<unknown>;
  };
  consumers: {
    add(stream: string, cfg: unknown): Promise<unknown>;
    info?(stream: string, durable: string): Promise<unknown>;
  };
}
interface JetStreamClient {
  publish(subject: string, data: Uint8Array): Promise<unknown>;
  subscribe(subject: string, opts: ConsumerOptsBuilder): Promise<AsyncIterable<JsMsg>>;
}
interface NatsConnectionLike extends NatsStatusLike {
  jetstreamManager(): Promise<JetStreamManager>;
  jetstream(): JetStreamClient;
  drain(): Promise<void>;
}
interface NatsJetStreamModule {
  connect(opts: { servers: string }): Promise<NatsConnectionLike>;
  consumerOpts(): ConsumerOptsBuilder;
  createInbox(): string;
  RetentionPolicy?: { Limits?: string };
  StorageType?: { File?: string };
  DiscardPolicy?: { Old?: string };
  AckPolicy?: { Explicit?: string };
  DeliverPolicy?: { All?: string };
}

/** JetStream API error codes: "name already in use" for streams / consumers. */
const JS_STREAM_NAME_IN_USE = 10058;
const JS_CONSUMER_NAME_IN_USE = 10148;
function jsErrorCode(err: unknown): number | undefined {
  const e = err as { api_error?: { err_code?: number }; err_code?: number } | undefined;
  return e?.api_error?.err_code ?? e?.err_code;
}

/**
 * Connect a JetStream-backed transport (durable streams + durable consumers).
 * C10: stream/consumer setup errors are NOT swallowed — a stream that cannot be
 * ensured rejects here, and a consumer that cannot be bound rejects from
 * `subscribe`, so the caller never declares `durable_active` on a half-bound
 * transport. The only tolerated "error" is name-already-in-use (a racing peer
 * created it), which is converged by update / info.
 */
export async function createNatsJetStreamTransport(
  url: string,
  config: JetStreamConfig = jetStreamConfigFromEnv(),
  loadNats: NatsModuleLoader = defaultNatsLoader,
): Promise<EventTransport> {
  const nats = (await loadNats()) as NatsJetStreamModule;
  const nc = await nats.connect({ servers: url });

  // Ensure the stream exists (idempotent: update if present, add if not).
  const jsm = await nc.jetstreamManager();
  const streamSpec = {
    name: config.streamName,
    subjects: config.subjects,
    retention: nats.RetentionPolicy?.Limits ?? "limits",
    storage: nats.StorageType?.File ?? "file",
    max_age: config.maxAgeNanos,
    discard: nats.DiscardPolicy?.Old ?? "old",
  };
  try {
    await jsm.streams.add(streamSpec);
  } catch (addErr) {
    // Already exists (or racing peer created it): converge by updating. Any
    // OTHER failure (JetStream disabled, auth, storage) must surface.
    try {
      await jsm.streams.update(config.streamName, streamSpec);
    } catch (updateErr) {
      const detail = updateErr instanceof Error ? updateErr.message : String(updateErr);
      const cause = addErr instanceof Error ? addErr.message : String(addErr);
      throw new Error(
        `jetstream stream "${config.streamName}" could not be ensured: add failed (${cause}); update failed (${detail})`,
        { cause: updateErr },
      );
    }
  }

  const js = nc.jetstream();

  return {
    name: "nats-jetstream",
    contract: "jetstream",
    async publish(subject, data) {
      // js.publish awaits a server ack (persisted) — stronger than core publish.
      await js.publish(subject, data);
    },
    async subscribe(subject, handler) {
      const durable = jetStreamDurableName(config.durablePrefix, subject);
      // The deliver subject must be STABLE (derived from the durable name,
      // not an ephemeral inbox): the server-side consumer is created once
      // with it, and every process that binds afterwards must listen on the
      // same subject. An ephemeral inbox here left the durable consumer
      // created WITHOUT deliver_subject (a pull consumer) — the push
      // subscription bound to it and never received a message.
      const deliverSubject = `_deliver.${config.streamName}.${durable}`;
      const opts = nats.consumerOpts();
      opts.durable(durable);
      opts.ackExplicit();
      opts.manualAck();
      opts.deliverTo(deliverSubject);
      opts.bind(config.streamName, durable);
      // Ensure the PUSH consumer exists server-side (so bind() has something
      // to attach to — deliver_subject is what makes it push, not pull).
      try {
        await jsm.consumers.add(config.streamName, {
          durable_name: durable,
          ack_policy: nats.AckPolicy?.Explicit ?? "explicit",
          filter_subject: subject,
          deliver_policy: nats.DeliverPolicy?.All ?? "all",
          deliver_subject: deliverSubject,
        });
      } catch (err) {
        const code = jsErrorCode(err);
        if (code === JS_CONSUMER_NAME_IN_USE || code === JS_STREAM_NAME_IN_USE) {
          // exists — bind below
        } else if (typeof jsm.consumers.info === "function") {
          // Unknown failure: only tolerate it when the consumer verifiably exists.
          try {
            await jsm.consumers.info(config.streamName, durable);
          } catch {
            throw new Error(
              `jetstream consumer "${durable}" on "${config.streamName}" could not be ensured: ${err instanceof Error ? err.message : String(err)}`,
              { cause: err },
            );
          }
        } else {
          throw new Error(
            `jetstream consumer "${durable}" on "${config.streamName}" could not be ensured: ${err instanceof Error ? err.message : String(err)}`,
            { cause: err },
          );
        }
      }
      const sub = await js.subscribe(subject, opts);
      void (async () => {
        for await (const m of sub) {
          try {
            await handler(m.data);
            m.ack();
          } catch (err) {
            // Negative-ack so JetStream redelivers (the durable claim keeps the work retryable)
            // — WITH a bounded delay, so a rejecting consumer (DB outage) is not a hot loop.
            const delayMs = jetStreamNakDelayMs(m.info?.redeliveryCount);
            if (typeof m.nak === "function") m.nak(delayMs);
            console.error(
              `[events] jetstream handler for ${subject} failed; nak for redelivery in ${delayMs}ms (delivery #${m.info?.redeliveryCount ?? 1}):`,
              err,
            );
          }
        }
      })();
    },
    watch(listener) {
      watchNatsConnection(nc, listener);
    },
    async close() {
      await nc.drain();
    },
  };
}

/** Loopback transport for tests + single-process dev. Records published frames and fans out locally. */
export interface InMemoryTransport extends EventTransport {
  readonly published: Array<{ subject: string; data: Uint8Array }>;
  /** Test hook — simulate a connection lifecycle event to every watcher. */
  emitConnection(event: TransportConnectionEvent): void;
}

export interface InMemoryTransportOptions {
  /** Contract the fake claims to provide (default "core_nats"). */
  contract?: TransportContract;
  /** Test hook — make publish reject (a broker outage). */
  failPublish?: () => Error | null;
  /** Test hook — make subscribe reject for a subject (a consumer that cannot bind). */
  failSubscribe?: (subject: string) => Error | null;
}

export function createInMemoryTransport(options: InMemoryTransportOptions = {}): InMemoryTransport {
  const handlers = new Map<string, Array<(d: Uint8Array) => void | Promise<void>>>();
  const published: Array<{ subject: string; data: Uint8Array }> = [];
  const watchers: Array<(event: TransportConnectionEvent) => void> = [];
  return {
    name: "memory",
    contract: options.contract ?? "core_nats",
    published,
    async publish(subject, data) {
      const outage = options.failPublish?.();
      if (outage) throw outage;
      published.push({ subject, data });
      // Handler rejections propagate (as a broker nak would surface a failed delivery).
      for (const h of handlers.get(subject) ?? []) await h(data);
    },
    async subscribe(subject, handler) {
      const bindErr = options.failSubscribe?.(subject);
      if (bindErr) throw bindErr;
      const list = handlers.get(subject) ?? [];
      list.push(handler);
      handlers.set(subject, list);
    },
    watch(listener) {
      watchers.push(listener);
    },
    emitConnection(event) {
      for (const w of watchers) w(event);
    },
    async close() {
      handlers.clear();
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// A10/C10 — observable transport state, modelled as REQUIRED contract vs ACTIVE
// contract vs connection state.
//
//   - "in_process_default"  no NATS_URL → in-process is the intended mode.
//   - "durable_binding"     the required transport connected, subscriptions
//                           not yet (all) bound — NOT active.
//   - "durable_active"      required contract connected AND every subscription
//                           bound. Set ONLY by markTransportBound().
//   - "durable_degraded"    durable was requested but the required contract is
//                           not what runs: init failed, or JetStream was
//                           required and only Core NATS came up.
//   - "durable_disconnected" was active; the connection dropped and has not
//                           reconnected yet.
// ─────────────────────────────────────────────────────────────────────────────
export type TransportState =
  | "in_process_default"
  | "durable_binding"
  | "durable_active"
  | "durable_degraded"
  | "durable_disconnected";

/**
 * Stable, value-free reason code for a non-active durable transport (C10 fix round 3). This is
 * what unauthenticated surfaces (/api/ready) expose; the free-text `lastError` (broker/JetStream
 * API messages, stream/consumer names) stays in the server log only.
 */
export type TransportErrorCode =
  | "not_initialised"
  | "connect_failed"
  | "jetstream_unavailable"
  | "bind_failed"
  | "disconnected"
  | "connection_error"
  | "lame_duck";

export interface TransportStatus {
  /**
   * True once a connect was ATTEMPTED in this process (createTransportFromEnv
   * ran). Until then `required`/`state` are the boot defaults and say nothing
   * about the environment — readiness judges the declared mode from env instead.
   */
  attempted: boolean;
  /** What the deployment declared (from env). */
  required: TransportContract;
  /** What actually connected, or null when no broker transport is wired. */
  active: TransportContract | null;
  state: TransportState;
  /** True when the required contract is active and every subscription is bound. */
  meetsContract: boolean;
  connected: boolean;
  boundSubjects: number;
  expectedSubjects: number;
  /** Free text from the broker/client — SERVER LOG ONLY, never on an unauthenticated response. */
  lastError: string | null;
  /** Stable reason code paired with `lastError`; safe to expose. */
  errorCode: TransportErrorCode | null;
  updatedAt: string;
}

// Process-wide (globalThis) like the bus: `next dev` can hold several module copies.
const statusState = ((globalThis as { __aivoWebTransportStatus?: { status: TransportStatus } }).__aivoWebTransportStatus ??= {
  status: {
    attempted: false,
    required: "in_process",
    active: null,
    state: "in_process_default",
    meetsContract: true,
    connected: false,
    boundSubjects: 0,
    expectedSubjects: 0,
    lastError: null,
    errorCode: null,
    updatedAt: new Date(0).toISOString(),
  },
});

function setStatus(patch: Partial<TransportStatus>): TransportStatus {
  const next: TransportStatus = { ...statusState.status, ...patch, updatedAt: new Date().toISOString() };
  // A cleared error clears its code too (a stale code must never outlive its text).
  if (patch.lastError === null && patch.errorCode === undefined) next.errorCode = null;
  next.meetsContract =
    next.required === "in_process"
      ? next.state === "in_process_default"
      : next.state === "durable_active" && next.active === next.required;
  statusState.status = next;
  return next;
}

/** The contract the environment declares. NATS_JETSTREAM=on is an EXPLICIT JetStream requirement. */
export function requiredTransportContract(
  env: Record<string, string | undefined> = process.env,
): TransportContract {
  if (!env.NATS_URL) return "in_process";
  return (env.NATS_JETSTREAM ?? "").toLowerCase() === "on" ? "jetstream" : "core_nats";
}

export function getTransportState(): TransportState {
  return statusState.status.state;
}
export function getTransportStatus(): TransportStatus {
  return { ...statusState.status };
}
/** True when the REQUIRED contract is the one running (in-process, or the declared broker mode bound). */
export function transportMeetsContract(): boolean {
  return statusState.status.meetsContract;
}
/** True when durable transport was REQUESTED (NATS_URL set) — used by readiness. */
export function durableTransportRequested(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.NATS_URL);
}

/**
 * Declare the subscription bind result. `durable_active` is set ONLY here, and
 * only when the active contract equals the required one and every expected
 * subscription bound.
 */
export function markTransportBound(bound: number, expected: number): TransportStatus {
  const s = statusState.status;
  if (s.active === null) {
    return setStatus({ state: "durable_degraded", boundSubjects: bound, expectedSubjects: expected, lastError: "no transport connected", errorCode: "bind_failed" });
  }
  if (s.active !== s.required) {
    return setStatus({
      state: "durable_degraded",
      boundSubjects: bound,
      expectedSubjects: expected,
      lastError: s.lastError ?? `required ${s.required} but ${s.active} is active`,
      errorCode: s.errorCode ?? "jetstream_unavailable",
    });
  }
  if (bound < expected) {
    return setStatus({
      state: "durable_degraded",
      boundSubjects: bound,
      expectedSubjects: expected,
      lastError: `only ${bound}/${expected} subscriptions bound`,
      errorCode: "bind_failed",
    });
  }
  return setStatus({ state: "durable_active", connected: true, boundSubjects: bound, expectedSubjects: expected, lastError: null });
}

/** Track a later connection event from the active transport. */
export function markTransportConnection(event: TransportConnectionEvent): TransportStatus {
  const s = statusState.status;
  if (s.required === "in_process") return s;
  switch (event.type) {
    case "disconnect":
      return setStatus({ state: "durable_disconnected", connected: false, lastError: event.detail ?? "disconnected", errorCode: "disconnected" });
    case "reconnect": {
      // The nats client re-establishes subscriptions itself on reconnect; the
      // contract holds again only if the active contract is the required one
      // and every subscription had been bound.
      const fullyBound = s.boundSubjects >= s.expectedSubjects && s.expectedSubjects > 0;
      if (s.active === s.required && fullyBound) {
        return setStatus({ state: "durable_active", connected: true, lastError: null });
      }
      return setStatus({ state: s.active === s.required ? "durable_binding" : "durable_degraded", connected: true });
    }
    case "closed":
    case "error":
      return setStatus({
        state: event.type === "closed" ? "durable_degraded" : s.state,
        connected: event.type === "closed" ? false : s.connected,
        lastError: event.detail ?? event.type,
        errorCode: event.type === "closed" ? "disconnected" : "connection_error",
      });
    case "ldm":
      return setStatus({ lastError: `server entering lame-duck mode${event.detail ? `: ${event.detail}` : ""}`, errorCode: "lame_duck" });
    default:
      return s;
  }
}

/** Record a failed init / bind so the status carries the reason. */
export function markTransportFailure(err: unknown): TransportStatus {
  const s = statusState.status;
  if (s.required === "in_process") return s;
  return setStatus({ state: "durable_degraded", lastError: err instanceof Error ? err.message : String(err), errorCode: "bind_failed" });
}

/**
 * Readiness verdict for the event transport. An explicit JetStream requirement
 * that is not active is a PROBLEM (readiness refuses: workloads depending on
 * durable delivery must not be promoted onto a Core-NATS or in-process
 * fallback). A plain NATS_URL request that degraded is a WARNING (accepted
 * writes stay on the persisted event log; cross-worker fan-out is lost).
 */
export function transportReadiness(
  env: Record<string, string | undefined> = process.env,
): { status: TransportStatus; problems: string[]; warnings: string[] } {
  let status = getTransportStatus();
  const declared = requiredTransportContract(env);
  if (!status.attempted && declared !== "in_process") {
    // Nothing has attempted the transport in this process yet (the bind runs
    // inside getDb(); on a fresh pod the readiness probe arrives first). The
    // boot-default status must not be mistaken for a verdict: judge the mode
    // the ENVIRONMENT declares, and report it as not initialised.
    status = {
      ...status,
      required: declared,
      active: null,
      state: "durable_degraded",
      meetsContract: false,
      connected: false,
      boundSubjects: 0,
      expectedSubjects: 0,
      lastError: "event transport not initialised (no connect attempted in this process yet)",
      errorCode: "not_initialised",
    };
  }
  const problems: string[] = [];
  const warnings: string[] = [];
  if (status.required === "jetstream" && !status.meetsContract) {
    // Problem KEYS and states only: the stable reason code, never the broker's free text
    // (this string reaches the unauthenticated readiness response; see /api/ready).
    problems.push(
      `event_transport_required_mode_not_active: NATS_JETSTREAM=on requires the JetStream transport to be bound (state=${status.state}, active=${status.active ?? "none"}${status.errorCode ? `, reason=${status.errorCode}` : ""})`,
    );
  } else if (status.required === "core_nats" && !status.meetsContract) {
    warnings.push(
      `event_transport_degraded: NATS_URL is set but the durable transport is not active (state=${status.state}, in-process fanout only)`,
    );
  }
  return { status, problems, warnings };
}

/** Test hooks — reset / force the process-wide status. */
export function _resetTransportStatusForTests(): void {
  statusState.status = {
    attempted: false,
    required: "in_process",
    active: null,
    state: "in_process_default",
    meetsContract: true,
    connected: false,
    boundSubjects: 0,
    expectedSubjects: 0,
    lastError: null,
    errorCode: null,
    updatedAt: new Date().toISOString(),
  };
}
export function _setTransportStatusForTests(patch: Partial<TransportStatus>): TransportStatus {
  // A forced status models "after an attempt" unless the test says otherwise.
  return setStatus({ attempted: true, ...patch });
}

export interface CreateTransportOptions {
  env?: Record<string, string | undefined>;
  loadNats?: NatsModuleLoader;
}

/**
 * Build the transport implied by the environment. Returns null for the
 * in-process-only default. On success the status is `durable_binding` (or
 * `durable_degraded` for a Core-NATS fallback under a JetStream requirement):
 * the caller binds subscriptions and calls markTransportBound() to reach
 * `durable_active`. Never throws on boot; the failure is recorded in status.
 */
export async function createTransportFromEnv(options: CreateTransportOptions = {}): Promise<EventTransport | null> {
  const env = options.env ?? process.env;
  const loadNats = options.loadNats ?? defaultNatsLoader;
  const url = env.NATS_URL;
  const required = requiredTransportContract(env);
  if (!url || required === "in_process") {
    setStatus({ attempted: true, required: "in_process", active: null, state: "in_process_default", connected: false, boundSubjects: 0, expectedSubjects: 0, lastError: null });
    return null;
  }
  // Declare the requirement now, but do NOT reset `active`/`connected` while a
  // previously connected transport is still the wired bus transport (a
  // reconnect attempt under a live Core-NATS fallback): the status only moves
  // once THIS attempt's result is known, so an in-progress reconnect never
  // reports "nothing connected" for a fan-out that is still running.
  const live = statusState.status.active !== null && statusState.status.connected;
  setStatus(
    live
      ? { attempted: true, required }
      : { attempted: true, required, active: null, state: "durable_degraded", connected: false, boundSubjects: 0, expectedSubjects: 0, lastError: null },
  );
  const jetStream = required === "jetstream";
  /** Total failure: nothing new connected. Keep a still-live previous transport's facts. */
  const recordFailure = (lastError: string): void => {
    const s = statusState.status;
    if (s.active !== null && s.connected) setStatus({ state: "durable_degraded", lastError, errorCode: "connect_failed" });
    else setStatus({ active: null, state: "durable_degraded", connected: false, boundSubjects: 0, expectedSubjects: 0, lastError, errorCode: "connect_failed" });
  };
  try {
    const t = jetStream
      ? await createNatsJetStreamTransport(url, jetStreamConfigFromEnv(env), loadNats)
      : await createNatsTransport(url, loadNats);
    setStatus({ active: t.contract, state: "durable_binding", connected: true, boundSubjects: 0, expectedSubjects: 0, lastError: null });
    return t;
  } catch (err) {
    if (jetStream) {
      // JetStream unavailable (server has it disabled, or `nats` too old). Keep
      // best-effort fan-out on core NATS, but the REQUIRED contract is not met:
      // this is durable_degraded, never durable_active.
      console.error("[events] NATS_JETSTREAM=on but JetStream init failed; trying core NATS:", err);
      const jsError = err instanceof Error ? err.message : String(err);
      try {
        const t = await createNatsTransport(url, loadNats);
        setStatus({
          active: t.contract,
          state: "durable_degraded",
          connected: true,
          boundSubjects: 0,
          expectedSubjects: 0,
          lastError: `jetstream required but only core NATS connected: ${jsError}`,
          errorCode: "jetstream_unavailable",
        });
        console.error("[events] core NATS connected as FALLBACK; JetStream required → DURABLE DEGRADED (readiness refuses)");
        return t;
      } catch (err2) {
        console.error("[events] core NATS also failed; DURABLE DEGRADED (in-process fanout only):", err2);
        recordFailure(`jetstream: ${jsError}; core: ${err2 instanceof Error ? err2.message : String(err2)}`);
        return null;
      }
    }
    // Durable was requested but init failed. Do NOT pretend this is the normal
    // in-process default — mark it degraded so readiness can surface it.
    console.error("[events] NATS_URL set but transport init failed; DURABLE DEGRADED (in-process fanout only):", err);
    recordFailure(err instanceof Error ? err.message : String(err));
    return null;
  }
}
