import { CHRONO_CIVIC_CASE_TOPICS } from "./chrono-civic-case-topics.js";
import { CHRONO_CIVIC_ADVANCED_TOPICS } from "./chrono-civic-advanced-topics.js";
import type { ChronoCaseExample } from "./chrono-case-reasoning.js";

export const CHRONO_CASE_TOPICS: Readonly<Record<string, ChronoCaseExample>> = { ...CHRONO_CIVIC_CASE_TOPICS, ...CHRONO_CIVIC_ADVANCED_TOPICS };
