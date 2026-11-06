import type { SkillGraph } from "../types.js";

/**
 * C3 Framework — Social Studies, High School (Grades 9–12).
 * Source: NCSS College, Career, and Civic Life (C3) Framework (2013).
 *
 * AI-DRAFT — anchored to C3 indicator codes for grades 9–12 across the
 * four dimensions (Questions → Disciplinary Concepts → Sources →
 * Communication) and the four disciplines (History, Civics, Geography,
 * Economics). NOT YET reviewed by a credentialed secondary
 * social-studies curriculum designer; runtime should treat skills as
 * `scaffold` quality (see `chrono.coverageMatrix`) until SME sign-off.
 *
 * Covers the typical HS sequence: World History (grade 9–10), US
 * History (10–11), Civics / Government (11–12), Economics (12).
 * Prerequisites are within this graph.
 */
export const c3SocialStudies9To12: SkillGraph = {
  id: "c3-social-studies-9-12",
  title: "Social Studies & History — Grades 9–12 (C3 HS, AI-draft)",
  version: "1.0.0",
  source: "NCSS C3 Framework for Social Studies State Standards (2013), grades 9–12 indicators",
  framework: "C3",
  subject: "social_studies",
  gradeBand: "9",
  skills: [
    // ---- Dimension 1: Inquiry ----
    {
      id: "c3.9-12.D1.Q1",
      title: "Frame a compelling, supporting-question pair",
      description:
        "I can write a compelling question with the supporting questions I need to answer it.",
      subject: "social_studies",
      gradeBand: "9",
      frameworkRefs: [{ framework: "C3", code: "D1.1.9-12" }],
      prerequisites: [],
    },

    // ---- Dimension 2: History (World, then US) ----
    {
      id: "c3.9-12.D2.His.14",
      title: "Analyze multiple causes of a historical development",
      description:
        "I can analyze how multiple causes — political, economic, social, technological — combine to produce a historical event.",
      subject: "social_studies",
      gradeBand: "9",
      frameworkRefs: [{ framework: "C3", code: "D2.His.14.9-12" }],
      prerequisites: ["c3.9-12.D1.Q1"],
      subDomain: "history",
      universeRefs: ["u.social-studies.c3.d2-his-14-9-12"],
      evidenceStatements: [
        "Builds a sourced causal map for a historical event with political, economic, social, or technological conditions linked by explicit mechanisms.",
        "Uses evidence to compare the contributions and interactions of multiple causes, distinguishing a supported explanation from a simple list of preceding events.",
      ],
      // Evidence stays within the original description. The missing universe scope is supplied by
      // c3.9-12.D2.His.14.effects in the draft Wave-2 graph; see scope_conflict in the SME sheet.
    },
    {
      id: "c3.9-12.D2.His.5",
      title: "Analyze how historical context shapes a source",
      description:
        "I can analyze how a source's historical context shapes the author's perspective and purpose.",
      subject: "social_studies",
      gradeBand: "10",
      frameworkRefs: [{ framework: "C3", code: "D2.His.5.9-12" }],
      prerequisites: ["c3.9-12.D2.His.14"],
      subDomain: "history",
      universeRefs: ["u.social-studies.c3.d2-his-5-9-12"],
      evidenceStatements: [
        "Uses the source maker's documented circumstances and the conditions of production to explain a specific choice of viewpoint or emphasis in the source.",
        "Connects the source's purpose with textual or other evidence and qualifies the analysis where the author's motive or context is not established.",
      ],
      // Evidence stays within the original description. The missing universe scope is supplied by
      // c3.9-12.D2.His.5.continuing-perspectives in the draft Wave-2 graph; see scope_conflict in
      // the SME sheet.
    },
    {
      id: "c3.9-12.D2.His.16",
      title: "Construct historical argument with competing interpretations",
      description:
        "I can construct a historical argument that addresses competing interpretations and uses evidence.",
      subject: "social_studies",
      gradeBand: "11",
      frameworkRefs: [{ framework: "C3", code: "D2.His.16.9-12" }],
      prerequisites: ["c3.9-12.D2.His.5"],
      subDomain: "history",
      universeRefs: ["u.social-studies.c3.d2-his-16-9-12"],
      evidenceStatements: [
        "Develops a historical argument by integrating relevant evidence from multiple identified sources and addressing an accurately represented competing interpretation.",
        "Explains how the evidence supports the central claim, deals with a consequential counterexample or source limitation, and qualifies the conclusion accordingly.",
      ],
    },

    // ---- Dimension 2: Civics ----
    {
      id: "c3.9-12.D2.Civ.5",
      title: "Evaluate citizens' and institutions' effectiveness",
      description:
        "I can evaluate how citizens and institutions address social and political problems at different levels.",
      subject: "social_studies",
      gradeBand: "11",
      frameworkRefs: [{ framework: "C3", code: "D2.Civ.5.9-12" }],
      prerequisites: ["c3.9-12.D1.Q1"],
      subDomain: "civics",
      universeRefs: ["u.social-studies.c3.d2-civ-5-9-12"],
      evidenceStatements: [
        "Compares documented citizen and institutional responses to social or political problems at more than one level, identifying their stated objectives and observable outcomes.",
        "Uses explicit effectiveness criteria to judge the responses, distinguishing participation or activity counts from demonstrated progress on the problems and noting an attribution limit.",
      ],
    },
    {
      id: "c3.9-12.D2.Civ.8",
      title: "Evaluate social and political systems for liberty and equality",
      description: "I can evaluate how social and political systems balance liberty and equality.",
      subject: "social_studies",
      gradeBand: "12",
      frameworkRefs: [{ framework: "C3", code: "D2.Civ.8.9-12" }],
      prerequisites: ["c3.9-12.D2.Civ.5"],
      subDomain: "civics",
      universeRefs: ["u.social-studies.c3.d2-civ-8-9-12"],
      evidenceStatements: [
        "Uses documented institutional cases to identify protections or restrictions relevant to defined measures of liberty and equality.",
        "Evaluates a supported tradeoff or alignment between the two principles and explains whose freedom or equal treatment is affected through a reasoned comparison.",
      ],
      // Evidence stays within the original description. The missing universe scope is supplied by
      // c3.9-12.D2.Civ.8.civic-principles in the draft Wave-2 graph; see scope_conflict in the SME
      // sheet.
    },
    {
      id: "c3.9-12.D2.Civ.13",
      title: "Evaluate public policies with evidence",
      description:
        "I can evaluate public policies in terms of their intended and unintended outcomes.",
      subject: "social_studies",
      gradeBand: "12",
      frameworkRefs: [{ framework: "C3", code: "D2.Civ.13.9-12" }],
      prerequisites: ["c3.9-12.D2.Civ.8"],
      subDomain: "civics",
      universeRefs: ["u.social-studies.c3.d2-civ-13-9-12"],
      evidenceStatements: [
        "Identifies a public policy's stated objective and compares it with documented results using a relevant outcome measure and time frame.",
        "Examines a supported unintended consequence and its affected groups, weighing the combined findings while distinguishing causal evidence from a coincident change.",
      ],
    },

    // ---- Dimension 2: Geography ----
    {
      id: "c3.9-12.D2.Geo.2",
      title: "Use maps and spatial data to analyze a place",
      description:
        "I can use maps and spatial data to analyze the human and physical features of a place.",
      subject: "social_studies",
      gradeBand: "9",
      frameworkRefs: [{ framework: "C3", code: "D2.Geo.2.9-12" }],
      prerequisites: [],
      subDomain: "geography-in-social-studies",
      universeRefs: ["u.social-studies.c3.d2-geo-2-9-12"],
      evidenceStatements: [
        "Uses a map and compatible spatial data to locate and characterize human-built and physical features of a selected place, documenting the key, scale, and source.",
        "Analyzes a supported relationship or pattern among those features and identifies a limitation of the representation through an annotated map, table, text, or AAC.",
      ],
      // Graph-local HS geography start: representation and place-feature work is developed by
      // c3.6.D2.Geo.1 and c3.6.D2.Geo.2 in the separate Wave-1 graph.
      entryPoint: true,
      // Evidence stays within the original description. The missing universe scope is supplied by
      // c3.9-12.D2.Geo.2.spatial-dynamics in the draft Wave-2 graph; see scope_conflict in the SME
      // sheet.
    },
    {
      id: "c3.9-12.D2.Geo.10",
      title: "Evaluate how geographic factors shape policy",
      description:
        "I can evaluate how environmental, cultural, and economic factors shape public policy decisions.",
      subject: "social_studies",
      gradeBand: "11",
      frameworkRefs: [{ framework: "C3", code: "D2.Geo.10.9-12" }],
      prerequisites: ["c3.9-12.D2.Geo.2"],
    },

    // ---- Dimension 2: Economics ----
    {
      id: "c3.9-12.D2.Eco.1",
      title: "Analyze how incentives drive economic choices",
      description:
        "I can analyze how incentives influence the choices of individuals, businesses, and governments.",
      subject: "social_studies",
      gradeBand: "10",
      frameworkRefs: [{ framework: "C3", code: "D2.Eco.1.9-12" }],
      prerequisites: [],
      subDomain: "economics",
      universeRefs: ["u.social-studies.c3.d2-eco-1-9-12"],
      evidenceStatements: [
        "Identifies the rewards, penalties, or other incentives facing an individual, a business, and a government actor in supplied economic cases.",
        "Traces how a changed incentive could alter each actor's choice, checks the reasoning against the case evidence or model, and identifies a relevant constraint.",
      ],
      // Graph-local HS economics start: opportunity-cost and incentive reasoning is developed by
      // c3.6.D2.Eco.1 in the separate Wave-1 graph.
      entryPoint: true,
      // Evidence stays within the original description. The missing universe scope is supplied by
      // c3.9-12.D2.Eco.1.policy-distribution in the draft Wave-2 graph; see scope_conflict in the
      // SME sheet.
    },
    {
      id: "c3.9-12.D2.Eco.5",
      title: "Explain how monetary and fiscal policy affect the economy",
      description:
        "I can explain how government spending, taxes, and central-bank decisions affect employment and prices.",
      subject: "social_studies",
      gradeBand: "12",
      frameworkRefs: [{ framework: "C3", code: "D2.Eco.5.9-12" }],
      prerequisites: ["c3.9-12.D2.Eco.1"],
    },
    {
      id: "c3.9-12.D2.Eco.15",
      title: "Analyze how trade and finance shape the global economy",
      description:
        "I can analyze how international trade and financial flows shape national and global economies.",
      subject: "social_studies",
      gradeBand: "12",
      frameworkRefs: [{ framework: "C3", code: "D2.Eco.15.9-12" }],
      prerequisites: ["c3.9-12.D2.Eco.5"],
      subDomain: "economics",
      universeRefs: ["u.social-studies.c3.d2-eco-15-9-12"],
      evidenceStatements: [
        "Uses dated trade and financial-flow records to trace connections between national economies, distinguishing the type, direction, and measure of each flow.",
        "Analyzes how the documented flows contribute to a national or global economic outcome, explaining a mechanism and an alternative influence or measurement limit.",
      ],
      // Evidence stays within the original description. The missing universe scope is supplied by
      // c3.9-12.D2.Eco.15.globalization-consequences in the draft Wave-2 graph; see scope_conflict
      // in the SME sheet.
    },

    // ---- Dimension 3: Evidence ----
    {
      id: "c3.9-12.D3.Src.2",
      title: "Evaluate credibility of sources",
      description: "I can evaluate sources by their origins, authority, and intended audience.",
      subject: "social_studies",
      gradeBand: "10",
      frameworkRefs: [{ framework: "C3", code: "D3.2.9-12" }],
      prerequisites: ["c3.9-12.D1.Q1"],
      subDomain: "inquiry-and-sources",
      universeRefs: ["u.social-studies.c3.d3-2-9-12"],
      evidenceStatements: [
        "Investigates a source's origin, relevant authority, and intended audience using provenance and contextual evidence rather than appearance alone.",
        "Uses those findings to justify the credibility and limits of the source for a stated question, identifying a claim that needs corroboration.",
      ],
      // Evidence stays within the original description. The missing universe scope is supplied by
      // c3.9-12.D3.Src.2.expert-appraisal in the draft Wave-2 graph; see scope_conflict in the SME
      // sheet.
    },
    {
      id: "c3.9-12.D3.Evi.3",
      title: "Refine claims using evidence from multiple sources",
      description:
        "I can refine claims and counterclaims using evidence from multiple sources, attending to gaps and contradictions.",
      subject: "social_studies",
      gradeBand: "11",
      frameworkRefs: [{ framework: "C3", code: "D3.3.9-12" }],
      prerequisites: ["c3.9-12.D3.Src.2"],
      subDomain: "inquiry-and-sources",
      universeRefs: ["u.social-studies.c3.d3-3-9-12"],
      evidenceStatements: [
        "Builds evidence-to-claim links from substantive passages or records across multiple sources, preserving the source context and distinguishing direct support from inference.",
        "Given a multi-source case containing a genuine evidentiary inconsistency, marks the conflicting records, explains the conflict's significance, and revises or strengthens a claim or counterclaim while retaining relevant gaps and limits.",
      ],
    },

    // ---- Dimension 4: Communicating & taking action ----
    {
      id: "c3.9-12.D4.Com.3",
      title: "Construct an argument with precise claims",
      description:
        "I can construct an argument with precise claims and pertinent evidence appropriate for the audience.",
      subject: "social_studies",
      gradeBand: "11",
      frameworkRefs: [{ framework: "C3", code: "D4.3.9-12" }],
      prerequisites: ["c3.9-12.D3.Evi.3", "c3.9-12.D2.His.16"],
      subDomain: "inquiry-and-sources",
      universeRefs: ["u.social-studies.c3.d4-3-9-12"],
      evidenceStatements: [
        "Constructs an argument with clearly bounded claims and relevant evidence selected for a defined audience's knowledge and purpose.",
        "Checks the reasoning, precision, and audience fit, then makes a justified revision while retaining accurate source attribution and an important qualification.",
      ],
      // Evidence stays within the original description. The missing universe scope is supplied by
      // c3.9-12.D4.Com.3.audience-venues in the draft Wave-2 graph; see scope_conflict in the SME
      // sheet.
    },
    {
      id: "c3.9-12.D4.Act.7",
      title: "Take informed civic action",
      description: "I can identify and plan civic actions to address a problem I have researched.",
      subject: "social_studies",
      gradeBand: "12",
      frameworkRefs: [{ framework: "C3", code: "D4.7.9-12" }],
      prerequisites: ["c3.9-12.D4.Com.3", "c3.9-12.D2.Civ.13"],
      subDomain: "inquiry-and-sources",
      universeRefs: ["u.social-studies.c3.d4-7-9-12"],
      evidenceStatements: [
        "Connects findings from a researched public problem with feasible civic actions and identifies an appropriate decision-maker or setting for the actions.",
        "Plans a selected action with steps, roles, required resources or permissions, and an outcome check, using accessible text, a diagram, signs, or AAC.",
      ],
      // Evidence stays within the original description. The missing universe scope is supplied by
      // c3.9-12.D4.Act.7.action-options in the draft Wave-2 graph; see scope_conflict in the SME
      // sheet.
    },
  ],
};
