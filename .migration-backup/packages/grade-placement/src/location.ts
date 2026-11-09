/**
 * Location to jurisdiction. US ZIP codes resolve to a state through the
 * derived 3-digit prefix table; a prefix that spans states resolves only
 * when the 5-digit code is listed, otherwise it stays at country level.
 */
import { US_ZIP3_MULTI_STATE, US_ZIP3_TO_STATE } from "./data/us-zip3-states.js";

export interface LocationInput {
  /** US ZIP: 5 digits, optionally ZIP+4 (`12345-6789`). */
  zip?: string;
  /** ISO 3166-1 alpha-2 country code. */
  country?: string;
}

export type ResolvedLocation =
  | { ok: true; jurisdiction: string | null; country: string | null }
  | { ok: false; detail: "zip_format" | "country_format" };

const ZIP = /^(\d{5})(?:-\d{4})?$/;
const COUNTRY = /^[A-Za-z]{2}$/;

export function resolveLocation(input: LocationInput | null | undefined): ResolvedLocation {
  if (!input || (input.zip == null && input.country == null)) return { ok: true, jurisdiction: null, country: null };
  if (input.zip != null && input.zip !== "") {
    const match = ZIP.exec(String(input.zip).trim());
    if (!match) return { ok: false, detail: "zip_format" };
    const zip5 = match[1];
    const prefix = zip5.slice(0, 3);
    const exact = US_ZIP3_MULTI_STATE[prefix]?.[zip5];
    const state = exact ?? (US_ZIP3_MULTI_STATE[prefix] ? undefined : US_ZIP3_TO_STATE[prefix]);
    return { ok: true, jurisdiction: state ?? "US", country: "US" };
  }
  const country = String(input.country ?? "").trim();
  if (!COUNTRY.test(country)) return { ok: false, detail: "country_format" };
  const code = country.toUpperCase();
  return { ok: true, jurisdiction: code, country: code };
}
