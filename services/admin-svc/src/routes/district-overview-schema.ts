/**
 * Fastify response schema for GET /admin/districts/:districtId/overview
 * (2026-08 /admin outage repair, P0-E — provider side).
 *
 * This is the PROVIDER's declaration of the district-overview.v1 contract.
 * The runtime source of truth is the shared zod schema in
 * @aivo/admin-contracts (district-overview-contract.ts): the provider
 * contract test (tests/district-overview-contract.test.ts) validates this
 * route's REAL serialized output against it, so this JSON schema cannot
 * silently drift from the payload or from the consumer's validator.
 *
 * ADDITIVE COMPATIBILITY IS EXPLICIT: every object sets
 * `additionalProperties: true`, so fields added in later releases keep
 * serializing (fast-json-stringify strips only what a schema forbids).
 * Removing or retyping a declared field is a BREAKING change — bump
 * DISTRICT_OVERVIEW_CONTRACT.version in @aivo/admin-contracts and ship the
 * web tolerant of both versions first.
 */

const sourceEnvelope = {
  type: "object",
  additionalProperties: true,
  required: ["state", "readAt"],
  properties: {
    state: {
      type: "string",
      enum: [
        "ok",
        "empty",
        "partial",
        "stale",
        "not_configured",
        "permission_limited",
        "unavailable",
      ],
    },
    readAt: { type: "string" },
    sourceAsOf: { type: "string" },
    missingSources: { type: "array", items: { type: "string" } },
    reasonCode: { type: "string" },
    retryable: { type: "boolean" },
    /** For state=stale: when the served last-known-good was verified. */
    snapshotAt: { type: "string" },
    /** Shared-incident grouping key (design handoff failureDomain). */
    failureDomain: { type: "string" },
  },
} as const;

const countsSection = {
  type: ["object", "null"],
  additionalProperties: true,
  required: ["total", "delta30d"],
  properties: { total: { type: "number" }, delta30d: { type: "number" } },
} as const;

const learnersSection = {
  type: ["object", "null"],
  additionalProperties: true,
  required: ["total", "delta30d"],
  properties: {
    total: { type: "number" },
    delta30d: { type: "number" },
    activeInPeriod: { type: ["number", "null"] },
    previousActiveInPeriod: { type: ["number", "null"] },
    newInPeriod: { type: ["number", "null"] },
    previousNewInPeriod: { type: ["number", "null"] },
    previousWindow: {
      type: "object",
      additionalProperties: true,
      required: ["windowStart", "windowEnd"],
      properties: {
        windowStart: { type: "string" },
        windowEnd: { type: "string" },
      },
    },
    activityState: { type: "string", enum: ["ok", "stale", "unavailable"] },
  },
} as const;

const participationTrendSection = {
  type: "object",
  additionalProperties: true,
  properties: {
    previousWindow: {
      anyOf: [
        { type: "null" },
        {
          type: "object",
          additionalProperties: true,
          required: ["windowStart", "windowEnd", "daysObserved", "avgMastery", "avgOnTrack"],
          properties: {
            windowStart: { type: "string" },
            windowEnd: { type: "string" },
            daysObserved: { type: "number" },
            avgMastery: { type: ["number", "null"] },
            avgOnTrack: { type: ["number", "null"] },
          },
        },
      ],
    },
    previousWindowState: { type: "string", enum: ["ok", "stale", "unavailable"] },
  },
} as const;

export const districtOverviewResponseSchema = {
  description:
    "District overview read model (contract district-overview.v1; the x-aivo-contract response header carries the version)",
  response: {
    200: {
      type: "object",
      additionalProperties: true,
      required: [
        "districtId",
        "districtName",
        "orgKind",
        "seatLimit",
        "generatedAt",
        "windowDays",
        "sources",
        "schools",
        "learners",
        "pilots",
        "compliance",
        "setupSignals",
        "trend",
        "trendDays",
        "hasTrend",
        "observedTrendDays",
        "learnersBySchool",
        "spedSummary",
        "recentActivity",
        "schoolsNotRostered",
      ],
      properties: {
        districtId: { type: "string" },
        districtName: { type: ["string", "null"] },
        orgKind: { type: ["string", "null"] },
        seatLimit: { type: ["number", "null"] },
        generatedAt: { type: "string" },
        windowDays: { type: "number" },
        periodResolution: {
          type: "object",
          additionalProperties: true,
          required: ["requested", "resolved", "windowDays", "source"],
          properties: {
            requested: { type: "string" },
            resolved: { type: "boolean" },
            windowDays: { type: "number" },
            source: { type: "string", enum: ["fixed", "school_calendar_terms"] },
            termStart: { type: "string" },
            termEnd: { type: "string" },
            academicYear: { type: ["string", "null"] },
            reasonCode: { type: "string" },
          },
        },
        sources: { type: "object", additionalProperties: sourceEnvelope },
        schools: countsSection,
        learners: learnersSection,
        participationTrend: participationTrendSection,
        pilots: {
          type: ["object", "null"],
          additionalProperties: true,
          required: ["activeTotal", "delta30d", "list"],
          properties: {
            activeTotal: { type: "number" },
            delta30d: { type: "number" },
            /** True program count — `list` is a bounded, ordered preview. */
            programsTotal: { type: "number" },
            list: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: true,
                required: ["id", "name", "status", "learners", "leadSchool", "extraSchools"],
                properties: {
                  id: { type: "string" },
                  name: { type: "string" },
                  status: { type: "string" },
                  learners: { type: "number" },
                  leadSchool: { type: ["string", "null"] },
                  extraSchools: { type: "number" },
                },
              },
            },
          },
        },
        compliance: {
          type: "object",
          additionalProperties: true,
          required: [
            "state",
            "score",
            "calculationVersion",
            "controlModel",
            "missingEvidence",
            "reasonCode",
            "remediationPath",
          ],
          properties: {
            state: { type: "string" },
            score: { type: ["number", "null"] },
            calculationVersion: { type: "string" },
            controlModel: { type: "array", items: { type: "string" } },
            includedControls: { type: "array", items: { type: "string" } },
            excludedControls: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: true,
                properties: { id: { type: "string" }, reason: { type: "string" } },
              },
            },
            weights: { type: "object", additionalProperties: { type: "number" } },
            missingEvidence: { type: "array", items: { type: "string" } },
            reasonCode: { type: "string" },
            remediationPath: { type: "string" },
            /**
             * WS-F: per-control summary for the methodology drawer —
             * statuses and evidence counts/dates only; never artifact keys
             * or document contents.
             */
            controls: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: true,
                required: ["id", "status", "weight", "acceptedEvidence"],
                properties: {
                  id: { type: "string" },
                  status: { type: "string" },
                  weight: { type: "number" },
                  acceptedEvidence: { type: "number" },
                  latestEvidenceAt: { type: ["string", "null"] },
                  nextExpiryAt: { type: ["string", "null"] },
                  remediationHref: { type: ["string", "null"] },
                },
              },
            },
          },
        },
        setupSignals: {
          type: ["object", "null"],
          additionalProperties: true,
          required: ["schoolsCount", "adminsCount", "rosteringCount", "brandingDone"],
          properties: {
            schoolsCount: { type: "number" },
            adminsCount: { type: "number" },
            rosteringCount: { type: "number" },
            brandingDone: { type: "boolean" },
          },
        },
        trend: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: true,
            required: ["day", "mastery", "onTrack", "atRisk", "needsSupport"],
            properties: {
              day: { type: "string" },
              mastery: { type: "number" },
              onTrack: { type: "number" },
              atRisk: { type: "number" },
              needsSupport: { type: "number" },
            },
          },
        },
        trendDays: {
          type: ["array", "null"],
          items: {
            type: "object",
            additionalProperties: true,
            required: ["day", "observed", "mastery", "onTrack", "atRisk", "needsSupport"],
            properties: {
              day: { type: "string" },
              observed: { type: "boolean" },
              mastery: { type: ["number", "null"] },
              onTrack: { type: ["number", "null"] },
              atRisk: { type: ["number", "null"] },
              needsSupport: { type: ["number", "null"] },
            },
          },
        },
        hasTrend: { type: "boolean" },
        observedTrendDays: { type: "number" },
        learnersBySchool: {
          type: ["object", "null"],
          additionalProperties: true,
          required: ["total", "slices"],
          properties: {
            total: { type: "number" },
            slices: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: true,
                required: ["schoolId", "name", "kind", "learners"],
                properties: {
                  schoolId: { type: "string" },
                  name: { type: ["string", "null"] },
                  kind: { type: "string", enum: ["school", "other"] },
                  schoolsInGroup: { type: "number" },
                  learners: { type: "number" },
                },
              },
            },
          },
        },
        spedSummary: {
          type: ["object", "null"],
          additionalProperties: true,
          required: [
            "activeIepGoals",
            "activeCaseloadAssignments",
            "upcomingIepReviews",
            "activeInterventions",
            "reviewWindowDays",
            "bySchool",
          ],
          properties: {
            activeIepGoals: { type: "number" },
            activeCaseloadAssignments: { type: "number" },
            upcomingIepReviews: { type: "number" },
            activeInterventions: { type: "number" },
            reviewWindowDays: { type: "number" },
            /** How many schools carry any SPED activity (preview denominator). */
            bySchoolTotal: { type: "number" },
            /** bySchool is a deterministic top-N preview of this size. */
            bySchoolPreviewLimit: { type: "number" },
            bySchool: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: true,
                required: [
                  "schoolId",
                  "schoolName",
                  "activeIepGoals",
                  "activeCaseloadAssignments",
                  "upcomingIepReviews",
                  "activeInterventions",
                ],
                properties: {
                  schoolId: { type: "string" },
                  schoolName: { type: ["string", "null"] },
                  activeIepGoals: { type: "number" },
                  activeCaseloadAssignments: { type: "number" },
                  upcomingIepReviews: { type: "number" },
                  activeInterventions: { type: "number" },
                },
              },
            },
          },
        },
        recentActivity: {
          type: ["array", "null"],
          items: {
            type: "object",
            additionalProperties: true,
            required: ["id", "action", "title", "icon", "subtitle", "actorName", "createdAt"],
            properties: {
              id: { type: "string" },
              action: { type: "string" },
              title: { type: "string" },
              icon: { type: "string" },
              subtitle: { type: ["string", "null"] },
              actorName: { type: ["string", "null"] },
              createdAt: { type: "string" },
            },
          },
        },
        schoolsNotRostered: { type: ["number", "null"] },
      },
    },
  },
} as const;
