/**
 * BX03 items 3 + 7 — learner-presented topic intake and the open-topic path.
 *
 * `resolveTopicToSkill` maps free text onto the tutor's OWN skill graphs —
 * deterministic, validated against real graph ids, never a model-invented
 * skill. Scoring is rarity-weighted token overlap over title + description +
 * standard codes (a token that appears in half the graph decides nothing),
 * with ties broken toward the learner's enrolled grade. A text with no
 * distinctive match is the typed `unresolved` state — which routes to the
 * open-topic path when that is enabled, instead of ending the request.
 *
 * The open-topic kill switch (`AIVO_OPEN_TOPIC_LESSONS`, default OFF) and the
 * per-learner daily cap live here so the route and the intake answer from
 * the same policy. Open-topic lessons claim no standard: their skill key is
 * `open:<slug>` — not a graph id — so the evidence they fold is stored under
 * `open:` keys and can never feed delivery_levels, progress-to-grade or the
 * raise-level rule (all of which consume graph ids).
 */
import { graphsForSubject } from "./skill-sequencer.js";

export interface ResolvedTopicSkill {
  graphSkillId: string;
  title: string;
  gradeBand: string;
  standardCode: string | null;
  confidence: "high" | "medium";
}

const STOPWORDS = new Set([
  "a", "an", "and", "are", "about", "at", "by", "can", "do", "does", "for",
  "how", "i", "in", "is", "it", "my", "of", "on", "or", "the", "to", "we",
  "what", "when", "with", "you", "your", "me", "us", "learn", "lesson",
  "help", "want", "like", "please",
]);

/** Lowercase word tokens, stopword-filtered, naive-singularized. */
export function topicTokens(text: string): string[] {
  return [...new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9.]+/)
      .map((t) => (t.length > 3 && t.endsWith("s") ? t.slice(0, -1) : t))
      .filter((t) => t.length > 1 && !STOPWORDS.has(t)),
  )];
}

const gradeNum = (band: string): number => {
  if (band === "PRE_K" || band === "K") return 0;
  const n = Number.parseInt(band, 10);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Resolve free text onto one of the subject's graph skills, or null.
 * Deterministic: rarity-weighted token overlap (df over the subject's own
 * skills), an exact standard-code mention is decisive, and ties break toward
 * the learner's enrolled grade. Requires at least one DISTINCTIVE hit (a
 * token in ≤ 40% of the graph) so "my cat" never lands on anything.
 */
export function resolveTopicToSkill(
  subject: string,
  text: string,
  learnerGrade: string | null,
): ResolvedTopicSkill | null {
  const query = topicTokens(text);
  if (query.length === 0) return null;
  const skills = graphsForSubject(subject).flatMap((g) => g.skills);
  if (skills.length === 0) return null;

  const docs = skills.map((sk) => ({
    sk,
    tokens: new Set(
      topicTokens(
        `${sk.title} ${sk.description ?? ""} ${(sk.frameworkRefs ?? []).map((r) => r.code).join(" ")}`,
      ),
    ),
    codes: (sk.frameworkRefs ?? []).map((r) => r.code.toLowerCase()),
  }));
  const df = new Map<string, number>();
  for (const d of docs) for (const t of d.tokens) df.set(t, (df.get(t) ?? 0) + 1);
  const distinctiveCeiling = Math.max(1, Math.floor(docs.length * 0.4));
  const lower = text.toLowerCase();
  const learnerG = learnerGrade == null ? null : gradeNum(learnerGrade);

  let best: { score: number; distinctive: boolean; codeHit: boolean; d: (typeof docs)[number] } | null = null;
  let runnerUpScore = 0;
  for (const d of docs) {
    let score = 0;
    let distinctive = false;
    for (const t of query) {
      if (!d.tokens.has(t)) continue;
      const freq = df.get(t) ?? 1;
      score += docs.length / freq;
      if (freq <= distinctiveCeiling) distinctive = true;
    }
    // Meet the learner near their enrolled grade: between skills whose words
    // match comparably, the nearer-grade node wins (an explicit standard-code
    // mention below is never decayed — the learner named the exact node).
    if (score > 0 && learnerG !== null) {
      score /= 1 + 0.5 * Math.abs(gradeNum(d.sk.gradeBand) - learnerG);
    }
    const codeHit = d.codes.some((c) => c.length > 0 && lower.includes(c));
    if (codeHit) score += 10 * docs.length;
    if (score <= 0) continue;
    const better =
      best === null ||
      score > best.score ||
      (score === best.score &&
        learnerG !== null &&
        Math.abs(gradeNum(d.sk.gradeBand) - learnerG) <
          Math.abs(gradeNum(best.d.sk.gradeBand) - learnerG)) ||
      (score === best.score && best !== null && d.sk.id < best.d.sk.id);
    if (better) {
      if (best) runnerUpScore = Math.max(runnerUpScore, best.score);
      best = { score, distinctive, codeHit, d };
    } else {
      runnerUpScore = Math.max(runnerUpScore, score);
    }
  }
  if (!best || (!best.distinctive && !best.codeHit)) return null;
  const sk = best.d.sk;
  return {
    graphSkillId: sk.id,
    title: sk.title,
    gradeBand: sk.gradeBand === "PRE_K" ? "K" : sk.gradeBand,
    standardCode: sk.frameworkRefs?.[0]?.code ?? null,
    confidence: best.codeHit || best.score >= runnerUpScore * 2 ? "high" : "medium",
  };
}

// ---------------------------------------------------------------------------
// Open-topic policy (BX03 item 7)
// ---------------------------------------------------------------------------

export const OPEN_TOPIC_FLAG_ENV = "AIVO_OPEN_TOPIC_LESSONS";
export const OPEN_TOPIC_DAILY_CAP_ENV = "AIVO_OPEN_TOPIC_DAILY_CAP";
export const OPEN_TOPIC_DAILY_CAP_DEFAULT = 3;
export const OPEN_TOPIC_SKILL_PREFIX = "open:";

/** Default OFF; on only after the open-topic scorecard is sealed (D-24). */
export function openTopicLessonsEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return ["1", "true", "on"].includes(String(env[OPEN_TOPIC_FLAG_ENV] ?? "").trim().toLowerCase());
}

export function openTopicDailyCap(
  env: Record<string, string | undefined> = process.env,
): number {
  const n = Number.parseInt(String(env[OPEN_TOPIC_DAILY_CAP_ENV] ?? ""), 10);
  return Number.isInteger(n) && n > 0 ? n : OPEN_TOPIC_DAILY_CAP_DEFAULT;
}

/** `open:<slug>` — the lesson's skill key; NEVER a graph id, by construction. */
export function openTopicSlug(subjectText: string): string {
  return subjectText
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "topic";
}

export function openTopicSkillCode(subjectText: string): string {
  return `${OPEN_TOPIC_SKILL_PREFIX}${openTopicSlug(subjectText)}`;
}

export function isOpenTopicSkillCode(code: string | null | undefined): boolean {
  return typeof code === "string" && code.startsWith(OPEN_TOPIC_SKILL_PREFIX);
}
