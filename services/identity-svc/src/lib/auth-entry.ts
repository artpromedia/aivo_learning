const CUSTOMER_ADMINS = new Set(["DISTRICT_ADMIN", "SCHOOL_ADMIN", "NONPROFIT_ADMIN", "FOUNDATION_ADMIN", "NGO_ADMIN"]);

export function customerAdminRequiresMfa(role: string): boolean {
  return CUSTOMER_ADMINS.has(role);
}

/** Opt in per deployment cohort. Legacy credentials remain available for migration. */
export function authEntryV2(): boolean {
  return process.env.AIVO_AUTH_ENTRY_V2 === "true";
}
