// SELF-TEST FIXTURE (never shipped): the false-positive CONTROL. Everything
// in this file is legitimate and the auditor must report ZERO findings:
//   - claim phrases appear only in comments ("Device locked", "AivoOS
//     Verified", "Single App Mode", "full device lock", the device is locked)
//     and comments are stripped before matching;
//   - the UI renders through capabilityLabelKey + t(), never a hardcoded
//     claim string;
//   - no raw capability wire literal appears in the JSX.
import { capabilityLabelKey, type FocusCapability } from "@aivo/focus-contract";

/* Block comment mentioning com.aivo. pad concepts is fine as long as the
 * retired id itself is never reassembled as one token in code. */
export function CleanChip({ capability, t }: { capability: FocusCapability; t: (k: string) => string }) {
  return <span>{t(capabilityLabelKey(capability))}</span>;
}
