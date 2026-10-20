/**
 * Regenerates docs/learning-experience/content-review-packet.md from the
 * reviewable-content registry. `--check` fails (exit 1) when the committed
 * packet no longer matches the shipped content (a digest changed), so a
 * reviewer is never handed stale wording.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { listReviewableItems } from "../src/services/content-review/registry.js";
import { renderReviewPacketMarkdown } from "../src/services/content-review/packet.js";

const target = resolve(dirname(fileURLToPath(import.meta.url)), "../../../docs/learning-experience/content-review-packet.md");
const rendered = renderReviewPacketMarkdown(listReviewableItems()) + "\n";
if (process.argv.includes("--check")) {
  let current = "";
  try {
    current = readFileSync(target, "utf8");
  } catch {}
  if (current !== rendered) {
    console.error("content-review packet is stale: run `pnpm --filter @aivo/learning-svc content-review:packet`");
    process.exit(1);
  }
  console.log("content-review packet is current");
} else {
  writeFileSync(target, rendered);
  console.log(`wrote ${target}`);
}
