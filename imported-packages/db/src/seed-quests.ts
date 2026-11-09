/**
 * Quest-chapter seed for engagement-svc.
 *
 * Authors the per-world chapters (the `quests` table) for all 14 tutor worlds defined in
 * services/engagement-svc/src/quest-worlds.ts. Idempotent: re-running inserts only missing
 * (worldKey, chapterNumber) rows via the unique constraint, so it is safe to run repeatedly.
 *
 *   DATABASE_URL=... pnpm --filter @aivo/db run db:seed:quests
 */
import { createDb } from "./index.js";
import { quests } from "./schema/index.js";

interface WorldSeed {
  key: string;
  subject: string;
  chapters: string[]; // ordered chapter titles (chapterNumber = index + 1)
}

// World keys MUST match QUEST_WORLDS in services/engagement-svc/src/quest-worlds.ts.
const WORLDS: WorldSeed[] = [
  { key: "nova_number_galaxy", subject: "Mathematics", chapters: ["Counting Comet", "Addition Asteroid", "Subtraction Star", "Multiplication Moon", "Place-Value Planet"] },
  { key: "sage_story_kingdom", subject: "English Language Arts", chapters: ["Letter Lagoon", "Rhyme Realm", "Sentence Springs", "Story Summit", "Comprehension Castle"] },
  { key: "spark_science_lab", subject: "Science", chapters: ["Living Things", "Weather Wonders", "Matter Mixers", "Force & Motion", "Earth & Space"] },
  { key: "chrono_time_tower", subject: "History", chapters: ["Long, Long Ago", "Community Helpers", "Maps & Globes", "Famous Firsts", "Timeline Trek"] },
  { key: "pixel_code_forge", subject: "Coding & Computer Science", chapters: ["Sequences", "Loops", "Conditionals", "Debug Dungeon", "Build-a-Game Boss"] },
  { key: "echo_sound_cove", subject: "Speech & Language", chapters: ["Say My Sounds", "Rhythm of Words", "Listen & Repeat", "Tongue Twisters", "Tell a Story"] },
  { key: "harmony_feelings_forest", subject: "Social-Emotional Learning", chapters: ["Name That Feeling", "Calm-Down Cove", "Kindness Trail", "Friendship Falls", "Brave Heart"] },
  { key: "atlas_world_explorer", subject: "Geography & World Cultures", chapters: ["My Neighborhood", "Continents & Oceans", "Cultures Corner", "Landmarks Lookout", "Around the World"] },
  { key: "cadence_rhythm_studio", subject: "Music & Rhythm", chapters: ["Keep the Beat", "High & Low", "Loud & Soft", "Make a Melody", "Band Together"] },
  { key: "vigor_action_arena", subject: "Physical Education & Health", chapters: ["Warm-Up Wave", "Balance Challenge", "Healthy Habits", "Team Play", "Move-It Marathon"] },
  { key: "lingua_language_lagoon", subject: "World Languages", chapters: ["Hello Around the World", "Counting in New Words", "Colors & Shapes", "Everyday Phrases", "My First Story"] },
  { key: "forge_maker_lab", subject: "STEM & Engineering", chapters: ["Simple Machines", "Build a Bridge", "Tinker Time", "Design Challenge", "Invention Showcase"] },
  { key: "compass_skill_quest", subject: "Life Skills & Executive Function", chapters: ["Get Ready, Get Set", "Plan My Day", "Focus Power", "Problem Solver", "Goal Getter"] },
  { key: "muse_art_studio", subject: "Creative Arts & Expression", chapters: ["Color Mixing", "Lines & Shapes", "Make a Pattern", "Tell It with Art", "Masterpiece"] },
];

const XP_BY_CHAPTER = [50, 60, 70, 80, 100];
const COINS_BY_CHAPTER = [10, 12, 15, 18, 25];

async function seedQuests() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL not set");
    process.exit(1);
  }
  const db = createDb(url);

  const rows = WORLDS.flatMap((w) =>
    w.chapters.map((title, i) => {
      const chapterNumber = i + 1;
      const isBoss = chapterNumber === w.chapters.length;
      return {
        worldKey: w.key,
        chapterNumber,
        title,
        description: `Chapter ${chapterNumber} of ${w.chapters.length}: ${title}.`,
        subject: w.subject,
        xpReward: XP_BY_CHAPTER[i] ?? 50,
        coinReward: COINS_BY_CHAPTER[i] ?? 10,
        bossAssessment: isBoss ? { isBoss: true, passThreshold: 80 } : {},
      };
    }),
  );

  const result = await db
    .insert(quests)
    .values(rows)
    .onConflictDoNothing({ target: [quests.worldKey, quests.chapterNumber] })
    .returning({ id: quests.id });

  console.log(`Quest seed complete: ${result.length} new chapters inserted (of ${rows.length} across ${WORLDS.length} worlds).`);
  process.exit(0);
}

seedQuests().catch((err) => {
  console.error(err);
  process.exit(1);
});
