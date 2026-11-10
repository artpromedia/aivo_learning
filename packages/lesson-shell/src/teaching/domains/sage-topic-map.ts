import type { SageSpec } from "./sage-generators.js";
import { SAGE_TOPIC_MAP_DATA } from "./sage-topic-map-data.js";

export interface SageTopic {
  skillId: string;
  subject: "reading" | "writing";
  grade: string;
  subDomain: string;
  label: string;
  universeRefs: string[];
  frameworkRefs: string[];
  family: string;
  kind: string;
  mode: string;
  spec: SageSpec;
  basis: "subdomain-rule" | "keyword-rule" | "override";
  unresolved: { lessonProgram: "unresolved"; assessment: "unresolved-backend"; qualification: "unreviewed" };
}
export const SAGE_TOPIC_MAP = SAGE_TOPIC_MAP_DATA;
export function resolveSageTopic(ids: readonly string[]): SageTopic | null {
  for (const id of ids) {
    const key = id.trim().toLowerCase();
    const row = SAGE_TOPIC_MAP.find((topic) => [topic.skillId, ...topic.universeRefs, ...topic.frameworkRefs].some((reference) => reference.toLowerCase() === key));
    if (row) return row;
  }
  return null;
}
