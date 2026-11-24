export interface AtlasItineraryState {
  route: string[];
  undoRoute: string[] | null;
}

export type AtlasItineraryAction =
  | { type: "add"; id: string }
  | { type: "remove"; id: string }
  | { type: "move"; from: number; to: number }
  | { type: "clear" }
  | { type: "undo" };

export const EMPTY_ATLAS_ITINERARY: AtlasItineraryState = { route: [], undoRoute: null };

export function reduceAtlasItinerary(
  state: AtlasItineraryState,
  action: AtlasItineraryAction,
): AtlasItineraryState {
  if (action.type === "undo") {
    return state.undoRoute ? { route: state.undoRoute, undoRoute: null } : state;
  }
  let route = state.route;
  if (action.type === "add" && !route.includes(action.id)) route = [...route, action.id];
  else if (action.type === "remove") route = route.filter((id) => id !== action.id);
  else if (action.type === "clear") route = [];
  else if (action.type === "move" && action.from !== action.to) {
    const next = [...route];
    const [id] = next.splice(action.from, 1);
    if (id !== undefined) {
      next.splice(Math.max(0, Math.min(action.to, next.length)), 0, id);
      route = next;
    }
  }
  return route === state.route ? state : { route, undoRoute: [...state.route] };
}

export function sortAtlasStops<T extends { label: string }>(nodes: readonly T[]): T[] {
  return [...nodes].sort((left, right) => left.label.localeCompare(right.label));
}
