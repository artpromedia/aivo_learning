/**
 * data/policy.json: the owner's L-1 literacy choice and the marking scopes.
 *
 * Launch scope decision (CMP16): v1 ships Option A — reading, writing, and
 * speech keep English learning text (`targetLanguage: "en"`) while the UI and
 * support layer are localized across all 10 platform locales. Non-English
 * literacy variants are explicitly post-launch; any non-A option fails closed
 * during policy validation until designed and certified.
 */
import { canonicalizeSubject } from "@aivo/aivo-intelligence-contracts";
import { MARKING_SCOPES, POLICY_SCHEMA, type MarkingScope, type VariantIssue } from "../types.js";
import { LITERACY_POLICY } from "../literacy.js";
import { isRecord } from "./util.js";

export interface VariantPolicy {
  schema: typeof POLICY_SCHEMA;
  literacy: {
    decision: "L-1";
    option: "A";
    /** Canonical subject ids taught as English literacy under option A. */
    subjects: string[];
    targetLanguage: "en";
  };
  /** Unit scopes that need a person's marking confirmation before drafting. */
  markingRequired: MarkingScope[];
}

export const DEFAULT_POLICY: VariantPolicy = {
  schema: POLICY_SCHEMA,
  // One source: the client-safe constant the apps read to say which language literacy lessons use.
  literacy: { ...LITERACY_POLICY, subjects: [...LITERACY_POLICY.subjects] },
  markingRequired: ["literacy", "world_language", "coding"],
};

export function parsePolicy(raw: unknown): { policy: VariantPolicy | null; issues: VariantIssue[] } {
  const issues: VariantIssue[] = [];
  const err = (code: string, detail: string) => issues.push({ code, severity: "error", detail, file: "policy.json" });
  if (!isRecord(raw)) {
    err("policy_shape", "policy.json must be an object");
    return { policy: null, issues };
  }
  if (raw.schema !== POLICY_SCHEMA) err("policy_schema", `schema must be ${POLICY_SCHEMA}`);
  const literacy = raw.literacy;
  if (!isRecord(literacy)) {
    err("policy_shape", "literacy must be an object");
    return { policy: null, issues };
  }
  if (literacy.decision !== "L-1") err("policy_shape", "literacy.decision must be L-1");
  if (literacy.option !== "A") {
    err("literacy_option_not_implemented", `literacy option ${JSON.stringify(literacy.option)} is not implemented; only option A is`);
  }
  if (literacy.targetLanguage !== "en") err("policy_shape", "option A keeps literacy learning text in en");
  const subjects = Array.isArray(literacy.subjects) ? literacy.subjects : [];
  if (subjects.length === 0) err("policy_shape", "literacy.subjects must list canonical subjects");
  for (const subject of subjects) {
    if (typeof subject !== "string" || canonicalizeSubject(subject) !== subject) {
      err("policy_subject", `literacy subject ${JSON.stringify(subject)} is not a canonical subject id`);
    }
  }
  const scopes = Array.isArray(raw.markingRequired) ? raw.markingRequired : null;
  if (!scopes) err("policy_shape", "markingRequired must be an array");
  for (const scope of scopes ?? []) {
    if (!(MARKING_SCOPES as readonly unknown[]).includes(scope)) err("policy_scope", `unknown marking scope ${JSON.stringify(scope)}`);
  }
  for (const key of Object.keys(raw)) {
    if (!["schema", "literacy", "markingRequired"].includes(key)) err("policy_shape", `unexpected key ${key}`);
  }
  if (issues.length > 0) return { policy: null, issues };
  return {
    policy: {
      schema: POLICY_SCHEMA,
      literacy: { decision: "L-1", option: "A", subjects: subjects as string[], targetLanguage: "en" },
      markingRequired: scopes as MarkingScope[],
    },
    issues,
  };
}
