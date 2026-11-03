import "server-only";
import { getTranslations } from "next-intl/server";
import { wireValueLabel } from "@/i18n/wire-value-label";
import { serviceBaseUrl } from "@/lib/platform-api/service-registry";
import { getGeneratedLessonsFlag } from "@/lib/platform-api/server";
import type { MetricFamily, ScorecardState } from "@/lib/generation-health/parse";
import {
  normalizeServeRecords,
  observedServeMode,
  observeSourceModes,
  parseGatewayHealth,
  resolveEnvironmentIdentity,
  summarizeAuthoredFallback,
  type AuthoredFallbackSummary,
  type GatewayHealth,
  type KillSwitchReading,
  type ServeModeRow,
  type ServeRecord,
} from "./parse";

/**
 * Serve modes & honest sourcing — SERVER reads (platform lens, ADR 0014
 * Decision 6). Same contract as lib/generation-health/server.ts: only real
 * sources are wired and every one of them degrades to a typed "unavailable"
 * marker. This module never falls back to fixtures.
 *
 * Sources:
 *   • learning-svc `/metrics` counter families (passed in by the page, already
 *     read once for the generation-health console) — the committed-serve mix
 *     and the authored-fallback reason breakdown.
 *   • learning-svc `/internal/lesson-serves/recent` — the per-serve provenance
 *     rows behind `lesson.source_served`. BACKEND REQUIREMENT, flagged not
 *     invented: learning-svc persists tutorSlug/contentSource/generationMode/
 *     fallbackReason on every lesson_sessions row and emits the matching
 *     lesson.source_served outbox event, but exports no platform-scoped read
 *     for them. Until that endpoint lands this panel says so; it does not
 *     reconstruct rows from aggregate counters and call them serves.
 *   • ai-svc `GET /health/llm` — configured provider keys + the moderation
 *     circuit-breaker's current lockouts. That endpoint makes NO live model
 *     call by construction (a probe that spends tokens per scrape is a cost
 *     bug), which is exactly what the design forbids here.
 *   • admin-svc feature-flag inventory — the AIVO_FEATURE_GENERATED_LESSONS
 *     kill switch as the backend resolves it (env + persisted override).
 */

/** Serve-provenance rows are learning-svc's; the path is versioned here. */
const RECENT_SERVES_PATH = "/internal/lesson-serves/recent";
const RECENT_SERVES_LIMIT = 12;

/**
 * ai-svc is read SERVER-SIDE ONLY and is deliberately absent from the BFF
 * service registry: the control plane needs its keyless readiness document,
 * not a browser-routable path to a generation service. Adding it to the
 * registry would make every ai-svc route proxyable from the operator's
 * browser — a boundary widening this panel does not need.
 */
function aiSvcBaseUrl(): string | null {
  const raw = process.env.AI_SVC_URL;
  return raw ? raw.replace(/\/$/, "") : null;
}

type Translate = (key: string, values?: Record<string, string | number>) => string;

type JsonRead =
  | { ok: true; body: unknown }
  | { ok: false; reason: "absent" | "unreachable"; detail: string };

async function fetchJson(url: string, t: Translate, headers?: Record<string, string>): Promise<JsonRead> {
  try {
    const res = await fetch(url, {
      headers: { accept: "application/json", ...(headers ?? {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    // 404/405 mean the running build does not export the route — a different
    // fact from "the service is down", and the operator needs to tell them
    // apart before concluding anything about serving.
    if (res.status === 404 || res.status === 405) {
      return { ok: false, reason: "absent", detail: `HTTP ${res.status}` };
    }
    if (!res.ok) return { ok: false, reason: "unreachable", detail: `HTTP ${res.status}` };
    return { ok: true, body: await res.json() };
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    return {
      ok: false,
      reason: "unreachable",
      detail: name === "TimeoutError" || name === "AbortError" ? t("timeout") : t("networkError"),
    };
  }
}

export type RecentServesRead =
  | { state: "not_configured" }
  | { state: "endpoint_absent"; path: string; detail: string }
  | { state: "unreachable"; path: string; detail: string }
  | { state: "read"; path: string; records: ServeRecord[] };

async function readRecentServes(t: Translate): Promise<RecentServesRead> {
  const base = serviceBaseUrl("learning");
  if (!base) return { state: "not_configured" };
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  const path = `${RECENT_SERVES_PATH}?limit=${RECENT_SERVES_LIMIT}`;
  const read = await fetchJson(`${base}${path}`, t, token ? { "x-service-token": token } : undefined);
  if (!read.ok) {
    return read.reason === "absent"
      ? { state: "endpoint_absent", path: RECENT_SERVES_PATH, detail: read.detail }
      : { state: "unreachable", path: RECENT_SERVES_PATH, detail: read.detail };
  }
  return { state: "read", path: RECENT_SERVES_PATH, records: normalizeServeRecords(read.body) };
}

async function readGatewayHealth(t: Translate): Promise<GatewayHealth> {
  const base = aiSvcBaseUrl();
  if (!base) return { state: "not_configured" };
  const read = await fetchJson(`${base}/health/llm`, t);
  if (!read.ok) {
    return {
      state: "unreachable",
      detail:
        read.reason === "absent"
          ? t("gatewayAbsent", { detail: read.detail })
          : t("gatewayUnreachable", { detail: read.detail }),
    };
  }
  return parseGatewayHealth(read.body);
}

async function readKillSwitch(t: Translate, common: Translate): Promise<KillSwitchReading> {
  const flag = await getGeneratedLessonsFlag();
  if (flag.state === "unavailable") {
    const reason = wireValueLabel(flag.reason, common, "unknown");
    return { state: "unknown", detail: t("flagUnavailable", { reason }) };
  }
  if (flag.state === "absent") {
    return {
      state: "unknown",
      detail: t("flagAbsent"),
    };
  }
  // The flag is a kill switch: EXPLICITLY false forces authored_only. Active
  // (true) never enables generation by itself — the mode does.
  return flag.active
    ? { state: "clear", source: "admin-svc feature-flag inventory" }
    : { state: "engaged", source: "admin-svc feature-flag inventory" };
}

function summarizeScorecard(card: ScorecardState, t: Translate, common: Translate): { state: string; detail: string | null } {
  switch (card.state) {
    case "not_configured":
      return {
        state: t("notBound"),
        detail: t("scorecardUnconfigured"),
      };
    case "missing":
      return { state: t("scorecardMissing"), detail: t("fileMissing", { path: card.path }) };
    case "invalid": {
      const reasonKeys: Record<string, string> = {
        "not valid JSON": "scorecardNotJson",
        "not a JSON object": "scorecardNotObject",
        "missing sha256 seal": "scorecardSealMissing",
        "sha256 seal does not match the document body": "scorecardSealMismatch",
      };
      return { state: t("sealInvalid"), detail: reasonKeys[card.reason] ? t(reasonKeys[card.reason]) : card.reason };
    }
    case "sealed": {
      const status = card.status ? wireValueLabel(card.status, common, "unknown") : t("noStatus");
      return {
        state: t("sealedState", { status }),
        detail: card.sealedAt ? t("sealedAt", { time: card.sealedAt }) : null,
      };
    }
  }
}

export interface ServeModeView {
  row: ServeModeRow;
  fallback: AuthoredFallbackSummary;
  gateway: GatewayHealth;
  serves: RecentServesRead;
  /** True when learning-svc /metrics itself could not be read. */
  metricsUnavailable: boolean;
}

/**
 * Assemble the panel from the metric families the generation-health console
 * has already read (one /metrics scrape per page render) plus the three reads
 * that are unique to this panel.
 */
export async function getServeModeView(input: {
  learningFamilies: MetricFamily[];
  learningMetricsReachable: boolean;
  lessonScorecard: ScorecardState;
}): Promise<ServeModeView> {
  const [t, common] = await Promise.all([
    getTranslations("paA.generationHealth.server"),
    getTranslations("platformB.common"),
  ]);
  const commonTranslator = common as unknown as Translate;
  const [gateway, serves, killSwitch] = await Promise.all([
    readGatewayHealth(t),
    readRecentServes(t),
    readKillSwitch(t, commonTranslator),
  ]);

  const records = serves.state === "read" ? serves.records : [];
  const mode = observedServeMode(records);
  const modeUnknownReason =
    mode != null
      ? null
      : serves.state === "read"
        ? t("noMode")
        : serves.state === "not_configured"
          ? t("learningUnconfigured")
          : serves.state === "endpoint_absent"
            ? t("servesAbsent", { path: serves.path })
            : `learning-svc ${serves.path} ${serves.detail}`;

  return {
    row: {
      environment: resolveEnvironmentIdentity(process.env as Record<string, string | undefined>),
      mode,
      modeSource: mode ? "serve_records" : null,
      modeUnknownReason,
      killSwitch,
      sourceModes: observeSourceModes(input.learningFamilies),
      scorecard: summarizeScorecard(input.lessonScorecard, t, commonTranslator),
    },
    fallback: summarizeAuthoredFallback(input.learningFamilies),
    gateway,
    serves,
    metricsUnavailable: !input.learningMetricsReachable,
  };
}
