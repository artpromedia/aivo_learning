/**
 * US state kindergarten entry cutoffs. Every row cites its source and the
 * date it was retrieved; see docs/onboarding/grade-cutoff-sources.md.
 *
 * EMPTY until the cited rows are added: every US location uses the default
 * rule and reports `confidence: "default_rule"`.
 */
import type { CutoffRow } from "../cutoffs.js";

export const US_STATE_CUTOFFS_VERSION = "us-cutoffs/0-empty";

export const US_STATE_CUTOFFS: readonly CutoffRow[] = [];
