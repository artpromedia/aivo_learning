/**
 * Social Studies item bank — K-12 depth authoring (honest-coverage sprint).
 *
 * Hand-authored, band-targeted items layered over the generated
 * `SOCIAL_STUDIES_PRODUCTION_ITEMS` baseline in
 * `seed-expansion-subjects.ts` so every K-12 band clears the
 * >= 3 authored-active-items bar enforced by
 * `services/tutor-svc/scripts/curriculum-coverage-check.ts`.
 *
 * Skill IDs follow the subject's existing convention —
 * `social_studies.<band>.<strand>` — so `gradeBandFromSkillId`
 * attributes each item to the intended band (the first dot-separated
 * `K` / 1-12 token wins). Strands span history, civics, economics,
 * and geography per the C3 framework's four disciplinary lenses.
 *
 * Every item is a distinct, grade-appropriate multiple-choice
 * assessment: one correct answer present in `choices`, plausible
 * distractors, no answer leakage in the stem, and no image dependency.
 */
import type { Item, ItemVariant } from "./types.js";

const PUBLISHED = "2026-09-01T00:00:00Z";

function v(itemId: string, body: Record<string, unknown>): ItemVariant[] {
  return [
    {
      id: `${itemId}@1.0.0`,
      itemId,
      version: "1.0.0",
      status: "active",
      cohortWeight: 1,
      publishedAt: PUBLISHED,
      body,
      defectCount: 0,
      surfaceType: "choice_grid",
    },
  ];
}

const META = {
  source: "AIVO K-12 depth authoring (honest-coverage sprint)",
  reviewStatus: "engineering-authored",
};

export const SOCIAL_STUDIES_DEPTH_ITEMS: readonly Item[] = [
  // ---- Kindergarten (+1): community helpers (civics) ----
  {
    id: "social_studies.K.community-helpers.fire",
    skillId: "social_studies.K.community-helpers",
    authoringMeta: META,
    variants: v("social_studies.K.community-helpers.fire", {
      stem: "Whose job is it to put out fires and help people get out safely?",
      choices: ["A firefighter", "A baker", "A mail carrier"],
      correctAnswer: "A firefighter",
    }),
  },

  // ---- Grade 1 (+1): needs vs. wants (economics) ----
  {
    id: "social_studies.1.needs-wants.water",
    skillId: "social_studies.1.needs-wants",
    authoringMeta: META,
    variants: v("social_studies.1.needs-wants.water", {
      stem: "Which of these is a need — something people must have to live?",
      choices: ["Clean water", "A toy robot", "A candy bar"],
      correctAnswer: "Clean water",
    }),
  },

  // ---- Grade 2 (+1): map keys (geography) ----
  {
    id: "social_studies.2.map-skills.river-symbol",
    skillId: "social_studies.2.map-skills",
    authoringMeta: META,
    variants: v("social_studies.2.map-skills.river-symbol", {
      stem: "A town map has a wavy blue line. The map key says blue lines stand for water. What does the wavy line most likely show?",
      choices: ["A river", "A railroad", "A playground"],
      correctAnswer: "A river",
    }),
  },

  // ---- Grade 3 (+1): local government (civics) ----
  {
    id: "social_studies.3.local-government.mayor",
    skillId: "social_studies.3.local-government",
    authoringMeta: META,
    variants: v("social_studies.3.local-government.mayor", {
      stem: "In most U.S. cities and towns, who is the elected leader of the city government?",
      choices: ["The mayor", "The governor", "The president", "The police chief"],
      correctAnswer: "The mayor",
    }),
  },

  // ---- Grade 4 (+1): geography and settlement ----
  {
    id: "social_studies.4.settlement.rivers",
    skillId: "social_studies.4.settlement",
    authoringMeta: META,
    variants: v("social_studies.4.settlement.rivers", {
      stem: "Why did many early American towns grow up along rivers?",
      choices: [
        "Rivers gave people fresh water and an easy way to move goods",
        "Rivers kept towns hidden from explorers",
        "Rivers made the land too wet for any farming",
      ],
      correctAnswer: "Rivers gave people fresh water and an easy way to move goods",
    }),
  },

  // ---- Grade 5 (+1): founding documents (US history) ----
  {
    id: "social_studies.5.founding-documents.declaration",
    skillId: "social_studies.5.founding-documents",
    authoringMeta: META,
    variants: v("social_studies.5.founding-documents.declaration", {
      stem: "What did the Declaration of Independence, adopted in 1776, announce?",
      choices: [
        "The thirteen colonies were breaking away from Great Britain",
        "The United States was creating three branches of government",
        "The Civil War had officially ended",
      ],
      correctAnswer: "The thirteen colonies were breaking away from Great Britain",
    }),
  },

  // ---- Grade 6 (+1): ancient civilizations (world history) ----
  {
    id: "social_studies.6.ancient-civilizations.nile",
    skillId: "social_studies.6.ancient-civilizations",
    authoringMeta: META,
    variants: v("social_studies.6.ancient-civilizations.nile", {
      stem: "Why was the Nile River so important to farmers in ancient Egypt?",
      choices: [
        "Its yearly floods left behind rich soil for growing crops",
        "Its water was too salty for crops, so farmers avoided it",
        "It flowed only in winter, when no crops were planted",
      ],
      correctAnswer: "Its yearly floods left behind rich soil for growing crops",
    }),
  },

  // ---- Grade 7 (+2): trade networks; comparative government ----
  {
    id: "social_studies.7.trade-networks.silk-road",
    skillId: "social_studies.7.trade-networks",
    authoringMeta: META,
    variants: v("social_studies.7.trade-networks.silk-road", {
      stem: "Which statement best describes the Silk Road?",
      choices: [
        "A network of overland trade routes connecting China with Central Asia, the Middle East, and Europe",
        "A single paved highway the Roman Empire built to reach Japan",
        "A canal system used only to ship silk within China",
      ],
      correctAnswer:
        "A network of overland trade routes connecting China with Central Asia, the Middle East, and Europe",
    }),
  },
  {
    id: "social_studies.7.government-systems.monarchy",
    skillId: "social_studies.7.government-systems",
    authoringMeta: META,
    variants: v("social_studies.7.government-systems.monarchy", {
      stem: "In a hereditary monarchy, how does a new head of state usually come to power?",
      choices: [
        "By inheriting the position from a family member",
        "By winning a nationwide election",
        "By being appointed by a supreme court",
      ],
      correctAnswer: "By inheriting the position from a family member",
    }),
  },

  // ---- Grade 8 (+2): US Constitution; American Revolution ----
  {
    id: "social_studies.8.constitution.legislative",
    skillId: "social_studies.8.constitution",
    authoringMeta: META,
    variants: v("social_studies.8.constitution.legislative", {
      stem: "Under the U.S. Constitution, which power belongs to the legislative branch?",
      choices: [
        "Writing and passing federal laws",
        "Commanding the armed forces",
        "Ruling on whether laws follow the Constitution",
      ],
      correctAnswer: "Writing and passing federal laws",
    }),
  },
  {
    id: "social_studies.8.american-revolution.taxation",
    skillId: "social_studies.8.american-revolution",
    authoringMeta: META,
    variants: v("social_studies.8.american-revolution.taxation", {
      stem: "Which grievance helped push the American colonies toward revolution in the 1770s?",
      choices: [
        "Parliament taxed the colonies even though colonists elected no members to it",
        "Great Britain banned all farming in the colonies",
        "The colonies were forced to adopt a new official language",
      ],
      correctAnswer:
        "Parliament taxed the colonies even though colonists elected no members to it",
    }),
  },

  // ---- Grade 9 (+2): Industrial Revolution; human geography ----
  {
    id: "social_studies.9.industrial-revolution.shift",
    skillId: "social_studies.9.industrial-revolution",
    authoringMeta: META,
    variants: v("social_studies.9.industrial-revolution.shift", {
      stem: "Which change best characterizes the Industrial Revolution of the late 1700s and 1800s?",
      choices: [
        "Production shifted from hand labor in homes and workshops to machines in factories",
        "Most factory workers returned to subsistence farming",
        "Nations abandoned coal in favor of wind power",
        "International trade came to a complete halt",
      ],
      correctAnswer:
        "Production shifted from hand labor in homes and workshops to machines in factories",
    }),
  },
  {
    id: "social_studies.9.human-geography.density",
    skillId: "social_studies.9.human-geography",
    authoringMeta: META,
    variants: v("social_studies.9.human-geography.density", {
      stem: "A geographer reports that Country A has a much higher population density than Country B. What does this comparison describe?",
      choices: [
        "The average number of people per unit of land area",
        "The total size of each country's economy",
        "The number of cities in each country",
        "The rate at which each population is growing",
      ],
      correctAnswer: "The average number of people per unit of land area",
    }),
  },

  // ---- Grade 10 (+2): source analysis; global institutions ----
  {
    id: "social_studies.10.historical-sources.speech",
    skillId: "social_studies.10.historical-sources",
    authoringMeta: META,
    variants: v("social_studies.10.historical-sources.speech", {
      stem: "A historian is analyzing a politician's 1936 campaign speech. As evidence, the speech is most reliable for establishing which of the following?",
      choices: [
        "The message the politician wanted that audience to hear",
        "An unbiased account of the decade's events",
        "What most voters privately believed at the time",
      ],
      correctAnswer: "The message the politician wanted that audience to hear",
    }),
  },
  {
    id: "social_studies.10.global-institutions.un",
    skillId: "social_studies.10.global-institutions",
    authoringMeta: META,
    variants: v("social_studies.10.global-institutions.un", {
      stem: "What was the primary purpose of the United Nations at its founding in 1945?",
      choices: [
        "To promote international cooperation and help prevent another world war",
        "To place all member states under a single world government",
        "To replace national currencies with one global currency",
      ],
      correctAnswer: "To promote international cooperation and help prevent another world war",
    }),
  },

  // ---- Grade 11 (+2): judicial review; Reconstruction amendments ----
  {
    id: "social_studies.11.judicial-review.marbury",
    skillId: "social_studies.11.judicial-review",
    authoringMeta: META,
    variants: v("social_studies.11.judicial-review.marbury", {
      stem: "Which statement best describes the principle of judicial review established in Marbury v. Madison (1803)?",
      choices: [
        "Federal courts may strike down laws that conflict with the Constitution",
        "Congress may overturn Supreme Court decisions by majority vote",
        "The president may remove federal judges who rule against the executive branch",
      ],
      correctAnswer: "Federal courts may strike down laws that conflict with the Constitution",
    }),
  },
  {
    id: "social_studies.11.reconstruction.fourteenth",
    skillId: "social_studies.11.reconstruction",
    authoringMeta: META,
    variants: v("social_studies.11.reconstruction.fourteenth", {
      stem: "The Fourteenth Amendment, ratified in 1868 during Reconstruction, accomplished which of the following?",
      choices: [
        "It defined U.S. citizenship and guaranteed equal protection under the law",
        "It granted women the right to vote nationwide",
        "It abolished poll taxes in federal elections",
        "It set a two-term limit for presidents",
      ],
      correctAnswer:
        "It defined U.S. citizenship and guaranteed equal protection under the law",
    }),
  },

  // ---- Grade 12 (+2): monetary policy (economics); checks and balances (government) ----
  {
    id: "social_studies.12.monetary-policy.rates",
    skillId: "social_studies.12.monetary-policy",
    authoringMeta: META,
    variants: v("social_studies.12.monetary-policy.rates", {
      stem: "When a central bank raises its target interest rate, what is the most likely intended effect on the economy?",
      choices: [
        "To cool inflation by making borrowing more expensive",
        "To boost consumer borrowing and spending immediately",
        "To guarantee that stock prices will rise",
        "To increase the money supply",
      ],
      correctAnswer: "To cool inflation by making borrowing more expensive",
    }),
  },
  {
    id: "social_studies.12.checks-balances.veto",
    skillId: "social_studies.12.checks-balances",
    authoringMeta: META,
    variants: v("social_studies.12.checks-balances.veto", {
      stem: "Which scenario is an example of checks and balances at work in the U.S. federal government?",
      choices: [
        "The president vetoes a bill passed by Congress, and Congress attempts an override",
        "A governor signs a state budget into law",
        "A senator publishes an opinion column about a policy",
        "A federal agency hires new staff",
      ],
      correctAnswer:
        "The president vetoes a bill passed by Congress, and Congress attempts an override",
    }),
  },
];
