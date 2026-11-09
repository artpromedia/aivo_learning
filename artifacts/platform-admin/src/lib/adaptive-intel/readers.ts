import "server-only";
import { svcJsonMeta } from "@/lib/platform-api/server";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import { adaptCapabilityRegistry, type CapabilityRow } from "./capability-shared";

/**
 * Adaptive Intelligence Operations — server readers (ADMIN-CAP-01 + the
 * Today-Plan/Retention health read). Same outcome-preserving discipline as
 * lib/platform-api/intel.ts: a failed read is `unavailable` + reason code
 * (never zero, never an empty-but-plausible table), a refused read is
 * `permission_limited`, an unset service URL is `not_configured`. NO
 * fixtures — an adaptive-ops console never renders invented pipeline state,
 * in any environment.
 */

/**
 * The model-serving capability registry (being added in parallel to
 * services/model-serving-svc). Read DEFENSIVELY through the house service
 * adapter: any missing field or unreachable service renders the honest
 * `unavailable` / per-row `not-run` state — never green-by-default. Until
 * the endpoint serves, this read lands as `unavailable` (http_404) or
 * `not_configured`, and the console's designed unavailable state renders.
 */
export async function readCapabilityRegistry(): Promise<OverviewSourceResult<CapabilityRow[]>> {
  const readAt = new Date().toISOString();
  const base = { source: "model-serving-svc · capability registry", readAt };
  const meta = await svcJsonMeta("model-serving", "/api/model-serving/capability-registry");
  if (!meta.ok) {
    if (meta.reason === "forbidden") {
      return { ...base, state: "permission_limited", data: null, reasonCode: "forbidden", retryable: false };
    }
    if (meta.reason === "unconfigured") {
      return { ...base, state: "not_configured", data: null, reasonCode: "service_url_unset", retryable: false };
    }
    return { ...base, state: "unavailable", data: null, reasonCode: meta.reason, retryable: true };
  }
  try {
    const data = adaptCapabilityRegistry(meta.body);
    return { ...base, state: data.length === 0 ? "empty" : "ok", data };
  } catch {
    return { ...base, state: "unavailable", data: null, reasonCode: "adapter_error", retryable: true };
  }
}

/**
 * Today-Plan / Retention health (design IA: Today Plan Health · Retention &
 * Review). The REAL stores for these planes are the web app's LOCAL tables
 * (web_adaptive_daily_plans/-events, web_retention_checks/-events,
 * web_lesson_shell_sessions) — and the control plane has NO web-app DB
 * access by architecture (it reaches only the registered platform services).
 * No service exports an aggregate over that plane yet (backend dependency 9,
 * "Aggregate ops telemetry", 28-CLAUDE-CODE-BACKEND-DEPENDENCIES.md), so
 * the ONLY honest read is `unavailable` with the cross-plane reason — never
 * fabricated plan-completion or retention metrics. The designed unavailable
 * console (with runbook copy) is the deliverable until that feed lands.
 */
export interface PlanRetentionHealthPlane {
  key: "today-plan" | "retention";
  label: string;
  /** The real store the aggregate must come from (named, not invented). */
  backingStore: string;
  read: OverviewSourceResult<never>;
}

export function readPlanRetentionHealth(): PlanRetentionHealthPlane[] {
  const readAt = new Date().toISOString();
  const unavailable = (source: string): OverviewSourceResult<never> => ({
    state: "unavailable",
    data: null,
    source,
    readAt,
    reasonCode: "WEB_LOCAL_PLANE_NOT_EXPORTED",
    retryable: false,
  });
  return [
    {
      key: "today-plan",
      label: "Today Plan health",
      backingStore: "apps/web · web_adaptive_daily_plans / web_adaptive_plan_events",
      read: unavailable("web-local plane · no exported aggregate"),
    },
    {
      key: "retention",
      label: "Retention & review health",
      backingStore: "apps/web · web_retention_checks / web_retention_events",
      read: unavailable("web-local plane · no exported aggregate"),
    },
  ];
}
