/**
 * Shared test scaffolding: verified descriptor variants bound to fixture
 * servers, and small draft builders for diff/gate tests.
 */
import {
  US_CCSS_CSP_DESCRIPTOR,
  GB_NATIONAL_CURRICULUM_DESCRIPTOR,
} from "@aivo/curriculum-source-contract/fixtures";
import type { CurriculumSourceDescriptor } from "@aivo/curriculum-source-contract";
import type {
  CanonicalCurriculumDraft,
  CanonicalObjectiveDraft,
  ConnectorContext,
} from "../types.js";
import { safeFetch } from "../net/safe-fetch.js";

export function verifiedDescriptor(
  base: CurriculumSourceDescriptor,
  patch: Partial<CurriculumSourceDescriptor> = {},
): CurriculumSourceDescriptor {
  return {
    ...structuredClone(base),
    ...patch,
    verification: { state: "verified", lastHumanReviewAt: "2026-08-11T00:00:00Z" },
    pause: { paused: false },
  };
}

export const VERIFIED_CCSS = () => verifiedDescriptor(US_CCSS_CSP_DESCRIPTOR);
export const VERIFIED_GB = () => verifiedDescriptor(GB_NATIONAL_CURRICULUM_DESCRIPTOR);

/** A ConnectorContext whose fetch is bound to the descriptor, test-relaxed. */
export function testContext(
  descriptor: CurriculumSourceDescriptor,
  overrides: Partial<ConnectorContext> = {},
): ConnectorContext {
  return {
    descriptor,
    safeFetch: (req) =>
      safeFetch(req, {
        allowedHosts: descriptor.sourceHostAllowlist,
        expectedMediaTypes: descriptor.expectedMediaTypes,
        maxBytes: descriptor.maximumArtifactBytes,
        testOverrides: {
          allowInsecureHttp: true,
          allowPrivateAddresses: true,
        },
      }),
    previous: { etag: null, lastModified: null, upstreamVersion: null, artifactSha256: null },
    log: { info() {}, warn() {} },
    nowIso: () => "2026-08-11T00:00:00.000Z",
    ...overrides,
  };
}

export function objective(
  upstreamId: string,
  patch: Partial<CanonicalObjectiveDraft> = {},
): CanonicalObjectiveDraft {
  return {
    objectiveKey: upstreamId.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    upstreamId,
    officialCode: upstreamId,
    officialText: `Official statement for ${upstreamId}.`,
    requirement: "required",
    standardCodes: [upstreamId],
    prerequisiteKeys: [],
    nativeGradeBands: ["Grade 3"],
    normalizedGradeBands: ["3"],
    sourceAnchor: { partKey: "part-a", anchor: `a/${upstreamId}` },
    ...patch,
  };
}

export function draftWith(
  objectives: CanonicalObjectiveDraft[],
  patch: Partial<CanonicalCurriculumDraft> = {},
): CanonicalCurriculumDraft {
  return {
    draftVersion: 1,
    sourceId: "us-ccss-csp",
    frameworkCode: "US-CCSS",
    jurisdiction: "US",
    locale: "en",
    parserVersion: "ccss-csp-parser/1",
    normalizerVersion: "curriculum-sync-normalizer/1",
    retrievedAt: "2026-08-11T00:00:00.000Z",
    subjects: [
      {
        subject: "math",
        title: "Test math",
        gradeLevel: "Grade 3",
        normalizedGradeBands: ["3"],
        units: [
          {
            unitKey: "grade-3--test",
            title: "Grade 3 — Test",
            orderIndex: 0,
            objectives,
            sourceAnchor: { partKey: "part-a", anchor: "a" },
          },
        ],
      },
    ],
    license: structuredClone(US_CCSS_CSP_DESCRIPTOR.license),
    ...patch,
  };
}
