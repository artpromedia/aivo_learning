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
 */

export const SAFETY_RECORD_RETENTION_VERSION = "safety-record-retention/1" as const;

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

/** Safety categories of an adult alert (AdultAlert contract). */
export type SafetyRecordCategory = "suicide" | "self_harm" | "abuse_disclosure" | "distress";

export interface LegalCitation {
  /** The provision, e.g. "34 CFR 300.624". */
  provision: string;
  /** What the provision requires, in plain words, as this rule applies it. */
  requires: string;
  /** The official text (eCFR, govinfo, a state legislature or agency site), https. */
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
  /**
   * The record must be destroyed within this many days of the trigger. `null`
   * means the law requires a timeframe but leaves the number to the operator,
   * and the owner has not set it yet: the rule cannot be applied.
   */
  deleteWithinDays?: number | null;
}

export interface SafetyRetentionRule {
  /** Stable id, versioned: "us-school-idea-confidentiality.v1". */
  id: string;
  /** ISO 3166-1 alpha-2 ("US") or ISO 3166-2 ("US-IA"), upper case. */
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

/**
 * The rule table. The US federal rules come first; state rules are added in
 * batches, each with its own citations, checked by Codex (CX13). Rules carry
 * `check: null` until that check is recorded here.
 */
export const SAFETY_RECORD_RETENTION_RULES: readonly SafetyRetentionRule[] = [
  {
    id: "us-school-ferpa-school-official.v1",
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
        requires:
          "A contractor performing a service for a school is a school official only while under the school's direct control with respect to the use and maintenance of education records, so the school, not AIVO, decides how long they are kept and when they are destroyed.",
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
    id: "us-family-coppa-retention.v1",
    jurisdiction: "US",
    serviceContext: "family",
    underAge: 13,
    custodianDecides: false,
    // COPPA requires a written deletion timeframe and sets no number, so the
    // owner sets it. Owner, 2026-12-06: "We keep family accounts deleted but
    // data will be stored for 7years before being completely destroyed."
    // Applied here to safety records as a limit: destroyed within 7 years
    // (2557 days covers any two leap days) of the account closing. There is
    // no keep-at-least floor, because a floor would also refuse a parent's
    // request to delete the child's information. Before Codex checks this
    // rule (CX13), the COPPA notice and the Delete Your Account page must
    // state this timeframe and its purpose: today they promise erasure within
    // 30 days and do not list safety records as kept.
    period: { trigger: "account_closed", deleteWithinDays: 2557 },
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
  if (!PLACE.test(rule.jurisdiction)) out.push("jurisdiction_format");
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
  if (rule.automaticDestruction && rule.period?.deleteWithinDays === undefined) out.push("automatic_without_period");
  if (rule.period) {
    const { keepAtLeastDays: keep, deleteWithinDays: del } = rule.period;
    if (keep !== undefined && !(Number.isInteger(keep) && keep >= 0)) out.push("keep_days");
    if (del !== undefined && del !== null && !(Number.isInteger(del) && del >= 0)) out.push("delete_days");
    if (typeof keep === "number" && typeof del === "number" && del < keep) out.push("delete_before_keep");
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

export interface SafetyRetentionDecision {
  status: "ruled" | "unruled";
  unruledReason?: SafetyRetentionUnruledReason;
  /** The checked rules applied, broadest place first. */
  ruleIds: string[];
  /** The custodian instructs destruction; nothing is destroyed on a timer. */
  custodianDecides: boolean;
  /** Who instructs a destruction for this record. */
  custodian: SafetyRecordCustodian | null;
  /** Each rule's minimum: keep the record until the latest of them has passed. */
  keepAtLeast: { trigger: SafetyRetentionTrigger; days: number; ruleId: string }[];
  /** Each rule's limit: destroy the record before the earliest of them. */
  deleteWithin: { trigger: SafetyRetentionTrigger; days: number; ruleId: string }[];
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

function unruled(query: SafetyRetentionQuery, reason: SafetyRetentionUnruledReason): SafetyRetentionDecision {
  return {
    status: "unruled",
    unruledReason: reason,
    ruleIds: [],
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
 * What the law where the child is served says about one safety record. Fails
 * closed: an unknown place or context, or no checked rule, gives `unruled`.
 */
export function resolveSafetyRetention(
  query: SafetyRetentionQuery,
  table: readonly SafetyRetentionRule[] = SAFETY_RECORD_RETENTION_RULES,
): SafetyRetentionDecision {
  if (!query.jurisdiction || !PLACE.test(query.jurisdiction)) return unruled(query, "unknown_place");
  if (!query.serviceContext) return unruled(query, "unknown_context");
  const country = query.jurisdiction.slice(0, 2);
  const places = query.jurisdiction.length > 2 ? [country, query.jurisdiction] : [country];

  const matching = usableSafetyRetentionRules(table)
    .filter((r) => places.includes(r.jurisdiction) && r.serviceContext === query.serviceContext)
    .filter((r) => !r.ideaOnly || query.servedUnderIdea !== false)
    .filter((r) => r.underAge === undefined || (query.learnerAge !== null && query.learnerAge < r.underAge))
    .sort((a, b) => a.jurisdiction.length - b.jurisdiction.length);
  if (matching.length === 0) return unruled(query, "no_checked_rule");
  if (matching.some((r) => r.period?.deleteWithinDays === null)) return unruled(query, "owner_timeframe_missing");

  const keepAtLeast: SafetyRetentionDecision["keepAtLeast"] = [];
  const deleteWithin: SafetyRetentionDecision["deleteWithin"] = [];
  for (const r of matching) {
    if (!r.period) continue;
    if (typeof r.period.keepAtLeastDays === "number") {
      keepAtLeast.push({ trigger: r.period.trigger, days: r.period.keepAtLeastDays, ruleId: r.id });
    }
    if (typeof r.period.deleteWithinDays === "number") {
      deleteWithin.push({ trigger: r.period.trigger, days: r.period.deleteWithinDays, ruleId: r.id });
    }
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
