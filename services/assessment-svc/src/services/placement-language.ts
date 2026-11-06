/**
 * K-T4 — placement in other languages: which language each subject of a
 * baseline is measured in, and the translated items it is measured with.
 *
 *   decidePlacementLanguage  at /start: per canonical subject, the learner's
 *                            instruction language only when the subject is
 *                            certified for placement in it (K-T0's gate) AND
 *                            every item the selection drew for it has a
 *                            reviewed placement variant; otherwise English,
 *                            with the reason. The result is pinned on the
 *                            session (`bankParams.placementLanguage`).
 *   applyPlacementLanguage   on every snapshot build that carries a pin:
 *                            swaps each localized subject's items for their
 *                            variants (`<itemKey>@<locale>`: same skill,
 *                            evidence statement, answer key and choice ids).
 *   placementLanguageResult  the `placementLanguage` block of the start and
 *                            finalize responses.
 *   measuredInLanguageBySubject  the language each subject was measured in.
 *
 * Rules that hold whatever the data says:
 *   - placement never serves a machine draft (`resolvePlacementItem` resolves
 *     under reviewed_only whatever K-T0's L-2 setting is);
 *   - a subject is never mixed: all its items are localized or none;
 *   - selection is unchanged — the same English items, the same rotation —
 *     so an English baseline is byte-identical to before K-T4 and a
 *     localized one measures the same blueprint;
 *   - a translated item is uncalibrated for its locale until a reviewed
 *     calibration in THAT locale exists: it is served with the English
 *     item's parameters as a labelled provisional prior
 *     (`calibrationVersion: "uncalibrated-for-<locale>"`), and its own id
 *     keeps every statistic about it apart from the English item's.
 *
 * The placement gate is injected. Until K-T0's certification registry is on
 * this branch the default certifies nothing but English (the answer K-T0's
 * committed data gives for every other locale); see the K-T4 design note,
 * "K-T0 alignment and merge order".
 *
 * Design: docs/i18n/kt4-placement-locales-design.md.
 */
import { canonicalSubjectKey } from "@aivo/scoring";
import {
  SOURCE_LOCALE,
  parseFieldPath,
  type ContentUnit,
  type PlacementCalibration,
  type PlacementFallbackReason,
  type UnitVariants,
} from "@aivo/content-variants";
import {
  createVariantStore,
  extractItemUnit,
  loadPolicy,
  loadSourceMarkers,
  resolvePlacementItem,
  type ExtractOptions,
} from "@aivo/content-variants/server";
import { normalizeToSupported, type SupportedLocale } from "@aivo/i18n-contract";
import type { LanguageResolutionSource } from "@aivo/i18n-contract/resolver";
import { itemContentLanguage, makeSnapshot, type BankSnapshot, type ScoredBankItem } from "./baseline-bank.js";
import { placementCertified } from "./placement-locale.js";

/** The language every item is authored in, and every fallback serves. */
export const PLACEMENT_SOURCE_LANGUAGE: string = SOURCE_LOCALE;

/** Why a subject is measured in English when another language was requested. */
export const SUBJECT_LANGUAGE_REASONS = ["locale_not_certified", "items_not_reviewed"] as const;
export type SubjectLanguageReason = (typeof SUBJECT_LANGUAGE_REASONS)[number];

/** One subject's language, as decided at /start and pinned on the session. */
export interface PinnedSubjectLanguage {
  /** The language this subject's items are served — and measured — in. */
  language: string;
  /** Why `language` is not the requested locale; null when it is. */
  reason: SubjectLanguageReason | null;
  /** Items the selection drew for this subject. */
  itemsTotal: number;
  /** Of those, items with a servable reviewed placement variant in the requested locale. */
  itemsReviewed: number;
  /** For `items_not_reviewed`: the first item's reason (K-T1 / K-T4 vocabulary). */
  itemReason: PlacementFallbackReason | null;
}

/** `bankParams.placementLanguage`: the session's language decision, re-applied on every rebuild. */
export interface PlacementLanguagePin {
  /** The learner's instruction language when the session started. */
  requestedLocale: string;
  source: LanguageResolutionSource | null;
  /** Canonical subject key → its language. */
  subjects: Record<string, PinnedSubjectLanguage>;
}

/** K-T0's locale × subject certification decision for placement. */
export interface PlacementGate {
  certified(locale: SupportedLocale, subject: string): boolean;
}

/**
 * Nothing but the source language is certified. Kept for tests and as the
 * reference answer: K-T0's committed records are UNAVAILABLE for every
 * non-English locale, so the registry gate below gives the same answer today.
 */
export const SOURCE_ONLY_PLACEMENT_GATE: PlacementGate = { certified: () => false };

/** K-T0's locale certification registry, purpose `placement` (wired at the K-T0 merge). */
export const REGISTRY_PLACEMENT_GATE: PlacementGate = {
  certified: (locale, subject) => placementCertified(locale, subject),
};

let gateOverride: PlacementGate | null = null;

/** The gate `/start` asks: K-T0's registry decision, unless a test overrides it. */
export function placementGate(): PlacementGate {
  return gateOverride ?? REGISTRY_PLACEMENT_GATE;
}

/** Test seam: decide against a fixture gate (null restores the default). */
export function setPlacementGateForTest(gate: PlacementGate | null): void {
  gateOverride = gate;
}

/** Where placement variants come from (the committed data by default; tests inject one). */
export interface PlacementVariantSource {
  /** The variants of one item unit (`<bankId>/<itemKey>`) in one locale. */
  get(locale: string, unitId: string): UnitVariants | undefined;
  /** How item units are extracted (the data's policy and source markers). */
  extractOptions: ExtractOptions;
}

let defaultSource: PlacementVariantSource | null = null;
let sourceOverride: PlacementVariantSource | null = null;

/**
 * The committed variant data of `@aivo/content-variants` (server-side only),
 * loaded lazily. A file that fails validation is reported by the loader and
 * left out, so its items serve English.
 */
export function defaultPlacementVariants(): PlacementVariantSource {
  if (sourceOverride) return sourceOverride;
  if (defaultSource) return defaultSource;
  const store = createVariantStore();
  const { policy } = loadPolicy();
  const { markers } = loadSourceMarkers();
  defaultSource = {
    get: (locale, unitId) => store.get(locale, "items", unitId),
    // Glossary terms only add never-translate spans, which the validator (CI)
    // checks; they change neither a field's hash nor whether it is served.
    extractOptions: { glossaryTerms: [], policy, markers: markers.get("items") ?? null },
  };
  return defaultSource;
}

/** K-T1 unit id of a bank item. */
export function itemUnitId(bankId: string, itemKey: string): string {
  return `${bankId}/${itemKey}`;
}

/** The engine id of an item's variant in `locale`: a separate item. */
export function localizedItemId(itemKey: string, locale: string): string {
  return `${itemKey}@${locale}`;
}

/** The canonical subject key an item is measured under (the finalize keys records the same way). */
export function placementSubjectKey(item: ScoredBankItem): string {
  return canonicalSubjectKey(item.baseline.subjectId ?? null) ?? "unknown";
}

/** The English unit of a served bank item: the source its variants were made from. */
export function englishItemUnit(bankId: string, item: ScoredBankItem, options: ExtractOptions): ContentUnit {
  const source: Record<string, unknown> & { itemKey: string; subject: string } = {
    itemKey: item.variantOf ?? item.baseline.id,
    subject: item.baseline.subjectId ?? "",
    skillId: item.baseline.skillId,
    prompt: item.prompt,
    choices: item.choices.map((c) => ({ id: c.id, label: c.label })),
    answerKey: item.answerKey,
    ...(item.hints && item.hints.length > 0 ? { hints: [...item.hints] } : {}),
  };
  return extractItemUnit(source, bankId, options);
}

function resolveItem(
  bankId: string,
  item: ScoredBankItem,
  locale: SupportedLocale,
  variants: PlacementVariantSource,
) {
  const unit = englishItemUnit(bankId, item, variants.extractOptions);
  return resolvePlacementItem(unit, variants.get(locale, unit.unitId), {
    locale,
    // Asked only for subjects the gate certified.
    contentCertified: true,
    translationPolicy: "reviewed_only",
  });
}

function groupBySubject(items: readonly ScoredBankItem[]): Map<string, ScoredBankItem[]> {
  const out = new Map<string, ScoredBankItem[]>();
  for (const item of items) {
    const key = placementSubjectKey(item);
    out.set(key, [...(out.get(key) ?? []), item]);
  }
  return out;
}

/** Decide, per canonical subject, the language this snapshot is measured in. */
export function decidePlacementLanguage(args: {
  snapshot: BankSnapshot;
  requested: { locale: string | null | undefined; source: LanguageResolutionSource | null };
  gate?: PlacementGate;
  variants?: PlacementVariantSource;
}): PlacementLanguagePin {
  const requestedLocale = normalizeToSupported(args.requested.locale) ?? (PLACEMENT_SOURCE_LANGUAGE as SupportedLocale);
  const gate = args.gate ?? placementGate();
  const subjects: Record<string, PinnedSubjectLanguage> = {};
  for (const [subject, items] of [...groupBySubject(args.snapshot.items)].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (requestedLocale === PLACEMENT_SOURCE_LANGUAGE) {
      subjects[subject] = { language: PLACEMENT_SOURCE_LANGUAGE, reason: null, itemsTotal: items.length, itemsReviewed: items.length, itemReason: null };
      continue;
    }
    if (!gate.certified(requestedLocale, subject)) {
      subjects[subject] = { language: PLACEMENT_SOURCE_LANGUAGE, reason: "locale_not_certified", itemsTotal: items.length, itemsReviewed: 0, itemReason: null };
      continue;
    }
    const variants = args.variants ?? defaultPlacementVariants();
    let reviewed = 0;
    let itemReason: PlacementFallbackReason | null = null;
    for (const item of items) {
      const r = resolveItem(args.snapshot.bankId, item, requestedLocale, variants);
      if (r.servable && r.localized) reviewed += 1;
      else itemReason ??= r.reason ?? "missing";
    }
    subjects[subject] =
      reviewed === items.length
        ? { language: requestedLocale, reason: null, itemsTotal: items.length, itemsReviewed: reviewed, itemReason: null }
        : { language: PLACEMENT_SOURCE_LANGUAGE, reason: "items_not_reviewed", itemsTotal: items.length, itemsReviewed: reviewed, itemReason };
  }
  return { requestedLocale, source: args.requested.source, subjects };
}

/** A pinned localized subject whose variants are no longer servable (English edited, review withdrawn). */
export class PlacementLanguageDriftError extends Error {
  readonly code = "placement_language_drift";
  constructor(readonly subject: string, readonly locale: string, readonly reason: string | null) {
    super(
      `assessment-svc: the session's ${subject} items were pinned to ${locale}, but a variant is no longer servable ` +
        `(${reason ?? "unknown"}); refusing to switch a subject's language mid-session.`,
    );
    this.name = "PlacementLanguageDriftError";
  }
}

/** Write a resolution's text back into a copy of the item's English source, by field path. */
function setAtPath(root: Record<string, unknown>, path: string, value: string): void {
  const segments = parseFieldPath(path);
  let node: unknown = root;
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const last = i === segments.length - 1;
    if (segment.type === "key") {
      const obj = node as Record<string, unknown>;
      if (last) obj[segment.name] = value;
      else node = obj[segment.name];
    } else if (segment.type === "index") {
      const arr = node as unknown[];
      if (last) arr[segment.index] = value;
      else node = arr[segment.index];
    } else {
      const arr = node as Array<Record<string, unknown>>;
      node = arr.find((el) => el?.id === segment.id);
    }
    if (node === undefined || node === null) return;
  }
}

function localize(item: ScoredBankItem, locale: string, texts: Record<string, string>, calibration: PlacementCalibration | null): ScoredBankItem {
  const copy: Record<string, unknown> = {
    prompt: item.prompt,
    choices: item.choices.map((c) => ({ ...c })),
    ...(item.hints ? { hints: [...item.hints] } : {}),
  };
  for (const [path, text] of Object.entries(texts)) {
    const head = parseFieldPath(path)[0];
    if (head?.type === "key" && (head.name === "prompt" || head.name === "choices" || head.name === "hints")) setAtPath(copy, path, text);
  }
  const calibrated = calibration?.status === "calibrated" ? calibration : null;
  return {
    ...item,
    baseline: {
      ...item.baseline,
      id: localizedItemId(item.baseline.id, locale),
      // A reviewed calibration in THIS locale replaces the provisional prior.
      ...(calibrated ? { difficulty: calibrated.difficulty } : {}),
    },
    prompt: copy.prompt as string,
    choices: copy.choices as ScoredBankItem["choices"],
    ...(item.hints ? { hints: copy.hints as string[] } : {}),
    calibrationVersion: calibrated ? `calibrated-for-${locale}@${calibrated.runId}` : `uncalibrated-for-${locale}`,
    contentLanguage: locale,
    variantOf: item.baseline.id,
  };
}

/**
 * Apply a session's pin to a freshly built (English) snapshot. No localized
 * subject = the snapshot unchanged (same object, same hash). Throws
 * `PlacementLanguageDriftError` when a pinned subject can no longer be
 * localized — callers treat it like bank drift.
 */
export function applyPlacementLanguage(
  snapshot: BankSnapshot,
  pin: PlacementLanguagePin | undefined,
  variants?: PlacementVariantSource,
): BankSnapshot {
  if (!pin) return snapshot;
  const localized = Object.entries(pin.subjects).filter(([, s]) => s.language !== PLACEMENT_SOURCE_LANGUAGE);
  if (localized.length === 0) return snapshot;
  const source = variants ?? defaultPlacementVariants();
  const items = snapshot.items.map((item) => {
    const subject = placementSubjectKey(item);
    const target = pin.subjects[subject]?.language ?? PLACEMENT_SOURCE_LANGUAGE;
    if (target === PLACEMENT_SOURCE_LANGUAGE || item.contentLanguage === target) return item;
    const locale = normalizeToSupported(target);
    if (!locale) throw new PlacementLanguageDriftError(subject, target, "unsupported_locale");
    const r = resolveItem(snapshot.bankId, item, locale, source);
    if (!r.servable || !r.localized) throw new PlacementLanguageDriftError(subject, target, r.reason);
    return localize(item, locale, r.resolution.texts, r.calibration);
  });
  const languages = new Set(items.map((it) => itemContentLanguage(snapshot, it)));
  return makeSnapshot({
    bankId: snapshot.bankId,
    bankVersion: snapshot.bankVersion,
    // Uniform → that language; mixed → the default stays, each localized item states its own.
    contentLanguage: languages.size === 1 ? [...languages][0] : snapshot.contentLanguage,
    items,
    ...(snapshot.bankContentHash ? { bankContentHash: snapshot.bankContentHash } : {}),
  });
}

/** The language each canonical subject of a snapshot is measured in. */
export function measuredInLanguageBySubject(snapshot: BankSnapshot): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [subject, items] of groupBySubject(snapshot.items)) {
    const languages = new Set(items.map((it) => itemContentLanguage(snapshot, it)));
    // A subject is never mixed by construction; if a hand-built snapshot is,
    // its default language is reported rather than one of its items'.
    out[subject] = languages.size === 1 ? [...languages][0] : snapshot.contentLanguage;
  }
  return out;
}

/** Per subject on the start / finalize responses. */
export interface SubjectPlacementLanguage {
  measuredInLanguage: string;
  fallbackApplied: boolean;
  reason: SubjectLanguageReason | null;
}

/** The `placementLanguage` block of the start and finalize responses. */
export interface PlacementLanguageResult {
  /** The learner's instruction language at start; null for a session started before K-T4 (never resolved). */
  requestedLocale: string | null;
  source: LanguageResolutionSource | null;
  /** True when any subject is measured in a language other than `requestedLocale`. */
  fallbackApplied: boolean;
  subjects: Record<string, SubjectPlacementLanguage>;
}

/**
 * The result block. With a pin: its decision. Without one (a session started
 * before K-T4): nothing was resolved, and each subject reports the language
 * it was measured in (`measured`: from the snapshot, or from the stored
 * records on a replay) — English, the only language any builder produced.
 */
export function placementLanguageResult(
  pin: PlacementLanguagePin | undefined | null,
  measured: Readonly<Record<string, string>> = {},
): PlacementLanguageResult {
  if (!pin) {
    return {
      requestedLocale: null,
      source: null,
      fallbackApplied: false,
      subjects: Object.fromEntries(
        Object.entries(measured).map(([subject, language]) => [subject, { measuredInLanguage: language, fallbackApplied: false, reason: null }]),
      ),
    };
  }
  const subjects: Record<string, SubjectPlacementLanguage> = {};
  for (const [subject, s] of Object.entries(pin.subjects)) {
    subjects[subject] = { measuredInLanguage: s.language, fallbackApplied: s.language !== pin.requestedLocale, reason: s.reason };
  }
  return {
    requestedLocale: pin.requestedLocale,
    source: pin.source,
    fallbackApplied: Object.values(subjects).some((s) => s.fallbackApplied),
    subjects,
  };
}

/** Test seam: serve placement variants from a fixture (null restores the committed data). */
export function setPlacementVariantsForTest(source: PlacementVariantSource | null): void {
  sourceOverride = source;
  defaultSource = null;
}
