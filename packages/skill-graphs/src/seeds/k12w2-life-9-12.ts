import type { SkillGraph } from "../types.js";

/**
 * K12-2 Wave 2, Life Skills, grades 9-12.
 * Provenance: ai_drafted. Reviewer: null. Human SME review is pending.
 * A graph-local entry point does not waive prerequisites in other graphs.
 * AAC, sign, adapted tools and learner-directed assistance preserve access.
 * Assessment uses safe practice; no timed-pressure or forced-disclosure criterion.
 * Longitudinal and real-world outcomes require their actual recorded evidence.
 */
export const k12w2Life9To12: SkillGraph = {
  id: "k12w2-life-9-12",
  title: "Life Skills: K12-2 Wave 2, grades 9-12",
  version: "0.1.0",
  status: "draft",
  source: "K12-2 Wave 2 — authored against data/k12-universe/life.json; ai_drafted, reviewer null",
  framework: "CEC-LS",
  subject: "life_skills",
  gradeBand: "9",
  skills: [
    // Graph-local entry point: External foundations: aivo.life.8.sign-up-program and aivo.life.7.plan-transit-app; these live in the K–8 graph and are not linked across graphs.
    {
      "id": "aivo.life.9.find-local-services",
      "title": "Locate practical community services",
      "description": "I can find the service that fits a need and verify how I could reach it.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.9.find-local-services"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Using dated official or verified fictional listings, locate a clinic, driver/identity-document office and benefits office, record contact/location/hours, and plan an accessible route while identifying one eligibility or appointment detail needing confirmation."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.life.9.handle-missed-bus",
      "title": "Use a safe travel backup",
      "description": "I can choose a workable next step when the planned connection is missed.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.9.handle-missed-bus"
      ],
      "prerequisites": [
        "aivo.life.9.find-local-services"
      ],
      "evidenceStatements": [
        "Given a fictional missed connection, compare the next verified service with the agreed wait/contact alternatives, select a safe accessible option and communicate the revised arrival plan through AAC, text or speech without improvising an unsafe route."
      ]
    },
    {
      "id": "aivo.life.9.travel-rehearsed-route",
      "title": "Direct a rehearsed journey",
      "description": "I can follow my familiar route and use the agreed check-in plan at each end.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.9.travel-rehearsed-route"
      ],
      "prerequisites": [
        "aivo.life.9.handle-missed-bus",
        "aivo.life.9.carry-emergency-card"
      ],
      "evidenceStatements": [
        "In an individually approved journey or clearly labeled simulation, track the rehearsed route, initiate the planned start/end check-ins and use a support contact for a discrepancy; record which assistance was used instead of claiming unsupported independence."
      ]
    },
    // Graph-local entry point: External foundations: aivo.life.8.cook-two-dish-meal and aivo.life.8.full-kitchen-cleanup. Meeting a clock deadline is not a speed assessment; individual assistance and food plans remain in place.
    {
      "id": "aivo.life.9.cook-full-dinner",
      "title": "Coordinate a complete dinner",
      "description": "I can use a written plan to prepare a safe meal and adapt the serving plan when needed.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.9.cook-full-dinner"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Plan and prepare or direct a full accessible dinner from verified recipes, organize ingredients and shared equipment, account for cooking/holding guidance and communicate a revised serving time when preparation changes."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: External foundations: aivo.life.6.follow-label-warnings and aivo.life.3.medicine-safety-rules. This is label literacy for a fictional adult, never a dose recommendation for a grade-9 learner; no ingestion occurs.
    {
      "id": "aivo.life.9.read-otc-label",
      "title": "Interpret a medicine label for a fictional adult",
      "description": "I can find the directions and warnings that determine whether a sample medicine label answers the question.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.9.read-otc-label"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "On a current verified OTC label for an explicitly fictional eligible adult, identify the labeled single amount, interval and daily limit, then flag an age restriction, interaction warning or unclear instruction requiring a pharmacist/clinician instead of extrapolating a dose."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: External foundations: aivo.life.4.weekly-chore-chart and aivo.life.8.full-kitchen-cleanup in k12w2-life-k-8 establish repeated chores and safe cleanup. Preparing a full dinner is not a prerequisite for a cleaning schedule.
    {
      "id": "aivo.life.9.weekly-cleaning-schedule",
      "title": "Maintain a shared cleaning plan",
      "description": "I can agree on recurring cleaning work and use the record to adjust the plan.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.9.weekly-cleaning-schedule"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Create an accessible weekly schedule for supplied shared spaces, negotiate tasks/supports, and carry out or direct the agreed routine across a month with dated completion records and one documented adjustment; label a fictional-record exercise as planning/rehearsal rather than completed monthly practice."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: External foundations: aivo.life.5.organize-digital-files, aivo.life.6.keep-personal-calendar and aivo.life.8.enable-two-factor.
    {
      "id": "aivo.life.9.digital-school-tools",
      "title": "Coordinate accessible school tools",
      "description": "I can keep my work, reminders, and calendar consistent across the devices I use.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.9.digital-school-tools"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "In approved practice accounts, create a calendar item, link a cloud document and set an accessible reminder, then verify the intended sync and sharing audience on a second view without exposing real credentials."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.life.9.review-app-permissions",
      "title": "Match permissions to an app’s job",
      "description": "I can decide which device access a practice app needs and check what changes when I restrict it.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.9.review-app-permissions"
      ],
      "prerequisites": [
        "aivo.life.9.digital-school-tools"
      ],
      "evidenceStatements": [
        "Inspect mock location, camera and contacts permissions, relate each to a stated feature, disable an unnecessary permission in the sandbox and test the intended feature while explaining a trade-off through AAC, text or annotated screenshots."
      ]
    },
    {
      "id": "aivo.life.9.spot-online-money-traps",
      "title": "Check the money behind a digital offer",
      "description": "I can translate an online offer into its real cost and conditions before deciding.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.9.spot-online-money-traps"
      ],
      "prerequisites": [
        "aivo.life.9.digital-school-tools",
        "aivo.life.9.adjust-budget-change"
      ],
      "evidenceStatements": [
        "Compare mock loot-box, virtual-currency and trial offers, convert a stated token price into money, locate renewal/cancellation conditions and identify uncertainty or chance-based cost, then choose a justified decline/check/accept-in-simulation response."
      ]
    },
    {
      "id": "aivo.life.9.adjust-budget-change",
      "title": "Revise a budget after a cost increase",
      "description": "I can change my spending plan so it still fits the money available after an expense rises.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.9.adjust-budget-change"
      ],
      "prerequisites": [
        "aivo.life.9.read-pay-stub"
      ],
      "evidenceStatements": [
        "With fictional income and a monthly budget, apply a specified cost increase, calculate the new gap and propose an affordable revision that accounts for protected essentials and learner-selected priorities through a spreadsheet, AAC or text."
      ]
    },
    {
      "id": "aivo.life.9.banking-app-practice",
      "title": "Navigate a practice banking account",
      "description": "I can check what happened to an account and move a stated amount in the simulator.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.9.banking-app-practice"
      ],
      "prerequisites": [
        "aivo.life.9.read-pay-stub",
        "aivo.life.9.digital-school-tools"
      ],
      "evidenceStatements": [
        "In an offline banking simulation, distinguish available/current balances as defined in the supplied guide, inspect transaction details, transfer a given affordable amount to savings and verify the confirmation and both resulting balances."
      ]
    },
    // Graph-local entry point: External foundations: aivo.life.8.keep-running-balance and aivo.life.7.monthly-budget-allowance; deduction types vary by jurisdiction and employment arrangement.
    {
      "id": "aivo.life.9.read-pay-stub",
      "title": "Explain a sample paycheck",
      "description": "I can connect the earnings and deductions on a pay record with the amount received.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.9.read-pay-stub"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "From a fictional pay stub with a supplied terminology guide, identify gross earnings, each listed withholding/deduction and net pay, verify the arithmetic and flag an unexplained line for the appropriate payroll contact."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: External foundations: aivo.life.3.family-emergency-plan and aivo.life.8.privacy-of-information. Do not collect a learner’s actual medical record or require public disclosure.
    {
      "id": "aivo.life.9.carry-emergency-card",
      "title": "Prepare usable emergency information",
      "description": "I can choose the information a responder or trusted helper would need and keep it accessible.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.9.carry-emergency-card"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Create a fictional or privately held emergency card with verified contacts and only the relevant approved health/support details, choose an accessible secure carrying method and demonstrate updating a changed contact through AAC or text."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.life.9.rehearse-exit-strategies",
      "title": "Prepare an exit from a risky situation",
      "description": "I can choose a way to leave safely and reach my backup contact when pressure increases.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.9.rehearse-exit-strategies"
      ],
      "prerequisites": [
        "aivo.life.9.carry-emergency-card",
        "aivo.life.9.ask-help-public"
      ],
      "evidenceStatements": [
        "In fictional party, vehicle or substance-pressure scenarios, identify the risk, rehearse an accessible exit/contact message and choose a verified transport or safe-waiting alternative without requiring confrontation or reenacting substance use."
      ]
    },
    // Graph-local entry point: External foundations: aivo.life.6.follow-label-warnings and aivo.life.7.workplace-communication; no live unguarded equipment or hazardous exposure is introduced.
    {
      "id": "aivo.life.9.workplace-safety-basics",
      "title": "Recognize a task hazard and stop safely",
      "description": "I can use workplace safety information to decide when to continue, pause, or report a problem.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.9.workplace-safety-basics"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "In a simulated work area, interpret supplied safety signs, identify an absent guard or unsafe setup, stop the affected task and report the specific hazard through AAC, text or speech; resume only under the verified supervisor procedure."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: External foundations: aivo.life.3.identify-store-helpers and aivo.life.8.raise-a-concern. A confident tone or unaided speech is not required.
    {
      "id": "aivo.life.9.ask-help-public",
      "title": "Make a clear public-service request",
      "description": "I can tell the right person what would resolve a practical problem for me.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.9.ask-help-public"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "In a mock wrong-order, directions or out-of-reach-item situation, locate the verified service contact, communicate the specific need through AAC, sign, text or speech and check whether the response resolves it."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.life.9.co-lead-iep",
      "title": "Lead part of a support meeting",
      "description": "I can guide one agenda item so my goal and questions are understood.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.9.co-lead-iep"
      ],
      "prerequisites": [
        "aivo.life.9.ask-help-public",
        "aivo.life.9.explain-iep-504"
      ],
      "evidenceStatements": [
        "For a consented or mock IEP meeting, prepare one agenda item and a learner-chosen goal, introduce it using an accessible format, invite a response and clarify a recorded action or disagreement."
      ]
    },
    {
      "id": "aivo.life.9.explain-iep-504",
      "title": "Distinguish two school support frameworks",
      "description": "I can use a verified guide to explain why different school support plans may be used.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.9.explain-iep-504"
      ],
      "prerequisites": [
        "aivo.life.9.ask-help-public"
      ],
      "evidenceStatements": [
        "Given a current official comparison and fictional eligibility examples, explain IDEA’s eligibility-linked IEP programming and Section 504’s nondiscrimination/FAPE protections, including that Section 504 services can involve special education and related aids; identify overlap and refer an uncertain eligibility decision to the school team."
      ]
    },
    {
      "id": "aivo.life.9.job-sampling-sessions",
      "title": "Compare two supported work trials",
      "description": "I can use experience with different tasks to judge what work fits my interests and access needs.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.9.job-sampling-sessions"
      ],
      "prerequisites": [
        "aivo.life.9.workplace-safety-basics",
        "aivo.life.9.ask-help-public"
      ],
      "evidenceStatements": [
        "Participate in two agreed accessible job-sampling sessions, record actual tasks, interest, quality evidence and support needs, then compare the experiences through AAC, a portfolio or text without equating speed with fit."
      ]
    },
    {
      "id": "aivo.life.9.soft-skills-on-site",
      "title": "Use workable on-site routines",
      "description": "I can communicate and adapt my work plan when a task or feedback changes.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.9.soft-skills-on-site"
      ],
      "prerequisites": [
        "aivo.life.9.job-sampling-sessions"
      ],
      "evidenceStatements": [
        "During an accessible practice work task, use the agreed arrival/readiness plan, check a requested task change, respond to specific feedback by revising or asking a question and document needed support without requiring automatic obedience."
      ]
    },
    {
      "id": "aivo.life.9.starter-resume",
      "title": "Draft an accurate first resume",
      "description": "I can select experience and skills that show what I could contribute to a role.",
      "subject": "life_skills",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.9.starter-resume"
      ],
      "prerequisites": [
        "aivo.life.9.job-sampling-sessions"
      ],
      "evidenceStatements": [
        "Create a readable accessible resume draft from real voluntarily chosen or explicitly fictional experience, connect skills with concrete examples, check dates/contact fields and omit unnecessary sensitive details without inventing credentials."
      ]
    },
    {
      "id": "aivo.life.10.navigate-multi-floor",
      "title": "Find an office in a large building",
      "description": "I can combine directory information and floor numbers to reach the intended room.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.10.navigate-multi-floor"
      ],
      "prerequisites": [
        "aivo.life.9.find-local-services",
        "aivo.life.9.ask-help-public"
      ],
      "evidenceStatements": [
        "On a simulated multi-floor building map, locate the requested suite, select an accessible elevator/route, interpret floor and room signs and use the verified help point if the destination or route is unavailable."
      ]
    },
    {
      "id": "aivo.life.10.plan-unfamiliar-trip",
      "title": "Test a plan for a new destination",
      "description": "I can prepare a new journey with a usable backup and check it through supported practice.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.10.plan-unfamiliar-trip"
      ],
      "prerequisites": [
        "aivo.life.9.travel-rehearsed-route",
        "aivo.life.9.handle-missed-bus"
      ],
      "evidenceStatements": [
        "Build an itinerary from verified or fictional transit information, confirm accessible boarding/arrival details and a backup, then enact the trip in a full simulation or authorized supported outing and review one discrepancy."
      ]
    },
    {
      "id": "aivo.life.10.service-desk-errands",
      "title": "Prepare two service-desk transactions",
      "description": "I can bring the information needed to collect an authorized item or request a return.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.10.service-desk-errands"
      ],
      "prerequisites": [
        "aivo.life.9.ask-help-public",
        "aivo.life.9.read-otc-label"
      ],
      "evidenceStatements": [
        "In separate pharmacy-pickup and retail-return simulations, use fictional authorization/receipt details, state the request, check the provided item or refund terms and refer medication questions to the pharmacist without choosing or changing treatment."
      ]
    },
    {
      "id": "aivo.life.10.book-own-appointment",
      "title": "Arrange an appointment through practice",
      "description": "I can use a prepared message to agree on a suitable time and record what happens next.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.10.book-own-appointment"
      ],
      "prerequisites": [
        "aivo.life.9.find-local-services",
        "aivo.life.9.digital-school-tools"
      ],
      "evidenceStatements": [
        "In a mock call or portal, request an appropriate appointment, compare offered times with transport/access needs, record the confirmed details and identify preparation or cancellation instructions through AAC, sign, text or speech."
      ]
    },
    {
      "id": "aivo.life.10.laundry-care-tags",
      "title": "Use care labels across the laundry process",
      "description": "I can choose treatment, washing, and drying steps that fit the garment’s instructions.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.10.laundry-care-tags"
      ],
      "prerequisites": [
        "aivo.life.9.weekly-cleaning-schedule"
      ],
      "evidenceStatements": [
        "With clean practice garments and verified care-symbol guidance, select a suitable stain-treatment/wash/dry sequence, identify a garment requiring a different method and complete or direct the safe process with agreed support."
      ]
    },
    {
      "id": "aivo.life.10.meals-within-budget",
      "title": "Plan a week of affordable meals",
      "description": "I can connect a meal plan with quantities and prices that fit the supplied budget.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.10.meals-within-budget"
      ],
      "prerequisites": [
        "aivo.life.9.cook-full-dinner",
        "aivo.life.9.adjust-budget-change"
      ],
      "evidenceStatements": [
        "Build a seven-day meal plan from a verified dietary guide and scenario needs, consolidate ingredient quantities against available stock, compare supplied prices and complete a simulated shop that stays within the budget after one substitution."
      ]
    },
    {
      "id": "aivo.life.10.buy-online-safely",
      "title": "Check a practice online order",
      "description": "I can verify the seller and checkout details before confirming a simulated purchase.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.10.buy-online-safely"
      ],
      "prerequisites": [
        "aivo.life.9.spot-online-money-traps",
        "aivo.life.9.review-app-permissions"
      ],
      "evidenceStatements": [
        "In a sandbox store, independently verify the seller, inspect product/return terms and full cost, check the intended payment and delivery fields with dummy data and save the mock confirmation while rejecting a suspicious redirect."
      ]
    },
    {
      "id": "aivo.life.10.clean-public-profiles",
      "title": "Choose the audience for public posts",
      "description": "I can review what a sample profile reveals and decide what I want different audiences to see.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.10.clean-public-profiles"
      ],
      "prerequisites": [
        "aivo.life.9.review-app-permissions",
        "aivo.life.9.digital-school-tools"
      ],
      "evidenceStatements": [
        "Audit a fictional or voluntarily selected profile for disclosed information and intended audiences, justify specific retain/remove/restrict choices and enact the changes in a sandbox, acknowledging that copies may remain elsewhere."
      ]
    },
    {
      "id": "aivo.life.10.set-up-assistive-tech",
      "title": "Configure a useful access feature",
      "description": "I can choose and adjust a device tool that helps me complete a specific task.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.10.set-up-assistive-tech"
      ],
      "prerequisites": [
        "aivo.life.9.digital-school-tools",
        "aivo.life.9.review-app-permissions"
      ],
      "evidenceStatements": [
        "Compare supplied text-to-speech, dictation or magnification options against a learner-chosen barrier, configure an appropriate practice setting, test it on the task and revise one option using accessible feedback."
      ]
    },
    {
      "id": "aivo.life.10.cost-of-living-month",
      "title": "Estimate basic living costs",
      "description": "I can use current evidence to build a realistic monthly cost picture for a stated situation.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.10.cost-of-living-month"
      ],
      "prerequisites": [
        "aivo.life.9.adjust-budget-change",
        "aivo.life.9.find-local-services"
      ],
      "evidenceStatements": [
        "Gather dated local or clearly fictional quotes for housing share, phone, transport and groceries, convert differing billing periods to a comparable month, include supplied recurring charges and identify uncertainty or omitted costs in the total."
      ]
    },
    {
      "id": "aivo.life.10.debit-versus-credit",
      "title": "Explain payment timing and borrowing cost",
      "description": "I can distinguish using money already held from borrowing and calculate a stated credit-cost example.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.10.debit-versus-credit"
      ],
      "prerequisites": [
        "aivo.life.9.banking-app-practice",
        "aivo.life.9.read-pay-stub"
      ],
      "evidenceStatements": [
        "Contrast debit and credit using supplied account terms, then compute the interest on a hypothetical $200 carried balance with the explicitly given rate, period and calculation method, distinguishing this example from a real statement with daily balances, payments or fees."
      ]
    },
    {
      "id": "aivo.life.10.pay-bill-on-time",
      "title": "Schedule and verify a practice bill payment",
      "description": "I can use a due date and processing details to choose a payment date and check the result.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.10.pay-bill-on-time"
      ],
      "prerequisites": [
        "aivo.life.9.banking-app-practice",
        "aivo.life.9.digital-school-tools"
      ],
      "evidenceStatements": [
        "In an offline bill-payment task, verify payee, amount and due date, account for the supplied processing interval and available balance, schedule the dummy payment and record its confirmation/status with a follow-up check."
      ]
    },
    {
      "id": "aivo.life.10.medication-safety-own",
      "title": "Follow a verified medication record",
      "description": "I can use the approved instructions and record what was taken without guessing or sharing.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.10.medication-safety-own"
      ],
      "prerequisites": [
        "aivo.life.9.read-otc-label",
        "aivo.life.9.carry-emergency-card"
      ],
      "evidenceStatements": [
        "With inert training materials and a fictional verified prescription plan, match the designated person, medicine and instructions, refuse a request to share or take another person’s medicine, and log only a simulated administration actually completed; refer an uncertain, missed or possibly duplicate dose to the designated pharmacist/clinician instead of guessing."
      ]
    },
    {
      "id": "aivo.life.10.refuse-pressure-sales",
      "title": "Respond to a pressured offer",
      "description": "I can pause an unwanted sales demand and leave or verify it through a trusted route.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.10.refuse-pressure-sales"
      ],
      "prerequisites": [
        "aivo.life.9.rehearse-exit-strategies",
        "aivo.life.9.spot-online-money-traps"
      ],
      "evidenceStatements": [
        "In fictional in-person sales/scam scenes, identify urgency or secrecy pressure, use a chosen refusal/exit/AAC message and consult an independently verified contact before giving information or money; physical confrontation is unnecessary."
      ]
    },
    {
      "id": "aivo.life.10.transport-safety-habits",
      "title": "Apply a personal travel safety routine",
      "description": "I can check the ride and the safety arrangement before and during travel.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.10.transport-safety-habits"
      ],
      "prerequisites": [
        "aivo.life.9.travel-rehearsed-route",
        "aivo.life.9.carry-emergency-card"
      ],
      "evidenceStatements": [
        "In a travel simulation, select the verified vehicle/driver, use the appropriate restraint or approved wheelchair securement plan, communicate the agreed travel/check-in details and identify an unsafe change requiring help through AAC or text."
      ]
    },
    {
      "id": "aivo.life.10.lead-own-meeting",
      "title": "Guide a person-centered discussion",
      "description": "I can organize a meeting so my priorities shape the agenda and next actions.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.10.lead-own-meeting"
      ],
      "prerequisites": [
        "aivo.life.9.co-lead-iep",
        "aivo.life.9.digital-school-tools"
      ],
      "evidenceStatements": [
        "Prepare accessible materials and a consented guest list for a real or mock support meeting, guide the selected agenda through AAC, text or a chosen partner, request clarification and review the recorded actions against the learner’s expressed choices."
      ]
    },
    {
      "id": "aivo.life.10.request-outside-accommodations",
      "title": "Prepare an accommodation request for a new setting",
      "description": "I can find a setting’s request process and explain the arrangement I need for its task.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.10.request-outside-accommodations"
      ],
      "prerequisites": [
        "aivo.life.9.explain-iep-504",
        "aivo.life.9.ask-help-public"
      ],
      "evidenceStatements": [
        "Using verified job, testing or licensing-provider procedures, identify the correct contact and stated documentation requirements, draft a task-specific request and ask about unclear conditions without assuming a school plan automatically transfers."
      ]
    },
    {
      "id": "aivo.life.10.weigh-advice-decide",
      "title": "Make a decision after considering advice",
      "description": "I can compare other people’s suggestions with my priorities and explain the choice I make.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.10.weigh-advice-decide"
      ],
      "prerequisites": [
        "aivo.life.9.co-lead-iep",
        "aivo.life.9.ask-help-public"
      ],
      "evidenceStatements": [
        "For a learner-chosen or fictional decision, identify advice from two relevant perspectives, compare its evidence and implications with the learner’s goals, state a choice or need for more information and explain one reason through AAC or text."
      ]
    },
    {
      "id": "aivo.life.10.complete-job-application",
      "title": "Prepare accurate application forms",
      "description": "I can transfer the relevant information into different application formats and check what is missing.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.10.complete-job-application"
      ],
      "prerequisites": [
        "aivo.life.9.starter-resume",
        "aivo.life.9.digital-school-tools"
      ],
      "evidenceStatements": [
        "Complete paper and sandbox online applications using supplied fictional or chosen accurate details, check required fields and consistency with the resume, and list references only with their permission or as explicitly fictional practice contacts."
      ]
    },
    {
      "id": "aivo.life.10.school-based-job",
      "title": "Review performance in a supported school role",
      "description": "I can use records and feedback to improve how I carry out an agreed work role.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.10.school-based-job"
      ],
      "prerequisites": [
        "aivo.life.9.soft-skills-on-site",
        "aivo.life.9.workplace-safety-basics"
      ],
      "evidenceStatements": [
        "During an actual supported term-long school role, keep dated attendance/quality records, compare a supervisor’s specific feedback with evidence and choose one support or practice adjustment; distinguish hypothetical-record analysis from completed employment."
      ]
    },
    {
      "id": "aivo.life.10.workplace-problem-solving",
      "title": "Choose a workable response to a job problem",
      "description": "I can explain the problem, check the options, and communicate a next step.",
      "subject": "life_skills",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.10.workplace-problem-solving"
      ],
      "prerequisites": [
        "aivo.life.9.soft-skills-on-site",
        "aivo.life.9.ask-help-public"
      ],
      "evidenceStatements": [
        "In missing-supply, coworker-disagreement and delayed-arrival simulations, identify the relevant constraint, choose a safe policy-consistent response and communicate it through the approved AAC/text/speech channel, including escalation when needed."
      ]
    },
    {
      "id": "aivo.life.11.adult-service-visit",
      "title": "Navigate a practice adult-service visit",
      "description": "I can prepare the information a service desk needs and clarify its next instructions.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.11.adult-service-visit"
      ],
      "prerequisites": [
        "aivo.life.10.service-desk-errands",
        "aivo.life.10.book-own-appointment"
      ],
      "evidenceStatements": [
        "In a bank-teller or clinic check-in simulation, use dummy forms, identify the requested service, answer relevant questions through AAC/text/speech and confirm the next action while withholding unrelated private information."
      ]
    },
    {
      "id": "aivo.life.11.attend-appointment-solo",
      "title": "Direct an appointment journey",
      "description": "I can coordinate the route and appointment details and communicate when the plan changes.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.11.attend-appointment-solo"
      ],
      "prerequisites": [
        "aivo.life.10.book-own-appointment",
        "aivo.life.10.plan-unfamiliar-trip"
      ],
      "evidenceStatements": [
        "For an individually authorized appointment trip or clearly labeled full simulation, arrange accessible transport, allow a realistic arrival margin, check in at the intended destination and contact the service/support person if delayed."
      ]
    },
    {
      "id": "aivo.life.11.compare-commute-options",
      "title": "Compare a regular journey’s options",
      "description": "I can weigh the costs and practical limits of different ways to reach a recurring commitment.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.11.compare-commute-options"
      ],
      "prerequisites": [
        "aivo.life.10.plan-unfamiliar-trip",
        "aivo.life.10.cost-of-living-month"
      ],
      "evidenceStatements": [
        "Compare at least two verified or fictional commute options using total cost, door-to-door time, reliability and accessibility, explain a choice against stated priorities and name a backup for a likely disruption through an accessible table."
      ]
    },
    {
      "id": "aivo.life.11.batch-cook-store",
      "title": "Plan safe meals for several days",
      "description": "I can prepare portions and use the storage plan to keep track of when and how to use them.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.11.batch-cook-store"
      ],
      "prerequisites": [
        "aivo.life.10.meals-within-budget",
        "aivo.life.9.cook-full-dinner"
      ],
      "evidenceStatements": [
        "Follow verified recipes and food-safety guidance to prepare or direct three days of meals, divide them into suitable labeled containers, record preparation/use information and demonstrate the specified cooling, cold-storage and reheating plan with supervision."
      ]
    },
    {
      "id": "aivo.life.11.monthly-deep-clean",
      "title": "Organize a larger cleaning cycle",
      "description": "I can break a monthly cleaning plan into safe tasks and inspect the completed work.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.11.monthly-deep-clean"
      ],
      "prerequisites": [
        "aivo.life.9.weekly-cleaning-schedule",
        "aivo.life.10.laundry-care-tags"
      ],
      "evidenceStatements": [
        "Use a supplied fridge/floor/bathroom checklist to sequence and complete or direct an accessible deep-cleaning session, apply verified safe methods for each surface and inspect the results, recording an unresolved task for help instead of attempting unsafe lifting or chemical use."
      ]
    },
    {
      "id": "aivo.life.11.weekly-med-organizer",
      "title": "Check a simulated medicine organizer",
      "description": "I can use a verified schedule to place training tokens and find a mismatch before the double-check.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.11.weekly-med-organizer"
      ],
      "prerequisites": [
        "aivo.life.10.medication-safety-own"
      ],
      "evidenceStatements": [
        "With inert tokens, dummy labeled bottles and a fictional approved schedule, match each eligible training medicine to the correct day/time compartment, mark any medicine the supplied instructions exclude from organizers and request the designated adult’s final check.",
        "After the designated adult checks the inert training organizer, use the supplied day/time and fictional administration record to select the due compartment, enact its scheduled use and record that completed simulation; stop for clarification if the record suggests a prior dose or any mismatch."
      ]
    },
    {
      "id": "aivo.life.11.compare-news-sources",
      "title": "Examine how two reports frame a story",
      "description": "I can compare the evidence and choices in two reports and question what a feed may emphasize.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.11.compare-news-sources"
      ],
      "prerequisites": [
        "aivo.life.9.digital-school-tools",
        "aivo.life.10.clean-public-profiles"
      ],
      "evidenceStatements": [
        "Compare two supplied reports of the same event for primary evidence, sourcing, omission and framing, distinguish reporting from commentary and use a documented feed example to explain a possible recommendation effect without claiming to know an undisclosed algorithm."
      ]
    },
    {
      "id": "aivo.life.11.manage-adult-portals",
      "title": "Practice secure portal access",
      "description": "I can use a practice service portal and keep its recovery process usable without exposing credentials.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.11.manage-adult-portals"
      ],
      "prerequisites": [
        "aivo.life.9.digital-school-tools",
        "aivo.life.10.set-up-assistive-tech"
      ],
      "evidenceStatements": [
        "In sandbox health, school or bank portal examples, verify the intended service, complete an accessible sign-in/MFA flow, locate a specified record or message feature and document a safe dummy recovery plan before signing out."
      ]
    },
    {
      "id": "aivo.life.11.video-call-etiquette",
      "title": "Prepare an accessible professional video call",
      "description": "I can check the call setup and choose how to communicate and protect my privacy.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.11.video-call-etiquette"
      ],
      "prerequisites": [
        "aivo.life.10.set-up-assistive-tech",
        "aivo.life.10.book-own-appointment"
      ],
      "evidenceStatements": [
        "In a mock interview or telehealth call, verify the invitation, test mic/camera or agreed alternatives, choose captions/AAC and a privacy-appropriate background, then repair one simulated connection or turn-taking difficulty."
      ]
    },
    {
      "id": "aivo.life.11.automate-recurring-bills",
      "title": "Monitor a recurring-payment plan",
      "description": "I can choose reminders or automatic payment settings and verify each expected bill outcome.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.11.automate-recurring-bills"
      ],
      "prerequisites": [
        "aivo.life.10.pay-bill-on-time",
        "aivo.life.9.adjust-budget-change"
      ],
      "evidenceStatements": [
        "In a bill simulator, choose an appropriate reminder/autopay option using supplied terms, plan sufficient funds, inspect each scheduled payment’s actual status and respond to a failed or changed amount rather than assuming automation guarantees payment."
      ]
    },
    {
      "id": "aivo.life.11.compare-credit-offers",
      "title": "Compare borrowing costs on matched terms",
      "description": "I can use the supplied rates, fees, and repayment assumptions to compare two offers fairly.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.11.compare-credit-offers"
      ],
      "prerequisites": [
        "aivo.life.10.debit-versus-credit",
        "aivo.life.10.cost-of-living-month"
      ],
      "evidenceStatements": [
        "For two hypothetical offers with equal borrowed amount and stated one-year payment schedules, calculate total borrowing cost from the supplied APR/interest method and applicable fees, identify any excluded or uncertain charges and explain the cheaper option under those assumptions."
      ]
    },
    {
      "id": "aivo.life.11.month-budget-paycheck",
      "title": "Build a paycheck-based household budget",
      "description": "I can allocate take-home pay across living costs and chosen goals while keeping the total workable.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.11.month-budget-paycheck"
      ],
      "prerequisites": [
        "aivo.life.9.read-pay-stub",
        "aivo.life.10.cost-of-living-month"
      ],
      "evidenceStatements": [
        "Use a fictional net paycheck and stated pay frequency to calculate a comparable monthly amount, budget rent share, food, transport and discretionary choices, and revise an imbalance while showing savings or a stated reserve through an accessible spreadsheet."
      ]
    },
    {
      "id": "aivo.life.11.home-emergency-response",
      "title": "Choose a safe home-emergency action",
      "description": "I can use the hazard-specific plan to leave, seek help, or protect myself in a home emergency.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.11.home-emergency-response"
      ],
      "prerequisites": [
        "aivo.life.9.carry-emergency-card"
      ],
      "evidenceStatements": [
        "In gas-smell, outage and water-leak simulations, apply the verified local protocol, distinguish an immediate evacuation/emergency call from a nonurgent maintenance report, and communicate the location and hazard from a safe place through AAC or speech."
      ]
    },
    {
      "id": "aivo.life.11.match-care-level",
      "title": "Use a verified care-routing guide",
      "description": "I can recognize an urgent warning sign and select the help route the supplied guidance calls for.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.11.match-care-level"
      ],
      "prerequisites": [
        "aivo.life.9.read-otc-label",
        "aivo.life.9.carry-emergency-card"
      ],
      "evidenceStatements": [
        "With age-appropriate fictional health scenarios and a current clinician-approved routing guide, distinguish emergency red flags requiring 911 from examples directed to urgent care, clinic advice or supported self-care, and seek qualified help when the scenario is unclear."
      ]
    },
    {
      "id": "aivo.life.11.outing-safety-plan",
      "title": "Agree on a social-outing support plan",
      "description": "I can prepare contacts, travel, and check-ins that fit the outing and my choices.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.11.outing-safety-plan"
      ],
      "prerequisites": [
        "aivo.life.10.transport-safety-habits",
        "aivo.life.9.rehearse-exit-strategies"
      ],
      "evidenceStatements": [
        "For a fictional or consented outing, choose a trusted contact, accessible transport and backup, agree on check-in arrangements and what to do after a missed check, and decide what location information to share through an accessible plan."
      ]
    },
    {
      "id": "aivo.life.11.advocacy-portfolio",
      "title": "Assemble a practical advocacy record",
      "description": "I can organize the selected information I need to explain my goals and get appropriate support.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.11.advocacy-portfolio"
      ],
      "prerequisites": [
        "aivo.life.10.lead-own-meeting",
        "aivo.life.9.carry-emergency-card"
      ],
      "evidenceStatements": [
        "Build a fictional or privately held accessible portfolio containing a chosen profile, support list, emergency/contact section and relevant goal evidence; label audiences and access controls and retrieve the appropriate section for a mock request."
      ]
    },
    {
      "id": "aivo.life.11.age-of-majority",
      "title": "Identify decision-right changes in context",
      "description": "I can use a verified local guide to explain which rights and responsibilities change at adulthood.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.11.age-of-majority"
      ],
      "prerequisites": [
        "aivo.life.9.explain-iep-504",
        "aivo.life.10.weigh-advice-decide"
      ],
      "evidenceStatements": [
        "From a current jurisdiction-specific transition guide, identify applicable age thresholds and changes in education/health/other decision processes, explain how chosen support can assist without automatically transferring authority, and list a question for a qualified adviser."
      ]
    },
    {
      "id": "aivo.life.11.push-back-provider",
      "title": "Ask a provider for another option",
      "description": "I can explain my concern about a proposed service and request a documented alternative.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.11.push-back-provider"
      ],
      "prerequisites": [
        "aivo.life.10.request-outside-accommodations",
        "aivo.life.10.weigh-advice-decide"
      ],
      "evidenceStatements": [
        "In a service role-play, state the specific concern, ask for alternatives and their reasons in an accessible written format, and identify the verified review/advocacy route if the issue remains unresolved through AAC, text or speech."
      ]
    },
    {
      "id": "aivo.life.11.decision-support-options",
      "title": "Distinguish ways adults receive decision support",
      "description": "I can compare who keeps authority and what help each described arrangement provides.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "transition",
      "universeRefs": [
        "u.life.aivo.transition.11.decision-support-options"
      ],
      "prerequisites": [
        "aivo.life.11.age-of-majority"
      ],
      "evidenceStatements": [
        "Using a verified local plain-language guide, compare independent choice, supported decision-making, a defined power of attorney and court-ordered guardianship for scope, consent, revocability and rights retained, identifying legal questions for qualified advice rather than recommending an arrangement."
      ]
    },
    {
      "id": "aivo.life.11.explore-postsecondary-options",
      "title": "Compare firsthand post-school options",
      "description": "I can use visits and reliable information to judge which next steps fit my goals and supports.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "transition",
      "universeRefs": [
        "u.life.aivo.transition.11.explore-postsecondary-options"
      ],
      "prerequisites": [
        "aivo.life.10.weigh-advice-decide",
        "aivo.life.10.request-outside-accommodations"
      ],
      "evidenceStatements": [
        "Complete at least two consented in-person or substantive accessible virtual visits to selected education, training or supported-work options, record observed activities and verified entry/support conditions, and compare benefits and concerns against learner-selected goals."
      ]
    },
    {
      "id": "aivo.life.11.gather-id-documents",
      "title": "Plan access to required identity documents",
      "description": "I can check a document requirement and work out the official steps for anything missing.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "transition",
      "universeRefs": [
        "u.life.aivo.transition.11.gather-id-documents"
      ],
      "prerequisites": [
        "aivo.life.9.find-local-services",
        "aivo.life.11.advocacy-portfolio"
      ],
      "evidenceStatements": [
        "Using a fictional or privately checked document inventory, compare requirements for a stated purpose, identify a missing ID/birth/eligibility document and find its official issuer, application route and support needs without storing actual numbers in the assessment."
      ]
    },
    {
      "id": "aivo.life.11.link-work-to-goals",
      "title": "Connect work experience with transition goals",
      "description": "I can use evidence from work to decide what my next learning or support step should be.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "transition",
      "universeRefs": [
        "u.life.aivo.transition.11.link-work-to-goals"
      ],
      "prerequisites": [
        "aivo.life.10.school-based-job",
        "aivo.life.11.explore-postsecondary-options"
      ],
      "evidenceStatements": [
        "Compare selected actual or clearly fictional work records with a post-school goal, identify a demonstrated capability and an unmet task/training/access requirement, and add a concrete next action to the transition plan through AAC or text."
      ]
    },
    {
      "id": "aivo.life.11.internship-goals",
      "title": "Review progress in a supported placement",
      "description": "I can use agreed work goals and feedback to adjust my contribution during a placement.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.11.internship-goals"
      ],
      "prerequisites": [
        "aivo.life.10.school-based-job",
        "aivo.life.10.workplace-problem-solving"
      ],
      "evidenceStatements": [
        "In an authorized accessible work experience over its agreed term, collect dated evidence against specific task/quality goals, review supervisor and learner perspectives and implement one support or practice adjustment, labeling simulated evidence separately."
      ]
    },
    {
      "id": "aivo.life.11.mock-interview-unfamiliar",
      "title": "Communicate with a new interviewer",
      "description": "I can use prepared examples and a useful question in an interview with someone new to me.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.11.mock-interview-unfamiliar"
      ],
      "prerequisites": [
        "aivo.life.9.starter-resume",
        "aivo.life.11.video-call-etiquette"
      ],
      "evidenceStatements": [
        "In a consented safeguarded mock interview with an unfamiliar adult, answer role-related questions through AAC, text, sign or speech, use a relevant prepared example and ask one question about the role or support process with sufficient processing time."
      ]
    },
    {
      "id": "aivo.life.11.use-job-accommodations",
      "title": "Evaluate a work accommodation in practice",
      "description": "I can request an arrangement, try it on the task, and explain how well it helps.",
      "subject": "life_skills",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.11.use-job-accommodations"
      ],
      "prerequisites": [
        "aivo.life.10.request-outside-accommodations",
        "aivo.life.10.workplace-problem-solving"
      ],
      "evidenceStatements": [
        "At an authorized work site or labeled simulation, request a specific task-related support through the verified process, use it in the activity and compare quality/access evidence before and after, proposing an adjustment when needed."
      ]
    },
    {
      "id": "aivo.life.12.commute-two-weeks",
      "title": "Review a sustained commute plan",
      "description": "I can direct my regular journeys and use the record to improve how I handle disruptions.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.12.commute-two-weeks"
      ],
      "prerequisites": [
        "aivo.life.11.compare-commute-options",
        "aivo.life.11.attend-appointment-solo"
      ],
      "evidenceStatements": [
        "Across two weeks of individually authorized trips to a role/program site, record planned/actual routes and support used, handle a delay through the agreed backup procedure and review one improvement; a simulation establishes rehearsal only."
      ]
    },
    {
      "id": "aivo.life.12.personal-community-directory",
      "title": "Maintain a useful service directory",
      "description": "I can keep the local contacts and access information I would need easy to find and current.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.12.personal-community-directory"
      ],
      "prerequisites": [
        "aivo.life.9.find-local-services",
        "aivo.life.11.advocacy-portfolio"
      ],
      "evidenceStatements": [
        "Build an accessible directory of verified or fictional bank, clinic, shop and transit contacts, record dated hours and access arrangements, retrieve the correct entry for a scenario and update one changed listing."
      ]
    },
    {
      "id": "aivo.life.12.use-membership-independently",
      "title": "Manage a community membership process",
      "description": "I can choose a suitable membership and use its booking or entry steps with the support I need.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.12.use-membership-independently"
      ],
      "prerequisites": [
        "aivo.life.11.adult-service-visit",
        "aivo.life.12.personal-community-directory"
      ],
      "evidenceStatements": [
        "In an authorized membership experience or full sandbox simulation, compare eligibility, cost, cancellation and access terms, complete the permitted registration steps and use a booking/entry function, accurately recording whether a real membership was created."
      ]
    },
    {
      "id": "aivo.life.12.home-maintenance-log",
      "title": "Track a household maintenance need",
      "description": "I can record a small maintenance task and choose the safe permitted response.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.12.home-maintenance-log"
      ],
      "prerequisites": [
        "aivo.life.11.home-emergency-response",
        "aivo.life.11.monthly-deep-clean"
      ],
      "evidenceStatements": [
        "On a deenergized training model and fictional tenancy plan, log a bulb or tripped-breaker issue, follow the supplied authorized low-risk inspection/demo steps and prepare a repair report; refer repeated trips, damage or uncertain electrical work to qualified help."
      ]
    },
    {
      "id": "aivo.life.12.judge-food-safety",
      "title": "Use storage evidence to decide about food",
      "description": "I can check the handling history and verified guidance before deciding whether food should be kept.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.12.judge-food-safety"
      ],
      "prerequisites": [
        "aivo.life.11.batch-cook-store",
        "aivo.life.10.meals-within-budget"
      ],
      "evidenceStatements": [
        "For labeled fictional food cases, compare storage temperature/time, preparation history, date meaning and visible spoilage with current food-safety guidance, choose keep/discard/seek-advice and explain why normal smell or appearance cannot establish safety."
      ]
    },
    {
      "id": "aivo.life.12.run-week-household",
      "title": "Coordinate a week of household routines",
      "description": "I can use my own system to manage recurring home tasks and revise it when something is missed.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.12.run-week-household"
      ],
      "prerequisites": [
        "aivo.life.11.batch-cook-store",
        "aivo.life.10.laundry-care-tags",
        "aivo.life.11.monthly-deep-clean"
      ],
      "evidenceStatements": [
        "Plan an accessible week of meals, laundry and cleaning, carry out or direct the agreed tasks with dated records, check one unmet task and revise the support or sequence; use a labeled simulation if actual household practice is unavailable."
      ]
    },
    {
      "id": "aivo.life.12.organize-digital-records",
      "title": "Protect and retrieve important digital records",
      "description": "I can use appropriate secure storage so I can find a needed document without exposing it.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.12.organize-digital-records"
      ],
      "prerequisites": [
        "aivo.life.11.manage-adult-portals",
        "aivo.life.11.gather-id-documents"
      ],
      "evidenceStatements": [
        "Organize dummy identity and service documents in a protected folder structure, keep dummy credentials in an appropriate practice password manager, make a secure backup and verify retrieval/restoration of a specified file through accessible controls."
      ]
    },
    {
      "id": "aivo.life.12.set-tech-boundaries",
      "title": "Configure a workable device-use plan",
      "description": "I can choose notification and use settings that support my routines without blocking needed access.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.12.set-tech-boundaries"
      ],
      "prerequisites": [
        "aivo.life.10.set-up-assistive-tech",
        "aivo.life.9.digital-school-tools"
      ],
      "evidenceStatements": [
        "Create a chosen sleep/work/travel device plan, configure sandbox focus and notification settings, test an essential contact/AAC exception and review a sample use record; for driving scenarios, follow verified no-distraction rules and safe-stop procedures."
      ]
    },
    {
      "id": "aivo.life.12.use-ai-tools-carefully",
      "title": "Check what goes into and comes from an AI tool",
      "description": "I can protect sensitive information and test an AI response against evidence before relying on it.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.12.use-ai-tools-carefully"
      ],
      "prerequisites": [
        "aivo.life.11.compare-news-sources",
        "aivo.life.12.organize-digital-records"
      ],
      "evidenceStatements": [
        "In a sandbox prompt/output task, remove unnecessary private or confidential details, identify a claim requiring verification, check it against a relevant reliable source and revise or reject an unsupported answer while identifying remaining uncertainty."
      ]
    },
    {
      "id": "aivo.life.12.emergency-savings-plan",
      "title": "Build a feasible savings-buffer plan",
      "description": "I can use a month’s essential costs to set a savings target and choose affordable contributions.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.12.emergency-savings-plan"
      ],
      "prerequisites": [
        "aivo.life.11.month-budget-paycheck",
        "aivo.life.9.adjust-budget-change"
      ],
      "evidenceStatements": [
        "Calculate one month of specified essential expenses from a fictional budget, compare a proposed monthly saving amount with available income and plan review points and an adjustment for a new cost; identify any benefits-resource-rule question for qualified advice."
      ]
    },
    {
      "id": "aivo.life.12.manage-account-term",
      "title": "Reconcile an account over several months",
      "description": "I can use statements and my register to check that the recorded activity agrees.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.12.manage-account-term"
      ],
      "prerequisites": [
        "aivo.life.9.banking-app-practice",
        "aivo.life.11.automate-recurring-bills"
      ],
      "evidenceStatements": [
        "Maintain a term’s practice checking register or voluntary protected record, reconcile each monthly statement including pending items and supplied fees, investigate a discrepancy through the verified route and record its resolution without exposing real credentials."
      ]
    },
    {
      "id": "aivo.life.12.practice-tax-return",
      "title": "Complete a constrained tax-form exercise",
      "description": "I can use the specified year’s official instructions to transfer and check a simple fictional return.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.12.practice-tax-return"
      ],
      "prerequisites": [
        "aivo.life.9.read-pay-stub",
        "aivo.life.11.month-budget-paycheck"
      ],
      "evidenceStatements": [
        "For an explicitly fictional single-filer case with one W-2 and all needed age/dependency facts supplied, follow the matching year’s official federal form instructions, enter the required amounts, apply the provided applicable tables and check the arithmetic without filing."
      ]
    },
    {
      "id": "aivo.life.12.authority-interaction-scripts",
      "title": "Rehearse an accessible authority interaction",
      "description": "I can communicate a clear response and request support using a verified local safety plan.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.12.authority-interaction-scripts"
      ],
      "prerequisites": [
        "aivo.life.9.carry-emergency-card",
        "aivo.life.11.push-back-provider"
      ],
      "evidenceStatements": [
        "In a safeguarded police/security role-play based on jurisdiction-specific guidance, use the planned concise AAC/text/speech responses, communicate an access need, identify the supplied rule about any ID request and ask for a support person when permitted."
      ]
    },
    {
      "id": "aivo.life.12.home-safety-walkthrough",
      "title": "Identify and route household hazards",
      "description": "I can inspect a practice living space and decide which problems I can safely address or report.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.12.home-safety-walkthrough"
      ],
      "prerequisites": [
        "aivo.life.11.home-emergency-response",
        "aivo.life.12.home-maintenance-log"
      ],
      "evidenceStatements": [
        "Use a verified checklist in a model or consented accessible space to identify blocked exits, trip hazards and unsafe cords, correct a permitted low-risk issue or direct assistance, and report a hazard needing qualified repair through AAC or text."
      ]
    },
    {
      "id": "aivo.life.12.independent-living-safety-plan",
      "title": "Prepare a personal living-safety plan",
      "description": "I can choose routines and contacts that support the way I want to live.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.12.independent-living-safety-plan"
      ],
      "prerequisites": [
        "aivo.life.11.outing-safety-plan",
        "aivo.life.12.home-safety-walkthrough",
        "aivo.life.12.personal-community-directory"
      ],
      "evidenceStatements": [
        "Build a fictional or privately held plan for contacts, visitors, entry access, daily check-ins and emergency responses, test it against two scenarios and revise a gap while identifying which supports must remain available."
      ]
    },
    {
      "id": "aivo.life.12.direct-transition-talk",
      "title": "Lead a discussion of future supports",
      "description": "I can explain my preferences and guide the conversation toward choices I understand.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.12.direct-transition-talk"
      ],
      "prerequisites": [
        "aivo.life.10.lead-own-meeting",
        "aivo.life.11.explore-postsecondary-options"
      ],
      "evidenceStatements": [
        "In a real consented or mock transition meeting, present living, work and support preferences in an accessible format, ask for alternatives or clarification and check the recorded actions against the learner’s stated choices."
      ]
    },
    {
      "id": "aivo.life.12.explain-needs-solo",
      "title": "Initiate a support discussion with a new contact",
      "description": "I can explain what helps me do the task and ask for the arrangement I need.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.12.explain-needs-solo"
      ],
      "prerequisites": [
        "aivo.life.10.request-outside-accommodations",
        "aivo.life.11.use-job-accommodations"
      ],
      "evidenceStatements": [
        "In a safeguarded new-employer/instructor role-play, the learner initiates an AAC/text/sign/speech explanation of a task barrier and specific support, answers or seeks clarification and chooses whether a communication partner or advocate is wanted."
      ]
    },
    {
      "id": "aivo.life.12.find-advocacy-groups",
      "title": "Locate a suitable advocacy or peer group",
      "description": "I can compare groups’ purposes and access arrangements to decide how I might contact one.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.12.find-advocacy-groups"
      ],
      "prerequisites": [
        "aivo.life.12.personal-community-directory",
        "aivo.life.11.advocacy-portfolio"
      ],
      "evidenceStatements": [
        "Find two verified or fictional self-advocacy/peer groups, compare mission, participation requirements, costs, privacy and accessibility, and draft a contact/joining question for a learner-selected option without sending it."
      ]
    },
    {
      "id": "aivo.life.12.apply-postsecondary",
      "title": "Prepare a complete post-school application",
      "description": "I can organize the required materials and check each step against the chosen option’s process.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "transition",
      "universeRefs": [
        "u.life.aivo.transition.12.apply-postsecondary"
      ],
      "prerequisites": [
        "aivo.life.11.explore-postsecondary-options",
        "aivo.life.11.gather-id-documents",
        "aivo.life.10.complete-job-application"
      ],
      "evidenceStatements": [
        "Using a verified chosen-option checklist and dummy or consented records, prepare the application, track deadlines and required documents, check completeness/access needs and rehearse submission; a real submission is recorded only when separately authorized and actually completed."
      ]
    },
    {
      "id": "aivo.life.12.benefits-awareness",
      "title": "Distinguish major support programs",
      "description": "I can use official information to explain what a program is for and where to ask about eligibility.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "transition",
      "universeRefs": [
        "u.life.aivo.transition.12.benefits-awareness"
      ],
      "prerequisites": [
        "aivo.life.9.find-local-services",
        "aivo.life.11.age-of-majority"
      ],
      "evidenceStatements": [
        "From dated official sources, distinguish SSI cash support subject to eligibility rules, Medicaid health coverage and state vocational-rehabilitation employment services, identify the responsible contact and flag an unanswered eligibility/resource question for qualified help."
      ]
    },
    {
      "id": "aivo.life.12.independent-living-trial",
      "title": "Review a supported living trial",
      "description": "I can use a planned experience to find which routines and supports make living tasks workable.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "transition",
      "universeRefs": [
        "u.life.aivo.transition.12.independent-living-trial"
      ],
      "prerequisites": [
        "aivo.life.12.run-week-household",
        "aivo.life.12.independent-living-safety-plan"
      ],
      "evidenceStatements": [
        "In an individually approved day-long or overnight trial with consent, supervision and access supports, record how meals, travel, care and safety routines went, review needed help and revise the plan; label a shorter simulation as rehearsal only."
      ]
    },
    {
      "id": "aivo.life.12.state-goals-meeting",
      "title": "State concrete post-school goals",
      "description": "I can describe what I want for living, learning, and work and explain the next steps I choose.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "transition",
      "universeRefs": [
        "u.life.aivo.transition.12.state-goals-meeting"
      ],
      "prerequisites": [
        "aivo.life.11.link-work-to-goals",
        "aivo.life.12.direct-transition-talk"
      ],
      "evidenceStatements": [
        "Present learner-selected post-school goals in three areas, connect each with a specific next action and support question, and respond to a proposed revision by accepting, changing or declining it through AAC, text, sign or speech."
      ]
    },
    {
      "id": "aivo.life.12.hold-position-semester",
      "title": "Sustain a supported work or volunteer role",
      "description": "I can use feedback and my support plan to meet the agreed responsibilities of a continuing role.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.12.hold-position-semester"
      ],
      "prerequisites": [
        "aivo.life.11.internship-goals",
        "aivo.life.11.use-job-accommodations"
      ],
      "evidenceStatements": [
        "Across an actual authorized semester-long paid or volunteer placement, collect dated attendance, task-quality and support records, address a documented barrier and review progress with the learner and supervisor; simulations are not credited as a completed semester."
      ]
    },
    {
      "id": "aivo.life.12.maintain-work-portfolio",
      "title": "Keep a current evidence-based work portfolio",
      "description": "I can update the records that show my experience and make them ready for the intended audience.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.12.maintain-work-portfolio"
      ],
      "prerequisites": [
        "aivo.life.9.starter-resume",
        "aivo.life.11.internship-goals"
      ],
      "evidenceStatements": [
        "Assemble an accessible current resume, consented references, authentic or explicitly fictional certificates and work evaluations, check dates/claims and select an audience-appropriate subset without including unnecessary private records."
      ]
    },
    {
      "id": "aivo.life.12.manage-work-logistics",
      "title": "Coordinate work hours and schedule changes",
      "description": "I can use the work schedule and records to communicate an accurate availability or hours update.",
      "subject": "life_skills",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.12.manage-work-logistics"
      ],
      "prerequisites": [
        "aivo.life.10.workplace-problem-solving",
        "aivo.life.11.month-budget-paycheck"
      ],
      "evidenceStatements": [
        "Interpret a supplied shift schedule, record fictional or voluntarily selected hours including stated break rules, compare the total with the record and prepare a shift-change request through the verified channel with adequate planning time."
      ]
    },
  ],
};
