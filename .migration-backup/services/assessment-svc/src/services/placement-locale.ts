/**
 * K-T0 — the language a baseline (placement) snapshot is served in, decided
 * per subject by the locale certification gate.
 *
 * Placement questions are ALWAYS reviewed-only, whatever a locale's L-2
 * setting says (`purpose: "placement"`), and a subject serves in a learner's
 * language only when its certification record passes
 * `gateInstructionalLocale`. On top of that, a placement item needs a
 * reviewed variant in that language: none exists anywhere yet (K-T4 adds item
 * variants and passes the learner's instruction language), so the decision
 * is asked with `translation: { variant: null }` and every snapshot is
 * English — exactly as before, now decided by the gate.
 *
 * The registry is read server-side only, through
 * `@aivo/content-pack/server/locale-certification`; a registry that cannot be
 * read means nothing but the source language is certified.
 */
import { canonicalizeSubject, SUBJECTS_SPANNED_BY_ELA } from "@aivo/aivo-intelligence-contracts";
import {
  SOURCE_CONTENT_LOCALE,
  decideContentLocale,
  unavailableLocaleCertificationRegistry,
  type ContentLocaleDecision,
  type LocaleCertificationRegistry,
} from "@aivo/content-pack/locale-certification";
import { loadLocaleCertificationRegistry } from "@aivo/content-pack/server/locale-certification";

let registryOverride: LocaleCertificationRegistry | null = null;
let loadedRegistry: LocaleCertificationRegistry | null = null;

function placementRegistry(): LocaleCertificationRegistry {
  if (registryOverride) return registryOverride;
  if (!loadedRegistry) {
    try {
      loadedRegistry = loadLocaleCertificationRegistry();
    } catch (err) {
      console.error(
        JSON.stringify({
          level: "error",
          event: "placement_locale.registry_unavailable",
          err: String(err),
          msg: "locale certification registry unreadable; baseline served in English for every locale",
        }),
      );
      loadedRegistry = unavailableLocaleCertificationRegistry();
    }
  }
  return loadedRegistry;
}

/** Test seam: decide against a fixture registry (null restores the committed one). */
export function setPlacementRegistryForTest(registry: LocaleCertificationRegistry | null): void {
  registryOverride = registry;
}

type PlacementObserver = (decision: ContentLocaleDecision) => void;
let observer: PlacementObserver | null = null;

/** Test seam: observe every placement-language decision (null removes it). */
export function observePlacementDecisionsForTest(fn: PlacementObserver | null): void {
  observer = fn;
}

/**
 * Canonical subjects of the bank subjects a snapshot draws from. Legacy bank
 * spellings (`social_studies`, `sel`) canonicalize; `ela` spans reading AND
 * writing, so both must be certified. An unrecognized subject is kept as
 * given: it has no certification record, so it can only serve English.
 */
export function placementSubjectsOf(bankSubjects: Iterable<string | null | undefined>): string[] {
  const out = new Set<string>();
  for (const raw of bankSubjects) {
    if (raw == null || !String(raw).trim()) continue;
    if (String(raw).trim().toLowerCase() === "ela") {
      for (const s of SUBJECTS_SPANNED_BY_ELA) out.add(s);
      continue;
    }
    out.add(canonicalizeSubject(raw) ?? String(raw).trim().toLowerCase());
  }
  return [...out].sort();
}

/**
 * The placement-language decision for one snapshot. `requestedLocale`
 * absent = the caller has not resolved the learner's instruction language
 * (every caller today; K-T4 passes it), so the source language is asked for.
 */
export function placementLanguageFor(args: {
  requestedLocale?: string | null;
  subjects: readonly string[];
}): ContentLocaleDecision {
  const decision = decideContentLocale(placementRegistry(), {
    requestedLocale: args.requestedLocale ?? SOURCE_CONTENT_LOCALE,
    subjects: args.subjects,
    purpose: "placement",
    // No reviewed placement-item variant exists in any language yet.
    translation: { variant: null },
  });
  observer?.(decision);
  return decision;
}

/**
 * Is `subject` certified for placement in `locale`? K-T0's registry decides
 * alone (no `translation` key): whether the items drawn for a learner have
 * reviewed variants in that locale is K-T4's per-item check
 * (`decidePlacementLanguage`). The subject key is mapped to the contract id
 * first, so `@aivo/scoring` keys such as `life-skills` find their record.
 */
export function placementCertified(locale: string, subject: string): boolean {
  return (
    decideContentLocale(placementRegistry(), {
      requestedLocale: locale,
      subjects: placementSubjectsOf([subject]),
      purpose: "placement",
    }).servedLocale === locale
  );
}

/** The `contentLanguage` a snapshot of these items is served in. */
export function snapshotContentLanguage(
  items: readonly { baseline: { subjectId?: string | null } }[],
  requestedLocale?: string | null,
): string {
  return placementLanguageFor({
    requestedLocale,
    subjects: placementSubjectsOf(items.map((it) => it.baseline.subjectId)),
  }).servedLocale;
}
