// =============================================================================
// db-certification-node-reporter.mjs — machine-readable node:test reporter for
// the P07 real-Postgres certification (scripts/ci/db-certification.mjs).
// -----------------------------------------------------------------------------
// Emits one JSON object per line for every `test:pass` / `test:fail` event
// (declaration order; node reports children before their parent) plus the
// run's closing `test:diagnostic` summary lines. The certification parses
// THIS file, never console text: per-case outcome (pass / fail / skip / todo)
// comes from the event fields node itself sets.
//
// Deliberately NOT carried: error stacks, `cause`, actual/expected values or
// any other payload a failing assertion may hold (fixture data could ride
// along). A failure keeps only its error name/code, node's failureType and
// the first line of the message, which the certification sanitizes again
// before it reaches an artifact.
//
// Usage (node >= 20):
//   node --test --test-reporter=<abs path to this file> \
//        --test-reporter-destination=<out.ndjson> ...
// =============================================================================

const MAX_MESSAGE = 400;

function firstLine(value) {
  if (typeof value !== "string") return undefined;
  const line = value.split("\n", 1)[0];
  return line.length > MAX_MESSAGE ? `${line.slice(0, MAX_MESSAGE)}…` : line;
}

function normalizeFlag(value) {
  // node sets skip/todo to `true` or to the reason string; absent otherwise.
  if (value === undefined || value === false || value === null) return undefined;
  return typeof value === "string" ? value : true;
}

function errorSummary(error) {
  if (!error || typeof error !== "object") return undefined;
  const inner = error.cause && typeof error.cause === "object" ? error.cause : null;
  return {
    failureType: error.failureType,
    name: inner?.name ?? error.name,
    code: inner?.code ?? error.code,
    message: firstLine(inner?.message ?? error.message),
  };
}

export default async function* dbCertificationReporter(source) {
  for await (const event of source) {
    if (event.type === "test:pass" || event.type === "test:fail") {
      const d = event.data ?? {};
      yield `${JSON.stringify({
        event: event.type === "test:pass" ? "pass" : "fail",
        file: d.file,
        name: d.name,
        nesting: d.nesting,
        testNumber: d.testNumber,
        type: d.details?.type,
        skip: normalizeFlag(d.skip),
        todo: normalizeFlag(d.todo),
        durationMs: typeof d.details?.duration_ms === "number" ? Math.round(d.details.duration_ms) : undefined,
        error: event.type === "test:fail" ? errorSummary(d.details?.error) : undefined,
      })}\n`;
    } else if (event.type === "test:diagnostic" && (event.data?.nesting ?? 0) === 0 && !event.data?.file) {
      const m = /^(tests|suites|pass|fail|cancelled|skipped|todo) (\d+)$/.exec(event.data?.message ?? "");
      if (m) yield `${JSON.stringify({ event: "summary", key: m[1], value: Number(m[2]) })}\n`;
    }
  }
}
