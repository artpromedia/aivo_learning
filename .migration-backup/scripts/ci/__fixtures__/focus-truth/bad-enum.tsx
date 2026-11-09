// SELF-TEST FIXTURE (never shipped): a TSX component comparing raw
// capability wire strings with === WITHOUT importing the focus contract.
// Nothing drift-locks the literals against the FocusCapability union, so
// both comparisons below are P1 enum-bypass findings.
export function BadEnumChip({ capability }: { capability: string }) {
  const strong = capability === "aivoos_verified" || capability === "managed_android_lock_task";
  return <b data-strong={strong} />;
}
