import { test, expect } from "vitest";
import * as schema from "../schema/index.js";
import { getTableConfig } from "drizzle-orm/pg-core";
import { LEARNER_LIFECYCLE_INVENTORY } from "../learner-lifecycle-inventory.js";
test("N5 every learner key has a classification or an explicit blocking review disposition", () => {
  const discovered: Array<[string, string, string[]]> = [];
  for (const [key, table] of Object.entries(schema)) {
    let c;
    try {
      c = getTableConfig(table as any);
    } catch {
      continue;
    }
    const cols = c.columns.filter((x) =>
      ["learner_id", "learner_ids", "child_id", "student_id"].includes(x.name),
    );
    if (cols.length) discovered.push([key, c.name, cols.map((x) => x.name)]);
  }
  expect(discovered.sort((a, b) => a[1].localeCompare(b[1]))).toEqual(
    LEARNER_LIFECYCLE_INVENTORY.map(([key, name, cols]) => [
      key,
      name,
      [...cols],
    ]),
  );
});
