/**
 * Synonym groups for search. A query term that matches any member of a group is
 * expanded to all members, so "child" finds "learner", "guardian" finds "parent",
 * "cancel plan" finds "cancel subscription", etc. Includes the mappings called out
 * in the help-center spec plus common natural-language variants.
 */
export const SYNONYM_GROUPS: string[][] = [
  ["child", "kid", "student", "learner"],
  ["guardian", "parent", "mom", "dad", "mother", "father"],
  ["school leader", "principal", "school admin", "school administrator"],
  ["special education lead", "sped lead", "sped", "special ed"],
  ["district administrator", "district admin", "district"],
  ["ai tutor", "tutor", "tutors"],
  ["cancel plan", "cancel subscription", "cancel", "unsubscribe", "end subscription"],
  ["invoice", "receipt", "bill", "billing statement"],
  ["aac", "communication device", "augmentative communication"],
  ["sign in", "log in", "login", "signin"],
  ["sign out", "log out", "logout"],
  ["password reset", "reset password", "forgot password"],
  ["sso", "single sign on", "single sign-on"],
  ["rostering", "roster", "import students"],
  ["read aloud", "text to speech", "tts"],
  ["upgrade", "add learner", "more access"],
  ["plan", "subscription", "pricing"],
  ["baseline", "first assessment", "calibration"],
  ["virtual brain", "brain clone", "brain"],
];

/** Build a token → expansion-set map from the groups. */
const EXPANSION = new Map<string, Set<string>>();
for (const group of SYNONYM_GROUPS) {
  // Index by each whole phrase and by each single word in the phrase.
  const allTokens = new Set<string>();
  for (const phrase of group) {
    allTokens.add(phrase);
    for (const w of phrase.split(/\s+/)) allTokens.add(w);
  }
  for (const token of allTokens) {
    const set = EXPANSION.get(token) ?? new Set<string>();
    for (const phrase of group) {
      set.add(phrase);
      for (const w of phrase.split(/\s+/)) set.add(w);
    }
    EXPANSION.set(token, set);
  }
}

/** Expand a single token to its synonyms (including itself). */
export function expandToken(token: string): string[] {
  const set = EXPANSION.get(token);
  return set ? Array.from(set) : [token];
}

/** Expand a normalized query string into the full set of terms to match. */
export function expandQuery(tokens: string[], rawQuery: string): Set<string> {
  const out = new Set<string>();
  for (const t of tokens) {
    for (const e of expandToken(t)) out.add(e);
  }
  // Also try whole-phrase synonyms (e.g. "cancel plan").
  const lowered = rawQuery.toLowerCase().trim();
  const phraseExp = EXPANSION.get(lowered);
  if (phraseExp) for (const e of phraseExp) out.add(e);
  return out;
}
