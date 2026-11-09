export interface SlotPlacementState {
  assignments: Readonly<Record<string, string>>;
  selectedItemId: string | null;
}

export type SlotPlacementAction =
  | { type: "select"; itemId: string }
  | { type: "place"; slotId: string; capacity?: number }
  | { type: "return"; itemId: string }
  | { type: "clear-selection" }
  | { type: "clear" };

export function createSlotPlacementState(
  assignments: Readonly<Record<string, string>> = {},
): SlotPlacementState {
  return { assignments: { ...assignments }, selectedItemId: null };
}

export function slotPlacementReducer(
  state: SlotPlacementState,
  action: SlotPlacementAction,
  capacities: Readonly<Record<string, number>> = {},
): SlotPlacementState {
  switch (action.type) {
    case "select":
      return {
        ...state,
        selectedItemId: state.selectedItemId === action.itemId ? null : action.itemId,
      };
    case "place": {
      if (state.selectedItemId === null) return state;
      const occupied = Object.entries(state.assignments).filter(
        ([itemId, slotId]) => itemId !== state.selectedItemId && slotId === action.slotId,
      ).length;
      if (occupied >= (action.capacity ?? capacities[action.slotId] ?? 1)) return state;
      return {
        assignments: { ...state.assignments, [state.selectedItemId]: action.slotId },
        selectedItemId: null,
      };
    }
    case "return": {
      const assignments = { ...state.assignments };
      delete assignments[action.itemId];
      return {
        assignments,
        selectedItemId: state.selectedItemId === action.itemId ? null : state.selectedItemId,
      };
    }
    case "clear-selection":
      return { ...state, selectedItemId: null };
    case "clear":
      return { assignments: {}, selectedItemId: null };
  }
}

export interface SequenceTrayState {
  availableIds: readonly string[];
  order: readonly string[];
  selectedId: string | null;
}

export type SequenceTrayAction =
  | { type: "append"; itemId: string }
  | { type: "remove"; itemId: string }
  | { type: "select"; itemId: string }
  | { type: "move-up"; itemId: string }
  | { type: "move-down"; itemId: string }
  | { type: "move"; itemId: string; index: number }
  | { type: "clear-selection" };

export function createSequenceTrayState(availableIds: readonly string[]): SequenceTrayState {
  return { availableIds: [...availableIds], order: [], selectedId: null };
}

function moveSequenceItem(order: readonly string[], itemId: string, index: number): string[] {
  const without = order.filter((id) => id !== itemId);
  const target = Math.max(0, Math.min(without.length, Math.floor(index)));
  return [...without.slice(0, target), itemId, ...without.slice(target)];
}

export function sequenceTrayReducer(
  state: SequenceTrayState,
  action: SequenceTrayAction,
): SequenceTrayState {
  switch (action.type) {
    case "append":
      if (!state.availableIds.includes(action.itemId) || state.order.includes(action.itemId)) return state;
      return { ...state, order: [...state.order, action.itemId], selectedId: null };
    case "remove":
      return {
        ...state,
        order: state.order.filter((id) => id !== action.itemId),
        selectedId: state.selectedId === action.itemId ? null : state.selectedId,
      };
    case "select":
      return {
        ...state,
        selectedId: state.selectedId === action.itemId ? null : action.itemId,
      };
    case "move":
      return state.order.includes(action.itemId)
        ? { ...state, order: moveSequenceItem(state.order, action.itemId, action.index) }
        : state;
    case "move-up":
    case "move-down": {
      const position = state.order.indexOf(action.itemId);
      if (position < 0) return state;
      const offset = action.type === "move-up" ? -1 : 1;
      return {
        ...state,
        order: moveSequenceItem(state.order, action.itemId, position + offset),
      };
    }
    case "clear-selection":
      return { ...state, selectedId: null };
  }
}

export function singleSwitchScanOrder(targets: readonly string[]): string[] {
  return [...new Set(targets)];
}

export function isRtlLang(lang: string | null | undefined): boolean {
  return /^(ar|he|fa|ur)(?:-|$)/i.test(lang ?? "");
}

export interface ReadingSettings {
  fontFamily: "sans" | "serif";
  letterSpacing: number;
  wordSpacing: number;
  lineHeight: number;
  lineFocus: boolean;
  readingRuler: boolean;
}

export const DEFAULT_READING_SETTINGS: Readonly<ReadingSettings> = {
  fontFamily: "sans",
  letterSpacing: 0,
  wordSpacing: 0,
  lineHeight: 1.6,
  lineFocus: false,
  readingRuler: false,
};

function boundedNumber(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : fallback;
}

export function normalizeReadingSettings(value: unknown): ReadingSettings {
  const settings = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    fontFamily: settings.fontFamily === "serif" ? "serif" : "sans",
    letterSpacing: boundedNumber(settings.letterSpacing, 0, 0, 0.2),
    wordSpacing: boundedNumber(settings.wordSpacing, 0, 0, 1),
    lineHeight: boundedNumber(settings.lineHeight, 1.6, 1.2, 2.4),
    lineFocus: settings.lineFocus === true,
    readingRuler: settings.readingRuler === true,
  };
}

export type LiteracyDescribe = (key: string, values?: Record<string, string | number>) => string;

export function describeSlotPlacementState(
  state: SlotPlacementState,
  t: LiteracyDescribe,
  labels: { items?: Readonly<Record<string, string>>; slots?: Readonly<Record<string, string>> } = {},
): string {
  if (state.selectedItemId) {
    return t("slotSelected", { item: labels.items?.[state.selectedItemId] ?? state.selectedItemId });
  }
  const placed = Object.keys(state.assignments).length;
  const total = Object.keys(labels.items ?? {}).length;
  if (placed) return t("slotPlaced", { placed, total });
  return t("slotReady");
}

export function describeSequenceTrayState(
  state: SequenceTrayState,
  t: LiteracyDescribe,
  labels: Readonly<Record<string, string>> = {},
): string {
  if (state.selectedId) {
    return t("sequenceSelected", { item: labels[state.selectedId] ?? state.selectedId });
  }
  const ordered = state.order.map((id) => labels[id] ?? id);
  if (ordered.length === 0) return t("emptySequence");
  return t("sequenceState", { count: ordered.length, order: ordered.join(", ") });
}
