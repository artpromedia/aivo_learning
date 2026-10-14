/** Observational probes: no production calls or learner writes. Run with tsx. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolveCurriculumTarget } from "@aivo/pedagogy";
import { applyScaffoldEvidence } from "../src/services/scaffold-fading.js";
import { runSourceIntegrityGate, hasHardFailure } from "../src/services/grounding-gates.js";
import { dbScriptStore, resolveLeveledTemplate } from "../src/services/lesson-script-generator.js";
import { PgDialect } from "drizzle-orm/pg-core";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const source = (p: string) => readFileSync(`${root}${p}`, "utf8");
const request = { subjectId: "math", enrolledGrade: "6", skill: {
  id: "math.fractions.4", title: "Equivalent fractions", gradeBand: "4",
  frameworkRefs: [{ framework: "US-CCSS", code: "4.NF.A.1" }],
} };
let target: unknown;
try { target = resolveCurriculumTarget(request); } catch (e) { target = { error: String(e) }; }
process.env.AIVO_LESSON_SCRIPT_MODE = "llm_required";
delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
let generationRequest: unknown;
const cell = { tutorSlug: "nova", subject: "math", skillCode: "math.fractions.4", topic: "fractions",
  gradeTarget: "6", deliveryLevel: "4", functioningLevel: "STANDARD", difficultyBand: "below_grade" as const,
  locale: "en", accessPlanClass: "standard" as const, curriculumVersionRef: "version-A", brainContext: {} };
await resolveLeveledTemplate({ loadActive: async () => null, save: async () => ({ id: "unused" }) }, cell,
  { warn() {} }, (async (input: unknown) => { generationRequest = input; throw new Error("probe stops before network"); }) as never);
const gate = runSourceIntegrityGate({ pinnedSources: [], citedSourceChunkIds: [] });
const sql: unknown[] = [];
const fakeDb = { select: () => ({ from: () => ({ where: (where: any) => {
  sql.push(new PgDialect().sqlToQuery(where));
  return { orderBy: () => ({ limit: async () => [] }) };
} }) }) };
await dbScriptStore(fakeDb).loadActive(cell);
await dbScriptStore(fakeDb).loadActive({ ...cell, curriculumVersionRef: "version-B" });
const route = source("services/learning-svc/src/routes/lesson-shell.ts");
const web = source("apps/web/src/lib/api/lesson-shell.ts");
const local = source("apps/web/src/server/services/lesson-shell/store.ts");
const bank = JSON.parse(source("packages/item-bank/data/assessment-bank-v2.json"));
const count = (key: string) => bank.items.reduce((a: Record<string, number>, i: any) => {
  a[i[key]] = (a[i[key]] ?? 0) + 1; return a;
}, {});
const e = [{ skillCode: "probe", attempted: 1, correct: 1, supports: 0 }];
const first = applyScaffoldEvidence({}, e, { difficultyBand: "below_grade", now: new Date("2026-10-14T00:00:00Z") });
const second = applyScaffoldEvidence(first.next, e, { difficultyBand: "below_grade", now: new Date("2026-10-14T01:00:00Z") });
console.log(JSON.stringify({ fixture: "synthetic-source-review; no production readback", databaseEffects: "none",
  R02: { location: "packages/pedagogy/src/adaptive/curriculum-target.ts", request, response: target },
  R03: { location: "services/learning-svc/src/services/lesson-script-generator.ts", request: cell, response: generationRequest, gate, hardFailure: hasHardFailure([gate]) },
  R04: { location: "dbScriptStore.loadActive", requests: ["version-A", "version-B"], queries: sql, identical: JSON.stringify(sql[0]) === JSON.stringify(sql[1]) },
  R05: { kind: "executable source probes, NOT deployed-route evidence", transportFallbackCodes: ["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "SVC_502", "SVC_503"].filter(c => web.includes(c)),
    localHasPlanner: local.includes("planAdaptiveLesson"), profileReadFailureContinues: route.includes("planning without access-profile evidence"), variantExceptionDefault: route.includes("variant") && route.includes("catch") },
  R06: { location: "packages/item-bank/data/assessment-bank-v2.json", count: bank.items.length, subjects: count("subject"), calibrationLabelsNotVerified: count("calibrationMethod") },
  R07: { location: "services/learning-svc/src/services/scaffold-fading.ts", request: e, first, second,
    staleMasteryShortcutPresent: route.includes("score >= 70"), currentEvidenceExample: { older: 95, newer: 20, anyAbove70: [20, 95].some(s => s >= 70) } },
}, null, 2));
