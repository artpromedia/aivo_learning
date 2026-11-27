import { readFileSync } from "node:fs";
import spanish from "../../packages/content-pack/data/locale-certification/es.json" with { type: "json" };
import { ALL_TUTOR_KEYS, type TutorKey } from "../../packages/billing-entitlements/src/tutors.ts";

export const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;
type Level = typeof levels[number];
export type Cell = { tutor: TutorKey; level: Level; locale: "es" | "en" };
export type Control = { testId: string } | { role: "button" | "textbox" | "checkbox" | "radio" | "option" | "spinbutton"; name: string };
export type Gesture = { control: Control; text?: string } | { symbol: string };
export type StepInputs = { toolId?: string; actions: Gesture[]; check?: Control };
export type Assignment = {
  learnerId: string;
  pin: string;
  taskId: string;
  taskTitle: string;
  skillCode: string;
  subject: string;
  assignmentId: string;
  // Indexed by the served step id, never by a hidden answer key.
  steps: Record<string, StepInputs>;
};

export function matrixCells(mode: string, rotation: number): Cell[] {
  if (!["sample", "full"].includes(mode) || !Number.isSafeInteger(rotation) || rotation < 0) {
    throw new Error("Use LS5_MODE=sample or full and a non-negative integer LS5_ROTATION.");
  }
  return ALL_TUTOR_KEYS.flatMap((tutor, i) => {
    // Two Spanish and three English level fixtures per tutor. Each rotation
    // includes both languages, and three consecutive rotations cover all levels.
    const indexes = mode === "full" ? [0, 1, 2, 3, 4] : [rotation % 2, 2 + rotation % 3];
    return indexes.map(index => ({ tutor, level: levels[(index + i) % levels.length], locale: index < 2 ? "es" : "en" }));
  });
}

export function cellKey(cell: Cell) {
  return [cell.tutor, cell.level, cell.locale].join("/");
}

export function readAssignments(): Record<string, Assignment> {
  const raw = process.env.LS5_FIXTURES_JSON ??
    (process.env.LS5_FIXTURES_FILE && readFileSync(process.env.LS5_FIXTURES_FILE, "utf8"));
  if (!raw) throw new Error("Missing LS5 synthetic staging assignments. Supply LS5_FIXTURES_JSON or LS5_FIXTURES_FILE.");
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected an LS5 assignment map.");
  return value as Record<string, Assignment>;
}

export function getAssignment(assignments: Record<string, Assignment>, key: string): Assignment {
  const item = assignments[key];
  if (!item || !item.taskId || !item.taskTitle || !item.subject || !item.skillCode || !item.assignmentId || !item.learnerId ||
      !/^\d{4,6}$/.test(item.pin) || !item.steps || !Object.keys(item.steps).length) {
    throw new Error(`Missing or incomplete staged assignment for ${key}`);
  }
  return item;
}


type LocaleRecord = { subject: string; contentState: string; certificationRef?: string };
export function certifiedSpanish(subject: string): boolean {
  const records: LocaleRecord[] = spanish.records;
  return records.some(r => r.subject === subject && r.contentState === "CERTIFIED" && Boolean(r.certificationRef));
}
