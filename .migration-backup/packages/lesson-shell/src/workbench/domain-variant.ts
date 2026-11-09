import type { DomainTaskSchema } from "../domain-tasks.js";

export type DomainRegister = "prek2" | "g35" | "g68" | "g912";

export type DomainLevel =
  | "STANDARD"
  | "SUPPORTED"
  | "LOW_VERBAL"
  | "NON_VERBAL"
  | "PRE_SYMBOLIC";

export function domainLevelForMode(
  mode: "standard" | "supported" | "low_verbal" | "non_verbal" | "pre_symbolic" | "safe_unknown",
): DomainLevel {
  switch (mode) {
    case "standard":
      return "STANDARD";
    case "low_verbal":
      return "LOW_VERBAL";
    case "non_verbal":
      return "NON_VERBAL";
    case "pre_symbolic":
      return "PRE_SYMBOLIC";
    case "supported":
    case "safe_unknown":
      return "SUPPORTED";
  }
}

export const AUDIO_FIRST_SCHEMAS: readonly DomainTaskSchema[] = [
  "SAGE-DEC@v1",
  "SAGE-FLU@v1",
  "ECHO-COMM@v1",
  "HAR-CHECK@v1",
  "LING-L@v1",
  "CAD-NOTE@v1",
  "HAR-ID@v1",
  "COMP-SEQ@v1",
  "CHR-SEQ@v1",
  "VIG-HLTH@v1",
  "NOVA-WP@v1",
];

const TILE_CHOICE_SCHEMAS = new Set<string>([
  "SAGE-DEC@v1",
  "SAGE-COMP@v1",
  "ECHO-COMM@v1",
  "CAD-NOTE@v1",
  "VIG-HLTH@v1",
  "LING-L@v1",
  "HAR-ID@v1",
  "CHR-SEQ@v1",
  "COMP-SEQ@v1",
  "ATL-MAP@v1",
  "NOVA-WP@v1",
  "LANG-SENT@v1",
  "LANG-TENSE@v1",
]);

export interface DomainSurfaceVariant {
  register: DomainRegister;
  level: DomainLevel;
  audioFirst: boolean;
  typingDefault: "shown" | "behindToggle";
  chunked: boolean;
  singleSwitch: boolean;
  partnerNote: boolean;
  promptLength: "full" | "short";
}

export function domainSurfaceVariant(
  schema: string,
  register: DomainRegister,
  level: DomainLevel,
  opts?: { safeUnknown?: boolean },
): DomainSurfaceVariant {
  const audioFirst =
    register === "prek2" &&
    level !== "PRE_SYMBOLIC" &&
    AUDIO_FIRST_SCHEMAS.includes(schema as DomainTaskSchema);
  const tileChoicePath = TILE_CHOICE_SCHEMAS.has(schema);
  const lowAccessLevel = level === "LOW_VERBAL" || level === "NON_VERBAL";
  return {
    register,
    level,
    audioFirst,
    typingDefault: audioFirst || (lowAccessLevel && tileChoicePath) ? "behindToggle" : "shown",
    chunked: !opts?.safeUnknown && level !== "STANDARD",
    singleSwitch: level === "NON_VERBAL" || level === "PRE_SYMBOLIC",
    partnerNote: level === "NON_VERBAL" || level === "PRE_SYMBOLIC",
    promptLength:
      level === "LOW_VERBAL" || level === "NON_VERBAL" || level === "PRE_SYMBOLIC"
        ? "short"
        : "full",
  };
}
