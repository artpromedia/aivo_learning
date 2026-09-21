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

export interface EventTransport {
  readonly name: string;
  publish(subject: string, data: Uint8Array): Promise<void>;
  subscribe(subject: string, handler: (data: Uint8Array) => void | Promise<void>): Promise<void>;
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

/** Connect a NATS-backed transport (requires the optional `nats` dependency + a reachable server). */
export async function createNatsTransport(url: string): Promise<EventTransport> {
  const nats = (await optionalImport("nats")) as {
    connect(opts: { servers: string }): Promise<{
      publish(subject: string, data: Uint8Array): void;
      subscribe(subject: string): AsyncIterable<{ data: Uint8Array }>;
      drain(): Promise<void>;
    }>;
  };
  const nc = await nats.connect({ servers: url });
  return {
    name: "nats",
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
            console.error(`[events] nats handler for ${subject} failed:`, err);
          }
        }
      })();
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
// subscribeDurable() guarantees the handler runs exactly-once (idempotency
// ledger) and never silently drops (dead-letter). Belt and suspenders.
//
// Enabled with NATS_JETSTREAM=on (requires NATS_URL + a JetStream-enabled
// server). Falls back to core NATS, then to in-process, so a missing/og server
// never crashes boot.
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
  ack(): void;
  nak?(): void;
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
  consumers: { add(stream: string, cfg: unknown): Promise<unknown> };
}
interface JetStreamClient {
  publish(subject: string, data: Uint8Array): Promise<unknown>;
  subscribe(subject: string, opts: ConsumerOptsBuilder): Promise<AsyncIterable<JsMsg>>;
}
interface NatsConnectionLike {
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

/** Connect a JetStream-backed transport (durable streams + durable consumers). */
export async function createNatsJetStreamTransport(
  url: string,
  config: JetStreamConfig = jetStreamConfigFromEnv(),
): Promise<EventTransport> {
  const nats = (await optionalImport("nats")) as NatsJetStreamModule;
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
  } catch {
    // Already exists (or racing peer created it): converge by updating.
    try {
      await jsm.streams.update(config.streamName, streamSpec);
    } catch (err) {
      console.error(`[events] jetstream stream ensure for ${config.streamName} failed:`, err);
    }
  }

  const js = nc.jetstream();

  return {
    name: "nats-jetstream",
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
      } catch {
        /* already exists — fine */
      }
      const sub = await js.subscribe(subject, opts);
      void (async () => {
        for await (const m of sub) {
          try {
            await handler(m.data);
            m.ack();
          } catch (err) {
            // Negative-ack so JetStream redelivers (subscribeDurable handles idempotency).
            if (typeof m.nak === "function") m.nak();
            console.error(`[events] jetstream handler for ${subject} failed:`, err);
          }
        }
      })();
    },
    async close() {
      await nc.drain();
    },
  };
}

/** Loopback transport for tests + single-process dev. Records published frames and fans out locally. */
export interface InMemoryTransport extends EventTransport {
  readonly published: Array<{ subject: string; data: Uint8Array }>;
}

export function createInMemoryTransport(): InMemoryTransport {
  const handlers = new Map<string, Array<(d: Uint8Array) => void | Promise<void>>>();
  const published: Array<{ subject: string; data: Uint8Array }> = [];
  return {
    name: "memory",
    published,
    async publish(subject, data) {
      published.push({ subject, data });
      for (const h of handlers.get(subject) ?? []) await h(data);
    },
    async subscribe(subject, handler) {
      const list = handlers.get(subject) ?? [];
      list.push(handler);
      handlers.set(subject, list);
    },
    async close() {
      handlers.clear();
    },
  };
}

/**
 * A10 — transport state is OBSERVABLE, so a required-durable deployment that
 * fell back to in-process is DETECTABLE (readiness reports it) instead of
 * silently degrading:
 *   - "in_process_default": no NATS_URL → in-process is the intended mode.
 *   - "durable_active": NATS_URL set and the broker transport connected.
 *   - "durable_degraded": NATS_URL set (durable REQUESTED) but init failed —
 *     the write path stays on the persisted event log, but cross-worker fanout
 *     is NOT active. This is the state the old code hid.
 */
export type TransportState = "in_process_default" | "durable_active" | "durable_degraded";
let transportState: TransportState = "in_process_default";
export function getTransportState(): TransportState {
  return transportState;
}
/** True when durable transport was REQUESTED (NATS_URL set) — used by readiness. */
export function durableTransportRequested(): boolean {
  return Boolean(process.env.NATS_URL);
}

/** Build the transport implied by the environment. Returns null for the in-process-only default. */
export async function createTransportFromEnv(): Promise<EventTransport | null> {
  const url = process.env.NATS_URL;
  if (!url) {
    transportState = "in_process_default";
    return null;
  }
  const jetStream = (process.env.NATS_JETSTREAM ?? "").toLowerCase() === "on";
  try {
    const t = jetStream ? await createNatsJetStreamTransport(url) : await createNatsTransport(url);
    transportState = "durable_active";
    return t;
  } catch (err) {
    if (jetStream) {
      // JetStream unavailable (server has it disabled, or `nats` too old) → try plain core NATS,
      // then in-process. Never crash boot over an eventing-transport downgrade.
      console.error("[events] NATS_JETSTREAM=on but JetStream init failed; trying core NATS:", err);
      try {
        const t = await createNatsTransport(url);
        transportState = "durable_active";
        return t;
      } catch (err2) {
        console.error("[events] core NATS also failed; DURABLE DEGRADED (in-process fanout only):", err2);
        transportState = "durable_degraded";
        return null;
      }
    }
    // Durable was requested but init failed. Do NOT pretend this is the normal
    // in-process default — mark it degraded so readiness can surface it.
    console.error("[events] NATS_URL set but transport init failed; DURABLE DEGRADED (in-process fanout only):", err);
    transportState = "durable_degraded";
    return null;
  }
}
