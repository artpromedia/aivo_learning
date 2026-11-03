import { parseLocaleNumber } from "./locale-number.js";

export function numericAnswerCorrect(
  input: string | number,
  options: { accepted: readonly number[]; tolerance?: number; locale?: string },
): boolean {
  const parsed =
    typeof input === "number" && Number.isFinite(input)
      ? { ok: true as const, value: input }
      : typeof input === "string"
        ? parseLocaleNumber(input, options.locale)
        : { ok: false as const, reason: "invalid" as const };
  if (!parsed.ok) return false;
  const tolerance = Math.max(0, options.tolerance ?? 0);
  return options.accepted.some((accepted) => Math.abs(parsed.value - accepted) <= tolerance);
}
