/**
 * Caregiver-observation consumer (ADR 0011 §6 — durable corroboration).
 *
 * Consumes `caregiver.observation.created` events and turns corroborated
 * care-team observations into PENDING parent-approval recommendations.
 *
 * Durability contract (replaces the process-local Map windows):
 *   - Every observation lands in `observation_corroborations` (idempotent
 *     on learner+observation+metric) with an explicit expiry — the
 *     corroboration window survives restarts and is shared across
 *     replicas.
 *   - Dedup is the recommendation store's open-state dedup (dedupKey unique
 *     index + `dedupeAgainstPending`), not an in-process Set — N replicas
 *     consuming the same event converge on one recommendation.
 *   - Recommendations are never applied here; parent approval decides.
 */
import { randomUUID } from "node:crypto";
import { and, eq, gte } from "drizzle-orm";
import { EVENTS, type CaregiverObservationCreatedPayload } from "@aivo/events";
import { observationCorroborations } from "@aivo/db";
import {
  transformObservationsToSignals,
  type CaregiverObservationInput,
} from "./observation-signal-transformer.js";
import { generateRecommendations } from "./recommendation-generator.js";
import type { ProfileRecommendation } from "./types.js";
import type { RealtimeBus, Unsubscribe } from "../realtime/bus.js";

export interface ObservationConsumerOptions {
  /** How long an observation stays in the corroboration window. Default 14 days. */
  windowMs?: number;
  /** Max observations considered per learner per evaluation. Default 50. */
  maxPerLearner?: number;
  /** Called with newly-generated PENDING recommendations for a learner. */
  onRecommendations: (
    learnerId: string,
    recommendations: ProfileRecommendation[],
  ) => void | Promise<void>;
  /**
   * Drizzle handle for the durable corroboration window. Absent only in
   * unit tests, which then run with a per-call in-memory window.
   */
  db?: {
    select: (...args: never[]) => unknown;
    insert: (...args: never[]) => unknown;
  };
  log?: { warn: (o: object, m?: string) => void };
}

export interface ObservationConsumer {
  /** Handle one observation event (exposed for tests). */
  handle(payload: unknown): Promise<void>;
  /** Subscribe to the bus; returns an unsubscribe handle. */
  start(bus: RealtimeBus): Promise<Unsubscribe>;
}

const DAY_MS = 1000 * 60 * 60 * 24;

interface MemoryEntry {
  observedAtMs: number;
  obs: CaregiverObservationInput;
}

export function createObservationConsumer(opts: ObservationConsumerOptions): ObservationConsumer {
  const windowMs = opts.windowMs ?? 14 * DAY_MS;
  const maxPerLearner = opts.maxPerLearner ?? 50;
  // Test-only fallback window (no db wired). Production always passes db;
  // server.ts refuses to start the consumer without one outside dev.
  const memoryWindows = new Map<string, MemoryEntry[]>();

  async function loadWindow(
    learnerId: string,
    nowMs: number,
  ): Promise<CaregiverObservationInput[]> {
    if (!opts.db) {
      const entries = (memoryWindows.get(learnerId) ?? []).filter(
        (e) => nowMs - e.observedAtMs <= windowMs,
      );
      memoryWindows.set(learnerId, entries);
      return entries.map((e) => e.obs);
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = opts.db as any;
    const rows = await db
      .select()
      .from(observationCorroborations)
      .where(
        and(
          eq(observationCorroborations.learnerId, learnerId),
          gte(observationCorroborations.expiresAt, new Date(nowMs)),
        ),
      );
    return rows
      .sort(
        (a: { occurredAt: Date }, b: { occurredAt: Date }) =>
          a.occurredAt.getTime() - b.occurredAt.getTime(),
      )
      .slice(-maxPerLearner)
      .map(
        (r: {
          contributorRole: string;
          domain: string;
          summary: string | null;
          occurredAt: Date;
        }) => ({
          contributorRole:
            r.contributorRole as CaregiverObservationInput["contributorRole"],
          category: r.domain,
          notes: r.summary ?? "",
          observedAt: r.occurredAt.toISOString(),
        }),
      );
  }

  async function persistObservation(
    ev: CaregiverObservationCreatedPayload,
    nowMs: number,
  ): Promise<void> {
    if (!opts.db) {
      const window = memoryWindows.get(ev.learnerId) ?? [];
      window.push({
        observedAtMs: nowMs,
        obs: {
          contributorRole: ev.contributorRole,
          category: ev.category,
          notes: ev.notes ?? "",
          observedAt: ev.observedAt,
        },
      });
      if (window.length > maxPerLearner) window.splice(0, window.length - maxPerLearner);
      memoryWindows.set(ev.learnerId, window);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = opts.db as any;
    const observationId =
      (ev as { observationId?: string; id?: string }).observationId ??
      (ev as { id?: string }).id ??
      // Deterministic fallback so the same event replayed dedupes.
      `${ev.learnerId}:${ev.contributorRole}:${ev.category}:${ev.observedAt}`;
    await db
      .insert(observationCorroborations)
      .values({
        id: randomUUID(),
        tenantId: (ev as { tenantId?: string }).tenantId ?? null,
        learnerId: ev.learnerId,
        domain: ev.category,
        contributorRole: ev.contributorRole,
        contributorId: (ev as { contributorId?: string }).contributorId ?? null,
        observationId,
        metric: ev.category,
        summary: ev.notes ?? null,
        occurredAt: new Date(nowMs),
        expiresAt: new Date(nowMs + windowMs),
      })
      .onConflictDoNothing();
  }

  async function handle(payload: unknown): Promise<void> {
    const ev = payload as CaregiverObservationCreatedPayload | null;
    if (!ev || typeof ev.learnerId !== "string" || !ev.contributorRole) return;

    const nowMs = Date.parse(ev.observedAt) || Date.now();
    await persistObservation(ev, nowMs);
    const window = await loadWindow(ev.learnerId, Date.now());

    const signals = transformObservationsToSignals({ caregiverObservations: window });
    if (signals.length === 0) return;

    const recommendations = generateRecommendations({
      learnerId: ev.learnerId,
      signals,
      currentProfile: {},
    });
    if (recommendations.length === 0) return;
    // Cross-replica dedup happens in the store layer (open-state dedupKey
    // index) plus dedupeAgainstPending in the persistence callback.
    await opts.onRecommendations(ev.learnerId, recommendations);
  }

  async function start(bus: RealtimeBus): Promise<Unsubscribe> {
    return bus.subscribe(EVENTS.CAREGIVER_OBSERVATION_CREATED, (p) => {
      void handle(p);
    });
  }

  return { handle, start };
}
