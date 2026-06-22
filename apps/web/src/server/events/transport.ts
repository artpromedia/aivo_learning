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

/** Build the transport implied by the environment. Returns null for the in-process-only default. */
export async function createTransportFromEnv(): Promise<EventTransport | null> {
  const url = process.env.NATS_URL;
  if (!url) return null;
  try {
    return await createNatsTransport(url);
  } catch (err) {
    // Misconfigured / client not installed → degrade to in-process rather than crash the app.
    console.error("[events] NATS_URL set but transport init failed; using in-process only:", err);
    return null;
  }
}
