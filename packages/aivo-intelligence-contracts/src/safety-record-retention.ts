/**
 * Safety-record retention by place (D14 as amended 2026-12-06, CC17).
 *
 * How long a safety record is kept, who may read the child's words in it and
 * when it is destroyed follow the law where the child is served, not anyone's
 * judgment. A school learner is served where the school is (its state); a
 * family learner where the learner lives (country and region). The safety
 * records are an adult alert raised for a safety concern, its recipients, the
 * disclosure excerpt and the excerpt read log; they are kept and destroyed
 * together, by alert.
 *
 * Every rule cites the provision it implements: a rule without a citation is
 * refused. An agent writes a rule from the official text and a different
 * agent run checks it against that text (D5 as amended); until `check` is
 * recorded the resolver ignores the rule. With no checked rule for the place,
 * the decision is `unruled`: keep the record, readable only by the named
 * safeguarding contacts, never destroy it automatically, and report it.
 * Keeping a restricted record longer can be undone; destroying it cannot.
 *
 * An abuse disclosure is never destroyed automatically, whatever a rule says:
 * the custodian instructs it (the school's records officer, or AIVO's safety
 * moderator for a family-only learner). Telling parents before destruction
 * (IDEA) and D14's rule that the parent is not told by default can pull apart,
 * and the custodian decides how notice is given.
 *
 * Family records also carry AIVO's own published limit (D14 as amended
 * 2026-12-07): a rule whose basis is `aivo_policy` and whose place is `*`
 * applies wherever AIVO serves a family, at any age, and when the place or
 * age is unknown. It cites the published pages, not a law. A law rule for the
 * place applies beside it: the earliest limit wins, and a longer legal minimum
 * keeps the record (the retention job then reports a conflict and destroys
 * nothing). A policy rule is checked the same way as a law rule.
 */

export const SAFETY_RECORD_RETENTION_VERSION = "safety-record-retention/2" as const;

/** Whom AIVO serves the learner for: a school (AIVO is the school's official) or a family. */
export const SAFETY_SERVICE_CONTEXTS = ["school", "family"] as const;
export type SafetyServiceContext = (typeof SAFETY_SERVICE_CONTEXTS)[number];

/** Who may read the child's words in a disclosure excerpt. */
export const SAFETY_RECORD_READERS = ["designated_reporter", "safety_moderator"] as const;
export type SafetyRecordReader = (typeof SAFETY_RECORD_READERS)[number];

/** Who instructs a custodian's destruction. */
export const SAFETY_RECORD_CUSTODIANS = ["records_officer", "safety_moderator"] as const;
export type SafetyRecordCustodian = (typeof SAFETY_RECORD_CUSTODIANS)[number];

/** The event a retention period counts from. */
export const SAFETY_RETENTION_TRIGGERS = ["alert_raised", "services_ended", "account_closed"] as const;
export type SafetyRetentionTrigger = (typeof SAFETY_RETENTION_TRIGGERS)[number];

/**
 * Where a rule comes from: a law for the place, or AIVO's own published
 * policy (the COPPA notice and the Delete Your Account page).
 */
export const SAFETY_RETENTION_BASES = ["law", "aivo_policy"] as const;
export type SafetyRetentionBasis = (typeof SAFETY_RETENTION_BASES)[number];

/** A rule's place for a policy that applies wherever AIVO serves the context. */
export const SAFETY_RETENTION_EVERYWHERE = "*" as const;

/** Safety categories of an adult alert (AdultAlert contract). */
export type SafetyRecordCategory = "suicide" | "self_harm" | "abuse_disclosure" | "distress";

export interface LegalCitation {
  /** The provision, e.g. "34 CFR 300.624", or the published page and section for a policy rule. */
  provision: string;
  /** What the provision requires, in plain words, as this rule applies it. */
  requires: string;
  /**
   * The official text (eCFR, govinfo, a state legislature or agency site), https.
   * A policy rule cites AIVO's published page instead.
   */
  url: string;
  /** The date the text was read, YYYY-MM-DD. */
  readOn: string;
}

/** A separate agent run's check of a rule against its cited text (D5 as amended). */
export interface SafetyRuleCheck {
  /** The run that wrote the rule. */
  writer: string;
  /** A different run that checked every citation against the official text. */
  checker: string;
  /** YYYY-MM-DD. */
  checkedOn: string;
  batch: string;
}

export interface SafetyRetentionPeriod {
  trigger: SafetyRetentionTrigger;
  /** The law requires keeping the record at least this long after the trigger. */
  keepAtLeastDays?: number;
  /** The same minimum in calendar years, for a schedule stated in years. */
  keepAtLeastYears?: number;
  /**
   * The record must be destroyed within this many days of the trigger. `null`
   * means the law requires a timeframe but leaves the number to the operator,
   * and the owner has not set it yet: the rule cannot be applied.
   */
  deleteWithinDays?: number | null;
  /**
   * The limit in calendar years, for a limit stated in years. "Within 7 years"
   * ends on the seventh anniversary of the trigger (28 February when the
   * trigger fell on 29 February), never a day later, whatever leap days fall
   * between. A period gives a limit in days or in years, not both.
   */
  deleteWithinYears?: number;
}

/** A span of a retention period: whole days, or calendar years. */
export type SafetyRetentionSpan = { days: number; years?: never } | { years: number; days?: never };

const DAY_MS = 86_400_000;

/**
 * The instant a span after `from` ends. Days are 24-hour days. Years are
 * calendar years in UTC: the same month, day and time, moved back to the last
 * day of the month when that day does not exist (29 February).
 */
export function retentionDeadline(from: Date, span: SafetyRetentionSpan): Date {
  if (typeof span.days === "number") return new Date(from.getTime() + span.days * DAY_MS);
  const years = span.years as number;
  const target = new Date(from.getTime());
  const day = from.getUTCDate();
  target.setUTCDate(1);
  target.setUTCFullYear(from.getUTCFullYear() + years);
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target;
}

export interface SafetyRetentionRule {
  /** Stable id, versioned: "us-school-idea-confidentiality.v1". */
  id: string;
  /** Absent means `law`. */
  basis?: SafetyRetentionBasis;
  /**
   * ISO 3166-1 alpha-2 ("US") or ISO 3166-2 ("US-IA"), upper case. `*` only
   * for an `aivo_policy` rule: everywhere AIVO serves the context, including
   * an unknown place.
   */
  jurisdiction: string;
  serviceContext: SafetyServiceContext;
  /** Applies to a learner served under IDEA (an IEP), or whose IDEA status is unknown. */
  ideaOnly?: boolean;
  /** Applies only to a learner younger than this (COPPA: 13). */
  underAge?: number;
  /** The custodian decides when the record is destroyed (no automatic period). */
  custodianDecides: boolean;
  period?: SafetyRetentionPeriod;
  /** Who may read the child's words. */
  readers: readonly SafetyRecordReader[];
  /** Destruction without a person's instruction once the period ends (never for abuse disclosures). */
  automaticDestruction: boolean;
  /** Parents are told before destruction, by the custodian (34 CFR 300.624(a)). */
  parentNoticeByCustodian: boolean;
  /** The custodian publishes the names and positions of people with access (34 CFR 300.623(d)). */
  publishAccessList: boolean;
  citations: readonly LegalCitation[];
  /** `null` until a separate agent run checks the rule: the resolver ignores it. */
  check: SafetyRuleCheck | null;
}

const READ_ON_2026_12_06 = "2026-12-06";
const READ_ON_2026_12_07 = "2026-12-07";

/**
 * The rule table. The US federal rules come first; state rules are added in
 * batches, each with its own citations, checked by Codex (CX13). Rules carry
 * `check: null` until that check is recorded here.
 */
export const SAFETY_RECORD_RETENTION_RULES: readonly SafetyRetentionRule[] = [
  {
    id: "us-school-ferpa-school-official.v2",
    jurisdiction: "US",
    serviceContext: "school",
    custodianDecides: true,
    readers: ["designated_reporter"],
    automaticDestruction: false,
    parentNoticeByCustodian: false,
    publishAccessList: false,
    citations: [
      {
        provision: "34 CFR 99.31(a)(1)(i)(B)",
        // v2 (Codex's CX13 review): states all three conditions and keeps
        // AIVO's choice apart from what the provision requires.
        requires:
          "A contractor to whom a school has outsourced institutional services or functions may be treated as a school official only if it performs a service or function the school would otherwise use employees for, is under the school's direct control with respect to the use and maintenance of education records, and is subject to the use and redisclosure limits of 34 CFR 99.33(a). The provision sets no retention period. Because the school directs the use and maintenance of the records, AIVO leaves to the school how long they are kept and when they are destroyed.",
        url: "https://www.ecfr.gov/current/title-34/section-99.31",
        readOn: READ_ON_2026_12_06,
      },
    ],
    check: null,
  },
  {
    id: "us-school-idea-confidentiality.v1",
    jurisdiction: "US",
    serviceContext: "school",
    ideaOnly: true,
    custodianDecides: true,
    readers: ["designated_reporter"],
    automaticDestruction: false,
    parentNoticeByCustodian: true,
    publishAccessList: true,
    citations: [
      {
        provision: "34 CFR 300.623(d)",
        requires:
          "Each participating agency keeps, for public inspection, a current list of the names and positions of the employees who may have access to personally identifiable information.",
        url: "https://www.ecfr.gov/current/title-34/section-300.623",
        readOn: READ_ON_2026_12_06,
      },
      {
        provision: "34 CFR 300.624",
        requires:
          "The agency informs parents when personally identifiable information is no longer needed to provide educational services, and destroys it at the parents' request; a permanent record of name, address, phone number, grades, attendance, classes attended, grade level and year completed may be kept without time limit.",
        url: "https://www.ecfr.gov/current/title-34/section-300.624",
        readOn: READ_ON_2026_12_06,
      },
      {
        provision: "34 CFR 300.611(a)",
        requires:
          "Destruction means physical destruction or removal of personal identifiers so that the information is no longer personally identifiable.",
        url: "https://www.ecfr.gov/current/title-34/section-300.611",
        readOn: READ_ON_2026_12_06,
      },
    ],
    check: null,
  },
  {
    id: "us-family-coppa-retention.v2",
    jurisdiction: "US",
    serviceContext: "family",
    underAge: 13,
    custodianDecides: false,
    // COPPA requires a written deletion timeframe and sets no number, so the
    // owner sets it. Owner, 2026-12-06: "We keep family accounts deleted but
    // data will be stored for 7years before being completely destroyed",
    // confirmed as applying only to safety records. Applied as a limit:
    // destroyed within 7 calendar years of the account or profile closing.
    // v1 counted 2557 days, which can run one day past the seventh
    // anniversary (Codex's CX13 review). There is no keep-at-least floor,
    // because a floor would also refuse a parent's request to delete the
    // child's information. The COPPA notice (section 12) and the Delete Your
    // Account page state this timeframe and its purpose.
    period: { trigger: "account_closed", deleteWithinYears: 7 },
    readers: ["safety_moderator"],
    automaticDestruction: true,
    parentNoticeByCustodian: false,
    publishAccessList: false,
    citations: [
      {
        provision: "16 CFR 312.10",
        requires:
          "Personal information collected online from a child under 13 may not be kept indefinitely; the operator keeps a written retention policy, included in its online notice, stating the purposes, the business need and a timeframe for deletion.",
        url: "https://www.ecfr.gov/current/title-16/section-312.10",
        readOn: READ_ON_2026_12_06,
      },
    ],
    check: null,
  },
  {
    // AIVO's published limit for every family safety record (D14 as amended
    // 2026-12-07). The owner's 7 years was given for family accounts, not for
    // one law; CC17 first applied it only through COPPA, which left older
    // learners, unknown ages and places, and non-US families with no limit,
    // against what the pages promise. A law rule for the place still applies
    // beside this one.
    id: "aivo-family-published-retention.v1",
    basis: "aivo_policy",
    jurisdiction: SAFETY_RETENTION_EVERYWHERE,
    serviceContext: "family",
    custodianDecides: false,
    period: { trigger: "account_closed", deleteWithinYears: 7 },
    readers: ["safety_moderator"],
    automaticDestruction: true,
    parentNoticeByCustodian: false,
    publishAccessList: false,
    citations: [
      {
        provision: "AIVO, Delete Your Account, section 3 (Family safety records) and section 4",
        requires:
          "AIVO keeps a family safety record apart from learning data to protect the child's safety; after the account or the child's profile is deleted it keeps only the child's name and date of birth with the record, and only AIVO's safety moderators can open it. AIVO destroys these records within 7 years of the account or the child's profile being deleted and never keeps them indefinitely. Seven years is the most, not the least: a parent can ask for earlier destruction and a safety moderator decides. A record of a disclosure of abuse is never destroyed automatically.",
        url: "https://aivolearning.com/delete-account",
        readOn: READ_ON_2026_12_07,
      },
      {
        provision: "AIVO, COPPA notice, section 12 (Family safety records)",
        requires:
          "The same limit, purpose and access, stated in the children's privacy notice.",
        url: "https://aivolearning.com/coppa",
        readOn: READ_ON_2026_12_07,
      },
    ],
    check: null,
  },
];

/* ------------------------------ Places ------------------------------ */

/** ISO 3166-2:US codes for the states, DC and the inhabited territories. */
const US_SUBDIVISIONS: Readonly<Record<string, string>> = {
  AL: "alabama", AK: "alaska", AZ: "arizona", AR: "arkansas", CA: "california",
  CO: "colorado", CT: "connecticut", DE: "delaware", FL: "florida", GA: "georgia",
  HI: "hawaii", ID: "idaho", IL: "illinois", IN: "indiana", IA: "iowa",
  KS: "kansas", KY: "kentucky", LA: "louisiana", ME: "maine", MD: "maryland",
  MA: "massachusetts", MI: "michigan", MN: "minnesota", MS: "mississippi", MO: "missouri",
  MT: "montana", NE: "nebraska", NV: "nevada", NH: "new hampshire", NJ: "new jersey",
  NM: "new mexico", NY: "new york", NC: "north carolina", ND: "north dakota", OH: "ohio",
  OK: "oklahoma", OR: "oregon", PA: "pennsylvania", RI: "rhode island", SC: "south carolina",
  SD: "south dakota", TN: "tennessee", TX: "texas", UT: "utah", VT: "vermont",
  VA: "virginia", WA: "washington", WV: "west virginia", WI: "wisconsin", WY: "wyoming",
  DC: "district of columbia", PR: "puerto rico", GU: "guam", VI: "u.s. virgin islands",
  AS: "american samoa", MP: "northern mariana islands",
};

const US_NAMES = new Set(["us", "usa", "u.s.", "u.s.a.", "united states", "united states of america"]);

function clean(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").toLowerCase() : "";
}

/** "IA", "Iowa", "US-IA" → "IA"; anything else → null. */
export function usSubdivisionCode(region: string | null | undefined): string | null {
  const v = clean(region).replace(/^us-/, "");
  if (!v) return null;
  const upper = v.toUpperCase();
  if (upper in US_SUBDIVISIONS) return upper;
  for (const [code, name] of Object.entries(US_SUBDIVISIONS)) {
    if (name === v || (code === "VI" && v === "virgin islands")) return code;
  }
  return null;
}

/**
 * The place a family learner is served: "US-IA", "US", "GB", or null when the
 * country is unknown. Only US regions are resolved to a subdivision today.
 */
export function normalizeJurisdiction(input: { country?: string | null; region?: string | null }): string | null {
  const country = clean(input.country);
  if (!country) return null;
  if (US_NAMES.has(country)) {
    const sub = usSubdivisionCode(input.region);
    return sub ? `US-${sub}` : "US";
  }
  return /^[a-z]{2}$/.test(country) ? country.toUpperCase() : null;
}

/**
 * The place a school learner is served. A school row records a free-text
 * `state` and no country: a recognised US state or territory gives "US-XX";
 * anything else is unknown (null), never a guess.
 */
export function schoolJurisdiction(state: string | null | undefined): string | null {
  const sub = usSubdivisionCode(state);
  return sub ? `US-${sub}` : null;
}

/* ------------------------------ Rule checks ------------------------------ */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PLACE = /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/;

/** Problems that keep a rule out of use; an empty list means it is well formed. */
export function safetyRetentionRuleFindings(rule: SafetyRetentionRule): string[] {
  const out: string[] = [];
  if (!/^[a-z0-9][a-z0-9.-]*\.v\d+$/.test(rule.id)) out.push("id_format");
  const basis = rule.basis ?? "law";
  if (!(SAFETY_RETENTION_BASES as readonly string[]).includes(basis)) out.push("basis");
  if (rule.jurisdiction === SAFETY_RETENTION_EVERYWHERE) {
    // No law applies everywhere: only AIVO's own policy can.
    if (basis !== "aivo_policy") out.push("everywhere_without_policy");
  } else if (!PLACE.test(rule.jurisdiction)) out.push("jurisdiction_format");
  // A school is the custodian of its records (FERPA, D14): AIVO's own policy
  // never sets how long a school record is kept.
  if (basis === "aivo_policy" && rule.serviceContext !== "family") out.push("policy_outside_family");
  if (!(SAFETY_SERVICE_CONTEXTS as readonly string[]).includes(rule.serviceContext)) out.push("service_context");
  if (rule.citations.length === 0) out.push("no_citation");
  for (const c of rule.citations) {
    if (!c.provision.trim() || !c.requires.trim()) out.push("citation_empty");
    if (!/^https:\/\//.test(c.url)) out.push("citation_url");
    if (!ISO_DATE.test(c.readOn)) out.push("citation_read_on");
  }
  if (rule.readers.length === 0) out.push("no_readers");
  // IDEA status is recorded only for school records; a family record's stays
  // unknown (0500), and unknown counts as served, so a family IDEA-only rule
  // would apply to every family learner.
  if (rule.ideaOnly && rule.serviceContext !== "school") out.push("idea_only_outside_school");
  if (rule.custodianDecides && rule.automaticDestruction) out.push("custodian_and_automatic");
  if (rule.automaticDestruction && rule.period?.deleteWithinDays === undefined && rule.period?.deleteWithinYears === undefined) {
    out.push("automatic_without_period");
  }
  if (rule.period) {
    const { keepAtLeastDays: keep, keepAtLeastYears: keepY, deleteWithinDays: del, deleteWithinYears: delY } = rule.period;
    if (keep !== undefined && !(Number.isInteger(keep) && keep >= 0)) out.push("keep_days");
    if (keepY !== undefined && !(Number.isInteger(keepY) && keepY >= 0)) out.push("keep_years");
    if (del !== undefined && del !== null && !(Number.isInteger(del) && del >= 0)) out.push("delete_days");
    if (delY !== undefined && !(Number.isInteger(delY) && delY >= 1)) out.push("delete_years");
    if (keep !== undefined && keepY !== undefined) out.push("keep_days_and_years");
    if (del !== undefined && delY !== undefined) out.push("delete_days_and_years");
    // Compare in days, taking the shortest year for a limit and the longest
    // for a minimum, so a mixed period is refused whenever it could overlap.
    const keepMost = typeof keep === "number" ? keep : typeof keepY === "number" ? keepY * 366 : undefined;
    const delLeast = typeof del === "number" ? del : typeof delY === "number" ? delY * 365 : undefined;
    const sameYears = typeof keepY === "number" && typeof delY === "number";
    if (sameYears ? delY < keepY : keepMost !== undefined && delLeast !== undefined && delLeast < keepMost) {
      out.push("delete_before_keep");
    }
  }
  if (rule.check) {
    const { writer, checker, checkedOn, batch } = rule.check;
    if (!writer.trim() || !checker.trim() || !batch.trim()) out.push("check_incomplete");
    if (writer.trim().toLowerCase() === checker.trim().toLowerCase()) out.push("checker_is_writer");
    if (!ISO_DATE.test(checkedOn)) out.push("check_date");
  }
  return out;
}

/* ------------------------------ Resolver ------------------------------ */

export interface SafetyRetentionQuery {
  /** From `normalizeJurisdiction` or `schoolJurisdiction`; null when unknown. */
  jurisdiction: string | null;
  serviceContext: SafetyServiceContext | null;
  /**
   * True when the learner is served under IDEA (an IEP); null when unknown.
   * Unknown is treated as served: an IDEA rule's duties (parent notice, a
   * published access list) still apply. Only `false` drops them, and the
   * database stores `false` for no one yet (migration 0500).
   */
  servedUnderIdea: boolean | null;
  /** Whole years; null when unknown. */
  learnerAge: number | null;
  safetyCategory: SafetyRecordCategory | null;
}

export type SafetyRetentionUnruledReason =
  | "unknown_place"
  | "unknown_context"
  | "no_checked_rule"
  | "owner_timeframe_missing";

/** One rule's minimum or limit, counted from its trigger. */
export type SafetyRetentionDeadline = SafetyRetentionSpan & { trigger: SafetyRetentionTrigger; ruleId: string };

export interface SafetyRetentionDecision {
  status: "ruled" | "unruled";
  unruledReason?: SafetyRetentionUnruledReason;
  /** The checked rules applied, broadest place first (`*` before a country). */
  ruleIds: string[];
  /**
   * Whether a checked law rule applied to this record. `no_checked_rule`
   * means none did: either no law rule for the place is in the table and
   * checked, or the ones there do not cover this learner (COPPA for a
   * learner 13 or older, or of unknown age). `unknown_place` means the place
   * is not known, so no law rule could be matched. Either way only AIVO's
   * published policy, or nothing, applied.
   */
  lawStatus: "checked" | "unknown_place" | "unknown_context" | "no_checked_rule";
  /** The custodian instructs destruction; nothing is destroyed on a timer. */
  custodianDecides: boolean;
  /** Who instructs a destruction for this record. */
  custodian: SafetyRecordCustodian | null;
  /** Each rule's minimum: keep the record until the latest of them has passed (`retentionDeadline`). */
  keepAtLeast: SafetyRetentionDeadline[];
  /** Each rule's limit: destroy the record before the earliest of them (`retentionDeadline`). */
  deleteWithin: SafetyRetentionDeadline[];
  automaticDestruction: boolean;
  readers: SafetyRecordReader[];
  parentNoticeByCustodian: boolean;
  publishAccessList: boolean;
  citations: LegalCitation[];
}

function custodianFor(context: SafetyServiceContext | null): SafetyRecordCustodian | null {
  if (context === "school") return "records_officer";
  if (context === "family") return "safety_moderator";
  return null;
}

function defaultReaders(context: SafetyServiceContext | null): SafetyRecordReader[] {
  if (context === "school") return ["designated_reporter"];
  if (context === "family") return ["safety_moderator"];
  return ["designated_reporter", "safety_moderator"];
}

function unruled(
  query: SafetyRetentionQuery,
  reason: Exclude<SafetyRetentionUnruledReason, "owner_timeframe_missing">,
): SafetyRetentionDecision;
function unruled(
  query: SafetyRetentionQuery,
  reason: "owner_timeframe_missing",
  lawStatus: SafetyRetentionDecision["lawStatus"],
): SafetyRetentionDecision;
function unruled(
  query: SafetyRetentionQuery,
  reason: SafetyRetentionUnruledReason,
  lawStatus?: SafetyRetentionDecision["lawStatus"],
): SafetyRetentionDecision {
  return {
    status: "unruled",
    unruledReason: reason,
    ruleIds: [],
    lawStatus: lawStatus ?? (reason as Exclude<SafetyRetentionUnruledReason, "owner_timeframe_missing">),
    custodianDecides: true,
    custodian: custodianFor(query.serviceContext),
    keepAtLeast: [],
    deleteWithin: [],
    automaticDestruction: false,
    readers: defaultReaders(query.serviceContext),
    parentNoticeByCustodian: false,
    publishAccessList: false,
    citations: [],
  };
}

/** The rules usable now: well formed and checked by a different run. */
export function usableSafetyRetentionRules(
  table: readonly SafetyRetentionRule[] = SAFETY_RECORD_RETENTION_RULES,
): SafetyRetentionRule[] {
  return table.filter((r) => r.check !== null && safetyRetentionRuleFindings(r).length === 0);
}

/**
 * What the law where the child is served, and AIVO's published policy, say
 * about one safety record. Fails closed: an unknown context, or no checked
 * rule, gives `unruled`. An unknown place matches only an `aivo_policy` rule
 * for every place (`*`); with none, it is `unruled` as `unknown_place`.
 */
export function resolveSafetyRetention(
  query: SafetyRetentionQuery,
  table: readonly SafetyRetentionRule[] = SAFETY_RECORD_RETENTION_RULES,
): SafetyRetentionDecision {
  const placeKnown = !!query.jurisdiction && PLACE.test(query.jurisdiction);
  if (!query.serviceContext) return unruled(query, placeKnown ? "unknown_context" : "unknown_place");
  const places: string[] = [SAFETY_RETENTION_EVERYWHERE];
  if (placeKnown) {
    const place = query.jurisdiction as string;
    places.push(place.slice(0, 2));
    if (place.length > 2) places.push(place);
  }

  const matching = usableSafetyRetentionRules(table)
    .filter((r) => places.includes(r.jurisdiction) && r.serviceContext === query.serviceContext)
    .filter((r) => !r.ideaOnly || query.servedUnderIdea !== false)
    .filter((r) => r.underAge === undefined || (query.learnerAge !== null && query.learnerAge < r.underAge))
    .sort((a, b) => a.jurisdiction.length - b.jurisdiction.length);
  const lawStatus: SafetyRetentionDecision["lawStatus"] = matching.some((r) => (r.basis ?? "law") === "law")
    ? "checked"
    : placeKnown ? "no_checked_rule" : "unknown_place";
  if (matching.length === 0) return unruled(query, placeKnown ? "no_checked_rule" : "unknown_place");
  if (matching.some((r) => r.period?.deleteWithinDays === null)) return unruled(query, "owner_timeframe_missing", lawStatus);

  const keepAtLeast: SafetyRetentionDeadline[] = [];
  const deleteWithin: SafetyRetentionDeadline[] = [];
  for (const r of matching) {
    if (!r.period) continue;
    const { trigger } = r.period;
    if (typeof r.period.keepAtLeastDays === "number") keepAtLeast.push({ trigger, days: r.period.keepAtLeastDays, ruleId: r.id });
    if (typeof r.period.keepAtLeastYears === "number") keepAtLeast.push({ trigger, years: r.period.keepAtLeastYears, ruleId: r.id });
    if (typeof r.period.deleteWithinDays === "number") deleteWithin.push({ trigger, days: r.period.deleteWithinDays, ruleId: r.id });
    if (typeof r.period.deleteWithinYears === "number") deleteWithin.push({ trigger, years: r.period.deleteWithinYears, ruleId: r.id });
  }
  const custodianDecides = matching.some((r) => r.custodianDecides);
  const abuse = query.safetyCategory === "abuse_disclosure";
  const automaticDestruction =
    !abuse && !custodianDecides && deleteWithin.length > 0 && matching.every((r) => r.automaticDestruction);

  // Readers: only those every applicable rule allows; never nobody.
  let readers = [...SAFETY_RECORD_READERS] as SafetyRecordReader[];
  for (const r of matching) readers = readers.filter((x) => r.readers.includes(x));
  if (readers.length === 0) readers = defaultReaders(query.serviceContext);

  return {
    status: "ruled",
    ruleIds: matching.map((r) => r.id),
    lawStatus,
    custodianDecides: custodianDecides || abuse,
    custodian: custodianFor(query.serviceContext),
    keepAtLeast,
    deleteWithin,
    automaticDestruction,
    readers,
    parentNoticeByCustodian: matching.some((r) => r.parentNoticeByCustodian),
    publishAccessList: matching.some((r) => r.publishAccessList),
    citations: matching.flatMap((r) => r.citations),
  };
}
