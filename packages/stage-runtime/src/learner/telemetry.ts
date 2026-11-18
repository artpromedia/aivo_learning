import type { PlayerSurface } from "./capability-matrix.js";

export type PerfEvent = Readonly<{
  schema: 1; surface: PlayerSurface; runtime: "learner-stage-v1";
  deviceClass: "tablet" | "compact" | "desktop"; network: "online" | "degraded" | "offline";
  name: "first-ready" | "input-ack" | "first-ink" | "verdict" | "patch" | "audio-ready" | "resume";
  elapsedMs: number; result: "ok" | "unavailable" | "retry" | "error";
}>;
export interface StagePerformanceOptions {
  consent(): boolean;
  send(event: PerfEvent): void | Promise<void>;
  sampleRate?: number;
  random?: () => number;
}
const fields = ["schema", "surface", "runtime", "deviceClass", "network", "name", "elapsedMs", "result"];
const member = (value: unknown, values: readonly unknown[]) => values.includes(value);
export function parsePerfEvent(value: unknown): PerfEvent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const event = value as Record<string, unknown>;
  if (Object.keys(event).length !== fields.length || Object.keys(event).some((key) => !fields.includes(key))) return null;
  if (event.schema !== 1 || event.runtime !== "learner-stage-v1"
    || !member(event.surface, ["next-web", "ios-tablet", "android-tablet"])
    || !member(event.deviceClass, ["tablet", "compact", "desktop"])
    || !member(event.network, ["online", "degraded", "offline"])
    || !member(event.name, ["first-ready", "input-ack", "first-ink", "verdict", "patch", "audio-ready", "resume"])
    || !member(event.result, ["ok", "unavailable", "retry", "error"])
    || typeof event.elapsedMs !== "number" || !Number.isFinite(event.elapsedMs) || event.elapsedMs < 0) return null;
  return Object.freeze({ schema: 1, runtime: "learner-stage-v1", surface: event.surface,
    deviceClass: event.deviceClass, network: event.network, name: event.name, result: event.result,
    elapsedMs: Math.min(60_000, Math.round(event.elapsedMs / 10) * 10) }) as PerfEvent;
}

/** One owner per flow; phase keys remain local and never enter the aggregate payload. */
export function createStagePerformanceReporter(options: StagePerformanceOptions) {
  const seen = new Set<string>();
  const rate = options.sampleRate ?? 0.1;
  return {
    report(value: unknown, phaseKey: string): boolean {
      try {
        if (options.consent() !== true || typeof phaseKey !== "string" || !phaseKey || phaseKey.length > 160) return false;
        const event = parsePerfEvent(value);
        if (!event) return false;
        const key = JSON.stringify([phaseKey, event.surface, event.name]);
        if (seen.has(key) || seen.size >= 128) return false;
        seen.add(key);
        if (!Number.isFinite(rate) || rate <= 0 || rate > 1) return false;
        const draw = (options.random ?? Math.random)();
        if (!Number.isFinite(draw) || draw < 0 || draw >= rate || draw >= 1) return false;
        void Promise.resolve(options.send(event)).catch(() => {});
        return true;
      } catch { return false; }
    },
  };
}

export {
  ADMISSIBLE_TELEMETRY_FIELDS,
  FORBIDDEN_TELEMETRY_KEYS,
  LearnerJourneyTelemetryEventSchema,
  containsForbiddenTelemetryContent,
  sanitizeLearnerJourneyTelemetry,
  type LearnerJourneyTelemetryEvent,
} from "@aivo/tutor-surface-protocol";

