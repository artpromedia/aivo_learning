export interface SequencerState {
  order: readonly string[];
  selectedId: string | null;
}

export type SequencerAction =
  | { type: "select"; itemId: string }
  | { type: "place"; index: number }
  | { type: "move-up" }
  | { type: "move-down" }
  | { type: "clear-selection" };

export function createSequencerState(order: readonly string[]): SequencerState {
  return { order: [...order], selectedId: null };
}

function insertAt(order: readonly string[], itemId: string, index: number): string[] {
  const without = order.filter((id) => id !== itemId);
  const target = Math.max(0, Math.min(without.length, Math.floor(index)));
  return [...without.slice(0, target), itemId, ...without.slice(target)];
}

function moveSelected(state: SequencerState, offset: number): SequencerState {
  if (state.selectedId === null) return state;
  const from = state.order.indexOf(state.selectedId);
  if (from < 0) return { ...state, selectedId: null };
  const next = insertAt(state.order, state.selectedId, from + offset);
  return { order: next, selectedId: state.selectedId };
}

export function sequencerReducer(state: SequencerState, action: SequencerAction): SequencerState {
  switch (action.type) {
    case "select":
      return { ...state, selectedId: state.selectedId === action.itemId ? null : action.itemId };
    case "place":
      return state.selectedId === null
        ? state
        : { order: insertAt(state.order, state.selectedId, action.index), selectedId: null };
    case "move-up":
      return moveSelected(state, -1);
    case "move-down":
      return moveSelected(state, 1);
    case "clear-selection":
      return { ...state, selectedId: null };
  }
}

export function sequenceAnswerCorrect(
  order: readonly string[],
  acceptedOrders: readonly (readonly string[])[],
): boolean {
  return acceptedOrders.some(
    (accepted) => accepted.length === order.length && accepted.every((id, index) => order[index] === id),
  );
}
