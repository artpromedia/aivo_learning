/**
 * Connector SDK contract types.
 *
 * The pipeline is DISCOVER → FETCH → PARSE → NORMALIZE (→ engine-owned DIFF
 * → NEEDS_REVIEW draft). Connectors are pure with respect to I/O: the only
 * network capability they receive is the SSRF-hardened `safeFetch` on the
 * context, and the engine owns all persistence. Official text is carried
 * VERBATIM from parse onward — nothing in this pipeline may invent,
 * paraphrase or "fix" authority content.
 */
import type { CurriculumSourceDescriptor } from "@aivo/curriculum-source-contract";
import type { SafeFetchFn, SafeFetchResult } from "./net/safe-fetch.js";

/** One retrievable part of a source (a standard-set file, a publication page). */
export interface DiscoveredArtifact {
  /** Stable per-part key, e.g. the standard-set id or publication slug. */
  partKey: string;
  /** Absolute URL — must pass the descriptor's host allowlist at fetch time. */
  url: string;
  /** Upstream's own version signal for this part when it publishes one. */
  upstreamVersion?: string;
}

/** One fetched raw part, exactly as retrieved (post transfer-decoding). */
export interface RawArtifactPart {
  partKey: string;
  url: string;
  sha256: string;
  byteSize: number;
  mediaType: string;
  /** Raw body as UTF-8 text for text media; base64 for binary (pdf). */
  encoding: "utf8" | "base64";
  body: string;
  etag?: string;
  lastModified?: string;
  upstreamVersion?: string;
}

/**
 * The immutable raw artifact: a deterministic bundle of every fetched part
 * (sorted by partKey), serialized canonically by the engine and stored
 * content-addressed. Multi-part sources therefore have ONE artifact identity
 * per sync, with per-part provenance preserved inside.
 */
export interface ImmutableRawArtifact {
  bundleVersion: 1;
  sourceId: string;
  retrievedAt: string;
  parts: RawArtifactPart[];
  /** Source-level upstream version (strongest part signal or publisher stamp). */
  upstreamVersion?: string;
}

/* ------------------------------ Parse stage ----------------------------- */

/** A standard/objective statement carried VERBATIM from the authority. */
export interface ParsedStatement {
  /** Stable upstream identifier (official notation or publisher id). */
  upstreamId: string;
  /** Official code shown to educators (e.g. "CCSS.Math.Content.3.NF.A.1"). */
  officialCode?: string;
  /** The official statement text, verbatim. */
  officialText: string;
  /** Native grade-band label(s) exactly as the source spells them. */
  nativeGradeBands: string[];
  /** Source subject exactly as published (normalizer canonicalizes). */
  nativeSubject: string;
  /** Upstream ids this statement declares as prerequisites/parents. */
  prerequisiteUpstreamIds: string[];
  /** Where in the artifact this came from: part + JSON pointer / anchor. */
  sourceAnchor: { partKey: string; anchor: string };
  /** Grouping the source itself provides (domain, cluster, unit, topic…). */
  grouping?: { code?: string; title?: string };
  /** BX10 state standards: the issuing state ("TX"), absent elsewhere. */
  stateCode?: string;
  /** BX10: 1-based position in the state's published document order. */
  stateOrder?: number;
  /** BX10: CCSS-anchored catalogue skill ids this statement crosswalks to. */
  crosswalk?: string[];
}

export interface ParsedAuthorityDocument {
  schemaVersion: 1;
  sourceId: string;
  parserVersion: string;
  frameworkCode: string;
  jurisdiction: string;
  locale: string;
  upstreamVersion?: string;
  retrievedAt: string;
  statements: ParsedStatement[];
  /** Publication-level effective dates when the source declares them. */
  effectiveFrom?: string;
  effectiveTo?: string;
}

/* ---------------------------- Normalize stage --------------------------- */

export interface CanonicalObjectiveDraft {
  /** Stable key within the draft (derived from upstreamId, never invented). */
  objectiveKey: string;
  upstreamId: string;
  officialCode?: string;
  /** Verbatim official text — the objective statement shown to reviewers. */
  officialText: string;
  requirement: "required" | "optional";
  /** Standard codes to attach (validationStatus starts "pending"). */
  standardCodes: string[];
  /** objectiveKeys within the same draft. */
  prerequisiteKeys: string[];
  nativeGradeBands: string[];
  /** AIVO bands via the jurisdiction's grade scheme (age-anchored). */
  normalizedGradeBands: string[];
  sourceAnchor: { partKey: string; anchor: string };
  /** BX10 state standards (see ParsedStatement); absent for other sources. */
  stateCode?: string;
  stateOrder?: number;
  crosswalk?: string[];
}

export interface CanonicalUnitDraft {
  unitKey: string;
  title: string;
  orderIndex: number;
  objectives: CanonicalObjectiveDraft[];
  sourceAnchor: { partKey: string; anchor: string };
}

/** One reviewable curriculum_versions draft (per canonical subject). */
export interface CanonicalSubjectDraft {
  subject: string;
  title: string;
  /** Native band labels covered, in scheme order. */
  gradeLevel: string;
  gradeLevelHigh?: string;
  normalizedGradeBands: string[];
  courseCode?: string;
  courseName?: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  units: CanonicalUnitDraft[];
}

export interface CanonicalCurriculumDraft {
  draftVersion: 1;
  sourceId: string;
  frameworkCode: string;
  jurisdiction: string;
  locale: string;
  parserVersion: string;
  normalizerVersion: string;
  upstreamVersion?: string;
  retrievedAt: string;
  subjects: CanonicalSubjectDraft[];
  /** License + attribution snapshot riding into every draft's provenance. */
  license: CurriculumSourceDescriptor["license"];
}

/* ------------------------------- Context -------------------------------- */

export interface ConnectorLogger {
  info(meta: Record<string, unknown>, msg: string): void;
  warn(meta: Record<string, unknown>, msg: string): void;
}

/**
 * Everything a connector may use. `safeFetch` is pre-bound to the
 * descriptor's policy (hosts, media types, size caps) by the engine —
 * a connector cannot widen it.
 */
export interface ConnectorContext {
  descriptor: CurriculumSourceDescriptor;
  safeFetch: (req: {
    url: string;
    etag?: string | null;
    lastModified?: string | null;
  }) => Promise<SafeFetchResult>;
  /** Conditional-request state from the connector row (previous sync). */
  previous: {
    etag: string | null;
    lastModified: string | null;
    upstreamVersion: string | null;
    artifactSha256: string | null;
  };
  log: ConnectorLogger;
  nowIso: () => string;
}

/**
 * The connector interface. `discover` may return [] ONLY as a typed error —
 * a source with nothing to fetch must throw ConnectorBlockedError naming
 * the exact external requirement (e.g. no pinned publications yet), so
 * "blocked" is a visible receipt, never a silent no-op.
 */
export interface CurriculumSourceConnector {
  readonly kind: CurriculumSourceDescriptor["connectorKind"];
  readonly sourceId: string;
  discover(context: ConnectorContext): Promise<DiscoveredArtifact[]>;
  fetch(artifact: DiscoveredArtifact, context: ConnectorContext): Promise<RawArtifactPart>;
  parse(rawArtifact: ImmutableRawArtifact, context: ConnectorContext): Promise<ParsedAuthorityDocument>;
  normalize(
    parsedDocument: ParsedAuthorityDocument,
    context: ConnectorContext,
  ): Promise<CanonicalCurriculumDraft>;
}

/** Closed reasons a connector cannot proceed (distinct from fetch errors). */
export const CONNECTOR_BLOCKED_REASONS = [
  "no_pinned_publications",
  "manual_upload_required",
  "descriptor_incomplete",
  /** BX10 / D-30: the source's terms of use are not recorded as cleared. */
  "source_terms_not_cleared",
] as const;
export type ConnectorBlockedReason = (typeof CONNECTOR_BLOCKED_REASONS)[number];

/** Thrown by connectors whose external requirements are not met. */
export class ConnectorBlockedError extends Error {
  readonly reason: ConnectorBlockedReason;
  readonly requirement: string;
  constructor(reason: ConnectorBlockedReason, requirement: string) {
    super(`connector-blocked:${reason}`);
    this.name = "ConnectorBlockedError";
    this.reason = reason;
    this.requirement = requirement;
  }
}
