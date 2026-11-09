/**
 * The United States `federal_baseline` whole-learner pack — AS DATA, IN
 * DRAFT. It is never shipped approved or active: counsel reviews it through
 * the pack lifecycle (draft → legal_review → approved → active) and a named
 * reviewer signs the legal-review record before any US district can propose
 * a policy under it.
 *
 * Every rule is the strictest defensible reading of the federal statutes in
 * design §2 (PPRA, FERPA, COPPA, ESSA Title IV, CAPTA) — written parent
 * opt-in for every sensitive topic (D1), parent inspection of instruments
 * and materials (PPRA), rights transfer at 18 (PPRA/FERPA), no analytics on
 * sensitive answers (COPPA), a crisis protocol before any check-in or
 * mental-health content (CAPTA mandated reporting). `nutrition_general`
 * keeps today's behaviour: general health literacy under annual notice.
 *
 * Grade bands and retention are DRAFT floors marked COUNSEL_TO_SET in each
 * rule's citations: counsel confirms them in legal review. This is an
 * engineering reading of the law, not legal advice.
 */
import { WHOLE_LEARNER_PACK_DOMAIN, type WholeLearnerCitation, type WholeLearnerGradeBand, type WholeLearnerTopicRule } from "../vocab.js";

export interface WholeLearnerPackSeed {
  domain: typeof WHOLE_LEARNER_PACK_DOMAIN;
  jurisdiction: string;
  layer: "federal_baseline" | "state_required";
  version: string;
  state: "draft";
  sourceAuthority: string;
  rules: WholeLearnerTopicRule[];
}

export const US_FEDERAL_BASELINE_PACK_VERSION = "2026.11.0-draft";
export const US_FEDERAL_BASELINE_SOURCE_AUTHORITY = "U.S. federal statutes (counsel to verify)";

export const PPRA: WholeLearnerCitation = {
  authority: "PPRA",
  citation: "20 U.S.C. §1232h; 34 CFR Part 98",
  url: "https://www.law.cornell.edu/uscode/text/20/1232h",
};
export const FERPA: WholeLearnerCitation = {
  authority: "FERPA",
  citation: "20 U.S.C. §1232g; 34 CFR Part 99",
  url: "https://www.law.cornell.edu/uscode/text/20/1232g",
};
export const COPPA: WholeLearnerCitation = {
  authority: "COPPA",
  citation: "15 U.S.C. §§6501–6506; 16 CFR Part 312 (as amended 2025)",
  url: "https://www.law.cornell.edu/uscode/text/15/chapter-91",
};
export const ESSA_TITLE_IV: WholeLearnerCitation = {
  authority: "ESSA Title IV",
  citation: "ESSA Title IV §4001(a) — prior written, informed parent consent for a Title IV funded mental-health assessment or service (verify citation)",
  url: null,
};
export const CAPTA: WholeLearnerCitation = {
  authority: "CAPTA",
  citation: "42 U.S.C. §5106a — state mandatory-reporting laws",
  url: "https://www.law.cornell.edu/uscode/text/42/5106a",
};

const ALL_BANDS: WholeLearnerGradeBand[] = ["k2", "g35", "g68", "g912"];

/** The draft-floor note counsel resolves in legal review. */
function counselToSet(bands: readonly WholeLearnerGradeBand[], retentionDays: number): WholeLearnerCitation {
  return {
    authority: "COUNSEL_TO_SET",
    citation: `Draft floor pending legal review: grade bands [${bands.join(", ")}] and a ${retentionDays}-day retention cap are the platform's strictest defensible reading, not a statutory value; counsel confirms or tightens them before activation.`,
  };
}

const SENSITIVE_RETENTION_DAYS = 365;

function sensitiveRule(args: {
  ruleId: string;
  topic: WholeLearnerTopicRule["topic"];
  gradeBands: WholeLearnerGradeBand[];
  crisisProtocolRequired: boolean;
  citations: WholeLearnerCitation[];
}): WholeLearnerTopicRule {
  return {
    ruleId: args.ruleId,
    layer: "federal_baseline",
    topic: args.topic,
    allowed: true,
    gradeBands: [...args.gradeBands],
    consentMode: "parent_opt_in_written",
    noticeLeadDays: 0,
    annualNoticeRequired: true,
    parentInspectionRequired: true,
    rightsTransferAge: 18,
    digitalConsentAge: 13,
    shareRecipients: ["parent_with_record_rights", "counselor", "case_manager"],
    crisisProtocolRequired: args.crisisProtocolRequired,
    dpiaRequired: false,
    retentionMaxDays: SENSITIVE_RETENTION_DAYS,
    analyticsAllowed: false,
    citations: [...args.citations, counselToSet(args.gradeBands, SENSITIVE_RETENTION_DAYS)],
    severity: "blocking",
  };
}

export const US_FEDERAL_BASELINE_PACK: WholeLearnerPackSeed = {
  domain: WHOLE_LEARNER_PACK_DOMAIN,
  jurisdiction: "US",
  layer: "federal_baseline",
  version: US_FEDERAL_BASELINE_PACK_VERSION,
  state: "draft",
  sourceAuthority: US_FEDERAL_BASELINE_SOURCE_AUTHORITY,
  rules: [
    // Feelings check-ins (HAR-CHECK, VIG-FEEL) are possible PPRA instruments
    // (mental or psychological problems of the student or family); a Title IV
    // funded programme needs prior written consent; a crisis signal must reach
    // the district's designated humans (CAPTA mandated reporting).
    sensitiveRule({
      ruleId: "us-federal.feelings_checkin",
      topic: "feelings_checkin",
      gradeBands: ALL_BANDS,
      crisisProtocolRequired: true,
      citations: [PPRA, FERPA, COPPA, ESSA_TITLE_IV, CAPTA],
    }),
    sensitiveRule({
      ruleId: "us-federal.mental_health_literacy",
      topic: "mental_health_literacy",
      gradeBands: ["g35", "g68", "g912"],
      crisisProtocolRequired: true,
      citations: [PPRA, FERPA, COPPA, ESSA_TITLE_IV, CAPTA],
    }),
    sensitiveRule({
      ruleId: "us-federal.human_growth_puberty",
      topic: "human_growth_puberty",
      gradeBands: ["g35", "g68", "g912"],
      crisisProtocolRequired: false,
      citations: [PPRA, FERPA, COPPA],
    }),
    // Sex behavior or attitudes: a PPRA protected area.
    sensitiveRule({
      ruleId: "us-federal.relationships_sexual_health",
      topic: "relationships_sexual_health",
      gradeBands: ["g68", "g912"],
      crisisProtocolRequired: false,
      citations: [PPRA, FERPA, COPPA],
    }),
    // Illegal, anti-social, self-incriminating behavior: a PPRA protected area.
    sensitiveRule({
      ruleId: "us-federal.substance_use",
      topic: "substance_use",
      gradeBands: ["g35", "g68", "g912"],
      crisisProtocolRequired: false,
      citations: [PPRA, FERPA, COPPA],
    }),
    // Abuse-prevention content may surface a disclosure: mandated reporting applies.
    sensitiveRule({
      ruleId: "us-federal.personal_safety_abuse_prevention",
      topic: "personal_safety_abuse_prevention",
      gradeBands: ALL_BANDS,
      crisisProtocolRequired: false,
      citations: [PPRA, FERPA, COPPA, CAPTA],
    }),
    // General health literacy (VIG-LIT `general`): today's behaviour — offered
    // under annual notice with opt-out and no lead time; still an education
    // record (FERPA) and never used for analytics (COPPA).
    {
      ruleId: "us-federal.nutrition_general",
      layer: "federal_baseline",
      topic: "nutrition_general",
      allowed: true,
      gradeBands: ALL_BANDS,
      consentMode: "notice_opt_out",
      noticeLeadDays: 0,
      annualNoticeRequired: true,
      parentInspectionRequired: true,
      rightsTransferAge: 18,
      digitalConsentAge: 13,
      shareRecipients: ["parent_with_record_rights", "counselor", "case_manager"],
      crisisProtocolRequired: false,
      dpiaRequired: false,
      retentionMaxDays: SENSITIVE_RETENTION_DAYS,
      analyticsAllowed: false,
      citations: [FERPA, COPPA, counselToSet(ALL_BANDS, SENSITIVE_RETENTION_DAYS)],
      severity: "blocking",
    },
  ],
};

/** The packs this module ships as draft data (the boot seed inserts them with onConflictDoNothing). */
export const WHOLE_LEARNER_SEED_PACKS: readonly WholeLearnerPackSeed[] = [US_FEDERAL_BASELINE_PACK];
