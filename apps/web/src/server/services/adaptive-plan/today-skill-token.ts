import { TodayIdSchema } from "@aivo/tutor-surface-protocol";

export function normalizeTodaySkillToken(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (TodayIdSchema.safeParse(trimmed).success) return trimmed;
  const head = trimmed.split(/\s+[—–-]\s+|\s+/)[0] ?? "";
  const cleaned = head.replace(/[^A-Za-z0-9._:-]/g, "-").replace(/^-+|-+$/g, "");
  return TodayIdSchema.safeParse(cleaned).success ? cleaned : null;
}
