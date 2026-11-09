import { CHRONO_EXAMPLES, type ChronoExampleKey, type ChronoWorkedExample } from "./chrono-examples.js";
import { CHRONO_INQUIRY_TOPICS } from "./chrono-inquiry-topics.js";
import { CHRONO_GEOGRAPHY_TOPICS } from "./chrono-geography-topics.js";
import { CHRONO_HISTORY_TOPICS } from "./chrono-history-topics.js";
import { CHRONO_CLAIM_TOPICS } from "./chrono-claim-topics.js";
import { CHRONO_CIVIC_TOPICS } from "./chrono-civic-topics.js";
import { CHRONO_ECONOMIC_TOPICS } from "./chrono-economic-topics.js";
import { CHRONO_CASE_TOPICS } from "./chrono-case-topics.js";

interface ChronoTopicBase {
  canonicalSkillId: string;
  universeRefs: readonly string[];
  gradeBand: string;
}
export type ChronoTopicRow = ChronoTopicBase & (
  | { status: "mapped"; familyId: "CHR-01" | "CHR-02" | "CHR-03" | "CHR-04" | "CHR-05" | "CHR-06" | "CHR-07" | "CHR-08" | "CHR-11"; kind: "chrono-timeline" | "chrono-cause-consequence"; exampleKey: string }
  | { status: "mapped"; familyId: "CHR-01" | "CHR-02" | "CHR-03" | "CHR-04" | "CHR-05" | "CHR-06" | "CHR-07" | "CHR-08" | "CHR-09" | "CHR-11"; kind: "chrono-source-inquiry"; exampleKey: string }
  | { status: "mapped"; familyId: "CHR-03" | "CHR-04" | "CHR-05" | "CHR-06" | "CHR-07" | "CHR-08" | "CHR-10"; kind: "chrono-place-map"; exampleKey: string }
  | { status: "mapped"; familyId: "CHR-12"; kind: "chrono-claim-check"; exampleKey: string }
  | { status: "mapped"; familyId: "CHR-09"; kind: "chrono-civic-process"; exampleKey: string }
  | { status: "mapped"; familyId: "CHR-10"; kind: "chrono-economic-choice"; exampleKey: string }
  | { status: "unresolved"; reason: string }
);

const timelineRows: readonly ChronoTopicRow[] = [
  {
    "canonicalSkillId": "aivo.social-studies.1.biography-story-strip",
    "universeRefs": [
      "u.social-studies.aivo.history.1.biography-story-strip"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.1.goods-services-sort",
    "universeRefs": [
      "u.social-studies.aivo.economics.1.goods-services-sort"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.1.helpers-solve-problems",
    "universeRefs": [
      "u.social-studies.aivo.civics.1.helpers-solve-problems"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.1.hot-cold-places-sort",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.1.hot-cold-places-sort"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.1.map-key-symbols",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.1.map-key-symbols"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.1.match-rule-reasons",
    "universeRefs": [
      "u.social-studies.aivo.civics.1.match-rule-reasons"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.1.my-places-map",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.1.my-places-map"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.1.needs-first-shopping",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.1.needs-first-shopping"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.1.personal-timeline-three",
    "universeRefs": [
      "u.social-studies.aivo.history.1.personal-timeline-three"
    ],
    "gradeBand": "1",
    "status": "mapped",
    "familyId": "CHR-02",
    "kind": "chrono-timeline",
    "exampleKey": "personal"
  },
  {
    "canonicalSkillId": "aivo.social-studies.1.producer-consumer-tag",
    "universeRefs": [
      "u.social-studies.aivo.economics.1.producer-consumer-tag"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.1.save-toward-goal",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.1.save-toward-goal"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.1.school-then-now",
    "universeRefs": [
      "u.social-studies.aivo.history.1.school-then-now"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.1.sort-setting-rules",
    "universeRefs": [
      "u.social-studies.aivo.civics.1.sort-setting-rules"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.1.spend-three-tokens",
    "universeRefs": [
      "u.social-studies.aivo.economics.1.spend-three-tokens"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.10.award-letter-real-cost",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.10.award-letter-real-cost"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.10.colonial-borders-conflicts",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.10.colonial-borders-conflicts"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.10.crisis-cause-response",
    "universeRefs": [
      "u.social-studies.aivo.economics.10.crisis-cause-response"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.10.decolonization-paths",
    "universeRefs": [
      "u.social-studies.aivo.history.10.decolonization-paths"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.10.economy-health-report",
    "universeRefs": [
      "u.social-studies.aivo.economics.10.economy-health-report"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.10.fed-policy-tools",
    "universeRefs": [
      "u.social-studies.aivo.economics.10.fed-policy-tools"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.10.holocaust-steps-evidence",
    "universeRefs": [
      "u.social-studies.aivo.history.10.holocaust-steps-evidence"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.10.human-rights-compare",
    "universeRefs": [
      "u.social-studies.aivo.civics.10.human-rights-compare"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.10.map-local-policy-power",
    "universeRefs": [
      "u.social-studies.aivo.civics.10.map-local-policy-power"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.10.pathway-cost-compare",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.10.pathway-cost-compare"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.10.population-flow-patterns",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.10.population-flow-patterns"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.10.un-conflict-case",
    "universeRefs": [
      "u.social-studies.aivo.civics.10.un-conflict-case"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.10.w2-tax-computation",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.10.w2-tax-computation"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.10.ww2-causes-links",
    "universeRefs": [
      "u.social-studies.aivo.history.10.ww2-causes-links"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.11.civil-disobedience-compare",
    "universeRefs": [
      "u.social-studies.aivo.civics.11.civil-disobedience-compare"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.11.civil-rights-strategies",
    "universeRefs": [
      "u.social-studies.aivo.history.11.civil-rights-strategies"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.11.cold-war-flashpoints",
    "universeRefs": [
      "u.social-studies.aivo.history.11.cold-war-flashpoints"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.11.comparative-advantage-table",
    "universeRefs": [
      "u.social-studies.aivo.economics.11.comparative-advantage-table"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.11.depression-new-deal",
    "universeRefs": [
      "u.social-studies.aivo.history.11.depression-new-deal"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.11.electoral-college-debate",
    "universeRefs": [
      "u.social-studies.aivo.civics.11.electoral-college-debate"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.11.gis-layers-policy",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.11.gis-layers-policy"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.11.globalization-evidence",
    "universeRefs": [
      "u.social-studies.aivo.economics.11.globalization-evidence"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.11.inequality-policy-compare",
    "universeRefs": [
      "u.social-studies.aivo.economics.11.inequality-policy-compare"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.11.interpretation-shifts",
    "universeRefs": [
      "u.social-studies.aivo.civics.11.interpretation-shifts"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.11.investment-risk-return",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.11.investment-risk-return"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.11.redlining-lasting-patterns",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.11.redlining-lasting-patterns"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.11.rent-vs-buy",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.11.rent-vs-buy"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.11.start-early-compounding",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.11.start-early-compounding"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.12.benefits-total-comp",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.12.benefits-total-comp"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.12.budget-tradeoffs-sim",
    "universeRefs": [
      "u.social-studies.aivo.economics.12.budget-tradeoffs-sim"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.12.civic-action-plan",
    "universeRefs": [
      "u.social-studies.aivo.civics.12.civic-action-plan"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.12.climate-shift-scenarios",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.12.climate-shift-scenarios"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.12.constitutional-question-brief",
    "universeRefs": [
      "u.social-studies.aivo.civics.12.constitutional-question-brief"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.12.contested-question-argument",
    "universeRefs": [
      "u.social-studies.aivo.history.12.contested-question-argument"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.12.currency-shift-effects",
    "universeRefs": [
      "u.social-studies.aivo.economics.12.currency-shift-effects"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.12.current-event-roots",
    "universeRefs": [
      "u.social-studies.aivo.history.12.current-event-roots"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.12.historiography-shift",
    "universeRefs": [
      "u.social-studies.aivo.history.12.historiography-shift"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.12.map-policy-brief",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.12.map-policy-brief"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.12.policy-debate-brief",
    "universeRefs": [
      "u.social-studies.aivo.economics.12.policy-debate-brief"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.12.post-grad-plan",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.12.post-grad-plan"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.12.sample-1040",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.12.sample-1040"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.12.voter-registration-run",
    "universeRefs": [
      "u.social-studies.aivo.civics.12.voter-registration-run"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.2.barter-vs-money",
    "universeRefs": [
      "u.social-studies.aivo.economics.2.barter-vs-money"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.2.cheaper-choice",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.2.cheaper-choice"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.2.class-civic-project",
    "universeRefs": [
      "u.social-studies.aivo.civics.2.class-civic-project"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.2.community-types-sort",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.2.community-types-sort"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.2.fair-solution-script",
    "universeRefs": [
      "u.social-studies.aivo.civics.2.fair-solution-script"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.2.farm-to-table-sequence",
    "universeRefs": [
      "u.social-studies.aivo.economics.2.farm-to-table-sequence"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.2.grid-map-directions",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.2.grid-map-directions"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.2.jobs-earn-income",
    "universeRefs": [
      "u.social-studies.aivo.economics.2.jobs-earn-income"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.2.local-landmark-story",
    "universeRefs": [
      "u.social-studies.aivo.history.2.local-landmark-story"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.2.match-government-services",
    "universeRefs": [
      "u.social-studies.aivo.civics.2.match-government-services"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.2.nested-maps-locate",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.2.nested-maps-locate"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.2.task-across-time",
    "universeRefs": [
      "u.social-studies.aivo.history.2.task-across-time"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.2.ten-day-savings-chart",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.2.ten-day-savings-chart"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.2.three-generation-timeline",
    "universeRefs": [
      "u.social-studies.aivo.history.2.three-generation-timeline"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.bank-savings-grow",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.3.bank-savings-grow"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.cause-effect-chain",
    "universeRefs": [
      "u.social-studies.aivo.history.3.cause-effect-chain"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.community-change-timeline",
    "universeRefs": [
      "u.social-studies.aivo.history.3.community-change-timeline"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.community-decisions",
    "universeRefs": [
      "u.social-studies.aivo.civics.3.community-decisions"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.continents-oceans-locate",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.3.continents-oceans-locate"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.environment-use-compare",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.3.environment-use-compare"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.first-budget",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.3.first-budget"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.indigenous-nation-change",
    "universeRefs": [
      "u.social-studies.aivo.history.3.indigenous-nation-change"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.laws-prevent-harm",
    "universeRefs": [
      "u.social-studies.aivo.civics.3.laws-prevent-harm"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.location-shapes-settlement",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.3.location-shapes-settlement"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.price-up-or-down",
    "universeRefs": [
      "u.social-studies.aivo.economics.3.price-up-or-down"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.three-branches-jobs",
    "universeRefs": [
      "u.social-studies.aivo.civics.3.three-branches-jobs"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.three-resource-types",
    "universeRefs": [
      "u.social-studies.aivo.economics.3.three-resource-types"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.ways-to-pay",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.3.ways-to-pay"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.3.why-people-trade",
    "universeRefs": [
      "u.social-studies.aivo.economics.3.why-people-trade"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.ad-tricks-spot",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.4.ad-tricks-spot"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.change-environment-costs",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.4.change-environment-costs"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.competition-prices",
    "universeRefs": [
      "u.social-studies.aivo.economics.4.competition-prices"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.idea-to-rule",
    "universeRefs": [
      "u.social-studies.aivo.civics.4.idea-to-rule"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.latitude-longitude-cities",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.4.latitude-longitude-cities"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.opportunity-cost-choice",
    "universeRefs": [
      "u.social-studies.aivo.economics.4.opportunity-cost-choice"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.push-pull-migration",
    "universeRefs": [
      "u.social-studies.aivo.history.4.push-pull-migration"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.resources-shape-work",
    "universeRefs": [
      "u.social-studies.aivo.economics.4.resources-shape-work"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.rights-responsibilities",
    "universeRefs": [
      "u.social-studies.aivo.civics.4.rights-responsibilities"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.state-eras-timeline",
    "universeRefs": [
      "u.social-studies.aivo.history.4.state-eras-timeline"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.state-government-parts",
    "universeRefs": [
      "u.social-studies.aivo.civics.4.state-government-parts"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.state-landforms-settlement",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.4.state-landforms-settlement"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.two-accounts-compare",
    "universeRefs": [
      "u.social-studies.aivo.history.4.two-accounts-compare"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.unit-price-deal",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.4.unit-price-deal"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.4.weeks-to-goal",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.4.weeks-to-goal"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.5.bill-of-rights-match",
    "universeRefs": [
      "u.social-studies.aivo.civics.5.bill-of-rights-match"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.5.class-economy-ledger",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.5.class-economy-ledger"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.5.colonies-geography-economy",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.5.colonies-geography-economy"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.5.columbian-exchange-effects",
    "universeRefs": [
      "u.social-studies.aivo.history.5.columbian-exchange-effects"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.5.compare-government-forms",
    "universeRefs": [
      "u.social-studies.aivo.civics.5.compare-government-forms"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.5.constitution-purpose",
    "universeRefs": [
      "u.social-studies.aivo.civics.5.constitution-purpose"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.5.incentives-change-behavior",
    "universeRefs": [
      "u.social-studies.aivo.economics.5.incentives-change-behavior"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.5.market-day-prices",
    "universeRefs": [
      "u.social-studies.aivo.economics.5.market-day-prices"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.5.migration-route-factors",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.5.migration-route-factors"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.5.public-goods-payers",
    "universeRefs": [
      "u.social-studies.aivo.economics.5.public-goods-payers"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.5.revolution-causes",
    "universeRefs": [
      "u.social-studies.aivo.history.5.revolution-causes"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.5.simple-interest-compute",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.5.simple-interest-compute"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.5.three-perspectives-1770s",
    "universeRefs": [
      "u.social-studies.aivo.history.5.three-perspectives-1770s"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.5.windfall-split",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.5.windfall-split"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.6.ancient-citizenship-today",
    "universeRefs": [
      "u.social-studies.aivo.civics.6.ancient-citizenship-today"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.6.athens-rome-decisions",
    "universeRefs": [
      "u.social-studies.aivo.civics.6.athens-rome-decisions"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.6.checking-vs-savings",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.6.checking-vs-savings"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.6.compound-beats-simple",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.6.compound-beats-simple"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.6.economic-systems-sort",
    "universeRefs": [
      "u.social-studies.aivo.economics.6.economic-systems-sort"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.6.flood-farming-civilizations",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.6.flood-farming-civilizations"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.6.law-codes-fairness",
    "universeRefs": [
      "u.social-studies.aivo.history.6.law-codes-fairness"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.6.product-web-interdependence",
    "universeRefs": [
      "u.social-studies.aivo.economics.6.product-web-interdependence"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.6.river-valley-map-timeline",
    "universeRefs": [
      "u.social-studies.aivo.history.6.river-valley-map-timeline"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.6.rule-of-law-sort",
    "universeRefs": [
      "u.social-studies.aivo.civics.6.rule-of-law-sort"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.6.scenario-budget",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.6.scenario-budget"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.6.silk-road-exchange",
    "universeRefs": [
      "u.social-studies.aivo.economics.6.silk-road-exchange"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.6.surplus-to-cities",
    "universeRefs": [
      "u.social-studies.aivo.history.6.surplus-to-cities"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.6.trade-route-why-there",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.6.trade-route-why-there"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.7.banks-connect",
    "universeRefs": [
      "u.social-studies.aivo.economics.7.banks-connect"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.7.bill-to-law-diagram",
    "universeRefs": [
      "u.social-studies.aivo.civics.7.bill-to-law-diagram"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.7.black-death-effects",
    "universeRefs": [
      "u.social-studies.aivo.history.7.black-death-effects"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.7.checks-balances-examples",
    "universeRefs": [
      "u.social-studies.aivo.civics.7.checks-balances-examples"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.7.credit-balance-cost",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.7.credit-balance-cost"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.7.debit-or-credit-when",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.7.debit-or-credit-when"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.7.expansion-compare-1400s",
    "universeRefs": [
      "u.social-studies.aivo.history.7.expansion-compare-1400s"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.7.find-market-price",
    "universeRefs": [
      "u.social-studies.aivo.economics.7.find-market-price"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.7.first-amendment-scenarios",
    "universeRefs": [
      "u.social-studies.aivo.civics.7.first-amendment-scenarios"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.7.geography-spread-barriers",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.7.geography-spread-barriers"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.7.read-pay-stub",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.7.read-pay-stub"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.7.spread-trace-map",
    "universeRefs": [
      "u.social-studies.aivo.history.7.spread-trace-map"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.7.trade-winners-costs",
    "universeRefs": [
      "u.social-studies.aivo.economics.7.trade-winners-costs"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.7.two-maps-one-conclusion",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.7.two-maps-one-conclusion"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.8.civil-war-causes",
    "universeRefs": [
      "u.social-studies.aivo.history.8.civil-war-causes"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.8.constitution-from-articles",
    "universeRefs": [
      "u.social-studies.aivo.history.8.constitution-from-articles"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.8.credit-score-actions",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.8.credit-score-actions"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.8.federal-state-powers",
    "universeRefs": [
      "u.social-studies.aivo.civics.8.federal-state-powers"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.8.landmark-case-effects",
    "universeRefs": [
      "u.social-studies.aivo.civics.8.landmark-case-effects"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.8.loan-total-cost",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.8.loan-total-cost"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.8.policy-gains-costs",
    "universeRefs": [
      "u.social-studies.aivo.economics.8.policy-gains-costs"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.8.rails-redraw-map",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.8.rails-redraw-map"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.8.read-economy-graphs",
    "universeRefs": [
      "u.social-studies.aivo.economics.8.read-economy-graphs"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.8.reconstruction-gains-rollbacks",
    "universeRefs": [
      "u.social-studies.aivo.history.8.reconstruction-gains-rollbacks"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.8.scam-red-flags",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.8.scam-red-flags"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.8.technology-changes-work",
    "universeRefs": [
      "u.social-studies.aivo.economics.8.technology-changes-work"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.8.territorial-growth-map",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.8.territorial-growth-map"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.8.voting-rights-amendments",
    "universeRefs": [
      "u.social-studies.aivo.civics.8.voting-rights-amendments"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.9.border-change-maps",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.9.border-change-maps"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.9.car-vs-transit",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.9.car-vs-transit"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.9.cost-benefit-decision",
    "universeRefs": [
      "u.social-studies.aivo.economics.9.cost-benefit-decision"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.9.election-influencers",
    "universeRefs": [
      "u.social-studies.aivo.civics.9.election-influencers"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.9.first-job-budget",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.9.first-job-budget"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.9.imperialism-two-views",
    "universeRefs": [
      "u.social-studies.aivo.history.9.imperialism-two-views"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.9.industrial-workers-compare",
    "universeRefs": [
      "u.social-studies.aivo.history.9.industrial-workers-compare"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.9.influence-between-elections",
    "universeRefs": [
      "u.social-studies.aivo.civics.9.influence-between-elections"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.9.insurance-basics",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.9.insurance-basics"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.9.market-structure-sort",
    "universeRefs": [
      "u.social-studies.aivo.economics.9.market-structure-sort"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.9.presidential-parliamentary",
    "universeRefs": [
      "u.social-studies.aivo.civics.9.presidential-parliamentary"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.9.price-controls-effects",
    "universeRefs": [
      "u.social-studies.aivo.economics.9.price-controls-effects"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.9.resource-geopolitics-case",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.9.resource-geopolitics-case"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.9.ww1-causes-ranked",
    "universeRefs": [
      "u.social-studies.aivo.history.9.ww1-causes-ranked"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.celebration-match",
    "universeRefs": [
      "u.social-studies.aivo.history.k.celebration-match"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.classroom-map-cards",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.k.classroom-map-cards"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.count-tokens-to-buy",
    "universeRefs": [
      "u.social-studies.aivo.economics.k.count-tokens-to-buy"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.first-next-last-year",
    "universeRefs": [
      "u.social-studies.aivo.history.k.first-next-last-year"
    ],
    "gradeBand": "K",
    "status": "mapped",
    "familyId": "CHR-02",
    "kind": "chrono-timeline",
    "exampleKey": "schoolYear"
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.land-water-sort",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.k.land-water-sort"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.long-ago-today-objects",
    "universeRefs": [
      "u.social-studies.aivo.history.k.long-ago-today-objects"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.look-and-tally",
    "universeRefs": [
      "u.social-studies.aivo.inquiry-and-sources.k.look-and-tally"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.match-school-helpers",
    "universeRefs": [
      "u.social-studies.aivo.civics.k.match-school-helpers"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.one-choice-at-a-time",
    "universeRefs": [
      "u.social-studies.aivo.economics.k.one-choice-at-a-time"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.photo-drawing-sort",
    "universeRefs": [
      "u.social-studies.aivo.inquiry-and-sources.k.photo-drawing-sort"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.question-card-pick",
    "universeRefs": [
      "u.social-studies.aivo.inquiry-and-sources.k.question-card-pick"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.sort-needs-wants",
    "universeRefs": [
      "u.social-studies.aivo.economics.k.sort-needs-wants"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.sort-rule-cards",
    "universeRefs": [
      "u.social-studies.aivo.civics.k.sort-rule-cards"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.spend-save-jars",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.k.spend-save-jars"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.token-class-vote",
    "universeRefs": [
      "u.social-studies.aivo.civics.k.token-class-vote"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.walk-the-route",
    "universeRefs": [
      "u.social-studies.aivo.geography-in-social-studies.k.walk-the-route"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "aivo.social-studies.k.where-money-comes-from",
    "universeRefs": [
      "u.social-studies.aivo.personal-finance.k.where-money-comes-from"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d1.q1",
    "universeRefs": [
      "u.social-studies.c3.d1-1-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d1.q2",
    "universeRefs": [
      "u.social-studies.c3.d1-2-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d1.q3",
    "universeRefs": [
      "u.social-studies.c3.d1-3-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d1.q4",
    "universeRefs": [
      "u.social-studies.c3.d1-4-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d1.q5",
    "universeRefs": [
      "u.social-studies.c3.d1-5-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.civ.1",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-1-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.civ.10",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-10-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.civ.11",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-11-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.civ.12",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-12-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.civ.13",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-13-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.civ.14",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-14-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.civ.3",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-3-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.civ.4",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-4-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.civ.5",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-5-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.civ.6",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-6-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.civ.6.benefits-challenges",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-6-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.civ.7",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-7-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.civ.8",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-8-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.civ.9",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-9-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.eco.10",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-10-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.eco.11",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-11-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.eco.12",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-12-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.eco.13",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-13-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.eco.14",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-14-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.eco.15",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-15-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.eco.2",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-2-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.eco.3",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-3-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.eco.4",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-4-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.eco.5",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-5-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.eco.6",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-6-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.eco.7",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-7-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.eco.8",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-8-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.eco.9",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-9-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.geo.1",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-1-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.geo.10",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-10-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.geo.11",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-11-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.geo.12",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-12-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.geo.2",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-2-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.geo.2.images",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-2-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.geo.3",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-3-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.geo.4",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-4-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.geo.5",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-5-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.geo.6.cultural-reasons",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-6-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.geo.7",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-7-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.geo.8",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-8-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.geo.9",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-9-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.his.1",
    "universeRefs": [
      "u.social-studies.c3.d2-his-1-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.his.1.parallel-timelines",
    "universeRefs": [
      "u.social-studies.c3.d2-his-1-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.his.10",
    "universeRefs": [
      "u.social-studies.c3.d2-his-10-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.his.11",
    "universeRefs": [
      "u.social-studies.c3.d2-his-11-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.his.12",
    "universeRefs": [
      "u.social-studies.c3.d2-his-12-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.his.13",
    "universeRefs": [
      "u.social-studies.c3.d2-his-13-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.his.14",
    "universeRefs": [
      "u.social-studies.c3.d2-his-14-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.his.16",
    "universeRefs": [
      "u.social-studies.c3.d2-his-16-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.his.17",
    "universeRefs": [
      "u.social-studies.c3.d2-his-17-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.his.2",
    "universeRefs": [
      "u.social-studies.c3.d2-his-2-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.his.3",
    "universeRefs": [
      "u.social-studies.c3.d2-his-3-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.his.5",
    "universeRefs": [
      "u.social-studies.c3.d2-his-5-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.his.6",
    "universeRefs": [
      "u.social-studies.c3.d2-his-6-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d2.his.9",
    "universeRefs": [
      "u.social-studies.c3.d2-his-9-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d3.evi.3",
    "universeRefs": [
      "u.social-studies.c3.d3-3-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d3.evi.4",
    "universeRefs": [
      "u.social-studies.c3.d3-4-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d3.src.2",
    "universeRefs": [
      "u.social-studies.c3.d3-2-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d4.act.6",
    "universeRefs": [
      "u.social-studies.c3.d4-6-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d4.act.7",
    "universeRefs": [
      "u.social-studies.c3.d4-7-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d4.act.8",
    "universeRefs": [
      "u.social-studies.c3.d4-8-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d4.com.1",
    "universeRefs": [
      "u.social-studies.c3.d4-1-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d4.com.2",
    "universeRefs": [
      "u.social-studies.c3.d4-2-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d4.com.3",
    "universeRefs": [
      "u.social-studies.c3.d4-3-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d4.com.4",
    "universeRefs": [
      "u.social-studies.c3.d4-4-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.3.d4.com.5",
    "universeRefs": [
      "u.social-studies.c3.d4-5-3-5"
    ],
    "gradeBand": "3",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.4.d2.eco.1",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-1-3-5"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.4.d2.geo.6",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-6-3-5"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.4.d2.his.2",
    "universeRefs": [
      "u.social-studies.c3.d2-his-4-3-5"
    ],
    "gradeBand": "4",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.5.d2.civ.2",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-2-3-5"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.5.d2.his.3",
    "universeRefs": [
      "u.social-studies.c3.d2-his-1-3-5"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.5.d3.src.1",
    "universeRefs": [
      "u.social-studies.c3.d3-1-3-5"
    ],
    "gradeBand": "5",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d1.q1",
    "universeRefs": [
      "u.social-studies.c3.d1-1-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d1.q2",
    "universeRefs": [
      "u.social-studies.c3.d1-2-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d1.q3",
    "universeRefs": [
      "u.social-studies.c3.d1-3-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d1.q4",
    "universeRefs": [
      "u.social-studies.c3.d1-4-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d1.q5",
    "universeRefs": [
      "u.social-studies.c3.d1-5-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.civ.1",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-1-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.civ.10",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-10-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.civ.11",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-11-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.civ.12",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-12-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.civ.13",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-13-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.civ.14",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-14-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.civ.2",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-2-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.civ.3",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-3-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.civ.4.officials-levels",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-4-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.civ.5",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-5-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.civ.6",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-6-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.civ.7",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-7-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.civ.8",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-8-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.civ.9",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-9-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.1",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-1-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.10",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-10-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.11",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-11-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.12",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-12-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.13",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-13-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.14",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-14-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.15",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-15-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.2",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-2-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.3",
    "universeRefs": [],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.3.market-roles",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-3-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.4",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-4-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.5",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-5-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.6.supply-demand-shifts",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-6-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.7",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-7-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.8",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-8-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.eco.9",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-9-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.geo.1",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-1-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.geo.10",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-10-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.geo.11",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-11-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.geo.12",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-12-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.geo.2",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-2-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.geo.3",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-3-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.geo.4",
    "universeRefs": [],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.geo.4.culture-shapes-places",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-4-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.geo.5",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-5-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.geo.6",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-6-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.geo.7",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-7-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.geo.8",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-8-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.geo.9",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-9-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.1",
    "universeRefs": [
      "u.social-studies.c3.d2-his-1-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.10",
    "universeRefs": [
      "u.social-studies.c3.d2-his-10-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.11",
    "universeRefs": [
      "u.social-studies.c3.d2-his-11-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.12",
    "universeRefs": [
      "u.social-studies.c3.d2-his-12-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.13",
    "universeRefs": [
      "u.social-studies.c3.d2-his-13-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.15",
    "universeRefs": [
      "u.social-studies.c3.d2-his-15-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.16",
    "universeRefs": [
      "u.social-studies.c3.d2-his-16-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.17",
    "universeRefs": [
      "u.social-studies.c3.d2-his-17-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.2",
    "universeRefs": [
      "u.social-studies.c3.d2-his-14-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.2.continuity",
    "universeRefs": [
      "u.social-studies.c3.d2-his-2-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.3",
    "universeRefs": [
      "u.social-studies.c3.d2-his-3-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.4",
    "universeRefs": [
      "u.social-studies.c3.d2-his-4-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.5",
    "universeRefs": [
      "u.social-studies.c3.d2-his-5-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.6",
    "universeRefs": [
      "u.social-studies.c3.d2-his-6-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d2.his.9",
    "universeRefs": [
      "u.social-studies.c3.d2-his-9-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d3.evi.3",
    "universeRefs": [
      "u.social-studies.c3.d3-3-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d3.evi.4",
    "universeRefs": [
      "u.social-studies.c3.d3-4-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d3.src.1",
    "universeRefs": [
      "u.social-studies.c3.d3-1-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d3.src.2",
    "universeRefs": [
      "u.social-studies.c3.d3-2-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d4.act.6",
    "universeRefs": [
      "u.social-studies.c3.d4-6-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d4.act.7",
    "universeRefs": [
      "u.social-studies.c3.d4-7-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d4.act.8",
    "universeRefs": [
      "u.social-studies.c3.d4-8-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d4.com.1",
    "universeRefs": [
      "u.social-studies.c3.d4-1-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d4.com.2",
    "universeRefs": [
      "u.social-studies.c3.d4-2-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d4.com.3",
    "universeRefs": [
      "u.social-studies.c3.d4-3-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d4.com.4",
    "universeRefs": [
      "u.social-studies.c3.d4-4-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.6.d4.com.5",
    "universeRefs": [
      "u.social-studies.c3.d4-5-6-8"
    ],
    "gradeBand": "6",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.7.d2.geo.9",
    "universeRefs": [],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.7.d2.his.4",
    "universeRefs": [
      "u.social-studies.c3.d2-his-14-6-8"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.7.d3.src.2",
    "universeRefs": [
      "u.social-studies.c3.d3-2-6-8"
    ],
    "gradeBand": "7",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.8.d2.civ.4",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-4-6-8"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.8.d2.eco.6",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-6-6-8"
    ],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.8.d2.his.5",
    "universeRefs": [],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.8.d4.com.2",
    "universeRefs": [],
    "gradeBand": "8",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d1.2",
    "universeRefs": [
      "u.social-studies.c3.d1-2-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d1.3",
    "universeRefs": [
      "u.social-studies.c3.d1-3-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d1.4",
    "universeRefs": [
      "u.social-studies.c3.d1-4-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d1.5",
    "universeRefs": [
      "u.social-studies.c3.d1-5-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d1.q1",
    "universeRefs": [],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d1.q1.enduring-issue",
    "universeRefs": [
      "u.social-studies.c3.d1-1-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.1",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-1-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.10",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-10-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.11",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-11-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.12",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-12-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.13",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-13-9-12"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.13.downstream",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-13-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.14",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-14-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.2",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-2-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.3",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-3-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.4",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-4-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.5",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-5-9-12"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.6",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-6-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.7",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-7-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.8",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-8-9-12"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.8.institutions",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-8-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.civ.9",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-9-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.1",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-1-9-12"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.1.distribution",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-1-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.10",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-10-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.11",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-11-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.12",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-12-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.13",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-13-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.14",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-14-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.15",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-15-9-12"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.15.local-impacts",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-15-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.2",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-2-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.3",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-3-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.4",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-4-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.5",
    "universeRefs": [],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.5.competition",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-5-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.6",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-6-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.7",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-7-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.8",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-8-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.eco.9",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-9-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.geo.1",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-1-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.geo.10",
    "universeRefs": [],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.geo.10.trade-land-use",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-10-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.geo.11",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-11-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.geo.12",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-12-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.geo.2",
    "universeRefs": [],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.geo.2.place-dynamics",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-2-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.geo.3",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-3-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.geo.4",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-4-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.geo.5",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-5-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.geo.6",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-6-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.geo.7",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-7-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.geo.8",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-8-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.geo.9",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-9-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.1",
    "universeRefs": [
      "u.social-studies.c3.d2-his-1-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.10",
    "universeRefs": [
      "u.social-studies.c3.d2-his-10-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.11",
    "universeRefs": [
      "u.social-studies.c3.d2-his-11-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.12",
    "universeRefs": [
      "u.social-studies.c3.d2-his-12-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.13",
    "universeRefs": [
      "u.social-studies.c3.d2-his-13-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.14",
    "universeRefs": [
      "u.social-studies.c3.d2-his-14-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.14.effects",
    "universeRefs": [
      "u.social-studies.c3.d2-his-14-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.15",
    "universeRefs": [
      "u.social-studies.c3.d2-his-15-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.16",
    "universeRefs": [
      "u.social-studies.c3.d2-his-16-9-12"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.17",
    "universeRefs": [
      "u.social-studies.c3.d2-his-17-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.2",
    "universeRefs": [
      "u.social-studies.c3.d2-his-2-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.3",
    "universeRefs": [
      "u.social-studies.c3.d2-his-3-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.4",
    "universeRefs": [
      "u.social-studies.c3.d2-his-4-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.5",
    "universeRefs": [
      "u.social-studies.c3.d2-his-5-9-12"
    ],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.5.contexts",
    "universeRefs": [
      "u.social-studies.c3.d2-his-5-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.6",
    "universeRefs": [
      "u.social-studies.c3.d2-his-6-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.7",
    "universeRefs": [
      "u.social-studies.c3.d2-his-7-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.8",
    "universeRefs": [
      "u.social-studies.c3.d2-his-8-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d2.his.9",
    "universeRefs": [
      "u.social-studies.c3.d2-his-9-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d3.1",
    "universeRefs": [
      "u.social-studies.c3.d3-1-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d3.4",
    "universeRefs": [
      "u.social-studies.c3.d3-4-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d3.evi.3",
    "universeRefs": [
      "u.social-studies.c3.d3-3-9-12"
    ],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d3.src.2",
    "universeRefs": [],
    "gradeBand": "10",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d3.src.2.expert-assessment",
    "universeRefs": [
      "u.social-studies.c3.d3-2-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d4.1",
    "universeRefs": [
      "u.social-studies.c3.d4-1-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d4.2",
    "universeRefs": [
      "u.social-studies.c3.d4-2-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d4.4",
    "universeRefs": [
      "u.social-studies.c3.d4-4-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d4.5",
    "universeRefs": [
      "u.social-studies.c3.d4-5-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d4.6",
    "universeRefs": [
      "u.social-studies.c3.d4-6-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d4.8",
    "universeRefs": [
      "u.social-studies.c3.d4-8-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d4.act.7",
    "universeRefs": [
      "u.social-studies.c3.d4-7-9-12"
    ],
    "gradeBand": "12",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d4.act.7.compare-actions",
    "universeRefs": [
      "u.social-studies.c3.d4-7-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d4.com.3",
    "universeRefs": [],
    "gradeBand": "11",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.9-12.d4.com.3.audience-presentation",
    "universeRefs": [
      "u.social-studies.c3.d4-3-9-12"
    ],
    "gradeBand": "9",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.depth.1.eco.1",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-1-k-2"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.depth.1.geo.1",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-1-k-2"
    ],
    "gradeBand": "1",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.depth.1.his.1",
    "universeRefs": [
      "u.social-studies.c3.d2-his-1-k-2"
    ],
    "gradeBand": "1",
    "status": "mapped",
    "familyId": "CHR-02",
    "kind": "chrono-timeline",
    "exampleKey": "familiar"
  },
  {
    "canonicalSkillId": "c3.depth.2.civ.1",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-1-k-2"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.depth.2.geo.2",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-2-k-2"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.depth.2.geo.2.photographs",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-2-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.depth.2.his.2",
    "universeRefs": [
      "u.social-studies.c3.d2-his-2-k-2"
    ],
    "gradeBand": "2",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d1.q1",
    "universeRefs": [
      "u.social-studies.c3.d1-1-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d1.q2",
    "universeRefs": [
      "u.social-studies.c3.d1-2-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d1.q3",
    "universeRefs": [
      "u.social-studies.c3.d1-3-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d1.q4",
    "universeRefs": [
      "u.social-studies.c3.d1-4-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d1.q5",
    "universeRefs": [
      "u.social-studies.c3.d1-5-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.civ.1",
    "universeRefs": [],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.civ.10",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-10-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.civ.11",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-11-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.civ.12",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-12-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.civ.14",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-14-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.civ.2",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-2-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.civ.3",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-3-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.civ.5",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-5-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.civ.6",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-6-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.civ.7",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-7-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.civ.8",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-8-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.civ.9",
    "universeRefs": [
      "u.social-studies.c3.d2-civ-9-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.eco.10",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-10-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.eco.12",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-12-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.eco.13",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-13-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.eco.14",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-14-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.eco.15",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-15-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.eco.2",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-2-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.eco.3",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-3-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.eco.4",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-4-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.eco.5",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-5-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.eco.6",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-6-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.eco.7",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-7-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.eco.9",
    "universeRefs": [
      "u.social-studies.c3.d2-eco-9-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.geo.10",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-10-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.geo.11",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-11-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.geo.12",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-12-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.geo.3",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-3-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.geo.4",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-4-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.geo.5",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-5-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.geo.6",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-6-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.geo.7",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-7-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.geo.8",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-8-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.geo.9",
    "universeRefs": [
      "u.social-studies.c3.d2-geo-9-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.his.1",
    "universeRefs": [],
    "gradeBand": "K",
    "status": "mapped",
    "familyId": "CHR-02",
    "kind": "chrono-timeline",
    "exampleKey": "pastPresentFuture"
  },
  {
    "canonicalSkillId": "c3.k2.d2.his.10",
    "universeRefs": [
      "u.social-studies.c3.d2-his-10-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.his.11",
    "universeRefs": [
      "u.social-studies.c3.d2-his-11-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.his.12",
    "universeRefs": [
      "u.social-studies.c3.d2-his-12-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.his.14",
    "universeRefs": [
      "u.social-studies.c3.d2-his-14-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.his.16",
    "universeRefs": [
      "u.social-studies.c3.d2-his-16-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.his.3",
    "universeRefs": [
      "u.social-studies.c3.d2-his-3-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.his.4",
    "universeRefs": [
      "u.social-studies.c3.d2-his-4-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.his.6",
    "universeRefs": [
      "u.social-studies.c3.d2-his-6-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d2.his.9",
    "universeRefs": [
      "u.social-studies.c3.d2-his-9-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d3.src.1",
    "universeRefs": [
      "u.social-studies.c3.d3-1-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d3.src.1.pick-the-source",
    "universeRefs": [
      "u.social-studies.c3.d3-1-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d3.src.2",
    "universeRefs": [
      "u.social-studies.c3.d3-2-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d4.act.6",
    "universeRefs": [
      "u.social-studies.c3.d4-6-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d4.act.7",
    "universeRefs": [
      "u.social-studies.c3.d4-7-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d4.act.8",
    "universeRefs": [
      "u.social-studies.c3.d4-8-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d4.com.1",
    "universeRefs": [
      "u.social-studies.c3.d4-1-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d4.com.2",
    "universeRefs": [
      "u.social-studies.c3.d4-2-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d4.com.3",
    "universeRefs": [
      "u.social-studies.c3.d4-3-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d4.com.4",
    "universeRefs": [
      "u.social-studies.c3.d4-4-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "c3.k2.d4.com.5",
    "universeRefs": [
      "u.social-studies.c3.d4-5-k-2"
    ],
    "gradeBand": "K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  },
  {
    "canonicalSkillId": "prek.social-studies.community-role",
    "universeRefs": [],
    "gradeBand": "PRE_K",
    "status": "unresolved",
    "reason": "Topic-specific content and family binding have not been reviewed; no studio is attached."
  }
];

export const CHRONO_TOPIC_MAP: readonly ChronoTopicRow[] = timelineRows.map((row): ChronoTopicRow => {
  const caseTopic = CHRONO_CASE_TOPICS[row.canonicalSkillId];
  if (caseTopic) return caseTopic.kind === "chrono-civic-process"
    ? { canonicalSkillId: row.canonicalSkillId, universeRefs: row.universeRefs, gradeBand: row.gradeBand, status: "mapped", familyId: "CHR-09", kind: "chrono-civic-process", exampleKey: row.canonicalSkillId }
    : { canonicalSkillId: row.canonicalSkillId, universeRefs: row.universeRefs, gradeBand: row.gradeBand, status: "mapped", familyId: "CHR-10", kind: "chrono-economic-choice", exampleKey: row.canonicalSkillId };
  const economic = CHRONO_ECONOMIC_TOPICS[row.canonicalSkillId];
  if (economic) return { canonicalSkillId: row.canonicalSkillId, universeRefs: row.universeRefs, gradeBand: row.gradeBand, status: "mapped", familyId: economic.familyId, kind: "chrono-economic-choice", exampleKey: row.canonicalSkillId };
  const civic = CHRONO_CIVIC_TOPICS[row.canonicalSkillId];
  if (civic) return { canonicalSkillId: row.canonicalSkillId, universeRefs: row.universeRefs, gradeBand: row.gradeBand, status: "mapped", familyId: civic.familyId, kind: "chrono-civic-process", exampleKey: row.canonicalSkillId };
  const claim = CHRONO_CLAIM_TOPICS[row.canonicalSkillId];
  if (claim) return { canonicalSkillId: row.canonicalSkillId, universeRefs: row.universeRefs, gradeBand: row.gradeBand, status: "mapped", familyId: claim.familyId, kind: "chrono-claim-check", exampleKey: row.canonicalSkillId };
  const history = CHRONO_HISTORY_TOPICS[row.canonicalSkillId];
  if (history) {
    const mapped = { canonicalSkillId: row.canonicalSkillId, universeRefs: row.universeRefs, gradeBand: row.gradeBand, status: "mapped" as const, familyId: history.familyId, exampleKey: row.canonicalSkillId };
    return history.kind === "chrono-source-inquiry" ? { ...mapped, kind: "chrono-source-inquiry" } : { ...mapped, kind: history.kind };
  }
  const geography = CHRONO_GEOGRAPHY_TOPICS[row.canonicalSkillId];
  if (geography) return { canonicalSkillId: row.canonicalSkillId, universeRefs: row.universeRefs, gradeBand: row.gradeBand, status: "mapped", familyId: geography.familyId, kind: "chrono-place-map", exampleKey: row.canonicalSkillId };
  const inquiry = CHRONO_INQUIRY_TOPICS[row.canonicalSkillId];
  return inquiry ? { canonicalSkillId: row.canonicalSkillId, universeRefs: row.universeRefs, gradeBand: row.gradeBand, status: "mapped", familyId: inquiry.familyId, kind: "chrono-source-inquiry", exampleKey: row.canonicalSkillId } : row;
});

export function resolveChronoTopic(ids: readonly string[]): ChronoTopicRow | null {
  const normalized = new Set(ids.map((id) => id.toLowerCase()));
  const canonical = CHRONO_TOPIC_MAP.filter((row) => normalized.has(row.canonicalSkillId.toLowerCase()));
  if (canonical.length === 1) return canonical[0]!;
  if (canonical.length > 1) return null;
  const universe = CHRONO_TOPIC_MAP.filter((row) => row.universeRefs.some((id) => normalized.has(id.toLowerCase())));
  return universe.length === 1 ? universe[0]! : null;
}

export function chronoWorkedExample(row: ChronoTopicRow): ChronoWorkedExample | null {
  if (row.status !== "mapped" || row.kind !== "chrono-timeline") return null;
  const history = CHRONO_HISTORY_TOPICS[row.canonicalSkillId];
  if (history?.kind === "chrono-timeline") return structuredClone(history.example);
  return row.exampleKey in CHRONO_EXAMPLES ? structuredClone(CHRONO_EXAMPLES[row.exampleKey as ChronoExampleKey]) : null;
}
