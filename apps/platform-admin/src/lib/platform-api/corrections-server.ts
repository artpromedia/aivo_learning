import "server-only";

import type { CorrectionIncident } from "./corrections";
import type { OverviewSourceResult } from "./types";
import { svcJsonMeta } from "./server";

export async function readCorrectionsOverview(): Promise<
  OverviewSourceResult<CorrectionIncident[]>
> {
  const readAt = new Date().toISOString();
  const source = "learning-svc · corrections";
  const result = await svcJsonMeta(
    "learning",
    "/api/learning/corrections/incidents",
  );
  if (!result.ok) {
    const state =
      result.reason === "forbidden"
        ? "permission_limited"
        : result.reason === "unconfigured"
          ? "not_configured"
          : "unavailable";
    return {
      state,
      data: null,
      source,
      readAt,
      reasonCode: result.reason,
      retryable: state === "unavailable",
    };
  }
  const wire = result.body as {
    incidents?: CorrectionIncident[];
    asOf?: string;
  };
  if (!Array.isArray(wire?.incidents)) {
    return {
      state: "unavailable",
      data: null,
      source,
      readAt,
      reasonCode: "invalid_response",
      retryable: true,
    };
  }
  return {
    state: wire.incidents.length === 0 ? "empty" : "ok",
    data: wire.incidents,
    source,
    readAt,
    ...(wire.asOf ? { sourceAsOf: wire.asOf } : {}),
  };
}
