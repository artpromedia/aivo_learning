/** Opt in per deployment cohort. Legacy credentials remain available for migration. */
export function authEntryV2(): boolean {
  return process.env.AIVO_AUTH_ENTRY_V2 === "true";
}
