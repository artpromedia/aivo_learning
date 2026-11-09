import { CHRONO_CIVIC_CASE_TOPICS } from "./chrono-civic-case-topics.js";
import { CHRONO_CIVIC_ADVANCED_TOPICS } from "./chrono-civic-advanced-topics.js";
import { CHRONO_ECONOMIC_CASE_TOPICS } from "./chrono-economic-case-topics.js";
import { CHRONO_ECONOMIC_NUMBER_TOPICS } from "./chrono-economic-number-topics.js";
import { CHRONO_ECONOMIC_SOURCE_TOPICS } from "./chrono-economic-source-topics.js";
import { CHRONO_PATHWAY_CASE_TOPIC } from "./chrono-pathway-case-topic.js";
import type { ChronoCaseExample } from "./chrono-case-reasoning.js";

export const CHRONO_CASE_TOPICS: Readonly<Record<string, ChronoCaseExample>> = { ...CHRONO_CIVIC_CASE_TOPICS, ...CHRONO_CIVIC_ADVANCED_TOPICS, ...CHRONO_ECONOMIC_CASE_TOPICS, ...CHRONO_ECONOMIC_NUMBER_TOPICS, ...CHRONO_ECONOMIC_SOURCE_TOPICS, "aivo.social-studies.10.pathway-cost-compare": CHRONO_PATHWAY_CASE_TOPIC };
