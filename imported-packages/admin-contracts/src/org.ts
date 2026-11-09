/**
 * Sponsor-organization terminology model (admin design doc 02).
 *
 * `orgKind` on the tenant drives TERMINOLOGY ONLY — same IA, same routes, same
 * permissions. A nonprofit administers "Programs" through the same console a
 * district uses for "Schools", and is never labelled a school district.
 *
 * The map lives here (not in a component) because every "district"/"school"
 * string in the customer admin app resolves through `org.term.*` i18n keys, and
 * this is the single list of which keys exist per kind. The customer app's
 * message catalogs carry the localized values; this module carries the shape
 * and the English reference strings the tests assert against.
 */

export type OrgKind = "district" | "nonprofit" | "foundation";

export const ORG_KINDS: readonly OrgKind[] = ["district", "nonprofit", "foundation"] as const;

/** The term slots every kind must fill. */
export interface OrgTerms {
  /** What the org's sub-units are called ("Schools" / "Programs"). */
  units: string;
  unit: string;
  /** What the organization itself is called. */
  org: string;
  /** The org's central office. */
  office: string;
  /** What a unit administrator is called. */
  unitAdmin: string;
}

export const ORG_TERM_REFERENCE: Readonly<Record<OrgKind, OrgTerms>> = {
  district: {
    units: "Schools",
    unit: "School",
    org: "District",
    office: "Superintendent's office",
    unitAdmin: "School Admin",
  },
  nonprofit: {
    units: "Programs",
    unit: "Program",
    org: "Organization",
    office: "Program office",
    unitAdmin: "Program Admin",
  },
  foundation: {
    units: "Programs",
    unit: "Program",
    org: "Foundation",
    office: "Grants office",
    unitAdmin: "Program Admin",
  },
};

/** i18n key for a term slot, resolved per tenant orgKind at render time. */
export function orgTermKey(kind: OrgKind, slot: keyof OrgTerms): string {
  return `org.term.${kind}.${slot}`;
}

export function isOrgKind(value: string | null | undefined): value is OrgKind {
  return typeof value === "string" && (ORG_KINDS as readonly string[]).includes(value);
}
