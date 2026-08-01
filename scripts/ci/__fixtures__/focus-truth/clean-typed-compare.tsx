// SELF-TEST FIXTURE (never shipped): the typed-comparison CONTROL. A
// component that imports the focus contract may compare a
// FocusCapability-typed value against a union member literal — TypeScript
// drift-locks the string (tsc breaks if the union changes), and display
// still renders through capabilityLabelKey. The auditor must report ZERO
// findings here (this mirrors FocusTierBadge / FocusActiveSessionPanel in
// the real tree).
import { capabilityLabelKey, type FocusCapability } from "@aivo/focus-contract";

export function CleanTypedChip({
  capability,
  t,
}: {
  capability: FocusCapability;
  t: (k: string) => string;
}) {
  const guardOnly = capability === "in_app_focus_only";
  return <span data-guard-only={guardOnly}>{t(capabilityLabelKey(capability))}</span>;
}
