import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { WEB_TO_MOBILE_ROUTE_PARITY } from "../routeParity.ts";
import { destinationContract } from "../navigation/destinationContracts.ts";

/**
 * Per-session lesson review — deep-link destination contract
 * (web /parent/learners/[learnerId]/sessions/[sessionId]; Design: AIVO Parent
 * Educator Review spec §1).
 *
 * The runtime parity suite proves the ROUTE resolves and that the declared
 * contract's evidence exists. These assertions pin the things that make the
 * destination honest rather than merely declared:
 *
 *   • the row points at a dedicated screen, not a surface that ignores the
 *     record identity;
 *   • the sessionId IS the read (getLessonShellSummary) and the learnerId is
 *     verified against the summary's own learnerId;
 *   • a 404 ends on the not-found recovery instead of a stand-in session;
 *   • the screen is routed in App.tsx and gated to the role whose parity table
 *     declares the route;
 *   • every string is a catalog key, present in ALL ten locales;
 *   • nothing parent-facing names a provider or a model.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

const ROUTE = "learners/[learnerId]/sessions/[sessionId]";
const LEARNER_ROUTE = "lessons/[sessionId]";
const src = read("apps/mobile/src/screens/SessionReview.tsx");
const learnerSrc = read("apps/mobile/src/screens/LearnerSessionReview.tsx");
const LOCALES = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"];

test("the per-session route maps to a dedicated screen, not a surface that drops the session", () => {
  const row = WEB_TO_MOBILE_ROUTE_PARITY.parent[ROUTE];
  assert.ok(row, `parent/${ROUTE} must carry a literal parity row`);
  assert.equal(row.mobileScreen, "session-review");
  assert.equal(row.component, "SessionReview");
});

test("the destination contract consumes BOTH dynamic params of the route", () => {
  const contract = destinationContract("SessionReview");
  assert.ok(contract, "SessionReview must declare a destination contract");
  assert.ok(contract!.consumes.includes("sessionId"), "sessionId must be consumed");
  assert.ok(contract!.consumes.includes("learnerId"), "learnerId must be consumed");
  for (const evidence of contract!.evidence) {
    assert.ok(src.includes(evidence), `SessionReview source must contain the evidence "${evidence}"`);
  }
});

test("the learner lesson review route consumes its session id", () => {
  const row = WEB_TO_MOBILE_ROUTE_PARITY.learner[LEARNER_ROUTE];
  assert.ok(row, `learner/${LEARNER_ROUTE} must carry a literal parity row`);
  assert.equal(row.mobileScreen, "learner-session-review");
  assert.equal(row.component, "LearnerSessionReview");
  const contract = destinationContract("LearnerSessionReview");
  assert.ok(contract, "LearnerSessionReview must declare a destination contract");
  assert.deepEqual(contract!.consumes, ["sessionId"]);
  for (const evidence of contract!.evidence) {
    assert.ok(learnerSrc.includes(evidence), `LearnerSessionReview source must contain "${evidence}"`);
  }
});

test("the sessionId IS the read, and the learnerId is verified against the payload", () => {
  // The read is the per-session endpoint, never the learner-wide list with the
  // session id thrown away.
  assert.match(src, /import\s*\{\s*getLessonShellSummary\s*\}\s*from\s*"@\/lib\/api\/lesson-shell"/);
  assert.match(src, /getLessonShellSummary\(sessionId\)/);
  assert.doesNotMatch(src, /listLessonShellSummaries/);
  // Context safety: a link addressed to one child can never paint another's.
  assert.match(src, /summary\.learnerId !== learnerId/);
});

test("missing / not-found sessions end on the honest recovery, never a stand-in", () => {
  assert.match(src, /NOT_FOUND_CODES = new Set\(\["NOT_FOUND", "SVC_404"\]\)/);
  assert.match(src, /if \(!sessionId\) return notFound;/);
  assert.match(src, /NOT_FOUND_CODES\.has\(row\.error\?\.code \?\? ""\)/);
  // Loading / server-error / empty all use the mobile-parent result boundary.
  assert.match(src, /ParentResultBoundary</);
  assert.match(src, /result=\{row\}/);
  assert.doesNotMatch(src, /DataState</);
  assert.match(src, /kind="not-found"/);
});

test("App.tsx routes the screen for the role whose parity table declares the route", () => {
  const app = read("apps/mobile/App.tsx");
  assert.match(app, /import \{ SessionReview \} from "@mobile\/screens\/SessionReview";/);
  assert.match(app, /import \{ LearnerSessionReview \} from "@mobile\/screens\/LearnerSessionReview";/);
  assert.match(app, /role === "parent" && screen === "session-review" \? <SessionReview/);
  // The route is parent-only in routeParity — no other role table declares it.
  for (const role of ["caregiver", "teacher", "therapist", "learner"] as const) {
    assert.equal(
      WEB_TO_MOBILE_ROUTE_PARITY[role][ROUTE],
      undefined,
      `${role} must not declare the parent per-session review route`,
    );
  }
});

test("LearnerApp renders the learner session review, not the unreachable AdultApp", () => {
  const app = read("apps/mobile/App.tsx");
  const learnerStart = app.indexOf("function LearnerApp(");
  const learnerEnd = app.indexOf("function RoleSwitcher()", learnerStart);
  assert.ok(learnerStart >= 0 && learnerEnd > learnerStart, "LearnerApp boundaries must remain discoverable");
  const learnerApp = app.slice(learnerStart, learnerEnd);
  assert.match(
    learnerApp,
    /case "learner-session-review":\s*body = <LearnerSessionReview tablet=\{tablet\} \/>;\s*break;/,
  );

  const adultStart = app.indexOf("function AdultApp(");
  const appRoot = app.indexOf("export default function App()", adultStart);
  assert.ok(adultStart >= 0 && appRoot > adultStart, "AdultApp boundaries must remain discoverable");
  assert.doesNotMatch(app.slice(adultStart, appRoot), /screen === "learner-session-review"/);
  assert.match(app, /authRole === "learner"[\s\S]{0,1000}<LearnerApp tablet=\{tablet\} \/>/);
});

test("every string on the screen is a catalog key, present in all ten locales", () => {
  const used = new Set([...src.matchAll(/\bt\("([A-Za-z0-9_]+)"/g)].map((m) => m[1]));
  const lessonKeys = new Set(["completeBack", "completeIndependent", "completeUnscoredChip", "completeUnscoredBody"]);
  // The explainer outcome keys are resolved through a mapper, not a literal
  // t("…") call — assert them explicitly so the mapping can't rot.
  for (const k of [
    "explainerOffered", "explainerWatched", "explainerPartial",
    "explainerSkipped", "explainerFallback", "explainerUnavailable",
  ]) used.add(k);
  assert.ok(used.size >= 20, `expected the screen to draw its copy from the catalog, saw ${used.size} keys`);
  assert.match(src, /useTranslations\("mobile\.pages\.sessionReview"\)/);

  for (const locale of LOCALES) {
    const catalog = JSON.parse(read(`apps/web/messages/${locale}.json`));
    const reviewBlock = catalog?.mobile?.pages?.sessionReview;
    const lessonBlock = catalog?.learner?.lesson;
    assert.ok(reviewBlock, `${locale}.json is missing mobile.pages.sessionReview`);
    assert.ok(lessonBlock, `${locale}.json is missing learner.lesson`);
    for (const key of used) {
      const block = lessonKeys.has(key) ? lessonBlock : reviewBlock;
      assert.equal(
        typeof block[key],
        "string",
        `${locale}.json: ${lessonKeys.has(key) ? "learner.lesson" : "mobile.pages.sessionReview"}.${key} is missing`,
      );
      assert.ok(block[key].trim().length > 0, `${locale}.json: ${key} is empty`);
    }
  }
});

test("the parent-facing review names no provider or model", () => {
  for (const forbidden of [
    /openai/i, /\bgpt-?\d/i, /anthropic/i, /\bclaude\b/i, /gemini/i,
    /\bllama\b/i, /mistral/i, /bedrock/i, /vertex ?ai/i, /modelName/,
  ]) {
    assert.doesNotMatch(src, forbidden, `SessionReview must not reference ${forbidden}`);
  }
});
