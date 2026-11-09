/**
 * Canonical Quest World registry for engagement-svc.
 *
 * Single source of truth used by every quest route. The web client never
 * duplicates this data — it resolves worlds through the API only. Aliases
 * exist so deep links can use either the world key (`nova_number_galaxy`)
 * or the tutor key (`nova`) and reach the same surface.
 */

export interface QuestWorld {
  key: string;
  name: string;
  tutorKey: string;
  subject: string;
  description: string;
  chapters: number;
}

export const QUEST_WORLDS: readonly QuestWorld[] = [
  {
    key: "nova_number_galaxy",
    name: "Nova's Number Galaxy",
    tutorKey: "nova",
    subject: "Mathematics",
    description: "Explore the cosmos of numbers with Nova!",
    chapters: 5,
  },
  {
    key: "sage_story_kingdom",
    name: "Sage's Story Kingdom",
    tutorKey: "sage",
    subject: "English Language Arts",
    description: "Journey through the kingdom of stories with Sage!",
    chapters: 5,
  },
  {
    key: "spark_science_lab",
    name: "Spark's Science Lab",
    tutorKey: "spark",
    subject: "Science",
    description: "Discover the wonders of science with Spark!",
    chapters: 5,
  },
  {
    key: "chrono_time_tower",
    name: "Chrono's Time Tower",
    tutorKey: "chrono",
    subject: "History",
    description: "Travel through time with Chrono!",
    chapters: 5,
  },
  {
    key: "pixel_code_forge",
    name: "Pixel's Code Forge",
    tutorKey: "pixel",
    subject: "Coding & Computer Science",
    description: "Build amazing things with Pixel!",
    chapters: 5,
  },
  {
    key: "echo_sound_cove",
    name: "Echo's Sound Cove",
    tutorKey: "echo",
    subject: "Speech & Language",
    description: "Make sounds and words come alive with Echo!",
    chapters: 5,
  },
  {
    key: "harmony_feelings_forest",
    name: "Harmony's Feelings Forest",
    tutorKey: "harmony",
    subject: "Social-Emotional Learning",
    description: "Explore big feelings and kindness with Harmony!",
    chapters: 5,
  },
  {
    key: "atlas_world_explorer",
    name: "Atlas's World Explorer",
    tutorKey: "atlas",
    subject: "Geography & World Cultures",
    description: "Travel the globe and meet new cultures with Atlas!",
    chapters: 5,
  },
  {
    key: "cadence_rhythm_studio",
    name: "Cadence's Rhythm Studio",
    tutorKey: "cadence",
    subject: "Music & Rhythm",
    description: "Make music and keep the beat with Cadence!",
    chapters: 5,
  },
  {
    key: "vigor_action_arena",
    name: "Vigor's Action Arena",
    tutorKey: "vigor",
    subject: "Physical Education & Health",
    description: "Move, play, and stay healthy with Vigor!",
    chapters: 5,
  },
  {
    key: "lingua_language_lagoon",
    name: "Lingua's Language Lagoon",
    tutorKey: "lingua",
    subject: "World Languages",
    description: "Discover words from around the world with Lingua!",
    chapters: 5,
  },
  {
    key: "forge_maker_lab",
    name: "Forge's Maker Lab",
    tutorKey: "forge",
    subject: "STEM & Engineering",
    description: "Design and build inventions with Forge!",
    chapters: 5,
  },
  {
    key: "compass_skill_quest",
    name: "Compass's Skill Quest",
    tutorKey: "compass",
    subject: "Life Skills & Executive Function",
    description: "Get ready for anything with Compass!",
    chapters: 5,
  },
  {
    key: "muse_art_studio",
    name: "Muse's Art Studio",
    tutorKey: "muse",
    subject: "Creative Arts & Expression",
    description: "Create and express yourself with Muse!",
    chapters: 5,
  },
];

export const QUEST_WORLD_ALIASES: Readonly<Record<string, string>> = Object.freeze(
  QUEST_WORLDS.reduce<Record<string, string>>((acc, world) => {
    acc[world.key] = world.key;
    acc[world.tutorKey] = world.key;
    return acc;
  }, {}),
);

export function resolveQuestWorld(slugOrKey: string | undefined | null): QuestWorld | undefined {
  if (!slugOrKey) return undefined;
  const canonical = QUEST_WORLD_ALIASES[slugOrKey];
  if (!canonical) return undefined;
  return QUEST_WORLDS.find((world) => world.key === canonical);
}

export function isQuestWorldKey(value: unknown): value is string {
  return (
    typeof value === "string" && Object.prototype.hasOwnProperty.call(QUEST_WORLD_ALIASES, value)
  );
}
