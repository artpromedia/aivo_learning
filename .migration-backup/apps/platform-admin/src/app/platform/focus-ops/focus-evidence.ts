export function focusCount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

export function focusSum(...values: unknown[]): number | null {
  const counts = values.map(focusCount);
  return counts.some((value) => value === null) ? null : (counts as number[]).reduce((sum, value) => sum + value, 0);
}

export function liveFocusEntitlements(byStatus: Record<string, number> | null | undefined): number | null {
  if (!byStatus || typeof byStatus !== "object" || Object.values(byStatus).some((value) => focusCount(value) === null)) return null;
  return focusSum(...["active", "grace", "billing_retry"].map((key) => byStatus[key] ?? 0));
}
