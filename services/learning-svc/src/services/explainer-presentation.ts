import {
  lessonExplainerAssets,
  lessonExplainerEvents,
  type Database,
} from "@aivo/db";
import type { ExplainerPresentationPreference } from "@aivo/aivo-intelligence-contracts";
import { and, desc, eq, inArray, ne } from "drizzle-orm";

/**
 * Read the latest relevant event from each of two prior sessions. Looking
 * across sessions prevents repeated seeks, skips or controls in one lesson
 * from setting a preference on their own.
 */
export async function readExplainerPresentationPreference(
  db: Database,
  input: { tenantId: string; learnerId: string; lessonSessionId: string },
): Promise<ExplainerPresentationPreference> {
  const scope = and(
    eq(lessonExplainerEvents.tenantId, input.tenantId),
    eq(lessonExplainerEvents.learnerId, input.learnerId),
    ne(lessonExplainerEvents.lessonSessionId, input.lessonSessionId),
    eq(lessonExplainerAssets.purpose, "preview"),
  );

  function latestAcrossSessions(eventTypes: string[]) {
    const recent = db
      .selectDistinctOn([lessonExplainerEvents.lessonSessionId], {
        id: lessonExplainerEvents.id,
        at: lessonExplainerEvents.occurredAt,
        type: lessonExplainerEvents.eventType,
        positionMs: lessonExplainerEvents.playbackPositionMs,
        payload: lessonExplainerEvents.payload,
        durationMs: lessonExplainerAssets.durationMs,
      })
      .from(lessonExplainerEvents)
      .innerJoin(lessonExplainerAssets, eq(lessonExplainerEvents.assetId, lessonExplainerAssets.id))
      .where(and(scope, inArray(lessonExplainerEvents.eventType, eventTypes)))
      .orderBy(lessonExplainerEvents.lessonSessionId, desc(lessonExplainerEvents.occurredAt), desc(lessonExplainerEvents.id))
      .as("recent_explainer_events");

    return db.select().from(recent).orderBy(desc(recent.at), desc(recent.id)).limit(2);
  }

  const [stops, speeds] = await Promise.all([
    latestAcrossSessions(["explainer_completed", "explainer_skipped"]),
    latestAcrossSessions(["explainer_speed_changed"]),
  ]);
  const prefersPreview = stops.length === 2 && stops.every(({ type, positionMs, durationMs, payload }) => {
    const fromState = (payload as Record<string, unknown> | null)?.fromState;
    return type === "explainer_skipped" && (fromState === "playing" || fromState === "paused") &&
      positionMs !== null && positionMs >= 0 && positionMs * 2 < durationMs;
  });
  const prefersSlower = speeds.length === 2 && speeds.every(({ payload }) => {
    const speed = (payload as Record<string, unknown> | null)?.speed;
    return typeof speed === "number" && speed >= 0.5 && speed < 1;
  });

  return {
    firstOffer: prefersPreview ? "preview" : "overview",
    pace: prefersSlower ? "slower" : "standard",
  };
}
