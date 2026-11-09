/**
 * D01 §3 / D03 §2 (A08) — the exact change a bound amendment proposes, as
 * from → to rows, read straight out of a recommendation's own `patches`.
 *
 * Pure (no React, no JSX, no "use client"), so BOTH platforms print the same
 * rows from the same wire field: the web `AmendmentChangeCard` / staff
 * `StaffConsentView` and the mobile `ParentIepReviewCanonical` consent row
 * (imported through the `@` alias like `consentBindingView`). Every row
 * carries the patch's OWN `from` / `to` values under its canonical field
 * label — never a re-derived guess:
 *
 *   - `editorSpecFor(patch)` names the fields a patch kind actually carries;
 *     `readValue` returns `undefined` for a path the patch does not have.
 *   - An `update_*` patch pairs each `to.<field>` with its `from.<field>`.
 *   - An `add_*` patch has no prior value: it is reported as a new value
 *     (`from: null`), not as a change away from something that never existed.
 *   - A patch kind this app cannot display field-by-field falls back to the
 *     spec's own plain-language summary rather than raw JSON.
 */
import type { IepPatch } from "@aivo/iep-contracts";
import { editorSpecFor, readValue } from "@/components/iep-canonical/patch-editors";

/** One field of one typed patch, with the patch's OWN `from`/`to` values — never a re-derived guess. */
export interface ChangeRow {
  label: string;
  from: string | null;
  to: string;
}

function fmtPatchValue(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function patchChangeRows(patch: IepPatch): ChangeRow[] {
  const spec = editorSpecFor(patch);
  if (spec.kind === "unsupported") return [{ label: spec.label, from: null, to: spec.summary }];
  const paired: ChangeRow[] = [];
  const unpaired: ChangeRow[] = [];
  for (const field of spec.fields) {
    const to = fmtPatchValue(readValue(patch, field.path));
    if (to === null) continue;
    if (field.path.startsWith("to.")) {
      paired.push({ label: field.label, from: fmtPatchValue(readValue(patch, `from.${field.path.slice(3)}`)), to });
    } else {
      unpaired.push({ label: field.label, from: null, to });
    }
  }
  const rows = paired.length > 0 ? paired : unpaired;
  return rows.length > 0 ? rows : [{ label: spec.label, from: null, to: spec.label }];
}
