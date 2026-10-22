/**
 * DATABASE_URL=... pnpm --filter @aivo/learning-svc task-support:seed
 *
 * Inserts the engineering-authored task-support@v1 items as `in_review`.
 * They are development content until a named reviewer approves each one.
 */
import { closeDb, createDb } from "@aivo/db";
import { seedTaskSupportItems } from "../src/services/task-support/seed.js";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}
const db = createDb(url);
try {
  const result = await seedTaskSupportItems(db);
  console.log(`[task-support:seed] inserted ${result.inserted.length}, already present ${result.existing.length} (status in_review; approval is a separate human step)`);
} finally {
  await closeDb(db);
}
