/**
 * District jurisdiction — the legal region a district's whole-learner
 * (health & SEL) policy is evaluated under (design §4.2, plan §4).
 *
 * Captured on `district_settings` through `PUT /api/district/settings`
 * `{ jurisdiction: { country, subdivision?, ncesId? } }` and read by the
 * policy routes and the learning-svc resolver. An unknown jurisdiction
 * (no country on record) serves no sensitive content, so the write path is
 * strict: ISO 3166-1 alpha-2 country, an ISO 3166-2 subdivision code part
 * where the country is a federation the platform knows (the US requires a
 * state), and — when the district names its NCES id — that NCES district
 * must exist and sit in the same state, or the write is refused with
 * `policy.jurisdiction_mismatch`.
 *
 * Pure: no I/O. The NCES lookup happens in the route.
 */

/** US states, DC and the territories the NCES Common Core of Data covers. */
export const US_SUBDIVISIONS: Readonly<Record<string, string>> = {
  AL: "Alabama",
  AK: "Alaska",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  DC: "District of Columbia",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
  AS: "American Samoa",
  GU: "Guam",
  MP: "Northern Mariana Islands",
  PR: "Puerto Rico",
  VI: "U.S. Virgin Islands",
};

/** Countries whose policy packs are layered per subdivision; a district there must name its subdivision. */
const SUBDIVISION_REQUIRED: Readonly<Record<string, Readonly<Record<string, string>>>> = { US: US_SUBDIVISIONS };

const COUNTRY_RE = /^[A-Z]{2}$/;
const SUBDIVISION_RE = /^[A-Z0-9]{1,3}$/;
const NCES_RE = /^[0-9A-Z]{1,16}$/i;

let regionNames: Intl.DisplayNames | null | undefined;
function countryName(code: string): string | null {
  if (regionNames === undefined) {
    try {
      regionNames = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
    } catch {
      regionNames = null;
    }
  }
  if (!regionNames) return null;
  try {
    const name = regionNames.of(code);
    return typeof name === "string" && name !== code ? name : null;
  } catch {
    return null;
  }
}

export interface ParsedJurisdiction {
  country: string;
  subdivision: string | null;
  ncesId: string | null;
}

export type JurisdictionParse =
  | { ok: true; value: ParsedJurisdiction }
  | { ok: false; code: "policy.invalid_jurisdiction"; detail: string };

/** Validate and normalise the `jurisdiction` section of a settings write. */
export function parseJurisdictionInput(input: unknown): JurisdictionParse {
  const invalid = (detail: string): JurisdictionParse => ({ ok: false, code: "policy.invalid_jurisdiction", detail });
  if (!input || typeof input !== "object" || Array.isArray(input)) return invalid("jurisdiction must be an object { country, subdivision?, ncesId? }");
  const j = input as Record<string, unknown>;
  const unknownKeys = Object.keys(j).filter((k) => k !== "country" && k !== "subdivision" && k !== "ncesId");
  if (unknownKeys.length) return invalid(`jurisdiction has unknown keys: ${unknownKeys.join(", ")}`);

  const country = typeof j.country === "string" ? j.country.trim().toUpperCase() : "";
  if (!COUNTRY_RE.test(country)) return invalid("country must be an ISO 3166-1 alpha-2 code");
  if (!countryName(country)) return invalid(`country "${country}" is not a known ISO 3166-1 alpha-2 code`);

  let subdivision: string | null = null;
  if (j.subdivision !== undefined && j.subdivision !== null) {
    if (typeof j.subdivision !== "string") return invalid("subdivision must be a string");
    subdivision = j.subdivision.trim().toUpperCase() || null;
    if (subdivision !== null && !SUBDIVISION_RE.test(subdivision)) return invalid("subdivision must be the ISO 3166-2 code part (e.g. CA)");
  }
  const known = SUBDIVISION_REQUIRED[country];
  if (known) {
    if (!subdivision) return invalid(`${country} districts must name their state or territory (subdivision)`);
    if (!known[subdivision]) return invalid(`"${subdivision}" is not a ${country} state or territory`);
  }

  let ncesId: string | null = null;
  if (j.ncesId !== undefined && j.ncesId !== null) {
    if (typeof j.ncesId !== "string") return invalid("ncesId must be a string");
    ncesId = j.ncesId.trim() || null;
    if (ncesId !== null && !NCES_RE.test(ncesId)) return invalid("ncesId must be an NCES LEA id");
    if (ncesId !== null && country !== "US") return invalid("ncesId applies to US districts only");
  }

  return { ok: true, value: { country, subdivision, ncesId } };
}

/** "California, United States" / "United States" / "DE-BY" — a display label, never a legal claim. */
export function jurisdictionLabel(country: string, subdivision: string | null | undefined): string {
  const c = country.toUpperCase();
  const s = subdivision ? subdivision.toUpperCase() : null;
  const cName = countryName(c) ?? c;
  if (!s) return cName;
  const sName = SUBDIVISION_REQUIRED[c]?.[s] ?? null;
  return sName ? `${sName}, ${cName}` : `${c}-${s}`;
}

/** The wire shape of a district's jurisdiction on the policy view and the settings view. */
export function jurisdictionWire(j: { country: string; subdivision: string | null } | null): {
  country: string;
  subdivision: string | null;
  label: string;
} | null {
  if (!j) return null;
  return { country: j.country, subdivision: j.subdivision, label: jurisdictionLabel(j.country, j.subdivision) };
}
