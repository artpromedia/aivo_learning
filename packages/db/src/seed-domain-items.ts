/**
 * abc-design §A — starter domain item bank.
 *
 * Seeds one clearly-marked approved item per auto-scored family so the
 * banked-item flows (serve → score → stats) work end-to-end. Idempotent:
 * re-running inserts only missing (item_key, version) rows.
 *
 *   DATABASE_URL=... pnpm --filter @aivo/db run db:seed:domain-items
 */
import { createDb } from "./index.js";
import { domainItems } from "./schema/index.js";

const SEED_AUTHOR = "seed:domain-item-bank";

export const SEED_ITEMS = [
  {
    itemKey: "seed.chr-seq.timeline-001",
    version: 1,
    schema: "CHR-SEQ@v1",
    construct: "sequencing-events",
    payload: { events: ["seed.event.harvest", "seed.event.planting", "seed.event.watering"], prompt: "Put the farming steps in order. (Seed item)" },
    answerKey: { order: ["seed.event.planting", "seed.event.watering", "seed.event.harvest"] },
    scoringMode: "auto",
  },
  {
    itemKey: "seed.atl-map.route-001",
    version: 1,
    schema: "ATL-MAP@v1",
    construct: "spatial-routes",
    payload: {
      routeNodes: [
        { id: "home", label: "Home" },
        { id: "park", label: "Park" },
        { id: "school", label: "School" },
      ],
      prompt: "Trace the route Home → Park → School. (Seed item)",
    },
    answerKey: { route: ["home", "park", "school"] },
    scoringMode: "auto",
  },
  {
    itemKey: "seed.cad-beat.tap-001",
    version: 1,
    schema: "CAD-BEAT@v1",
    construct: "rhythm-timing",
    payload: { beats: 4, bpm: 90, prompt: "Tap each beat. (Seed item)" },
    answerKey: { beats: 4 },
    scoringMode: "auto",
  },
  {
    itemKey: "seed.cad-note.id-001",
    version: 1,
    schema: "CAD-NOTE@v1",
    construct: "note-identification",
    payload: { notes: ["do", "re", "mi"], prompt: "Pick the note you hear. (Seed item)" },
    answerKey: { noteId: "mi" },
    scoringMode: "auto",
  },
  {
    itemKey: "seed.nova-ratio.cells-001",
    version: 1,
    schema: "NOVA-RATIO@v1",
    construct: "ratio-equivalence",
    payload: { rows: [{ cells: [2, 4, null] }], prompt: "Fill the missing cell so the row doubles. (Seed item)" },
    answerKey: { cells: { "0:2": 8 }, tolerance: 0 },
    scoringMode: "auto",
  },
  {
    itemKey: "seed.sage-comp.choice-001",
    version: 1,
    schema: "SAGE-COMP@v1",
    construct: "reading-comprehension",
    payload: { passage: "The seed hid under the soil until the rain came.", questions: [{ q: "Where was the seed?", choices: ["On a leaf", "Under the soil", "In the sky"] }] },
    answerKey: { answers: { "0": "Under the soil" } },
    scoringMode: "auto",
  },
  {
    itemKey: "seed.har-id.set-001",
    version: 1,
    schema: "HAR-ID@v1",
    construct: "emotion-identification",
    payload: {
      items: [
        { id: "happy", label: "Happy" },
        { id: "sad", label: "Sad" },
        { id: "worried", label: "Worried" },
      ],
      multiAnswer: true,
      shareSkippable: true,
      prompt: "Pick every feeling the story shows. (Seed item)",
    },
    answerKey: { ids: ["happy", "worried"] },
    scoringMode: "auto",
  },
  {
    itemKey: "seed.echo-comm.comp-001",
    version: 1,
    schema: "ECHO-COMM@v1",
    construct: "listening-comprehension",
    payload: { prompt: "You hear: 'The bird is in the tree.' Where is the bird?", choices: ["In the tree", "On the ground"], mode: "comprehension" },
    answerKey: { mode: "comprehension", choiceId: "In the tree" },
    scoringMode: "auto",
  },
  {
    itemKey: "seed.sage-wri.review-001",
    version: 1,
    schema: "SAGE-WRI@v1",
    construct: "expressive-writing",
    payload: { prompt: "Write two sentences about your favourite animal. (Seed item — adult review)", minWords: 5 },
    answerKey: null,
    scoringMode: "adult_review",
    rubric: { version: "seed-rubric@v1", dimensions: ["completes_prompt", "two_sentences"] },
  },
];

async function seed() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL must be set");
  const db = createDb(url);
  let inserted = 0;
  for (const item of SEED_ITEMS) {
    const res = await db
      .insert(domainItems)
      .values({
        itemKey: item.itemKey,
        version: item.version,
        schema: item.schema,
        construct: item.construct,
        payload: item.payload,
        answerKey: item.answerKey ?? null,
        scoringMode: item.scoringMode,
        rubric: (item as { rubric?: unknown }).rubric ?? null,
        status: "approved",
        authoredBy: SEED_AUTHOR,
        reviewedBy: SEED_AUTHOR,
        approvedAt: new Date(),
      })
      .onConflictDoNothing({ target: [domainItems.itemKey, domainItems.version] });
    inserted += (res as { rowCount?: number }).rowCount ?? 0;
  }
  console.log(`Domain item bank seed complete: ${inserted} new items (of ${SEED_ITEMS.length} seeds).`);
  process.exit(0);
}

// Seed only when run as the script; importing SEED_ITEMS (scoring tests read
// the starter items and keys from here) must not open a connection.
if (/[\\/]seed-domain-items\.[cm]?[jt]s$/.test(process.argv[1] ?? "")) {
  seed().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
