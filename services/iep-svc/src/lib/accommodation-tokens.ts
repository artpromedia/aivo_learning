/**
 * DV7 (TM3, TM9): one mapping from an IEP, 504 or parent accommodation's
 * wording to the closed `SUPPORT_TOKENS`. Matching is on normalized keywords,
 * not exact text, so "Extended time (1.5x)" and "extra time on tests" both
 * map. Wording with no rule is returned as unmapped for the case manager or
 * parent to see; it is never dropped. The rules are data
 * (`ACCOMMODATION_TOKEN_SEED`), the seed for DB-10's table; a mapped token is
 * a suggestion until the case manager confirms it (amended D5, DB-19).
 */
import { SUPPORT_TOKENS, type SupportToken } from "@aivo/aivo-intelligence-contracts";
import { ACCOMMODATION_TOKEN_SEED, type AccommodationSeedRow } from "./accommodation-token-seed.js";

export interface MappedAccommodation {
  token: SupportToken;
  params: Record<string, unknown>;
  text: string;
}

export interface AccommodationMapping {
  mapped: MappedAccommodation[];
  unmapped: string[];
}

const KNOWN = new Set<string>(SUPPORT_TOKENS);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[×]/g, "x")
    .replace(/[^a-z0-9.\s/-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Same normalization the DB-10 table requires of a pattern. */
export function normalizeAccommodationText(text: string): string {
  return normalize(text);
}

function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compile(rows: readonly AccommodationSeedRow[]): Array<{ token: SupportToken; re: RegExp; order: number }> {
  return rows
    .filter((r) => KNOWN.has(r.supportToken))
    .map((r) => ({
      token: r.supportToken,
      re: new RegExp(`(?:^|[^a-z0-9])${escapeRe(normalize(r.pattern))}(?:$|[^a-z0-9])`),
      order: SUPPORT_TOKENS.indexOf(r.supportToken),
    }));
}

const RULES = compile(ACCOMMODATION_TOKEN_SEED);

function extendedTimeFactor(norm: string): number | null {
  const m = norm.match(/\b(\d(?:\.\d+)?)\s*x\b/) ?? norm.match(/\b(\d{2,3})\s*(?:percent|pct)\b/);
  if (m) {
    const n = Number(m[1]);
    const factor = n >= 10 ? 1 + n / 100 : n;
    if (factor > 1 && factor <= 4) return factor;
  }
  if (/\btime\s+and\s+a\s+half\b/.test(norm)) return 1.5;
  if (/\bdouble\s+time\b/.test(norm)) return 2;
  return null;
}

/** Map accommodation wordings to support tokens; one wording may set several. */
export function mapAccommodations(texts: readonly string[]): AccommodationMapping {
  const mapped: MappedAccommodation[] = [];
  const unmapped: string[] = [];
  const seen = new Set<SupportToken>();
  for (const text of texts) {
    const norm = normalize(text);
    if (!norm) continue;
    const tokens = [...new Set(RULES.filter((r) => r.re.test(norm)).map((r) => r.token))];
    const hits = tokens.map((token) => ({ token }));
    if (hits.length === 0) {
      unmapped.push(text);
      continue;
    }
    for (const hit of hits) {
      if (seen.has(hit.token)) continue;
      seen.add(hit.token);
      const params: Record<string, unknown> = {};
      if (hit.token === "extended_time") {
        const factor = extendedTimeFactor(norm);
        if (factor !== null) params.factor = factor;
      }
      mapped.push({ token: hit.token, params, text });
    }
  }
  return { mapped, unmapped };
}
