/**
 * K-T3 — the response language of learner-facing model calls.
 *
 * Tutor chat, homework chat and agent turns are not bound to a stored lesson
 * row this service reads, so the language arrives on the request as
 * `responseLanguage`: the lesson response's own `languages.responseLanguage`
 * (set server-side by learning-svc; K-T0 sets it per certified locale), which
 * the client relays. It is honoured only when it names a supported locale.
 *
 *  - It is forwarded to ai-svc as `response_language` only when it is not
 *    English, so every English request stays byte-identical to today.
 *  - Every reply is checked with the deterministic response-language check
 *    whenever a language was named, and the verdict is logged. The check
 *    never changes or blocks a reply (open decision 4 in
 *    docs/i18n/kt3-language-services-design.md).
 */
import { normalizeToSupported, type SupportedLocale } from "@aivo/i18n-contract";
import { checkResponseLanguage, type ResponseLanguageCheck } from "@aivo/i18n-contract/response-language";

/** The supported response language a request names, or null. */
export function namedResponseLanguage(body: unknown): SupportedLocale | null {
  const raw = body && typeof body === "object" ? (body as Record<string, unknown>).responseLanguage : undefined;
  return typeof raw === "string" ? normalizeToSupported(raw) : null;
}

/** The ai-svc body field: present only for a non-English response language. */
export function responseLanguageField(language: SupportedLocale | null): { response_language?: SupportedLocale } {
  return language && language !== "en" ? { response_language: language } : {};
}

/**
 * Check a learner-facing reply against the named response language and report
 * the verdict through `log`. Returns null (and logs nothing) when no language
 * was named or there is no text. Never changes the reply.
 */
export function checkReplyLanguage(
  log: (event: Record<string, unknown>) => void,
  surface: "tutor_chat" | "homework_chat" | "tutor_agent",
  expected: SupportedLocale | null,
  text: unknown,
): ResponseLanguageCheck | null {
  if (!expected || typeof text !== "string" || !text.trim()) return null;
  const check = checkResponseLanguage(text, expected);
  log({
    event: "model_response_language",
    surface,
    expected: check.expected,
    verdict: check.verdict,
    reason: check.reason,
    detected: check.detected,
    letters: check.letters,
    version: check.version,
  });
  return check;
}
