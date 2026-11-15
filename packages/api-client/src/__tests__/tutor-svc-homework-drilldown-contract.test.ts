/**
 * X30: every single-learner homework drilldown route (tutor-svc
 * verifyLearnerOwnership) answers 503 "Audit trail unavailable" when an
 * admitted admin read cannot write its audit row, like the parent list route
 * already did. The generated document must list that 503 on each of them.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const spec = JSON.parse(readFileSync(path.resolve(HERE, "..", "..", "openapi", "tutor-svc.json"), "utf8"));

const DRILLDOWN: Array<[string, string]> = [
  ["/api/tutors/homework/upload", "post"],
  ["/api/tutors/homework/capabilities", "get"],
  ["/api/tutors/homework/{assignmentId}/correction", "post"],
  ["/api/tutors/homework/{assignmentId}/recognition", "get"],
  ["/api/tutors/homework/{assignmentId}/artifact", "get"],
  ["/api/tutors/homework/{assignmentId}/cancel", "post"],
  ["/api/tutors/homework/learner/{learnerId}", "get"],
  ["/api/tutors/homework/{assignmentId}", "get"],
  ["/api/tutors/homework/session/start", "post"],
  ["/api/tutors/homework/session/{sessionId}/state", "get"],
  ["/api/tutors/homework/session/{sessionId}/state", "patch"],
  ["/api/tutors/homework/session/{sessionId}/message", "post"],
  ["/api/tutors/homework/session/{sessionId}/complete", "post"],
  ["/api/tutors/homework/parent/{parentId}", "get"],
];

describe("tutor-svc homework drilldown contract (X30)", () => {
  for (const [p, method] of DRILLDOWN) {
    it(`${method.toUpperCase()} ${p} lists 503`, () => {
      const op = spec.paths[p]?.[method];
      expect(op, `${method} ${p} is in the document`).toBeTruthy();
      expect(Object.keys(op.responses)).toContain("503");
    });
  }
});
