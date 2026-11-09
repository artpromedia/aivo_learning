/**
 * Canonical descriptor fixtures — the four launch authorities.
 *
 * These are CONTRACT fixtures, not database state: every fixture ships with
 * `verification.state: "unverified"` because verification is a dated human
 * decision recorded on the `curriculum_sources` row by a platform operator —
 * a repository fixture cannot make that decision. Sources whose rights
 * evidence does not exist yet carry `rights-not-established` + `paused`, so
 * they fail closed everywhere by construction.
 *
 * Nothing here is invented: hosts and entry points are the authorities'
 * published, verified-reachable endpoints (see
 * docs/curriculum-global-sync/CURRENT_STATE_AUDIT.md for the provenance of
 * each), and license facts mirror the vendored-source records
 * (packages/content-pack/data/sources/README.md) or are honestly absent.
 */
import type { CurriculumSourceDescriptor } from "./descriptor.js";
import { CURRICULUM_SOURCE_CONTRACT_VERSION } from "./version.js";

/**
 * United States — Common Core State Standards via the Common Standards
 * Project API: the SAME source the repository's vendored CCSS files were
 * fetched from (packages/content-pack/data/sources/ccss, ADR 0041). The API
 * serves no ETag/Last-Modified, so change detection is content-hash based.
 */
export const US_CCSS_CSP_DESCRIPTOR: CurriculumSourceDescriptor = {
  contractVersion: CURRICULUM_SOURCE_CONTRACT_VERSION,
  sourceId: "us-ccss-csp",
  jurisdiction: "US",
  authorityType: "standards_consortium",
  authorityName: "Common Core State Standards (Common Standards Project API)",
  frameworkCode: "US-CCSS",
  sourceUrl: "https://api.commonstandardsproject.com/api/v1/standard_sets",
  sourceHostAllowlist: ["api.commonstandardsproject.com"],
  connectorKind: "json_api",
  locale: "en",
  supportedLocales: ["en"],
  subjectScope: ["math", "ela"],
  nativeGradeScheme: "US-K12",
  refreshCadence: "monthly",
  parserVersion: "ccss-csp-parser/1",
  normalizerVersion: "curriculum-sync-normalizer/1",
  expectedMediaTypes: ["application/json"],
  maximumArtifactBytes: 8 * 1024 * 1024,
  supportsEtag: false,
  supportsLastModified: false,
  checksumPolicy: "sha256",
  license: {
    licenseIdentifier: "CC-BY-3.0-US",
    rightsHolder:
      "National Governors Association Center for Best Practices and Council of Chief State School Officers",
    attribution:
      "© Copyright 2010 National Governors Association Center for Best Practices and Council of Chief State School Officers. All rights reserved. Used under CC BY 3.0 US.",
    instructionalUseAllowed: true,
    redistributionAllowed: true,
    modelTrainingUseAllowed: false,
    commercialUseAllowed: true,
    licenseEffectiveFrom: "2010-06-02",
  },
  verification: { state: "unverified" },
  pause: { paused: false },
};

/**
 * England — the national curriculum programmes of study, Crown copyright,
 * published on GOV.UK and retrievable through the documented GOV.UK Content
 * API (https://content-api.publishing.service.gov.uk/). The content items
 * embed the publication HTML; the adapter parses that HTML against pinned
 * anchors. Weak ETags are served and honoured.
 */
export const GB_NATIONAL_CURRICULUM_DESCRIPTOR: CurriculumSourceDescriptor = {
  contractVersion: CURRICULUM_SOURCE_CONTRACT_VERSION,
  sourceId: "gb-national-curriculum",
  jurisdiction: "GB",
  region: "England",
  authorityType: "national_ministry",
  authorityName: "Department for Education (England) — National curriculum",
  frameworkCode: "UK-NC",
  sourceUrl: "https://www.gov.uk/api/content/government/collections/national-curriculum",
  sourceHostAllowlist: ["www.gov.uk"],
  connectorKind: "html_publication",
  locale: "en-GB",
  supportedLocales: ["en-GB"],
  subjectScope: ["math", "ela", "science"],
  nativeGradeScheme: "GB-KS",
  refreshCadence: "monthly",
  parserVersion: "govuk-nc-parser/1",
  normalizerVersion: "curriculum-sync-normalizer/1",
  expectedMediaTypes: ["application/json", "text/html"],
  maximumArtifactBytes: 8 * 1024 * 1024,
  supportsEtag: true,
  supportsLastModified: false,
  checksumPolicy: "sha256",
  license: {
    licenseIdentifier: "OGL-UK-3.0",
    rightsHolder: "Crown copyright — Department for Education",
    attribution:
      "Contains public sector information licensed under the Open Government Licence v3.0.",
    instructionalUseAllowed: true,
    redistributionAllowed: true,
    modelTrainingUseAllowed: false,
    commercialUseAllowed: true,
    licenseEffectiveFrom: "2014-09-01",
  },
  verification: { state: "unverified" },
  pause: { paused: false },
};

/**
 * Nigeria — NERDC (Nigerian Educational Research and Development Council).
 * NERDC distributes the Basic Education curriculum as copyrighted
 * publications with no public retrieval API and no license grant to AIVO.
 * The descriptor is therefore honest about both: `rights-not-established`
 * (unconditional sync blocker) and `paused` with the exact external
 * requirement. The pdf_publication adapter + fixture contract exist so the
 * source becomes operable the day a human records a rights agreement and
 * pins the officially obtained publications — nothing else changes.
 */
export const NG_NERDC_DESCRIPTOR: CurriculumSourceDescriptor = {
  contractVersion: CURRICULUM_SOURCE_CONTRACT_VERSION,
  sourceId: "ng-nerdc",
  jurisdiction: "NG",
  authorityType: "curriculum_agency",
  authorityName: "Nigerian Educational Research and Development Council (NERDC)",
  frameworkCode: "NG-NERDC",
  sourceUrl: "https://nerdc.gov.ng/",
  sourceHostAllowlist: ["nerdc.gov.ng", "www.nerdc.gov.ng"],
  connectorKind: "pdf_publication",
  locale: "en",
  supportedLocales: ["en"],
  subjectScope: ["math", "ela"],
  nativeGradeScheme: "NG-BASIC",
  refreshCadence: "quarterly",
  parserVersion: "nerdc-pdf-parser/1",
  normalizerVersion: "curriculum-sync-normalizer/1",
  expectedMediaTypes: ["application/pdf"],
  maximumArtifactBytes: 50 * 1024 * 1024,
  supportsEtag: false,
  supportsLastModified: true,
  checksumPolicy: "sha256",
  license: {
    licenseIdentifier: "rights-not-established",
    rightsHolder: "Nigerian Educational Research and Development Council (NERDC)",
    attribution: "© NERDC. No redistribution rights established.",
    instructionalUseAllowed: false,
    redistributionAllowed: false,
    modelTrainingUseAllowed: false,
    commercialUseAllowed: false,
    licenseEffectiveFrom: "2026-01-01",
  },
  verification: { state: "unverified" },
  pause: {
    paused: true,
    reason:
      "External requirement: a written NERDC rights agreement and human-pinned official publication descriptors. No automated retrieval until both exist.",
  },
};

/**
 * United Arab Emirates — Ministry of Education curriculum publications.
 * Same honest posture as NERDC: the MoE publishes curriculum documents but
 * offers no public API and AIVO holds no rights grant, so the source ships
 * blocked (`rights-not-established` + paused) with the adapter and fixture
 * contract ready behind the human gates.
 */
export const AE_MOE_DESCRIPTOR: CurriculumSourceDescriptor = {
  contractVersion: CURRICULUM_SOURCE_CONTRACT_VERSION,
  sourceId: "ae-moe",
  jurisdiction: "AE",
  authorityType: "national_ministry",
  authorityName: "United Arab Emirates Ministry of Education",
  frameworkCode: "UAE-MOE",
  sourceUrl: "https://www.moe.gov.ae/",
  sourceHostAllowlist: ["www.moe.gov.ae", "moe.gov.ae"],
  connectorKind: "pdf_publication",
  locale: "ar",
  supportedLocales: ["ar", "en"],
  subjectScope: ["math", "ela", "science"],
  nativeGradeScheme: "AE-CYCLE",
  refreshCadence: "quarterly",
  parserVersion: "uae-moe-pdf-parser/1",
  normalizerVersion: "curriculum-sync-normalizer/1",
  expectedMediaTypes: ["application/pdf"],
  maximumArtifactBytes: 50 * 1024 * 1024,
  supportsEtag: false,
  supportsLastModified: true,
  checksumPolicy: "sha256",
  license: {
    licenseIdentifier: "rights-not-established",
    rightsHolder: "United Arab Emirates Ministry of Education",
    attribution: "© UAE Ministry of Education. No redistribution rights established.",
    instructionalUseAllowed: false,
    redistributionAllowed: false,
    modelTrainingUseAllowed: false,
    commercialUseAllowed: false,
    licenseEffectiveFrom: "2026-01-01",
  },
  verification: { state: "unverified" },
  pause: {
    paused: true,
    reason:
      "External requirement: a written UAE MoE rights agreement and human-pinned official publication descriptors. No automated retrieval until both exist.",
  },
};

/** All launch fixtures, keyed by sourceId. */
export const SOURCE_DESCRIPTOR_FIXTURES: Readonly<
  Record<string, CurriculumSourceDescriptor>
> = {
  [US_CCSS_CSP_DESCRIPTOR.sourceId]: US_CCSS_CSP_DESCRIPTOR,
  [GB_NATIONAL_CURRICULUM_DESCRIPTOR.sourceId]: GB_NATIONAL_CURRICULUM_DESCRIPTOR,
  [NG_NERDC_DESCRIPTOR.sourceId]: NG_NERDC_DESCRIPTOR,
  [AE_MOE_DESCRIPTOR.sourceId]: AE_MOE_DESCRIPTOR,
} as const;
