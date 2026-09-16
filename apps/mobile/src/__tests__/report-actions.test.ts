import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * Regression locks for the mobile REPORT ACTIONS parity work (web builds a
 * client-side PDF per report; mobile now previews/downloads/shares the same
 * composition via expo-file-system + expo-sharing with an honest plain-text
 * fallback). Same static source-contract style as
 * therapist-teacher-fixes.test.ts — these pin the wiring invariants:
 *
 *   1. ParentReports performs the custom-report write (api.requestReport) and
 *      delivers files through the shared reportFile module.
 *   2. RoleReports' caregiver branch gates Download/Share on
 *      caregiver.reports.download at RENDER time AND re-checks the same
 *      permission INSIDE the action handler (grants are revocable
 *      mid-session).
 *   3. "Shared/Downloaded" copy is only set AFTER the async write + share
 *      sheet resolves — the success setState follows the awaited share call
 *      in source, never precedes it.
 *   4. The teacher View/Share actions fetch api.getTeacherReportData for the
 *      EXACT tapped row's learnerId — while the first-row read that
 *      read-parity's REQUIRED_READS pins (the web "view"-parity prefetch)
 *      stays in place.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");
const screen = (name: string) => read(`apps/mobile/src/screens/${name}`);

/** The body of `const <name> = async (...) => { ... };` — brace-matched. */
function handlerBody(src: string, name: string): string {
  const start = src.indexOf(`const ${name} = async`);
  assert.ok(start > -1, `handler ${name} must exist`);
  const open = src.indexOf("{", src.indexOf("=>", start));
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  assert.fail(`handler ${name} has unbalanced braces`);
}

test("ParentReports wires the custom-report request and the shared report-file module", () => {
  const src = screen("ParentReports.tsx");
  // The write goes through the real API wrapper (family-svc support ticket)…
  assert.match(src, /\bapi\.requestReport\(/, "must call api.requestReport(...)");
  // …scoped to the ACTIVE learner and typed "custom" (web ReportsView parity).
  assert.match(src, /api\.requestReport\(learner\.id, "custom"\)/);
  // "Requested" feedback is SERVER-CONFIRMED: the success note is set inside
  // the success-envelope branch, and the failure branch surfaces the server
  // message rather than faking success.
  const req = handlerBody(src, "onRequestCustom");
  const successIdx = req.indexOf('res.status === "success"');
  assert.ok(successIdx > -1, "request feedback must gate on the Result envelope");
  assert.ok(req.indexOf('setRequestNote({ kind: "ok" })') > successIdx, "the ok note may only follow server success");
  assert.match(req, /errorText\(res\.error,/, "failures must surface as a localized failure");
  // File delivery goes through the native counterpart of web downloadPdf.
  assert.match(src, /from "@mobile\/lib\/reportFile"/, "must import the shared reportFile module");
  assert.match(src, /\bshareReportPdf\(/, "must deliver via shareReportPdf");
});

test("reportFile is the native downloadPdf counterpart with an honest fallback", () => {
  const src = read("apps/mobile/src/lib/reportFile.ts");
  // The pure PDF composition is the web helper's, replicated with attribution.
  assert.match(src, /apps\/web\/src\/lib\/download\.ts/, "must name the web source it mirrors");
  assert.match(src, /export function buildReportPdf\(/);
  assert.match(src, /%PDF-1\.4/, "must compose the same minimal PDF the web builds");
  // Native modules are guarded — never a hard import that crashes old binaries.
  assert.match(src, /require\("expo-file-system"\)/);
  assert.match(src, /require\("expo-sharing"\)/);
  assert.ok(!/^import .*expo-file-system/m.test(src), "expo-file-system must not be statically imported");
  assert.ok(!/^import .*expo-sharing/m.test(src), "expo-sharing must not be statically imported");
  // The fallback is React Native's Share with the text content, reported as
  // kind "text" so callers can label it honestly (never "Downloaded").
  assert.match(src, /Share\.share\(/);
  assert.match(src, /kind: "text"/);
});

test("caregiver branch gates on caregiver.reports.download and RE-CHECKS at action time", () => {
  const src = screen("RoleReports.tsx");
  // Render-time gate exists…
  assert.match(src, /const canDownload = can\("caregiver\.reports\.download"\)/);
  assert.match(src, /\{canDownload \? \(/, "the Download action must only render when granted");
  // …and the SAME permission is re-checked inside the action handler, because
  // the grant can be revoked mid-session. The check must be the live can()
  // call, not the captured render-time boolean.
  const handler = handlerBody(src, "onDownload");
  assert.match(handler, /if \(!can\("caregiver\.reports\.download"\)\)/, "the handler must re-check can(...) at action time");
  assert.match(handler, /kind: "denied"/, "a revoked grant must produce the honest denied note, not a share");
  // The denied path stops the action before any share work happens.
  const deniedIdx = handler.indexOf('can("caregiver.reports.download")');
  const shareIdx = handler.indexOf("shareReportPdf(");
  assert.ok(deniedIdx > -1 && shareIdx > deniedIdx, "the permission re-check must precede the share call");
  // ScopeGate stays: caregiver reads remain scoped/gated (PR3-P1-07 surface).
  assert.match(src, /<ScopeGate/);
});

test("download/share success copy is only set AFTER the awaited share resolves", () => {
  // Both screens: the success note (which renders the sharedPdf/sharedText
  // copy) is assigned from the AWAITED outcome — in source, the setState call
  // sits after `await shareReportPdf(` and consumes its resolved value, so
  // there is no path that claims "shared" before the write + sheet finished.
  for (const [file, handler, setter] of [
    ["ParentReports.tsx", "onShare", "setShareNote"],
    ["RoleReports.tsx", "onShare", "setNote"],
    ["RoleReports.tsx", "onDownload", "setNote"],
  ] as const) {
    const body = handlerBody(screen(file), handler);
    const awaitIdx = body.indexOf("await shareReportPdf(");
    assert.ok(awaitIdx > -1, `${file}#${handler} must await shareReportPdf`);
    const successSet = body.indexOf(`${setter}(outcome.ok`);
    assert.ok(successSet > awaitIdx, `${file}#${handler}: the outcome note must be set after the awaited share`);
    // No success-kind note may be set before the share resolves (the only
    // setter call preceding the await clears the note).
    const before = body.slice(0, awaitIdx);
    assert.ok(
      !new RegExp(`${setter}\\((?!null)`).test(before.replace(/\s+/g, " ")) ||
        /setNote\(\{ reportId: rep\.id, kind: "denied" \}\)/.test(before),
      `${file}#${handler}: nothing but a clear/denied note may precede the awaited share`,
    );
  }
});

test("teacher actions fetch report data for the SELECTED row (not a hardcoded first row)", () => {
  const src = screen("RoleReports.tsx");
  // The per-row fetch uses the tapped report's learnerId…
  assert.match(src, /api\.getTeacherReportData\(rep\.learnerId\)/, "the action must fetch the tapped row's learner");
  // …with an honest failure path (no fake PDF from synthesised strings).
  const fetcher = handlerBody(src, "fetchTeacherLines");
  assert.match(fetcher, /res\.status !== "success"/);
  assert.match(fetcher, /errorText\(res\.error, t\("reportDataError"\)\)/);
  assert.match(fetcher, /return null/);
  // The first-report prefetch pinned by read-parity's REQUIRED_READS (web
  // "view"-parity read that feeds the teacherDetail strip) stays intact.
  assert.match(src, /api\.getTeacherReportData\(firstReportLearner/);
  assert.match(src, /teacherDetail/);
});

test("expo-file-system and expo-sharing are declared with SDK-54 ranges (native-affecting)", () => {
  const pkg = JSON.parse(read("apps/mobile/package.json")) as { dependencies: Record<string, string> };
  // Expo SDK 54-compatible ranges. Both are AUTOLINKED NATIVE modules — adding
  // them requires a new native build before any OTA update relies on them
  // (reportFile.ts guards at runtime and falls back to text sharing).
  assert.equal(pkg.dependencies["expo-file-system"], "~19.0.24");
  assert.equal(pkg.dependencies["expo-sharing"], "~14.0.8");
  const lock = JSON.parse(read("apps/mobile/package-lock.json")) as {
    packages: Record<string, { version?: string } | undefined>;
  };
  assert.ok(lock.packages["node_modules/expo-file-system"]?.version, "lockfile must resolve expo-file-system");
  assert.ok(lock.packages["node_modules/expo-sharing"]?.version, "lockfile must resolve expo-sharing");
});
