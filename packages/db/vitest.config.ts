/// <reference types="vitest" />
import { defineConfig } from "vitest/config";

/**
 * The migration round-trip suite rolls the SHARED test database back through
 * the real migrate-down runner and re-applies it (every migration after 0261).
 * While it runs, the other real-Postgres suites of this package see a schema
 * several migrations behind HEAD and fail on columns that do not exist yet —
 * a cross-file race, not a defect. It therefore runs in its own project, in a
 * later group: only after every other suite has finished.
 */
const SCHEMA_ROUND_TRIP = "src/__tests__/learner-misconception-hypotheses-migration.integration.test.ts";

export default defineConfig({
  test: {
    environment: "node",
    projects: [
      {
        extends: true,
        test: {
          name: "db",
          include: [
            "src/__tests__/**/*.test.ts",
            "src/whole-learner-policy/__tests__/**/*.test.ts",
            // The N5 inventory drift check: every learner-keyed table in the
            // schema must have a row in LEARNER_LIFECYCLE_INVENTORY.
            "src/learner-lifecycle-inventory.test.ts",
          ],
          exclude: [SCHEMA_ROUND_TRIP],
          sequence: { groupOrder: 0 },
        },
      },
      {
        extends: true,
        test: {
          name: "db-schema-round-trip",
          include: [SCHEMA_ROUND_TRIP],
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
