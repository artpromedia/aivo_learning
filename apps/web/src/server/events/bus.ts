/**
 * Typed event bus. publish() persists the event to event_log (the durable spine), mirrors it to the
 * optional distributed transport (P4 — NATS, cross-instance fan-out), then fans out to in-process
 * subscribers. A failing subscriber or transport is isolated (logged, never breaks publish),
 * mirroring the legacy "best-effort transport, never roll back the write" pattern.
 */
import type { Db } from "../db/client";
import { eventLog } from "../db/schema";
import { EVENTS, type AivoEvent, type EventName } from "./types";
import {
  type EventTransport,
  subjectFor,
  encodeEvent,
  decodeEvent,
} from "./transport";

export type Subscriber = (db: Db, event: AivoEvent) => Promise<void> | void;

/**
 * Bus state is process-wide (globalThis), NOT module-scoped: `next dev`
 * can instantiate a fresh copy of this module per on-demand route
 * compilation, and with the db/bootstrap singleton also process-wide the
 * transport is only wired ONCE — a module-scoped bus in a later copy would
 * publish with no transport (events never reach JetStream) and no
 * subscribers. Same pattern as db/client.ts.
 */
interface BusState {
  subscribers: Map<EventName, Subscriber[]>;
  transport: EventTransport | null;
}
const state: BusState = ((globalThis as { __aivoWebBus?: BusState }).__aivoWebBus ??= {
  subscribers: new Map(),
  transport: null,
});

export function subscribe(type: EventName, handler: Subscriber): void {
  const list = state.subscribers.get(type) ?? [];
  list.push(handler);
  state.subscribers.set(type, list);
}

/** Active distributed transport, or null for in-process only (the default). */
export function setTransport(t: EventTransport | null): void {
  state.transport = t;
}
export function getActiveTransport(): EventTransport | null {
  return state.transport;
}

export interface PublishInput<T = Record<string, unknown>> {
  type: EventName;
  tenantId: string;
  subjectId?: string;
  source?: string;
  payload: T;
}

/**
 * Run the in-process subscribers for an event. Isolated per handler. Exported so the durable-consumer
 * layer (events/durable.ts) can replay a dead-lettered event back through the same fan-out, and so
 * cross-instance redelivery shares one code path.
 */
export async function dispatchLocal(db: Db, event: AivoEvent): Promise<void> {
  for (const handler of state.subscribers.get(event.type) ?? []) {
    try {
      await handler(db, event);
    } catch (err) {
      console.error(`[events] subscriber for ${event.type} failed:`, err);
    }
  }
}

export async function publish<T extends Record<string, unknown>>(db: Db, input: PublishInput<T>): Promise<AivoEvent<T>> {
  const [row] = await db
    .insert(eventLog)
    .values({
      tenantId: input.tenantId,
      type: input.type,
      source: input.source ?? "system",
      subjectId: input.subjectId ?? "",
      payload: input.payload,
    })
    .returning();

  const event: AivoEvent<T> = {
    id: row.id,
    type: input.type,
    tenantId: input.tenantId,
    subjectId: input.subjectId ?? "",
    source: input.source ?? "system",
    payload: input.payload,
    occurredAt: row.occurredAt,
  };

  // Best-effort mirror to the distributed transport (cross-instance fan-out). Never breaks publish.
  if (state.transport) {
    try {
      await state.transport.publish(subjectFor(event.type), encodeEvent(event as AivoEvent));
    } catch (err) {
      console.error(`[events] transport publish for ${event.type} failed:`, err);
    }
  }

  await dispatchLocal(db, event as AivoEvent);
  return event;
}

/**
 * Consumer side: bridge events arriving from the transport into the local subscribers. Used by an
 * instance that should react to events published by OTHER instances. Does NOT re-persist (event_log
 * is shared) and does NOT re-publish (no loop). De-dupes by event id so at-least-once delivery is
 * idempotent for local handlers.
 */
export async function bridgeFromTransport(db: Db, t: EventTransport | null = state.transport): Promise<void> {
  if (!t) return;
  const seen = new Set<string>();
  const remember = (id: string): boolean => {
    if (seen.has(id)) return false;
    if (seen.size > 10_000) seen.clear(); // bounded — avoids unbounded growth
    seen.add(id);
    return true;
  };
  for (const type of Object.values(EVENTS)) {
    await t.subscribe(subjectFor(type), async (data) => {
      const event = decodeEvent(data);
      if (!remember(event.id)) return;
      await dispatchLocal(db, event);
    });
  }
}

/** Test/bootstrap helper — clear all subscribers (avoids cross-test bleed). */
export function _resetSubscribers(): void {
  state.subscribers.clear();
}
