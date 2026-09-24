// =============================================================================
// journey-json-reporter.mjs — node:test reporter for the P11 real-service
// journey lane (ci.yml job `real-service-journeys`).
// -----------------------------------------------------------------------------
// Writes ONE JSON document in the shape of `vitest --reporter=json`
// (`startTime`, `testResults[].name` = the absolute test file,
// `testResults[].assertionResults[].status`), which is the report shape the
// P11 certificate's own normalizer reads:
//
//   node scripts/release/production-certificate.mjs journeys \
//     --report <this output> --format vitest --source <id> --sha <sha> ...
//
// so the node:test suites of that lane become an aivo.journey-execution/v1
// record through the same code path as the vitest suites — no second
// normalizer. Per-case status comes from the event fields node itself sets:
//
//   test:fail                      → "failed" (including a file that failed
//                                     to load: node reports it as a failed
//                                     test named after the file)
//   test:pass with `todo` set      → "todo"
//   test:pass with `skip` set      → "skipped"
//   test:pass                      → "passed"
//
// Suite nodes (describe) are not cases. Error payloads are never copied (a
// failing assertion can carry fixture data); only the case title and status
// are written.
//
// Usage (node >= 20):
//   node --test --import tsx \
//     --test-reporter=./tests/support/journey-json-reporter.mjs \
//     --test-reporter-destination=<out.json> \
//     --test-reporter=spec --test-reporter-destination=stdout <files>
// =============================================================================

const flagged = (value) => value !== undefined && value !== false && value !== null;

/** The vitest-shaped status of one finished node:test case. */
export function caseStatus(event) {
  if (event.type === "test:fail") return "failed";
  const d = event.data ?? {};
  if (flagged(d.todo)) return "todo";
  if (flagged(d.skip)) return "skipped";
  return "passed";
}

/** Build the report from finished-case events (exported for its own test). */
export function buildReport(events, startTime) {
  const files = new Map();
  for (const event of events) {
    if (event.type !== "test:pass" && event.type !== "test:fail") continue;
    const d = event.data ?? {};
    if (d.details?.type === "suite") continue;
    const file = typeof d.file === "string" && d.file ? d.file : "<no file>";
    const list = files.get(file) ?? [];
    list.push({ title: String(d.name ?? ""), fullName: String(d.name ?? ""), status: caseStatus(event) });
    files.set(file, list);
  }
  const all = [...files.values()].flat();
  const count = (s) => all.filter((a) => a.status === s).length;
  return {
    startTime,
    success: all.length > 0 && count("failed") === 0,
    numTotalTests: all.length,
    numPassedTests: count("passed"),
    numFailedTests: count("failed"),
    numPendingTests: count("skipped"),
    numTodoTests: count("todo"),
    testResults: [...files.entries()].map(([name, assertionResults]) => ({
      name,
      status: assertionResults.some((a) => a.status === "failed") ? "failed" : "passed",
      assertionResults,
    })),
  };
}

export default async function* journeyJsonReporter(source) {
  const startTime = Date.now();
  const events = [];
  for await (const event of source) {
    if (event.type === "test:pass" || event.type === "test:fail") events.push({ type: event.type, data: event.data });
  }
  yield `${JSON.stringify(buildReport(events, startTime), null, 2)}\n`;
}
