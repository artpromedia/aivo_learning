import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { resolveMathProblem } from "@/server/services/surfaces/service";

// The canonical learning-svc surface route and this BFF fallback must serve and score the SAME
// task for a given grade: pin every task identity/problem/answer in both copies.
const svc = readFileSync(join(__dirname, "../../../../../services/learning-svc/src/routes/surfaces.ts"), "utf8");

describe("surface math task parity (BFF ↔ learning-svc)", () => {
  for (const grade of ["PreK", "K", "Grade 2", "Grade 4", "Grade 7", "Grade 10"]) {
    it(`${grade}: same task id, version, problem and key in both services`, () => {
      const t = resolveMathProblem(grade);
      const row = new RegExp(`taskId: "${t.taskId}", version: ${t.version}, problem: "${t.problem.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}", ticks: \\[[^\\]]*\\], answer: "${t.answer.replace("/", "\\/")}"`);
      expect(svc).toMatch(row);
    });
  }
  it("learning-svc never serves the answer key", () => {
    expect(svc).not.toMatch(/answerLabel/);
  });
});
