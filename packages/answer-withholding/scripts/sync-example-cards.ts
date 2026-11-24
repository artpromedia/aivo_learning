/**
 * Regenerates the server-held copy of the Homework Studio domain cards from
 * the client catalog (apps/web homeworkStudioModel.ts HOMEWORK_DOMAIN_CATALOG).
 *
 * The release decision judges a card as exactly the text a client renders, so
 * fixtures/homework-example-cards.json and src/example-cards.ts must equal the
 * catalog. Run it after any change to a card's learner-facing text, and bump
 * HOMEWORK_EXAMPLE_CARDS_VERSION when the text changes:
 *
 *   pnpm --filter @aivo/answer-withholding run cards:sync    (writes both files)
 *   pnpm --filter @aivo/answer-withholding run cards:check   (CI: ci.yml verify-test-shard)
 *
 * `--check` exits 1 when either file is out of date and writes nothing.
 *
 * Only the live registry is generated here. The card rules are tested on a
 * frozen set of answer-bearing cards no client renders
 * (fixtures/homework-example-cards.answer-bearing-test-set.json), which this
 * script never touches.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HOMEWORK_DOMAIN_CATALOG } from "../../../apps/web/src/components/learner/homework/homeworkStudioModel";

const VERSION = "homework-example-cards/3";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = resolve(root, "fixtures/homework-example-cards.json");
const sourcePath = resolve(root, "src/example-cards.ts");

const cards = HOMEWORK_DOMAIN_CATALOG.map((d) => ({
  cardId: d.domainKey,
  example: {
    badge: d.parallelModel.badge,
    parallelPrompt: d.parallelModel.parallelPrompt,
    steps: d.parallelModel.steps,
    integrityNote: d.parallelModel.integrityNote,
    representationTitle: d.representationTitle,
    representationPrompt: d.representationPrompt,
    representationSteps: d.representationSteps,
  },
  guided: {
    guidedPrompts: d.guidedPrompts,
    workNotesLabel: d.workNotesLabel,
    workNotesPlaceholder: d.workNotesPlaceholder,
  },
  suggestedReplies: d.coachPrompts,
}));

const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as { note: string };
const nextFixture = `${JSON.stringify({ note: fixture.note, version: VERSION, cards }, null, 2)}\n`;

const source = readFileSync(sourcePath, "utf8");
const versionLine = /export const HOMEWORK_EXAMPLE_CARDS_VERSION = "[^"]+";/;
const cardsStart = source.indexOf("export const HOMEWORK_EXAMPLE_CARDS: readonly HomeworkExampleCard[] = ");
if (!versionLine.test(source) || cardsStart < 0) throw new Error("src/example-cards.ts no longer has the expected shape");
const nextSource =
  source.slice(0, cardsStart).replace(versionLine, `export const HOMEWORK_EXAMPLE_CARDS_VERSION = "${VERSION}";`) +
  `export const HOMEWORK_EXAMPLE_CARDS: readonly HomeworkExampleCard[] = ${JSON.stringify(cards, null, 2)};\n`;

const stale = [
  readFileSync(fixturePath, "utf8") !== nextFixture ? "fixtures/homework-example-cards.json" : null,
  source !== nextSource ? "src/example-cards.ts" : null,
].filter(Boolean);

if (process.argv.includes("--check")) {
  if (stale.length > 0) {
    console.error(`[sync-example-cards] out of date: ${stale.join(", ")}`);
    process.exit(1);
  }
  console.log("[sync-example-cards] up to date");
} else {
  writeFileSync(fixturePath, nextFixture);
  writeFileSync(sourcePath, nextSource);
  console.log(`[sync-example-cards] wrote ${stale.length ? stale.join(", ") : "nothing (already current)"}`);
}
