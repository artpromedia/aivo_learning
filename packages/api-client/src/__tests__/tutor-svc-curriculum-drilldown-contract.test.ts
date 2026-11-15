/**
 * X29/X30 class: the legacy curriculum routes whose authority is tutor-svc
 * routes/curriculum.ts verifyLearnerOwnership answer 503 "Audit trail
 * unavailable" when an admitted admin access cannot write its audit row
 * (as the homework drilldown does). The generated document must list it.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const spec = JSON.parse(readFileSync(path.resolve(HERE, "..", "..", "openapi", "tutor-svc.json"), "utf8"));

const DRILLDOWN: Array<[string, string]> = [
  ["/api/tutors/curriculum/upload", "post"],
  ["/api/tutors/curriculum/learner/{learnerId}", "get"],
  ["/api/tutors/curriculum/learner/{learnerId}/active", "get"],
  ["/api/tutors/curriculum/{id}", "delete"],
];

describe("tutor-svc curriculum drilldown contract", () => {
  for (const [p, method] of DRILLDOWN) {
    it(`${method.toUpperCase()} ${p} lists 503`, () => {
      const op = spec.paths[p]?.[method];
      expect(op, `${method} ${p} is in the document`).toBeTruthy();
      expect(Object.keys(op.responses)).toContain("503");
    });
  }
});
