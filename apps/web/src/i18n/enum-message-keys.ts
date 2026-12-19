/**
 * Catalog leaves for server values whose message key is not the value itself.
 * Shared by web and mobile screens and by the registry in ./server-enum-keys.ts,
 * so the test checks the mapping the screens actually use. Type-only imports:
 * safe for the mobile bundle.
 */
import type { CoLearningAdultAction, SupportCardSection } from "@aivo/aivo-intelligence-contracts";

/** `learningExperience.voice.cardFields.*` leaf (the contract says `useful_supports`). */
export function supportSectionKey(section: SupportCardSection): "strengths" | "preferences" | "helpfulSupport" | "requests" {
  return section === "useful_supports" ? "helpfulSupport" : section;
}

/** `learningExperience.coLearning.option.*` leaf for an adult action. */
export function coLearningActionKey(action: CoLearningAdultAction): string {
  return action === "request_human_support" ? "request_support" : action;
}
