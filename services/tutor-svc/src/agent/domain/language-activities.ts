/**
 * All-Tutors Agentic Program — get_language_activity (tutor: lingua, world languages).
 *
 * Retrieval-only adapter over the SEALED lingua starter pack
 * (content-packs/lingua.pack.ts). The pack is the approved curriculum —
 * authored, code-reviewed, digest-bound — so this tool selects from it and
 * composes nothing: no free translation, no new target-language phrases,
 * no assessment of learner speech (that is score_pronunciation's job).
 *
 * Guardrails the code alone can't show:
 *   - Language gate: Spanish is the ONLY language with an approved
 *     curriculum. Any other language is refused honestly — the tool never
 *     improvises material for an unapproved language.
 *   - Alignment honesty: "ACTFL Novice-Low" is passed through as the source
 *     pack's authored tag, with a note that it is NOT a verified alignment
 *     or jurisdiction claim. No CEFR or jurisdiction alignment is ever
 *     asserted (the pack carries no CEFR tags; if it ever does, they ride
 *     along as source metadata under the same note, nothing more).
 *   - Skill-area mapping: the pack indexes activities by ACTFL mode skills,
 *     not by the tool's skill_area enum, so the map below is an editorial
 *     bridge (e.g. the survival-question form echo llamas→llamo is the
 *     pack's only structure work, hence "grammar"). Unmapped pack skills
 *     are skipped, never guessed into an area.
 *   - Deterministic: pack activity order is the selection order, so
 *     identical args always return identical activities.
 */
import type { ContentPack } from "@aivo/content-pack/authoring";
import { linguaStarterPack } from "../../content-packs/lingua.pack.js";
import type { DomainToolContext } from "../tools.js";

type SkillArea = "vocabulary" | "grammar" | "comprehension" | "speaking";

const SKILL_AREAS: readonly SkillArea[] = [
  "vocabulary",
  "grammar",
  "comprehension",
  "speaking",
];

/** Editorial bridge from pack ACTFL skills to the tool's skill_area enum. */
const SKILL_AREAS_BY_PACK_SKILL: Readonly<Record<string, readonly SkillArea[]>> = {
  "actfl.nl.com.greet": ["speaking"],
  "actfl.nl.com.ask": ["speaking", "grammar"],
  "actfl.nl.interp.menu": ["comprehension", "vocabulary"],
  "actfl.nl.cultures.product": ["comprehension"],
  "actfl.nl.compare.languages": ["vocabulary"],
};

export const GET_LANGUAGE_ACTIVITY_SCHEMA: {
  description: string;
  parameters: Record<string, unknown>;
} = {
  description:
    "Retrieve up to 3 approved world-language activities from the reviewed Spanish (ACTFL Novice-Low) " +
    "starter pack, filtered by skill area and optional topic. Retrieval only: this tool never performs " +
    "free translation, never composes new target-language content, and never assesses the learner " +
    "(pronunciation scoring is score_pronunciation's job). Spanish (es) is the only language with an " +
    "approved curriculum — any other language is refused honestly.",
  parameters: {
    type: "object",
    properties: {
      skill_area: {
        type: "string",
        enum: SKILL_AREAS as unknown as string[],
        description: "Which language skill the activity should exercise.",
      },
      language: {
        type: "string",
        description:
          'Target language as a BCP-47 tag or name; default "es". Only Spanish has an approved curriculum.',
      },
      topic: {
        type: "string",
        description: 'Optional keyword(s) to narrow the match, e.g. "greetings", "menu", "cognates".',
      },
    },
    required: ["skill_area"],
    additionalProperties: false,
  },
};

export interface LanguageActivityEntry {
  /** Pack activity id — provenance back into the sealed pack. */
  id: string;
  title: string;
  skillAreas: readonly SkillArea[];
  /** Leading slice of the AUTHORED prompt (<=160 chars), never rewritten. */
  promptSummary: string;
  /** Case- and diacritic-folded learner-facing text for topic matching. */
  searchText: string;
}

const clip = (v: unknown, max = 200): string => String(v ?? "").slice(0, max);

/** Diacritic-insensitive fold so "café"/"espanol" match authored Spanish. */
const fold = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const summarize = (prompt: string): string =>
  prompt.length <= 160 ? prompt : `${prompt.slice(0, 159)}…`;

/**
 * Build the selectable index from a sealed pack. Exported (with the
 * injectable index parameter on the executor) so tests can exercise the
 * pack-unavailable path without unsealing the real pack.
 */
export function buildLanguageActivityIndex(pack: ContentPack): LanguageActivityEntry[] {
  const activities = Array.isArray(pack.activities) ? pack.activities : [];
  const entries: LanguageActivityEntry[] = [];
  for (const a of activities) {
    const areas = SKILL_AREAS_BY_PACK_SKILL[a.skillId];
    if (!areas) continue;
    entries.push({
      id: a.id,
      title: clip(a.title, 80),
      skillAreas: areas,
      promptSummary: summarize(a.prompt),
      // Title + prompt only: matching against internal ids/phases would let
      // a topic like "com" or "product" hit activities the learner-facing
      // text never mentions.
      searchText: fold(`${a.title} ${a.prompt}`),
    });
  }
  return entries;
}

const LINGUA_INDEX: readonly LanguageActivityEntry[] =
  buildLanguageActivityIndex(linguaStarterPack);

const PACK_PROVENANCE = {
  id: clip(linguaStarterPack.id, 80),
  version: clip(linguaStarterPack.version, 20),
  content_digest: linguaStarterPack.review?.contentDigest ?? null,
};

const SPANISH_NAMES = new Set(["es", "spa", "spanish", "espanol", "castellano", "castilian"]);

const isSpanish = (tag: string): boolean => {
  const folded = fold(tag).trim();
  // BCP-47 region/script subtags (es-MX, es-419) all share the primary "es".
  return SPANISH_NAMES.has(folded) || folded.split("-")[0] === "es";
};

export function getLanguageActivity(
  args: Record<string, unknown>,
  _ctx: DomainToolContext,
  index: readonly LanguageActivityEntry[] = LINGUA_INDEX,
): Record<string, unknown> {
  const areaArg = args.skill_area;
  if (typeof areaArg !== "string" || !(SKILL_AREAS as readonly string[]).includes(areaArg)) {
    return {
      error:
        'skill_area must be one of "vocabulary", "grammar", "comprehension", "speaking"',
    };
  }
  const area = areaArg as SkillArea;

  const langArg = args.language;
  if (langArg !== undefined && typeof langArg !== "string") {
    return { error: "language must be a BCP-47 code or language name string" };
  }
  const lang = typeof langArg === "string" ? langArg.trim() : "";
  if (lang && !isSpanish(lang)) {
    return {
      error: `no approved curriculum for '${clip(lang, 40)}' — the approved set is Spanish (es) at ACTFL Novice-Low`,
    };
  }

  const topicArg = args.topic;
  if (topicArg !== undefined && typeof topicArg !== "string") {
    return { error: "topic must be a short keyword string" };
  }
  const topicTokens =
    typeof topicArg === "string"
      ? fold(clip(topicArg, 80)).split(/\s+/).filter(Boolean).slice(0, 6)
      : [];

  if (index.length === 0) {
    return {
      error:
        "approved Spanish curriculum pack is unavailable — no activities to retrieve",
    };
  }

  const matches = index
    .filter(
      (e) =>
        e.skillAreas.includes(area) &&
        topicTokens.every((t) => e.searchText.includes(t)),
    )
    .slice(0, 3);

  if (matches.length === 0) {
    return {
      language: "es",
      activities: [],
      note: `no approved activity matches skill_area "${area}"${
        topicTokens.length > 0 ? ` and topic "${clip(topicArg, 80)}"` : ""
      } — try a broader topic or a different skill_area`,
      source_pack: PACK_PROVENANCE,
    };
  }

  return {
    language: "es",
    proficiency_source_tag: "ACTFL Novice-Low",
    alignment_note:
      "proficiency label is the source pack's authored tag, not a verified alignment claim",
    activities: matches.map((e) => ({
      id: e.id,
      title: e.title,
      skill_area: area,
      prompt_summary: e.promptSummary,
      source: "lingua starter pack (authored, reviewed)",
    })),
    source_pack: PACK_PROVENANCE,
  };
}
