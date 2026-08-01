// SELF-TEST FIXTURE (never shipped): a component hardcoding a protection
// claim as user-facing copy instead of rendering the focus.capability.*
// i18n key bound to the FocusCapability enum. The auditor must flag the
// string literals below as P0 claim-string violations.
export function BadClaimBadge({ verified }: { verified: boolean }) {
  const label = verified ? "Device locked" : "AivoOS Verified";
  return (
    <span aria-label={label}>
      {label} — this device is locked into Single App Mode (full device lock)
    </span>
  );
}
