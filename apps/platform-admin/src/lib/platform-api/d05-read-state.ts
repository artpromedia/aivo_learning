export type D05Read<T> =
  | { state: "ok"; data: T; readAt: string }
  | { state: "permission_limited" | "unavailable"; data: null; readAt: string };

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid record");
  return value as Record<string, unknown>;
}
export function textField(value: unknown): string {
  return typeof value === "string" && value.length ? value : "Not recorded";
}
