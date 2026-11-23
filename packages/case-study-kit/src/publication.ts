import {
  FORBIDDEN_TESTIMONIAL_PII_RE,
  type BlendedLearnerSummary,
  type PublicCaseStudyPayload,
} from "./types";
import {
  PUBLICATION_CHANNELS,
  REQUIRED_PARENT_ACCOUNT_COUNT,
  applyParentAccountWithdrawals,
  buildParentAccountRegistry,
  getParentAccountsStatus,
  selectPublishableParentAccounts,
  type ParentAccountRecord,
  type ParentAccountWithdrawal,
  type ParentAccountsStatus,
  type PublishedParentAccount,
} from "./parent-accounts";

/**
 * Server-side publication projection for the public "Family experiences"
 * page.
 *
 * The full PublicCaseStudyPayload holds 47 modeled learners, channel-size
 * cards, a check-in feed and six testimonials. A public page must not be
 * handed that object. This module narrows it to a channel-approved
 * publication: six featured cases, a cohort overview, and whichever parent
 * accounts the independent parent-account gate releases for the channel.
 *
 * Every output object is built field by field from an explicit allow-list.
 * The source is never spread, so a field added to the payload later cannot
 * reach the publication, and assertPublicationSafety re-checks the result.
 *
 * Pure: no React, no fs, no clock.
 */

export type PublicationChannel = "marketing_web" | "social_preview" | "download";

/** The six cases shown on the public page, in display order. */
export const PUBLIC_FEATURED_CASE_IDS = [
  "LRN-5BB6",
  "LRN-3D07",
  "LRN-857B",
  "LRN-AF63",
  "LRN-F5B2",
  "LRN-3133",
] as const;

export type PublicFeaturedCaseId = (typeof PUBLIC_FEATURED_CASE_IDS)[number];

/** The cohort size the public copy states. The projection refuses any other. */
export const PUBLIC_COHORT_CASE_COUNT = 47;

export const PUBLIC_DOMAINS = ["ELA", "Math", "Science", "SEL", "Speech_Fluency"] as const;
export type PublicDomain = (typeof PUBLIC_DOMAINS)[number];

export const PUBLIC_MILESTONE_WEEKS = [1, 4, 8, 12] as const;
export type PublicMilestoneWeek = (typeof PUBLIC_MILESTONE_WEEKS)[number];

export const MODELED_DATA_LABEL = "Modeled pilot data";

export const PUBLICATION_METHOD_NOTE =
  "The charts use modeled digital-twin data calibrated to pilot summaries. Parent accounts are a separate source from the modeled cases.";

export interface PublicationUnits {
  mastery: { unit: "points"; scaleMin: 0; scaleMax: 100 };
  gle_gap: { unit: "grade_level_equivalents" };
  scaffolding_gle: { unit: "grade_level_equivalents" };
  completion_pct: { unit: "percent" };
}

export interface PublicDomainPoint {
  domain: PublicDomain;
  before_mastery: number;
  after_mastery: number;
}

export interface PublicMilestonePoint {
  pilot_week: PublicMilestoneWeek;
  mastery: number;
  scaffolding_gle: number;
}

export interface PublicFeaturedCase {
  learner_id: PublicFeaturedCaseId;
  developmental_band: string;
  learning_profile: string;
  accommodation_summary: string;
  before_mastery: number;
  after_mastery: number;
  net_mastery_gain: number;
  before_gle_gap: number;
  after_gle_gap: number;
  gle_gap_closed: number;
  before_scaffolding_gle: number;
  after_scaffolding_gle: number;
  before_completion_pct: number;
  after_completion_pct: number;
  rigor_step_ups: number;
  domain_before_after: PublicDomainPoint[];
  milestone_checkpoints: PublicMilestonePoint[];
}

export interface PublicCohortOverview {
  caseCount: number;
  before_mastery_mean: number;
  after_mastery_mean: number;
  before_gle_gap_mean: number;
  after_gle_gap_mean: number;
  before_completion_pct_mean: number;
  after_completion_pct_mean: number;
  before_scaffolding_gle_mean: number;
  after_scaffolding_gle_mean: number;
  domain_before_after: PublicDomainPoint[];
  milestone_checkpoints: PublicMilestonePoint[];
}

export interface FamilyExperiencesPublication {
  channel: PublicationChannel;
  dataLabel: typeof MODELED_DATA_LABEL;
  methodNote: string;
  units: PublicationUnits;
  featuredCases: PublicFeaturedCase[];
  cohortOverview: PublicCohortOverview;
  parentAccounts: PublishedParentAccount[];
  parentAccountsStatus: ParentAccountsStatus;
}

export interface ProjectFamilyExperiencesOptions {
  channel: PublicationChannel;
  /** Applied on top of the registry before selection. */
  withdrawals?: ParentAccountWithdrawal[];
  /**
   * Parent account registry. Defaults to the registry built from the
   * payload's parent_testimonials, which publishes nothing until verified,
   * channel-approved records exist.
   */
  parentAccountRecords?: ParentAccountRecord[];
  /** Evaluation time for dated withdrawals (ISO). Omitted: every recorded withdrawal applies. */
  at?: string;
}

function finite(value: unknown, where: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Publication projection: ${where} is not a finite number`);
  }
  return value;
}

function text(value: unknown, where: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Publication projection: ${where} is not a non-empty string`);
  }
  return value;
}

function projectFeaturedCase(
  id: PublicFeaturedCaseId,
  source: BlendedLearnerSummary
): PublicFeaturedCase {
  const domains = Array.isArray(source.domain_before_after) ? source.domain_before_after : [];
  const milestones = Array.isArray(source.milestone_checkpoints) ? source.milestone_checkpoints : [];

  return {
    learner_id: id,
    developmental_band: text(source.developmental_band, `${id}.developmental_band`),
    learning_profile: text(source.learning_profile, `${id}.learning_profile`),
    accommodation_summary: text(source.accommodation_summary, `${id}.accommodation_summary`),
    before_mastery: finite(source.before_mastery, `${id}.before_mastery`),
    after_mastery: finite(source.after_mastery, `${id}.after_mastery`),
    net_mastery_gain: finite(source.net_mastery_gain, `${id}.net_mastery_gain`),
    before_gle_gap: finite(source.before_gle_gap, `${id}.before_gle_gap`),
    after_gle_gap: finite(source.after_gle_gap, `${id}.after_gle_gap`),
    gle_gap_closed: finite(source.gle_gap_closed, `${id}.gle_gap_closed`),
    before_scaffolding_gle: finite(source.before_scaffolding_gle, `${id}.before_scaffolding_gle`),
    after_scaffolding_gle: finite(source.after_scaffolding_gle, `${id}.after_scaffolding_gle`),
    before_completion_pct: finite(source.before_completion_pct, `${id}.before_completion_pct`),
    after_completion_pct: finite(source.after_completion_pct, `${id}.after_completion_pct`),
    rigor_step_ups: finite(source.rigor_step_ups, `${id}.rigor_step_ups`),
    domain_before_after: PUBLIC_DOMAINS.map((domain) => {
      const point = domains.find((d) => d.domain === domain);
      if (!point) {
        throw new Error(`Publication projection: ${id} has no ${domain} domain row`);
      }
      return {
        domain,
        before_mastery: finite(point.before_mastery, `${id}.${domain}.before_mastery`),
        after_mastery: finite(point.after_mastery, `${id}.${domain}.after_mastery`),
      };
    }),
    milestone_checkpoints: PUBLIC_MILESTONE_WEEKS.map((week) => {
      const point = milestones.find((m) => m.pilot_week === week);
      if (!point) {
        throw new Error(`Publication projection: ${id} has no week ${week} milestone`);
      }
      return {
        pilot_week: week,
        mastery: finite(point.mastery, `${id}.week${week}.mastery`),
        scaffolding_gle: finite(point.scaffolding_gle, `${id}.week${week}.scaffolding_gle`),
      };
    }),
  };
}

function projectCohortOverview(
  payload: PublicCaseStudyPayload,
  caseCount: number
): PublicCohortOverview {
  const overview = payload.before_after_cohort_overview;
  if (!overview) {
    throw new Error("Publication projection: before_after_cohort_overview is missing");
  }
  const domains = Array.isArray(payload.domain_lift_comparison) ? payload.domain_lift_comparison : [];
  const weeks = Array.isArray(payload.cohort_weekly_trajectory) ? payload.cohort_weekly_trajectory : [];

  return {
    caseCount,
    before_mastery_mean: finite(overview.before_mastery_mean, "cohort.before_mastery_mean"),
    after_mastery_mean: finite(overview.after_mastery_mean, "cohort.after_mastery_mean"),
    before_gle_gap_mean: finite(overview.before_gle_gap_mean, "cohort.before_gle_gap_mean"),
    after_gle_gap_mean: finite(overview.after_gle_gap_mean, "cohort.after_gle_gap_mean"),
    before_completion_pct_mean: finite(
      overview.before_completion_pct_mean,
      "cohort.before_completion_pct_mean"
    ),
    after_completion_pct_mean: finite(
      overview.after_completion_pct_mean,
      "cohort.after_completion_pct_mean"
    ),
    before_scaffolding_gle_mean: finite(
      overview.before_scaffolding_gle_mean,
      "cohort.before_scaffolding_gle_mean"
    ),
    after_scaffolding_gle_mean: finite(
      overview.after_scaffolding_gle_mean,
      "cohort.after_scaffolding_gle_mean"
    ),
    domain_before_after: PUBLIC_DOMAINS.map((domain) => {
      const point = domains.find((d) => d.domain === domain);
      if (!point) {
        throw new Error(`Publication projection: cohort has no ${domain} domain row`);
      }
      return {
        domain,
        before_mastery: finite(point.before_mastery, `cohort.${domain}.before_mastery`),
        after_mastery: finite(point.after_mastery, `cohort.${domain}.after_mastery`),
      };
    }),
    // Only the week number and the two means are read. The trajectory rows
    // also hold free-text context notes, which are not publication material.
    milestone_checkpoints: PUBLIC_MILESTONE_WEEKS.map((week) => {
      const point = weeks.find((w) => w.pilot_week === week);
      if (!point) {
        throw new Error(`Publication projection: cohort has no week ${week} trajectory row`);
      }
      return {
        pilot_week: week,
        mastery: finite(point.mean_grade_mastery, `cohort.week${week}.mean_grade_mastery`),
        scaffolding_gle: finite(
          point.mean_scaffolding_gle,
          `cohort.week${week}.mean_scaffolding_gle`
        ),
      };
    }),
  };
}

/**
 * Projects the validated payload to the publication for one channel.
 *
 * Throws when the cohort is not exactly 47 cases, when a featured case or a
 * required cohort row is missing, or when the result fails
 * assertPublicationSafety.
 */
export function projectFamilyExperiences(
  payload: PublicCaseStudyPayload,
  options: ProjectFamilyExperiencesOptions
): FamilyExperiencesPublication {
  const channel = options?.channel;
  if (!PUBLICATION_CHANNELS.includes(channel)) {
    throw new Error(`Publication projection: unknown channel ${String(channel)}`);
  }

  const learners = payload?.blended_learner_summaries;
  if (!Array.isArray(learners)) {
    throw new Error("Publication projection: blended_learner_summaries is missing");
  }
  const caseCount = learners.length;
  if (caseCount !== PUBLIC_COHORT_CASE_COUNT) {
    throw new Error(
      `Publication projection: expected ${PUBLIC_COHORT_CASE_COUNT} cases, payload has ${caseCount}`
    );
  }

  const featuredCases = PUBLIC_FEATURED_CASE_IDS.map((id) => {
    const matches = learners.filter((l) => l.learner_id === id);
    if (matches.length !== 1) {
      throw new Error(
        `Publication projection: featured case ${id} ${matches.length === 0 ? "is missing from" : "is duplicated in"} the payload`
      );
    }
    return projectFeaturedCase(id, matches[0]);
  });

  const registry = applyParentAccountWithdrawals(
    options.parentAccountRecords ?? buildParentAccountRegistry(payload.parent_testimonials),
    options.withdrawals
  );
  const { accounts } = selectPublishableParentAccounts(registry, channel, options.at);

  const publication: FamilyExperiencesPublication = {
    channel,
    dataLabel: MODELED_DATA_LABEL,
    methodNote: PUBLICATION_METHOD_NOTE,
    units: {
      mastery: { unit: "points", scaleMin: 0, scaleMax: 100 },
      gle_gap: { unit: "grade_level_equivalents" },
      scaffolding_gle: { unit: "grade_level_equivalents" },
      completion_pct: { unit: "percent" },
    },
    featuredCases,
    cohortOverview: projectCohortOverview(payload, caseCount),
    parentAccounts: accounts,
    parentAccountsStatus: getParentAccountsStatus(accounts.length),
  };

  assertPublicationSafety(publication);
  return publication;
}

// ---------------------------------------------------------------------------
// Output re-check
// ---------------------------------------------------------------------------

type Shape =
  | { t: "string" }
  | { t: "number" }
  | { t: "oneOf"; values: readonly (string | number)[] }
  | { t: "array"; of: Shape; length?: number }
  | { t: "object"; keys: Readonly<Record<string, Shape>> };

const STRING: Shape = { t: "string" };
const NUMBER: Shape = { t: "number" };

const DOMAIN_POINT_SHAPE: Shape = {
  t: "object",
  keys: {
    domain: { t: "oneOf", values: PUBLIC_DOMAINS },
    before_mastery: NUMBER,
    after_mastery: NUMBER,
  },
};

const MILESTONE_POINT_SHAPE: Shape = {
  t: "object",
  keys: {
    pilot_week: { t: "oneOf", values: PUBLIC_MILESTONE_WEEKS },
    mastery: NUMBER,
    scaffolding_gle: NUMBER,
  },
};

const DOMAIN_TABLE_SHAPE: Shape = {
  t: "array",
  of: DOMAIN_POINT_SHAPE,
  length: PUBLIC_DOMAINS.length,
};

const MILESTONE_TABLE_SHAPE: Shape = {
  t: "array",
  of: MILESTONE_POINT_SHAPE,
  length: PUBLIC_MILESTONE_WEEKS.length,
};

/** The complete allow-list of the publication, at every depth. */
const PUBLICATION_SHAPE: Shape = {
  t: "object",
  keys: {
    channel: { t: "oneOf", values: PUBLICATION_CHANNELS },
    dataLabel: { t: "oneOf", values: [MODELED_DATA_LABEL] },
    methodNote: { t: "oneOf", values: [PUBLICATION_METHOD_NOTE] },
    units: {
      t: "object",
      keys: {
        mastery: {
          t: "object",
          keys: {
            unit: { t: "oneOf", values: ["points"] },
            scaleMin: { t: "oneOf", values: [0] },
            scaleMax: { t: "oneOf", values: [100] },
          },
        },
        gle_gap: {
          t: "object",
          keys: { unit: { t: "oneOf", values: ["grade_level_equivalents"] } },
        },
        scaffolding_gle: {
          t: "object",
          keys: { unit: { t: "oneOf", values: ["grade_level_equivalents"] } },
        },
        completion_pct: { t: "object", keys: { unit: { t: "oneOf", values: ["percent"] } } },
      },
    },
    featuredCases: {
      t: "array",
      length: PUBLIC_FEATURED_CASE_IDS.length,
      of: {
        t: "object",
        keys: {
          learner_id: { t: "oneOf", values: PUBLIC_FEATURED_CASE_IDS },
          developmental_band: STRING,
          learning_profile: STRING,
          accommodation_summary: STRING,
          before_mastery: NUMBER,
          after_mastery: NUMBER,
          net_mastery_gain: NUMBER,
          before_gle_gap: NUMBER,
          after_gle_gap: NUMBER,
          gle_gap_closed: NUMBER,
          before_scaffolding_gle: NUMBER,
          after_scaffolding_gle: NUMBER,
          before_completion_pct: NUMBER,
          after_completion_pct: NUMBER,
          rigor_step_ups: NUMBER,
          domain_before_after: DOMAIN_TABLE_SHAPE,
          milestone_checkpoints: MILESTONE_TABLE_SHAPE,
        },
      },
    },
    cohortOverview: {
      t: "object",
      keys: {
        caseCount: { t: "oneOf", values: [PUBLIC_COHORT_CASE_COUNT] },
        before_mastery_mean: NUMBER,
        after_mastery_mean: NUMBER,
        before_gle_gap_mean: NUMBER,
        after_gle_gap_mean: NUMBER,
        before_completion_pct_mean: NUMBER,
        after_completion_pct_mean: NUMBER,
        before_scaffolding_gle_mean: NUMBER,
        after_scaffolding_gle_mean: NUMBER,
        domain_before_after: DOMAIN_TABLE_SHAPE,
        milestone_checkpoints: MILESTONE_TABLE_SHAPE,
      },
    },
    parentAccounts: {
      t: "array",
      of: {
        t: "object",
        keys: { id: STRING, theme: STRING, displayText: STRING, attribution: STRING },
      },
    },
    parentAccountsStatus: {
      t: "object",
      keys: {
        state: { t: "oneOf", values: ["published", "partial", "awaiting_verified_records"] },
        required: { t: "oneOf", values: [REQUIRED_PARENT_ACCOUNT_COUNT] },
        publishable: NUMBER,
      },
    },
  },
};

function fail(message: string): never {
  throw new Error(`Publication Safety Violation: ${message}`);
}

function checkShape(value: unknown, shape: Shape, path: string): void {
  switch (shape.t) {
    case "string":
      if (typeof value !== "string" || value.length === 0) fail(`${path} must be a non-empty string`);
      return;
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value)) fail(`${path} must be a finite number`);
      return;
    case "oneOf":
      if (!shape.values.includes(value as string | number)) fail(`${path} has an unexpected value`);
      return;
    case "array": {
      if (!Array.isArray(value)) fail(`${path} must be an array`);
      if (shape.length !== undefined && value.length !== shape.length) {
        fail(`${path} must hold exactly ${shape.length} entries, found ${value.length}`);
      }
      value.forEach((item, index) => checkShape(item, shape.of, `${path}[${index}]`));
      return;
    }
    case "object": {
      if (typeof value !== "object" || value === null || Array.isArray(value)) {
        fail(`${path} must be an object`);
      }
      const record = value as Record<string, unknown>;
      const present = Object.keys(record);
      const extra = present.filter((key) => !Object.prototype.hasOwnProperty.call(shape.keys, key));
      if (extra.length > 0) fail(`${path} carries keys outside the allow-list: ${extra.join(", ")}`);
      for (const key of Object.keys(shape.keys)) {
        if (!Object.prototype.hasOwnProperty.call(record, key)) fail(`${path}.${key} is missing`);
        checkShape(record[key], shape.keys[key], `${path}.${key}`);
      }
      return;
    }
  }
}

const FORBIDDEN_PUBLICATION_TOKEN_RE = /qatar|mena|rewired/i;
const LEARNER_ID_TOKEN_RE = /LRN-[0-9A-Z]+/gi;

/**
 * Deep re-check of a publication, independent of how it was built:
 *
 *   - no key outside the allow-lists at any depth, and none missing;
 *   - exactly six featured cases, the expected ids in the expected order,
 *     each with the five domains and four milestone weeks in order;
 *   - the cohort count is 47;
 *   - parent accounts carry only id / theme / displayText / attribution,
 *     have unique ids, pass the testimonial token check, and agree with
 *     parentAccountsStatus;
 *   - the serialized publication contains no "qatar", "mena" or "rewired"
 *     (case-insensitive) and no learner id other than the six.
 */
export function assertPublicationSafety(publication: FamilyExperiencesPublication): void {
  checkShape(publication, PUBLICATION_SHAPE, "publication");

  publication.featuredCases.forEach((item, index) => {
    const expectedId = PUBLIC_FEATURED_CASE_IDS[index];
    if (item.learner_id !== expectedId) {
      fail(`featuredCases[${index}] must be ${expectedId}, found ${item.learner_id}`);
    }
  });

  const tables: Array<[string, PublicDomainPoint[], PublicMilestonePoint[]]> = [
    ...publication.featuredCases.map(
      (item): [string, PublicDomainPoint[], PublicMilestonePoint[]] => [
        item.learner_id,
        item.domain_before_after,
        item.milestone_checkpoints,
      ]
    ),
    [
      "cohortOverview",
      publication.cohortOverview.domain_before_after,
      publication.cohortOverview.milestone_checkpoints,
    ],
  ];
  for (const [owner, domains, milestones] of tables) {
    PUBLIC_DOMAINS.forEach((domain, index) => {
      if (domains[index].domain !== domain) fail(`${owner} domain row ${index} must be ${domain}`);
    });
    PUBLIC_MILESTONE_WEEKS.forEach((week, index) => {
      if (milestones[index].pilot_week !== week) {
        fail(`${owner} milestone row ${index} must be week ${week}`);
      }
    });
  }

  const accountIds = new Set<string>();
  for (const account of publication.parentAccounts) {
    if (accountIds.has(account.id)) fail(`parent account ${account.id} appears more than once`);
    accountIds.add(account.id);
    for (const value of [account.id, account.theme, account.displayText, account.attribution]) {
      const match = FORBIDDEN_TESTIMONIAL_PII_RE.exec(value);
      if (match) fail(`parent account ${account.id} carries forbidden token "${match[0]}"`);
    }
  }

  const expectedStatus = getParentAccountsStatus(publication.parentAccounts.length);
  const status = publication.parentAccountsStatus;
  if (status.publishable !== expectedStatus.publishable || status.state !== expectedStatus.state) {
    fail("parentAccountsStatus does not match the published parent accounts");
  }

  const serialized = JSON.stringify(publication);
  const forbidden = FORBIDDEN_PUBLICATION_TOKEN_RE.exec(serialized);
  if (forbidden) fail(`forbidden token "${forbidden[0]}" in the serialized publication`);

  const allowedIds = new Set<string>(PUBLIC_FEATURED_CASE_IDS);
  for (const token of serialized.match(LEARNER_ID_TOKEN_RE) ?? []) {
    if (!allowedIds.has(token)) fail(`learner id ${token} is not one of the six featured cases`);
  }
}

// The parent-account gate is part of the publication surface, so consumers of
// `@aivo/case-study-kit/publication` do not need the package root (which also
// exports React components).
export * from "./parent-accounts";
