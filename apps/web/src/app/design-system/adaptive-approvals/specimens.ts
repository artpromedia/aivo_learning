// PROVISIONAL F1 design contract. Synthetic only; not a production wire model.
export const suggestionTypes = [
  "accommodation_add", "accommodation_remove", "functioning_level_change",
  "delivery_level_change", "mastery_adjustment", "preferred_surface_change",
  "tutor_strategy_change", "self_regulation_support_add", "sensory_setting_change",
  "language_support_change", "rebaseline_request", "teacher_review_request",
] as const;
export type SuggestionType = typeof suggestionTypes[number];
export const screens = ["list", "detail", "history", "notifications", "policy", "careTeam"] as const;
export type Screen = typeof screens[number];
export const states = [
  "pending", "loading", "empty", "unavailable", "denied", "offline", "stale",
  "submitting", "failed", "uncertain", "approved", "applied", "declined", "deferred",
  "amended", "expired", "undone", "elsewhere", "multiparty", "iep", "consent", "amendment",
  "reminderDue", "reminderSaved", "reminderFailed", "contributionSaved", "contributionFailed",
] as const;
export type State = typeof states[number];
export const roles = ["parent", "teacher", "therapist", "caregiver", "caseManager", "district"] as const;
export type Role = typeof roles[number];

export interface ProvisionalSuggestion {
  contract: "PROVISIONAL_F1_GALLERY_ONLY";
  id: string;
  learnerId: string;
  type: SuggestionType;
  baseProfileVersion: number;
  status: State;
  evidence: { source: "lesson" | "teacher_observation"; summaryKey: string }[];
  policy: { parentRequired: true; delegation: boolean; iepHandoff: boolean };
  decisionParties: { role: Role; state: "pending" | "approved" }[];
  appliedReceipt: { auditRef: string; effective: "next_lesson" } | null;
  undo: { allowed: boolean; until: string | null };
  expiresAt: string;
}

export function fixture(type: SuggestionType, status: State, delegation: boolean): ProvisionalSuggestion {
  return {
    contract: "PROVISIONAL_F1_GALLERY_ONLY", id: "suggestion-synthetic-01", learnerId: "learner-synthetic-01",
    type, status, baseProfileVersion: 4,
    evidence: [{ source: "lesson", summaryKey: `types.${type}.why` }],
    policy: { parentRequired: true, delegation, iepHandoff: status === "iep" },
    decisionParties: [{ role: "parent", state: status === "multiparty" ? "approved" : "pending" },
      ...(delegation ? [{ role: "teacher" as const, state: "pending" as const }] : [])],
    appliedReceipt: status === "applied" ? { auditRef: "fixture-audit-01", effective: "next_lesson" } : null,
    undo: { allowed: status === "approved", until: status === "approved" ? "2026-11-02T18:00:00Z" : null },
    expiresAt: "2026-11-09T18:00:00Z",
  };
}

export function mayDecide(role: Role, delegation: boolean, state: State, type: SuggestionType): boolean {
  if (state === "multiparty") return role === "teacher" && delegation && type === "delivery_level_change";
  if (!["pending", "amendment", "failed"].includes(state)) return false;
  return role === "parent" || (role === "teacher" && delegation && type === "delivery_level_change");
}

export const captureCases: { id: string; screen: Screen; state: State; type: SuggestionType; role?: Role; delegation?: boolean; confirm?: "approve" | "decline" | "notNow" | "undo" }[] = [
  ...(["pending", "loading", "empty", "unavailable", "denied", "offline", "stale"] as const)
    .map(state => ({ id: `list-${state}`, screen: "list" as Screen, state, type: suggestionTypes[0] })),
  ...states.filter(state => !["empty"].includes(state))
    .map(state => ({ id: `detail-${state}`, screen: "detail" as Screen, state, type: suggestionTypes[0] })),
  ...suggestionTypes.slice(1).map(type => ({ id: `type-${type}`, screen: "detail" as Screen, state: "pending" as State, type })),
  ...(["pending", "empty", "unavailable"] as const)
    .map(state => ({ id: `history-${state}`, screen: "history" as Screen, state, type: suggestionTypes[0] })),
  ...(["pending", "empty", "unavailable"] as const)
    .map(state => ({ id: `notifications-${state}`, screen: "notifications" as Screen, state, type: suggestionTypes[0] })),
  ...roles.flatMap(role => [false, true].map(delegation => ({ id: `role-${role}-${delegation}`, screen: "detail" as Screen, state: "pending" as State, type: "delivery_level_change" as SuggestionType, role, delegation }))),
  { id: "policy-review", screen: "policy", state: "pending", type: suggestionTypes[0], role: "district" },
  { id: "teacher-multiparty", screen: "detail", state: "multiparty", type: "delivery_level_change", role: "teacher", delegation: true },
  ...(["pending", "submitting", "contributionSaved", "contributionFailed", "denied", "offline"] as const).map(state => ({ id: `careTeam-${state}`, screen: "careTeam" as Screen, state, type: suggestionTypes[0], role: "therapist" as Role })),
  ...(["approve", "decline", "notNow", "undo"] as const).map(confirm => ({ id: `confirm-${confirm}`, screen: "detail" as Screen, state: confirm === "undo" ? "approved" as State : "pending" as State, type: suggestionTypes[0], confirm })),
];
