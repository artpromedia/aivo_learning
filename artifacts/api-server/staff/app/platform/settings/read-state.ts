export function settingsReadState(
  unavailable: boolean,
  itemCount: number,
): "unavailable" | "empty" | "ready" {
  if (unavailable) return "unavailable";
  return itemCount === 0 ? "empty" : "ready";
}
