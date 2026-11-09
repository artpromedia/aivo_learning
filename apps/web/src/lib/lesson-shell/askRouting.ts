/**
 * "Ask about this step" sends a QUESTION to chat. Text shaped like an answer
 * (a number, a fraction, a comparison, a bare yes/no) would otherwise reach
 * chat instead of the canonical answer API, so the drawer stops and says so.
 */
const MATHY = /^[\s\d/.,<>=+\-x×÷*%()]+$/;
const BARE_ANSWER = /^(yes|no|true|false|[a-d])[.!]?$/i;

export function looksLikeAnswer(text: string): boolean {
  const value = text.trim();
  if (!value) return false;
  if (/\d/.test(value) && MATHY.test(value)) return true;
  return BARE_ANSWER.test(value);
}
