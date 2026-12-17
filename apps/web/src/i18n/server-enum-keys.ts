/**
 * Server-sendable value sets that a learner or adult screen turns into a
 * message key (design sweep P1, 17 Dec).
 *
 * A component that writes `t(`projects.responseModes.${method}`)` depends on
 * the catalog holding a key for every value the server can send. When it did
 * not, production printed the key path (`learningExperience.projects.
 * responseModes.writing`) on the learner's projects page. Every such set is
 * registered here with its values IMPORTED from the contract, never copied,
 * so a value added to the contract fails `__tests__/server-enum-keys.test.ts`
 * until each locale has its message.
 *
 * `keyOf` maps a value to its catalog leaf where the two differ. Components
 * import the same `keyOf` (or `messageKeyFor`), so the test checks the
 * mapping the screen actually uses. `platforms` names where the set is
 * rendered: the mobile test (apps/mobile/src/__tests__/server-enum-keys.test.ts)
 * runs the `mobile` entries against the merged mobile catalogs.
 */
import {
  CLASSROOM_JOIN_STATUSES,
  CO_LEARNING_ADULT_ACTIONS,
  LEARNER_GOAL_STATUSES,
  MEDIA_STATUSES,
  PORTFOLIO_SHARE_AUDIENCES,
  PROJECT_RESPONSE_METHODS,
  SUBJECT_IDS,
  type SubjectId,
  SUPPORT_CARD_SECTIONS,
  SUPPORT_REQUEST_KEYS,
  VOICE_SHARE_AUDIENCES,
  type CoLearningAdultAction,
  type SupportCardSection,
} from "@aivo/aivo-intelligence-contracts";
import { SUBJECT_NAME_KEYS } from "../lib/subjects/canonical";
import { coLearningActionKey, supportSectionKey } from "./enum-message-keys";

export { coLearningActionKey, supportSectionKey };

export type EnumPlatform = "web" | "mobile";

export interface ServerEnumKeySet {
  /** Full message path of the map, from the catalog root. */
  prefix: string;
  /** The values the server can send, imported from the contract. */
  values: readonly string[];
  /** The catalog leaf for a value, where it is not the value itself. */
  keyOf?: (value: string) => string;
  platforms: readonly EnumPlatform[];
}

export const SERVER_ENUM_KEY_SETS: readonly ServerEnumKeySet[] = [
  { prefix: "learningExperience.projects.responseModes", values: PROJECT_RESPONSE_METHODS, platforms: ["web"] },
  { prefix: "learningExperience.projects.photoStates", values: MEDIA_STATUSES, platforms: ["web", "mobile"] },
  { prefix: "learningExperience.voice.requestKeys", values: SUPPORT_REQUEST_KEYS, platforms: ["web", "mobile"] },
  {
    prefix: "learningExperience.voice.cardFields",
    values: SUPPORT_CARD_SECTIONS,
    keyOf: (value) => supportSectionKey(value as SupportCardSection),
    platforms: ["web", "mobile"],
  },
  {
    prefix: "learningExperience.coLearning.option",
    values: CO_LEARNING_ADULT_ACTIONS,
    keyOf: (value) => coLearningActionKey(value as CoLearningAdultAction),
    platforms: ["web", "mobile"],
  },
  { prefix: "learningExperience.voice.goalStates", values: LEARNER_GOAL_STATUSES, platforms: ["web"] },
  {
    prefix: "learningExperience.supportRequests.audiences",
    values: [...PORTFOLIO_SHARE_AUDIENCES, ...VOICE_SHARE_AUDIENCES],
    platforms: ["web", "mobile"],
  },
  { prefix: "learningExperience.classroom.attendanceValues", values: CLASSROOM_JOIN_STATUSES, platforms: ["web"] },
  { prefix: "subjectNames", values: SUBJECT_IDS, keyOf: (value) => SUBJECT_NAME_KEYS[value as SubjectId], platforms: ["web", "mobile"] },
];

/** The full message path for one value of a registered set. */
export function messageKeyFor(set: ServerEnumKeySet, value: string): string {
  return `${set.prefix}.${set.keyOf ? set.keyOf(value) : value}`;
}

/** Prefixes a dynamic `t(`…${x}`)` key may use without a guard or a reason. */
export const REGISTERED_DYNAMIC_PREFIXES: readonly string[] = SERVER_ENUM_KEY_SETS.map((set) => set.prefix);
