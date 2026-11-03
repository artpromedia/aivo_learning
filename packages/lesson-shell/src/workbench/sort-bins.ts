export type SortAssignments = Readonly<Record<string, string>>;

export interface SortBinsState {
  assignments: SortAssignments;
  selectedItemId: string | null;
}

export type SortBinsAction =
  | { type: "select"; itemId: string }
  | { type: "place"; binId: string }
  | { type: "assign"; itemId: string; binId: string }
  | { type: "clear-selection" };

export function createSortBinsState(assignments: SortAssignments = {}): SortBinsState {
  return { assignments: { ...assignments }, selectedItemId: null };
}

export function sortBinsReducer(state: SortBinsState, action: SortBinsAction): SortBinsState {
  switch (action.type) {
    case "select":
      return {
        ...state,
        selectedItemId: state.selectedItemId === action.itemId ? null : action.itemId,
      };
    case "place":
      if (state.selectedItemId === null) return state;
      return {
        assignments: { ...state.assignments, [state.selectedItemId]: action.binId },
        selectedItemId: null,
      };
    case "assign":
      return {
        assignments: { ...state.assignments, [action.itemId]: action.binId },
        selectedItemId: null,
      };
    case "clear-selection":
      return { ...state, selectedItemId: null };
  }
}

export function sortBinsAnswerCorrect(
  assignments: SortAssignments,
  accepted: readonly SortAssignments[],
): boolean {
  const keys = Object.keys(assignments).sort();
  return accepted.some((candidate) => {
    const candidateKeys = Object.keys(candidate).sort();
    return (
      keys.length === candidateKeys.length &&
      keys.every((key, index) => key === candidateKeys[index] && assignments[key] === candidate[key])
    );
  });
}
