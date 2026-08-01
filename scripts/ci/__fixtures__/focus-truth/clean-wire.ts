// SELF-TEST FIXTURE (never shipped): the wire-layer CONTROL. A non-component
// .ts module that imports the contract may restate a capability literal in a
// typed position (zod enums, SQL defaults, wire fallbacks) — TypeScript
// drift-locks it against the union, so the auditor must report ZERO findings.
import { isFocusCapability, type FocusCapability } from "@aivo/focus-contract";

export function parseCapability(raw: string | null): FocusCapability {
  if (raw && isFocusCapability(raw)) return raw;
  return "in_app_focus_only";
}
