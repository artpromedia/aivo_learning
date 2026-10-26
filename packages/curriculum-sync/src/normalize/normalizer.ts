/**
 * Shared normalizer: ParsedAuthorityDocument → CanonicalCurriculumDraft.
 *
 * Deterministic and content-preserving: official text is copied verbatim,
 * upstream identifiers become the stable keys, grade bands are projected
 * through the SAME @aivo/scoring registry the rest of the platform uses,
 * and nothing is invented — a statement that cannot be normalized is left
 * for the validation gates to fail, never patched over.
 */
import { resolveSchemeGradeBand } from "@aivo/scoring";
import type { CurriculumSourceDescriptor } from "@aivo/curriculum-source-contract";
import type {
  CanonicalCurriculumDraft,
  CanonicalObjectiveDraft,
  CanonicalSubjectDraft,
  CanonicalUnitDraft,
  ParsedAuthorityDocument,
  ParsedStatement,
} from "../types.js";

export const NORMALIZER_VERSION = "curriculum-sync-normalizer/1";

/**
 * Source-subject → canonical catalogue subject slugs. Closed map: an
 * unmapped native subject passes through unchanged and is then rejected by
 * the `subject_out_of_scope` gate — never silently re-labelled.
 */
const SUBJECT_CANONICALIZATION: Readonly<Record<string, string>> = {
  math: "math",
  mathematics: "math",
  ela: "ela",
  english: "ela",
  "english language arts": "ela",
  science: "science",
};

export function canonicalizeSourceSubject(nativeSubject: string): string {
  const key = nativeSubject.trim().toLowerCase();
  return SUBJECT_CANONICALIZATION[key] ?? key;
}

function keyify(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

interface BandInfo {
  entryAge: number;
  normalized: string[];
}

function bandInfo(
  native: string,
  scheme: string,
): BandInfo {
  const res = resolveSchemeGradeBand(native, scheme);
  if (res.status !== "resolved") {
    // Leave normalized empty — the gates report the precise failure.
    return { entryAge: Number.MAX_SAFE_INTEGER, normalized: [] };
  }
  return { entryAge: res.entryAge, normalized: [...res.bands] };
}

export function normalizeParsedDocument(
  parsed: ParsedAuthorityDocument,
  descriptor: CurriculumSourceDescriptor,
): CanonicalCurriculumDraft {
  // ---- group statements by canonical subject ------------------------------
  const bySubject = new Map<string, ParsedStatement[]>();
  for (const st of parsed.statements) {
    const subject = canonicalizeSourceSubject(st.nativeSubject);
    const list = bySubject.get(subject) ?? [];
    list.push(st);
    bySubject.set(subject, list);
  }

  const subjects: CanonicalSubjectDraft[] = [];
  for (const subject of [...bySubject.keys()].sort()) {
    const statements = bySubject.get(subject)!;

    // ---- units: (first native band × source grouping) ---------------------
    const unitMap = new Map<
      string,
      { title: string; entryAge: number; anchor: ParsedStatement["sourceAnchor"]; objectives: CanonicalObjectiveDraft[] }
    >();
    const bandCache = new Map<string, BandInfo>();
    const infoFor = (native: string): BandInfo => {
      let cached = bandCache.get(native);
      if (cached === undefined) {
        cached = bandInfo(native, descriptor.nativeGradeScheme);
        bandCache.set(native, cached);
      }
      return cached;
    };

    for (const st of statements) {
      const primaryBand = st.nativeGradeBands[0] ?? "";
      const groupCode = st.grouping?.code ?? "general";
      const unitKey = `${keyify(primaryBand)}--${keyify(groupCode)}`;
      let unit = unitMap.get(unitKey);
      if (unit === undefined) {
        unit = {
          title: st.grouping?.title
            ? `${primaryBand} — ${st.grouping.title}`
            : `${primaryBand} — ${groupCode}`,
          entryAge: infoFor(primaryBand).entryAge,
          anchor: st.sourceAnchor,
          objectives: [],
        };
        unitMap.set(unitKey, unit);
      }

      const normalizedBands = [
        ...new Set(st.nativeGradeBands.flatMap((b) => infoFor(b).normalized)),
      ];
      unit.objectives.push({
        objectiveKey: keyify(st.upstreamId),
        upstreamId: st.upstreamId,
        officialCode: st.officialCode,
        officialText: st.officialText,
        requirement: "required",
        standardCodes: st.officialCode !== undefined ? [st.officialCode] : [],
        prerequisiteKeys: st.prerequisiteUpstreamIds.map(keyify),
        nativeGradeBands: [...st.nativeGradeBands],
        normalizedGradeBands: normalizedBands,
        sourceAnchor: st.sourceAnchor,
        // BX10: state code / published order / crosswalk ride through
        // unchanged when the source carries them (state standards only).
        ...(st.stateCode !== undefined ? { stateCode: st.stateCode } : {}),
        ...(st.stateOrder !== undefined ? { stateOrder: st.stateOrder } : {}),
        ...(st.crosswalk !== undefined ? { crosswalk: [...st.crosswalk] } : {}),
      });
    }

    // Deterministic unit order: band entry age, then key.
    const orderedUnitKeys = [...unitMap.keys()].sort((a, b) => {
      const ua = unitMap.get(a)!;
      const ub = unitMap.get(b)!;
      if (ua.entryAge !== ub.entryAge) return ua.entryAge - ub.entryAge;
      return a < b ? -1 : a > b ? 1 : 0;
    });
    const units: CanonicalUnitDraft[] = orderedUnitKeys.map((unitKey, i) => {
      const u = unitMap.get(unitKey)!;
      return {
        unitKey,
        title: u.title,
        orderIndex: i,
        objectives: u.objectives,
        sourceAnchor: u.anchor,
      };
    });

    // Subject-level grade span: native labels ordered by entry age.
    const nativeBands = [...bandCache.entries()]
      .filter(([, info]) => info.normalized.length > 0)
      .sort((a, b) => a[1].entryAge - b[1].entryAge)
      .map(([label]) => label);
    const normalizedGradeBands = [
      ...new Set([...bandCache.values()].flatMap((i) => i.normalized)),
    ];

    subjects.push({
      subject,
      title: `${descriptor.authorityName} — ${subject}`,
      gradeLevel: nativeBands[0] ?? "",
      gradeLevelHigh: nativeBands.length > 1 ? nativeBands[nativeBands.length - 1] : undefined,
      normalizedGradeBands,
      effectiveFrom: parsed.effectiveFrom,
      effectiveTo: parsed.effectiveTo,
      units,
    });
  }

  return {
    draftVersion: 1,
    sourceId: parsed.sourceId,
    frameworkCode: parsed.frameworkCode,
    jurisdiction: parsed.jurisdiction,
    locale: parsed.locale,
    parserVersion: parsed.parserVersion,
    normalizerVersion: NORMALIZER_VERSION,
    upstreamVersion: parsed.upstreamVersion,
    retrievedAt: parsed.retrievedAt,
    subjects,
    license: descriptor.license,
  };
}
