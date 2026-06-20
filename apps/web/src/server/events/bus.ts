/**
 * In-process typed event bus. publish() persists the event to event_log (the durable spine),
 * then fans out to subscribers. A failing subscriber is isolated (logged, never breaks publish),
 * mirroring the legacy "best-effort transport, never roll back the write" pattern.
 */
import type { Db } from "../db/client";
import { eventLog } from "../db/schema";
import { type AivoEvent, type EventName } from "./types";

export type Subscriber = (db: Db, event: AivoEvent) => Promise<void> | void;

const subscribers = new Map<EventName, Subscriber[]>();

export function subscribe(type: EventName, handler: Subscriber): void {
  const list = subscribers.get(type) ?? [];
  list.push(handler);
  subscribers.set(type, list);
}

export interface PublishInput<T = Record<string, unknown>> {
  type: EventName;
  tenantId: string;
  subjectId?: string;
  source?: string;
  payload: T;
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

  for (const handler of subscribers.get(input.type) ?? []) {
    try {
      await handler(db, event as AivoEvent);
    } catch (err) {
      console.error(`[events] subscriber for ${input.type} failed:`, err);
    }
  }
  return event;
}

/** Test/bootstrap helper — clear all subscribers (avoids cross-test bleed). */
export function _resetSubscribers(): void {
  subscribers.clear();
}
