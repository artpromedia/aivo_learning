/**
 * Classroom Sync — instructional adapter registry.
 *
 * ONE adapter per provider, keyed by connector id. The web app has no
 * provider logic of its own — every surface reaches provider behaviour
 * through integration-svc and this registry (ADR 0044 §canonical-service).
 */
import type { InstructionalConnector } from "./contract.js";
import { googleClassroomInstructional } from "./google-classroom.js";
import { canvasInstructional } from "./canvas.js";
import { schoologyInstructional } from "./schoology.js";

const REGISTRY: Record<string, InstructionalConnector> = {
  google_classroom: googleClassroomInstructional,
  canvas_lms: canvasInstructional,
  schoology: schoologyInstructional,
};

/** Adapter for a connector id, or null when the provider is roster-only. */
export function getInstructionalConnector(connectorId: string): InstructionalConnector | null {
  return REGISTRY[connectorId] ?? null;
}

export function instructionalProviders(): string[] {
  return Object.keys(REGISTRY);
}
