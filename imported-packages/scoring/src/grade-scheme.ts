/**
 * Jurisdiction grade-band schemes (Workstream A4, GL-A4-3 — international half).
 *
 * THE PROBLEM THIS SOLVES
 * ----------------------
 * `curriculum_svc.frameworks` declares a `grade_band_scheme` for 19
 * countries ("GB-KS", "NG-BASIC", "AE-CYCLE", …), but the platform could
 * only ever parse ONE of them. `normalizeGradeBand` understands "Grade 3",
 * "Year 4", "3rd" — and returns null for "Year-1", "Primary-3", "Grade-1",
 * which is exactly how the seeded international catalogues spell their
 * bands. The consequence was silent and total: international skills were
 * compiled into the served snapshot and then dropped by every band-matched
 * selection path. Content that is present but unroutable is worse than
 * absent content, because the catalogue reports coverage that no learner
 * can reach.
 *
 * This module is the missing registry: per scheme, the native band labels
 * and what each one means on AIVO's internal K-12 ladder.
 *
 * THE BASIS OF EQUIVALENCE — read before trusting a mapping
 * --------------------------------------------------------
 * Every mapping here is **age-anchored**: a native band maps to the US
 * band a learner of the same typical entry age would be in. It is NOT a
 * standard-by-standard content alignment, and this module does not claim
 * one — that work does not exist for these frameworks, and inventing it
 * would be a fabrication. Two consequences worth stating plainly:
 *
 *   - England's Year 1 (age 5) age-anchors to US Kindergarten, even though
 *     some of its content sits at US Grade 1. Australia's Year 1 (age 6)
 *     age-anchors to US Grade 1. The SAME native label means different
 *     things in different systems, which is precisely why this is a
 *     per-scheme table and not a cleverer regex.
 *   - Within one jurisdiction the anchor cancels out: a learner's enrolled
 *     band and the content's band normalize through the same table, so
 *     they meet wherever the table puts them. The anchor only becomes
 *     load-bearing when serving a learner content from another
 *     jurisdiction, and there age is the defensible comparison.
 *
 * Every resolution therefore carries its `basis` and `entryAge`, so a
 * downstream decision can show its work rather than presenting an
 * approximation as an authority.
 *
 * HONEST ABSENCE
 * --------------
 * `resolveSchemeGradeBand` distinguishes three outcomes that a nullable
 * return would flatten into one:
 *   - `resolved`            — the label is understood;
 *   - `scheme-not-mapped`   — the country has a framework but nobody has
 *                             authored its band table yet (a known, named
 *                             piece of missing work);
 *   - `label-not-recognized`— the scheme IS mapped and this label is not
 *                             in it (a data error, and a different bug).
 * Nothing here ever substitutes a default band for an input it could not
 * parse.
 */

import { type ExtendedGradeBand, EXTENDED_GRADE_BANDS } from "./delivery-level.js";

/** Scheme codes, matching `curriculum_svc.frameworks.Framework.grade_band_scheme`. */
export type GradeSchemeCode =
  | "US-K12"
  | "GB-KS"
  | "NG-BASIC"
  | "AE-CYCLE"
  | "KE-GRADES"
  | "ZA-GRADES"
  | "AU-YEARS"
  | "NZ-LEVELS"
  | "PH-K12"
  | "CAN-GRADES"
  | "IN-CLASSES"
  | "IE-CLASSES";

/**
 * The one rule the whole registry derives from: the US band a learner of a
 * given typical entry age occupies. US Kindergarten starts at 5, and each
 * subsequent grade adds a year.
 *
 * Ages 3-4 are PRE_K and 18+ is ADULT — the two bands outside the K-12
 * ladder that `ExtendedGradeBand` preserves. An age outside 3..99 is not a
 * schooling age and returns null rather than clamping.
 */
export function bandForEntryAge(age: number): ExtendedGradeBand | null {
  if (!Number.isFinite(age)) return null;
  const a = Math.floor(age);
  if (a < 3) return null;
  if (a <= 4) return "PRE_K";
  if (a >= 18) return a <= 99 ? "ADULT" : null;
  // age 5 → K (index 1 in EXTENDED_GRADE_BANDS, after PRE_K), 6 → "1", …
  return EXTENDED_GRADE_BANDS[a - 4] as ExtendedGradeBand;
}

/** Inclusive band span for an age range, foundational → advanced. */
function bandsForAgeRange(startAge: number, endAge: number): ExtendedGradeBand[] {
  const out: ExtendedGradeBand[] = [];
  for (let age = startAge; age <= endAge; age += 1) {
    const band = bandForEntryAge(age);
    if (band !== null && !out.includes(band)) out.push(band);
  }
  return out;
}

/** One native band label within a scheme. */
export interface SchemeBandEntry {
  /** Canonical native spelling, e.g. "Year 1", "Primary 3", "Cycle 1". */
  readonly label: string;
  /** Typical age on entry to this band — the anchor for the mapping. */
  readonly entryAge: number;
  /** Typical age on leaving; equals entryAge for a single-year band. */
  readonly exitAge: number;
  /** AIVO bands this covers, foundational → advanced. Length > 1 = a span. */
  readonly bands: readonly ExtendedGradeBand[];
}

export interface GradeScheme {
  readonly code: GradeSchemeCode;
  readonly label: string;
  /** What the scheme is, and where its structure comes from. */
  readonly source: string;
  readonly entries: readonly SchemeBandEntry[];
}

/** Declarative spec for a run of same-shaped bands, expanded below. */
interface BandSpec {
  /** `%d` is replaced by the index, e.g. "Year %d". */
  readonly pattern: string;
  readonly from: number;
  readonly to: number;
  /** Entry age of the FIRST band in the run; each step adds a year. */
  readonly startAge: number;
}

function expand(spec: BandSpec): SchemeBandEntry[] {
  const out: SchemeBandEntry[] = [];
  for (let n = spec.from; n <= spec.to; n += 1) {
    const age = spec.startAge + (n - spec.from);
    const band = bandForEntryAge(age);
    if (band === null) continue;
    out.push({
      label: spec.pattern.replace("%d", String(n)),
      entryAge: age,
      exitAge: age,
      bands: [band],
    });
  }
  return out;
}

function single(label: string, entryAge: number): SchemeBandEntry {
  const band = bandForEntryAge(entryAge);
  if (band === null) {
    throw new Error(`grade-scheme: no band for entry age ${entryAge} ('${label}')`);
  }
  return { label, entryAge, exitAge: entryAge, bands: [band] };
}

function span(label: string, startAge: number, endAge: number): SchemeBandEntry {
  return {
    label,
    entryAge: startAge,
    exitAge: endAge,
    bands: bandsForAgeRange(startAge, endAge),
  };
}

/**
 * The registry. Each scheme cites the structure it encodes; the ages are
 * the typical entry ages published for that system.
 */
const SCHEME_LIST: readonly GradeScheme[] = [
  {
    code: "US-K12",
    label: "United States K-12",
    source: "US K-12 grade ladder (Kindergarten at age 5), the AIVO internal ladder",
    entries: [
      single("Pre-K", 4),
      single("Kindergarten", 5),
      ...expand({ pattern: "Grade %d", from: 1, to: 12, startAge: 6 }),
      span("K-12", 5, 17),
      span("Adult", 18, 18),
    ],
  },
  {
    code: "GB-KS",
    label: "England National Curriculum key stages",
    source:
      "England National Curriculum: Reception at age 4, Year 1 at age 5, " +
      "through Year 13; key stages KS1-KS5 span the year groups",
    entries: [
      single("Nursery", 3),
      single("Reception", 4),
      ...expand({ pattern: "Year %d", from: 1, to: 13, startAge: 5 }),
      span("KS1", 5, 6),
      span("KS2", 7, 10),
      span("KS3", 11, 13),
      span("KS4", 14, 15),
      span("KS5", 16, 17),
    ],
  },
  {
    code: "NG-BASIC",
    label: "Nigeria NERDC basic and senior secondary education",
    source:
      "Nigeria 6-3-3 structure under the NERDC curriculum: Primary 1-6 from " +
      "age 6, Junior Secondary (JSS) 1-3 from age 12, Senior Secondary (SSS) " +
      "1-3 from age 15; 'Basic 1-9' is the 9-year continuum over Primary 1-6 " +
      "and JSS 1-3",
    entries: [
      ...expand({ pattern: "Primary %d", from: 1, to: 6, startAge: 6 }),
      ...expand({ pattern: "JSS %d", from: 1, to: 3, startAge: 12 }),
      ...expand({ pattern: "SSS %d", from: 1, to: 3, startAge: 15 }),
      ...expand({ pattern: "Basic %d", from: 1, to: 9, startAge: 6 }),
    ],
  },
  {
    code: "AE-CYCLE",
    label: "United Arab Emirates MOE cycles",
    source:
      "UAE Ministry of Education: KG1 at age 4, KG2 at age 5, Grades 1-12 " +
      "from age 6; Cycle 1 = Grades 1-4, Cycle 2 = Grades 5-8, Cycle 3 = " +
      "Grades 9-12",
    entries: [
      single("KG1", 4),
      single("KG2", 5),
      ...expand({ pattern: "Grade %d", from: 1, to: 12, startAge: 6 }),
      span("Cycle 1", 6, 9),
      span("Cycle 2", 10, 13),
      span("Cycle 3", 14, 17),
    ],
  },
  {
    code: "KE-GRADES",
    label: "Kenya Competency-Based Curriculum grades",
    source:
      "Kenya CBC: Pre-Primary PP1 at age 4 and PP2 at age 5, Grades 1-6 " +
      "(primary) from age 6, Grades 7-9 (junior school), Grades 10-12 " +
      "(senior school)",
    entries: [
      single("PP1", 4),
      single("PP2", 5),
      ...expand({ pattern: "Grade %d", from: 1, to: 12, startAge: 6 }),
    ],
  },
  {
    code: "ZA-GRADES",
    label: "South Africa CAPS grades",
    source:
      "South Africa CAPS: Grade R (reception) at age 5, Grades 1-12 from age 6",
    entries: [
      single("Grade R", 5),
      ...expand({ pattern: "Grade %d", from: 1, to: 12, startAge: 6 }),
    ],
  },
  {
    code: "AU-YEARS",
    label: "Australian Curriculum year levels",
    source:
      "Australian Curriculum (ACARA): Foundation at age 5, Years 1-12 from " +
      "age 6 — note Australian Year N is one year AHEAD of England's Year N",
    entries: [
      single("Foundation", 5),
      ...expand({ pattern: "Year %d", from: 1, to: 12, startAge: 6 }),
    ],
  },
  {
    code: "NZ-LEVELS",
    label: "New Zealand Curriculum year levels",
    source: "New Zealand Curriculum: Year 1 at age 5 through Year 13",
    entries: [...expand({ pattern: "Year %d", from: 1, to: 13, startAge: 5 })],
  },
  {
    code: "PH-K12",
    label: "Philippines K-12 grades",
    source:
      "Philippines K to 12 Basic Education: Kindergarten at age 5, Grades " +
      "1-12 from age 6",
    entries: [
      single("Kindergarten", 5),
      ...expand({ pattern: "Grade %d", from: 1, to: 12, startAge: 6 }),
    ],
  },
  {
    code: "CAN-GRADES",
    label: "Canadian provincial grades",
    source:
      "Canadian provincial curricula: Kindergarten at age 5, Grades 1-12 " +
      "from age 6 (Quebec's Secondary I-V cycle names are NOT covered here)",
    entries: [
      single("Kindergarten", 5),
      ...expand({ pattern: "Grade %d", from: 1, to: 12, startAge: 6 }),
    ],
  },
  {
    code: "IN-CLASSES",
    label: "India CBSE classes",
    source:
      "India CBSE/ICSE: LKG at age 4, UKG at age 5, Classes 1-12 from age 6",
    entries: [
      single("LKG", 4),
      single("UKG", 5),
      ...expand({ pattern: "Class %d", from: 1, to: 12, startAge: 6 }),
    ],
  },
  {
    code: "IE-CLASSES",
    label: "Ireland primary classes and junior/senior cycle years",
    source:
      "Ireland: Junior Infants at age 4, Senior Infants at age 5, First to " +
      "Sixth Class (primary) from age 6, then First Year at age 12 through " +
      "Sixth Year, with Transition Year at age 15",
    entries: [
      single("Junior Infants", 4),
      single("Senior Infants", 5),
      single("First Class", 6),
      single("Second Class", 7),
      single("Third Class", 8),
      single("Fourth Class", 9),
      single("Fifth Class", 10),
      single("Sixth Class", 11),
      single("First Year", 12),
      single("Second Year", 13),
      single("Third Year", 14),
      single("Transition Year", 15),
      single("Fifth Year", 16),
      single("Sixth Year", 17),
    ],
  },
];

export const GRADE_SCHEMES: ReadonlyMap<GradeSchemeCode, GradeScheme> = new Map(
  SCHEME_LIST.map((s) => [s.code, s]),
);

/**
 * Scheme codes declared by the framework registry that have NO band table
 * here. Named explicitly so "we have not done this yet" is a visible list
 * rather than an indistinguishable null — see `resolveSchemeGradeBand`'s
 * `scheme-not-mapped` outcome.
 */
export const UNMAPPED_SCHEME_CODES: readonly string[] = [
  "SG-PRIMARY",
  "JP-GRADES",
  "KR-GRADES",
  "DE-KLASSEN",
  "FR-NIVEAUX",
  "BR-ANOS",
  "MX-GRADOS",
];

export function isSchemeMapped(code: string): boolean {
  return GRADE_SCHEMES.has(code as GradeSchemeCode);
}

/**
 * Comparison key for a native label. Case-, space-, hyphen- and
 * underscore-insensitive, so "Year-1", "year 1", "YEAR_1" and "Year1" are
 * the same label. This is spelling tolerance ONLY — it never bridges two
 * different bands.
 */
function labelKey(label: string): string {
  return label.trim().toLowerCase().replace(/[\s\-_]+/g, "");
}

interface SchemeIndex {
  readonly byLabel: ReadonlyMap<string, SchemeBandEntry>;
  readonly labels: readonly string[];
}

const SCHEME_INDEX: ReadonlyMap<GradeSchemeCode, SchemeIndex> = new Map(
  SCHEME_LIST.map((scheme) => {
    const byLabel = new Map<string, SchemeBandEntry>();
    for (const entry of scheme.entries) {
      const key = labelKey(entry.label);
      if (byLabel.has(key)) {
        throw new Error(
          `grade-scheme: duplicate label '${entry.label}' in scheme ${scheme.code}`,
        );
      }
      byLabel.set(key, entry);
    }
    // A handful of unambiguous spelling variants per scheme family. Kept
    // narrow on purpose: an alias that could mean two bands is not an alias.
    const alias = (from: string, to: string) => {
      const target = byLabel.get(labelKey(to));
      if (target && !byLabel.has(labelKey(from))) byLabel.set(labelKey(from), target);
    };
    for (let n = 1; n <= 13; n += 1) {
      alias(`Y${n}`, `Year ${n}`);
      alias(`G${n}`, `Grade ${n}`);
      alias(`P${n}`, `Primary ${n}`);
      alias(`JS${n}`, `JSS ${n}`);
      alias(`SS${n}`, `SSS ${n}`);
      alias(`Class${n}`, `Class ${n}`);
    }
    alias("KG", "Kindergarten");
    alias("Prep", "Foundation");
    alias("GradeR", "Grade R");
    alias("R", "Reception");
    // AIVO's own band names resolve in EVERY scheme, pointing at whichever
    // native band occupies that rung. This is what lets a caller ask any
    // jurisdiction for "grade 3" without first learning its vocabulary —
    // and it is why US content, authored directly against the AIVO ladder
    // ("K", "1", … "12"), resolves under US-K12 at all.
    //
    // A span (UAE "Cycle 1") is never the target — only entries that cover
    // this rung ALONE qualify, so the canonical name never widens a query.
    // Several native labels may share a rung (Nigeria's "Primary 3" and
    // "Basic 3" are the same year by two naming conventions); they are
    // equivalent in band coverage by construction, so the first in ladder
    // order is chosen deterministically and reported as the native label.
    for (const canonical of EXTENDED_GRADE_BANDS) {
      const key = labelKey(canonical);
      if (byLabel.has(key)) continue;
      const match = scheme.entries.find(
        (e) => e.bands.length === 1 && e.bands[0] === canonical,
      );
      if (match !== undefined) byLabel.set(key, match);
    }
    return [scheme.code, { byLabel, labels: scheme.entries.map((e) => e.label) }] as const;
  }),
);

export type SchemeBandResolution =
  | {
      readonly status: "resolved";
      readonly schemeCode: GradeSchemeCode;
      readonly nativeLabel: string;
      /** AIVO bands this native label covers; length > 1 for a span. */
      readonly bands: readonly ExtendedGradeBand[];
      /** How the equivalence was established. Always age-anchored today. */
      readonly basis: "age-anchored";
      readonly entryAge: number;
      readonly exitAge: number;
    }
  | {
      /** The country has a framework, but its band table is not authored. */
      readonly status: "scheme-not-mapped";
      readonly schemeCode: string;
    }
  | {
      /** The scheme IS mapped; this label is not one of its bands. */
      readonly status: "label-not-recognized";
      readonly schemeCode: GradeSchemeCode;
      readonly nativeLabel: string;
      readonly knownLabels: readonly string[];
    };

/**
 * Resolve a native band label within its scheme. Never guesses: an
 * unparseable input is reported as one of the two distinct failure states,
 * never as a substituted band.
 */
export function resolveSchemeGradeBand(
  label: string | null | undefined,
  schemeCode: string | null | undefined,
): SchemeBandResolution {
  const code = (schemeCode ?? "").trim();
  if (!isSchemeMapped(code)) {
    return { status: "scheme-not-mapped", schemeCode: code };
  }
  const scheme = code as GradeSchemeCode;
  const native = (label ?? "").trim();
  const index = SCHEME_INDEX.get(scheme)!;
  const entry = native.length > 0 ? index.byLabel.get(labelKey(native)) : undefined;
  if (entry === undefined) {
    return {
      status: "label-not-recognized",
      schemeCode: scheme,
      nativeLabel: native,
      knownLabels: index.labels,
    };
  }
  return {
    status: "resolved",
    schemeCode: scheme,
    nativeLabel: entry.label,
    bands: entry.bands,
    basis: "age-anchored",
    entryAge: entry.entryAge,
    exitAge: entry.exitAge,
  };
}

/**
 * Convenience for callers that only need the bands: the covered bands, or
 * null when the label could not be resolved for ANY reason. Prefer
 * `resolveSchemeGradeBand` where the reason matters — which is most places,
 * because "nobody authored this scheme" and "this catalogue row is wrong"
 * need different fixes.
 */
export function bandsForSchemeLabel(
  label: string | null | undefined,
  schemeCode: string | null | undefined,
): ExtendedGradeBand[] | null {
  const resolved = resolveSchemeGradeBand(label, schemeCode);
  return resolved.status === "resolved" ? [...resolved.bands] : null;
}

/**
 * A one-line, human-readable account of a mapping, for surfacing in
 * authoring tools and audit output. Returns null when unresolved — there is
 * no explanation to give for something that was not understood.
 */
export function describeSchemeMapping(
  label: string | null | undefined,
  schemeCode: string | null | undefined,
): string | null {
  const r = resolveSchemeGradeBand(label, schemeCode);
  if (r.status !== "resolved") return null;
  const bands = r.bands.join(", ");
  const ages = r.entryAge === r.exitAge ? `age ${r.entryAge}` : `ages ${r.entryAge}-${r.exitAge}`;
  return `${r.schemeCode} '${r.nativeLabel}' (${ages}) maps to AIVO ${bands} by age anchoring; content alignment is not claimed.`;
}

/** The registry as plain JSON — the artifact the snapshot compiler reads. */
export function gradeSchemeRegistryJson(): {
  basis: "age-anchored";
  schemes: Array<{
    code: string;
    label: string;
    source: string;
    entries: Array<{
      label: string;
      aliases: string[];
      entryAge: number;
      exitAge: number;
      bands: string[];
    }>;
  }>;
  unmappedSchemeCodes: string[];
} {
  return {
    basis: "age-anchored",
    schemes: SCHEME_LIST.map((scheme) => {
      const index = SCHEME_INDEX.get(scheme.code)!;
      return {
        code: scheme.code,
        label: scheme.label,
        source: scheme.source,
        entries: scheme.entries.map((entry) => ({
          label: entry.label,
          aliases: [...index.byLabel.entries()]
            .filter(([key, value]) => value === entry && key !== labelKey(entry.label))
            .map(([key]) => key)
            .sort(),
          entryAge: entry.entryAge,
          exitAge: entry.exitAge,
          bands: [...entry.bands],
        })),
      };
    }),
    unmappedSchemeCodes: [...UNMAPPED_SCHEME_CODES],
  };
}
