/**
 * Curriculum intake — upload/parse error-code → i18n key mapping.
 *
 * family-svc (routes/curriculum-workspace.ts + lib/curriculum-storage.ts)
 * rejects an upload with a structured `{ error, code }` body. The transport
 * layer surfaces that body under `Result.error.details`, so the UI branches
 * on `details.code`. Every code the service can emit MUST map to a
 * `teacher.curriculum.intake.errors.*` key — enforced by intake-errors.test.ts.
 */

/** Every rejection code the curriculum document API can return. */
export const INTAKE_API_ERROR_CODES = [
  "too_large", // 413 — buffer over the 20 MB cap
  "unsupported_type", // 422 — extension not in the allow-list
  "mime_mismatch", // 422 — declared MIME doesn't match the extension
  "magic_mismatch", // 422 — magic bytes don't match the extension
  "empty_file", // 422 — zero-byte body
  "av_infected", // 422 — malware scan verdict
  "parse_failed", // async — parse job exhausted retries (errorMeta.code)
] as const;

export type IntakeApiErrorCode = (typeof INTAKE_API_ERROR_CODES)[number];

/**
 * Key path relative to the `teacher.curriculum` namespace, i.e.
 * `t(intakeErrorKey(code))` with `useTranslations("teacher.curriculum")`.
 */
const KEY_BY_CODE: Record<IntakeApiErrorCode, string> = {
  too_large: "intake.errors.too_large",
  unsupported_type: "intake.errors.unsupported_type",
  mime_mismatch: "intake.errors.mime_mismatch",
  magic_mismatch: "intake.errors.magic_mismatch",
  empty_file: "intake.errors.empty_file",
  av_infected: "intake.errors.av_infected",
  parse_failed: "intake.errors.parse_failed",
};

/** Map a server error code to its i18n key, or null for unknown codes. */
export function intakeErrorKey(code: unknown): string | null {
  if (typeof code !== "string") return null;
  return (KEY_BY_CODE as Record<string, string>)[code] ?? null;
}
