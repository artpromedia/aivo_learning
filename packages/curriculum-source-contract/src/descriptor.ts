/**
 * CurriculumSourceDescriptor — the human-verified machine contract that
 * drives every connector. There is no "scrape any ministry website" path:
 * a connector executes ONLY what a descriptor pins (exact hosts, media
 * types, size bounds, parser/normalizer versions, rights), and descriptors
 * change only through the audited platform administration API.
 *
 * Validation is issue-list style (house convention): `validateSourceDescriptor`
 * returns EVERY problem, never just the first.
 */
import {
  CHECKSUM_POLICIES,
  CONNECTOR_KINDS,
  KNOWN_LICENSE_IDENTIFIERS,
  KNOWN_MEDIA_TYPES,
  REFRESH_CADENCES,
  SOURCE_AUTHORITY_TYPES,
  SOURCE_VERIFICATION_STATES,
  type ChecksumPolicy,
  type ConnectorKind,
  type RefreshCadence,
  type SourceAuthorityType,
  type SourceVerificationState,
} from "./vocabulary.js";
import { CURRICULUM_SOURCE_CONTRACT_VERSION } from "./version.js";

/* ------------------------------- Shapes -------------------------------- */

/**
 * Rights the platform holds over the source's content. Instructional use and
 * model-training use are SEPARATE rights by architectural principle:
 * synchronized curriculum populates the governed authority/retrieval layer
 * and is NEVER automatically added to a training corpus —
 * `modelTrainingUseAllowed` records the negotiated right, it does not enrol
 * content into training (that path has its own gates in ml/).
 */
export interface SourceLicense {
  /** Known identifier (see KNOWN_LICENSE_IDENTIFIERS); unknown ⇒ fail closed. */
  licenseIdentifier: string;
  rightsHolder: string;
  /** Attribution string reproduced wherever the content is served. */
  attribution: string;
  instructionalUseAllowed: boolean;
  redistributionAllowed: boolean;
  modelTrainingUseAllowed: boolean;
  commercialUseAllowed: boolean;
  /** Contract/agreement reference; REQUIRED for `proprietary-agreement`. */
  agreementReference?: string;
  /** YYYY-MM-DD — when the platform's rights begin. */
  licenseEffectiveFrom: string;
  /** YYYY-MM-DD — absent means no negotiated end date. */
  licenseEffectiveUntil?: string;
}

/** Verification + review posture. States are copied from the DB row, never minted here. */
export interface SourceVerification {
  /** Mirrors curriculum_sources.verification_status — a dated human decision. */
  state: SourceVerificationState;
  /** RFC3339 — last dated human review of this descriptor. */
  lastHumanReviewAt?: string;
  /** RFC3339 — when the next human review is due (stale-source reporting). */
  nextHumanReviewAt?: string;
}

/** Operational pause, distinct from verification (a paused verified source stays verified). */
export interface SourcePause {
  paused: boolean;
  reason?: string;
}

export interface CurriculumSourceDescriptor {
  /** Contract version this descriptor was authored against. */
  contractVersion: string;
  /** Stable machine id, e.g. "us-ccss-csp". */
  sourceId: string;
  /** ISO-3166 alpha-2 country ("US", "GB", "NG", "AE"; "CA_INT" style disambiguation allowed). */
  jurisdiction: string;
  /** Optional sub-national region (state, emirate, nation of the UK). */
  region?: string;
  authorityType: SourceAuthorityType;
  authorityName: string;
  /** Framework registry code (curriculum_svc.frameworks), e.g. "US-CCSS". */
  frameworkCode: string;
  /** HTTPS entry point for the connector. No credentials, host must be allowlisted. */
  sourceUrl: string;
  /** Exact hostnames the connector may contact. No wildcards. */
  sourceHostAllowlist: string[];
  connectorKind: ConnectorKind;
  /** Primary BCP-47 locale of the source text. */
  locale: string;
  /** All locales the source publishes that this connector ingests. Includes `locale`. */
  supportedLocales: string[];
  /** Canonical subject slugs this source covers (e.g. "math", "ela"). */
  subjectScope: string[];
  /** Grade-band scheme code the source's native bands resolve under (@aivo/scoring). */
  nativeGradeScheme: string;
  refreshCadence: RefreshCadence;
  /** Source-specific parser identity, e.g. "ccss-csp-parser/1". */
  parserVersion: string;
  /** Normalizer identity, e.g. "curriculum-sync-normalizer/1". */
  normalizerVersion: string;
  /** Media types the fetch stage will accept from this source. */
  expectedMediaTypes: string[];
  /** Streamed hard cap on any single retrieved artifact. */
  maximumArtifactBytes: number;
  supportsEtag: boolean;
  supportsLastModified: boolean;
  checksumPolicy: ChecksumPolicy;
  /**
   * Human-pinned publications for publication-kind connectors
   * (`pdf_publication` / `html_publication` / `downloadable_json` / `csv` /
   * `xml`). Each entry is an EXACT document a human verified and pinned —
   * publication connectors retrieve only these, never a discovered link.
   * Absent/empty for a publication kind means the connector is blocked with
   * `no_pinned_publications` (a visible receipt, not a silent no-op).
   */
  pinnedPublications?: PinnedPublication[];
  license: SourceLicense;
  verification: SourceVerification;
  pause: SourcePause;
}

/** One human-verified pinned publication (see pinnedPublications). */
export interface PinnedPublication {
  /** Stable part key, e.g. "primary-mathematics-1-3". */
  partKey: string;
  /** Exact HTTPS URL of the official document; host must be allowlisted. */
  url: string;
  /** Expected media type of this document. */
  mediaType: string;
  /** Upstream's own version/edition label when the publication carries one. */
  upstreamVersion?: string;
}

/* ----------------------------- Validation ------------------------------ */

const SOURCE_ID_RE = /^[a-z][a-z0-9-]{2,63}$/;
const JURISDICTION_RE = /^[A-Z]{2}(_[A-Z]{2,4})?$/;
const FRAMEWORK_CODE_RE = /^[A-Z][A-Z0-9-]{1,31}$/;
const LOCALE_RE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const SUBJECT_RE = /^[a-z][a-z0-9-]{1,39}$/;
const SCHEME_CODE_RE = /^[A-Z][A-Z0-9-]{1,15}$/;
const VERSIONED_COMPONENT_RE = /^[a-z][a-z0-9-]*\/[0-9]+(\.[0-9]+){0,2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const RFC3339_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
/** Exact lowercase hostname, optionally with an explicit port. No wildcards. */
const HOST_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:\d{1,5})?$/;

/** Absolute ceiling any descriptor may request for one artifact (100 MiB). */
export const MAX_ARTIFACT_BYTES_CEILING = 100 * 1024 * 1024;

function pushIf(issues: string[], cond: boolean, issue: string): void {
  if (cond) issues.push(issue);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

/**
 * Strict regex test: non-strings FAIL. `RegExp.test` coerces its argument
 * (an array ['x'] stringifies to 'x' and would pass), which let non-string
 * junk through into stored descriptors — every regex-validated field goes
 * through this instead.
 */
function matches(re: RegExp, v: unknown): boolean {
  return typeof v === "string" && re.test(v);
}

/**
 * Validate a descriptor. Returns every problem as `field:reason` codes; an
 * empty array means the descriptor is structurally valid. Structural validity
 * is NOT permission to sync — see gates.ts for the fail-closed sync gates
 * (verification, pause, license currency).
 */
export function validateSourceDescriptor(d: CurriculumSourceDescriptor): string[] {
  const issues: string[] = [];

  pushIf(
    issues,
    d.contractVersion !== CURRICULUM_SOURCE_CONTRACT_VERSION,
    `contractVersion:unsupported:${String(d.contractVersion)}`,
  );
  pushIf(issues, !matches(SOURCE_ID_RE, d.sourceId), "sourceId:invalid-format");
  pushIf(issues, !matches(JURISDICTION_RE, d.jurisdiction), "jurisdiction:invalid-format");
  if (d.region !== undefined) {
    pushIf(issues, !isNonEmptyString(d.region) || d.region.length > 64, "region:invalid");
  }
  pushIf(
    issues,
    !(SOURCE_AUTHORITY_TYPES as readonly string[]).includes(d.authorityType),
    `authorityType:unknown:${String(d.authorityType)}`,
  );
  pushIf(
    issues,
    !isNonEmptyString(d.authorityName) || d.authorityName.length > 255,
    "authorityName:invalid",
  );
  pushIf(issues, !matches(FRAMEWORK_CODE_RE, d.frameworkCode), "frameworkCode:invalid-format");

  // --- URL + host allowlist -------------------------------------------------
  const hosts = Array.isArray(d.sourceHostAllowlist) ? d.sourceHostAllowlist : [];
  pushIf(issues, hosts.length === 0, "sourceHostAllowlist:empty");
  for (const h of hosts) {
    pushIf(issues, !matches(HOST_RE, h), `sourceHostAllowlist:invalid-host:${String(h)}`);
    pushIf(issues, typeof h === "string" && h !== h.toLowerCase(), `sourceHostAllowlist:not-lowercase:${String(h)}`);
  }
  let parsedUrl: URL | null = null;
  try {
    parsedUrl = new URL(d.sourceUrl);
  } catch {
    issues.push("sourceUrl:unparseable");
  }
  if (parsedUrl) {
    pushIf(issues, parsedUrl.protocol !== "https:", "sourceUrl:not-https");
    pushIf(issues, parsedUrl.username !== "" || parsedUrl.password !== "", "sourceUrl:credentials-forbidden");
    const urlHost = parsedUrl.port ? `${parsedUrl.hostname}:${parsedUrl.port}` : parsedUrl.hostname;
    pushIf(
      issues,
      !hosts.includes(urlHost) && !hosts.includes(parsedUrl.hostname),
      "sourceUrl:host-not-allowlisted",
    );
  }

  pushIf(
    issues,
    !(CONNECTOR_KINDS as readonly string[]).includes(d.connectorKind),
    `connectorKind:unknown:${String(d.connectorKind)}`,
  );

  // --- Locales --------------------------------------------------------------
  pushIf(issues, !matches(LOCALE_RE, d.locale), "locale:invalid-format");
  const locales = Array.isArray(d.supportedLocales) ? d.supportedLocales : [];
  pushIf(issues, locales.length === 0, "supportedLocales:empty");
  for (const l of locales) {
    pushIf(issues, !matches(LOCALE_RE, l), `supportedLocales:invalid:${String(l)}`);
  }
  pushIf(
    issues,
    matches(LOCALE_RE, d.locale) && locales.length > 0 && !locales.includes(d.locale),
    "supportedLocales:missing-primary-locale",
  );

  // --- Scope ----------------------------------------------------------------
  const subjects = Array.isArray(d.subjectScope) ? d.subjectScope : [];
  pushIf(issues, subjects.length === 0, "subjectScope:empty");
  for (const s of subjects) {
    pushIf(issues, !matches(SUBJECT_RE, s), `subjectScope:invalid:${String(s)}`);
  }
  pushIf(issues, new Set(subjects).size !== subjects.length, "subjectScope:duplicates");
  pushIf(issues, !matches(SCHEME_CODE_RE, d.nativeGradeScheme), "nativeGradeScheme:invalid-format");

  pushIf(
    issues,
    !(REFRESH_CADENCES as readonly string[]).includes(d.refreshCadence),
    `refreshCadence:unknown:${String(d.refreshCadence)}`,
  );
  pushIf(issues, !matches(VERSIONED_COMPONENT_RE, d.parserVersion), "parserVersion:invalid-format");
  pushIf(
    issues,
    !matches(VERSIONED_COMPONENT_RE, d.normalizerVersion),
    "normalizerVersion:invalid-format",
  );

  // --- Transfer bounds ------------------------------------------------------
  const media = Array.isArray(d.expectedMediaTypes) ? d.expectedMediaTypes : [];
  pushIf(issues, media.length === 0, "expectedMediaTypes:empty");
  for (const m of media) {
    pushIf(
      issues,
      !(KNOWN_MEDIA_TYPES as readonly string[]).includes(m as string),
      `expectedMediaTypes:unknown:${String(m)}`,
    );
  }
  pushIf(
    issues,
    !Number.isInteger(d.maximumArtifactBytes) || d.maximumArtifactBytes <= 0,
    "maximumArtifactBytes:not-positive-integer",
  );
  pushIf(
    issues,
    Number.isInteger(d.maximumArtifactBytes) && d.maximumArtifactBytes > MAX_ARTIFACT_BYTES_CEILING,
    "maximumArtifactBytes:exceeds-ceiling",
  );
  pushIf(issues, typeof d.supportsEtag !== "boolean", "supportsEtag:not-boolean");
  pushIf(issues, typeof d.supportsLastModified !== "boolean", "supportsLastModified:not-boolean");
  pushIf(
    issues,
    !(CHECKSUM_POLICIES as readonly string[]).includes(d.checksumPolicy),
    `checksumPolicy:unknown:${String(d.checksumPolicy)}`,
  );

  // --- Pinned publications --------------------------------------------------
  if (d.pinnedPublications !== undefined) {
    if (!Array.isArray(d.pinnedPublications)) {
      issues.push("pinnedPublications:not-array");
    } else {
      const partKeys = new Set<string>();
      for (const p of d.pinnedPublications) {
        if (!p || typeof p !== "object") {
          issues.push("pinnedPublications:invalid-entry");
          continue;
        }
        if (!matches(SOURCE_ID_RE, p.partKey)) {
          issues.push(`pinnedPublications.partKey:invalid:${String(p.partKey)}`);
        }
        if (partKeys.has(p.partKey)) {
          issues.push(`pinnedPublications.partKey:duplicate:${p.partKey}`);
        }
        partKeys.add(p.partKey);
        let pu: URL | null = null;
        try {
          pu = new URL(p.url);
        } catch {
          issues.push(`pinnedPublications.url:unparseable:${p.partKey}`);
        }
        if (pu) {
          pushIf(issues, pu.protocol !== "https:", `pinnedPublications.url:not-https:${p.partKey}`);
          pushIf(
            issues,
            pu.username !== "" || pu.password !== "",
            `pinnedPublications.url:credentials-forbidden:${p.partKey}`,
          );
          const pHost = pu.port ? `${pu.hostname}:${pu.port}` : pu.hostname;
          pushIf(
            issues,
            !hosts.includes(pHost) && !hosts.includes(pu.hostname),
            `pinnedPublications.url:host-not-allowlisted:${p.partKey}`,
          );
        }
        pushIf(
          issues,
          !(KNOWN_MEDIA_TYPES as readonly string[]).includes(p.mediaType as string),
          `pinnedPublications.mediaType:unknown:${p.partKey}`,
        );
      }
    }
  }

  // --- License --------------------------------------------------------------
  const lic = d.license;
  if (!lic || typeof lic !== "object") {
    issues.push("license:missing");
  } else {
    pushIf(
      issues,
      !(KNOWN_LICENSE_IDENTIFIERS as readonly string[]).includes(lic.licenseIdentifier),
      `license.licenseIdentifier:unknown:${String(lic.licenseIdentifier)}`,
    );
    pushIf(issues, !isNonEmptyString(lic.rightsHolder), "license.rightsHolder:required");
    pushIf(issues, !isNonEmptyString(lic.attribution), "license.attribution:required");
    for (const key of [
      "instructionalUseAllowed",
      "redistributionAllowed",
      "modelTrainingUseAllowed",
      "commercialUseAllowed",
    ] as const) {
      pushIf(issues, typeof lic[key] !== "boolean", `license.${key}:not-boolean`);
    }
    pushIf(
      issues,
      lic.licenseIdentifier === "proprietary-agreement" && !isNonEmptyString(lic.agreementReference),
      "license.agreementReference:required-for-proprietary-agreement",
    );
    pushIf(issues, !matches(DATE_RE, lic.licenseEffectiveFrom), "license.licenseEffectiveFrom:invalid-date");
    if (lic.licenseEffectiveUntil !== undefined) {
      pushIf(issues, !matches(DATE_RE, lic.licenseEffectiveUntil), "license.licenseEffectiveUntil:invalid-date");
      pushIf(
        issues,
        matches(DATE_RE, lic.licenseEffectiveFrom) &&
          matches(DATE_RE, lic.licenseEffectiveUntil) &&
          lic.licenseEffectiveUntil <= lic.licenseEffectiveFrom,
        "license.licenseEffectiveUntil:not-after-effectiveFrom",
      );
    }
  }

  // --- Verification + pause -------------------------------------------------
  const ver = d.verification;
  if (!ver || typeof ver !== "object") {
    issues.push("verification:missing");
  } else {
    pushIf(
      issues,
      !(SOURCE_VERIFICATION_STATES as readonly string[]).includes(ver.state),
      `verification.state:unknown:${String(ver.state)}`,
    );
    if (ver.lastHumanReviewAt !== undefined) {
      pushIf(issues, !matches(RFC3339_RE, ver.lastHumanReviewAt), "verification.lastHumanReviewAt:invalid-rfc3339");
    }
    if (ver.nextHumanReviewAt !== undefined) {
      pushIf(issues, !matches(RFC3339_RE, ver.nextHumanReviewAt), "verification.nextHumanReviewAt:invalid-rfc3339");
    }
  }
  const pause = d.pause;
  if (!pause || typeof pause !== "object") {
    issues.push("pause:missing");
  } else {
    pushIf(issues, typeof pause.paused !== "boolean", "pause.paused:not-boolean");
    pushIf(issues, pause.paused === true && !isNonEmptyString(pause.reason), "pause.reason:required-when-paused");
  }

  return issues;
}

/** Boolean guard over the issue-list validator. */
export function isValidSourceDescriptor(d: CurriculumSourceDescriptor): boolean {
  return validateSourceDescriptor(d).length === 0;
}
