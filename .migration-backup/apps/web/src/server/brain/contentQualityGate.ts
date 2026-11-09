/**
 * Content-quality GATE (PRD gap C) — the side-effecting wrapper around the pure scoreContentQuality
 * (contentQuality.ts). Model-generated learner content passes through this before it is served; on
 * failure it publishes `content.quality.failed` (dimensions + score only — NEVER the raw text/PII)
 * so the caller falls back to grounded/canned content. The unsafe text is never delivered.
 *
 * Only MODEL output is gated; our own deterministic/canned content is trusted and skips the gate.
 */
import type { Db } from "../db/client";
import { publish } from "../events/bus";
import { EVENTS } from "../events/types";
import { scoreContentQuality, type ContentQualityContext, type ContentQualityResult } from "./contentQuality";

export interface ContentQualityGateInput {
  text: string;
  ctx?: ContentQualityContext;
  tenantId: string;
  learnerId?: string;
  /** Provenance tag for the event, e.g. "tutor_turn". */
  source: string;
}

export interface ContentQualityGateResult {
  passed: boolean;
  result: ContentQualityResult;
}

/**
 * Score `text`; if it fails the gate, publish CONTENT_QUALITY_FAILED (best-effort — a transport
 * error never blocks the decision) and return passed=false so the caller can substitute grounded
 * content. Returns the full result for logging/trace correlation.
 */
export async function applyContentQualityGate(
  db: Db,
  input: ContentQualityGateInput,
): Promise<ContentQualityGateResult> {
  const result = scoreContentQuality(input.text, input.ctx ?? {});
  if (!result.passed) {
    const dimensions = Array.from(new Set(result.findings.map((f) => f.dimension)));
    try {
      await publish(db, {
        type: EVENTS.CONTENT_QUALITY_FAILED,
        tenantId: input.tenantId,
        subjectId: input.learnerId ?? "",
        source: input.source,
        payload: {
          ...(input.learnerId ? { learnerId: input.learnerId } : {}),
          source: input.source,
          score: result.score,
          dimensions,
        },
      });
    } catch (err) {
      console.error("[brain/contentQualityGate] publish failed (ignored):", err);
    }
  }
  return { passed: result.passed, result };
}
