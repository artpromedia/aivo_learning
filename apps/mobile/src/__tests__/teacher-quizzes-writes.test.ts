import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * Regression locks for the TeacherQuizzes write workspace (web parity with
 * /teacher/quizzes + /teacher/quizzes/[id]). Same static source-contract style
 * as therapist-teacher-fixes.test.ts — the RN component harness is dep-gated,
 * so these pin the wiring invariants the screen depends on:
 *
 *   1. Every write goes through the shared api layer (create/update/addQ/
 *      deleteQ/delete) and results come from api.getQuizResults — no local
 *      fabrication.
 *   2. Publish is gated on the REAL question count before any PATCH fires
 *      (web parity: an empty quiz can never be published).
 *   3. Share.share is reachable only behind a published check, and the
 *      canonical /quiz/[id] link is composed AFTER that check.
 *   4. "Saved/Published/…" success banners render only inside
 *      res.status === "success" branches — server-confirmed, never optimistic.
 *   5. The screen consumes the RouteIntent (useRouteIntent + params.id), the
 *      destination-contract evidence for /teacher/quizzes/[id] and /quiz/[id].
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");
const src = read("apps/mobile/src/screens/TeacherQuizzes.tsx");

test("all quiz writes + the results read go through the shared api layer", () => {
  for (const call of [
    "api.createQuiz(",
    "api.updateQuiz(",
    "api.addQuizQuestion(",
    "api.deleteQuizQuestion(",
    "api.deleteQuiz(",
    "api.getQuizResults(",
    // reads backing the workspace (web read parity)
    "api.listQuizzes(",
    "api.getQuiz(",
  ]) {
    assert.ok(src.includes(call), `TeacherQuizzes must call ${call}...)`);
  }
});

test("publish is gated on the question count BEFORE the status PATCH", () => {
  const gateIdx = src.indexOf('next === "published" && questions.length === 0');
  assert.ok(gateIdx > -1, "must block publishing a quiz with zero questions (web parity)");
  const patchIdx = src.indexOf("await api.updateQuiz(id, { status: next })");
  assert.ok(patchIdx > -1, "status changes go through api.updateQuiz(id, { status })");
  assert.ok(gateIdx < patchIdx, "the empty-quiz gate must run before the PATCH is issued");
  // The gate exits the handler — no API call may follow on that path.
  const gateBlock = src.slice(gateIdx, gateIdx + 220);
  assert.match(gateBlock, /return;/, "the empty-quiz gate must return without calling the API");
});

test("Share.share fires only behind a published check, link composed after it", () => {
  assert.equal(src.split("Share.share(").length, 2, "exactly one Share.share call site");
  const fnIdx = src.indexOf("const shareQuiz");
  const callIdx = src.indexOf("Share.share(", fnIdx);
  const guardIdx = src.indexOf('!== "published"', fnIdx);
  const linkIdx = src.indexOf("apiUrl(", fnIdx);
  assert.ok(fnIdx > -1 && callIdx > fnIdx, "shareQuiz handler must own the Share.share call");
  assert.ok(guardIdx > fnIdx && guardIdx < callIdx, "the published check must precede Share.share");
  assert.ok(linkIdx > guardIdx && linkIdx < callIdx, "the canonical apiUrl(/quiz/[id]) link is composed after the published check and before sharing");
  // The link is the canonical global take route.
  assert.match(src, /apiUrl\(`\/quiz\/\$\{id\}`\)/);
});

test("success banners render only inside res.status === \"success\" branches", () => {
  const lines = src.split("\n");
  let offset = 0;
  let successBanners = 0;
  for (const line of lines) {
    const col = line.indexOf("setBanner({");
    if (col > -1 && !line.includes("warn: true")) {
      // A success confirmation. The nearest preceding text must be the
      // server-confirmed branch guard, not an optimistic call site.
      const at = offset + col;
      const guard = src.lastIndexOf('.status === "success"', at);
      assert.ok(guard > -1 && at - guard < 400, `success banner not gated on server success: ${line.trim()}`);
      successBanners++;
    }
    offset += line.length + 1;
  }
  assert.ok(successBanners >= 4, `expected the saved/published/question banners to be present (found ${successBanners})`);
});

test("delete quiz: two-tap confirm, and the list only updates after server success", () => {
  const armIdx = src.indexOf("setArmDelete(true)");
  const delIdx = src.indexOf("await api.deleteQuiz(");
  assert.ok(armIdx > -1 && delIdx > -1 && armIdx < delIdx, "first tap must only arm the confirm; the API fires on the second tap");
  const succIdx = src.indexOf('.status === "success"', delIdx);
  const onDeletedIdx = src.indexOf("onDeleted()", delIdx);
  assert.ok(succIdx > delIdx && onDeletedIdx > succIdx, "onDeleted (list refresh + banner) may only run after the server confirms the delete");
});

test("create quiz opens the new quiz's detail only after server success", () => {
  const createIdx = src.indexOf("await api.createQuiz(");
  assert.ok(createIdx > -1);
  const succIdx = src.indexOf('res.status === "success" && res.data', createIdx);
  const openIdx = src.indexOf("onCreated(res.data.id)", createIdx);
  assert.ok(succIdx > createIdx && openIdx > succIdx, "detail may only open for a server-created quiz id");
});

test("add-question composer mirrors the web AddQuestion validation", () => {
  assert.match(src, /opts\.length < 2/, "multiple choice requires at least two non-empty options");
  for (const key of ['t("promptRequired")', 't("optionsMin")', 't("correctRequired")', 't("saRequired")']) {
    assert.ok(src.includes(key), `validation message ${key} must be wired`);
  }
});

test("unsaved-changes guards arm on the composer and the details editor", () => {
  assert.ok(src.includes('useUnsavedChanges("teacher-quiz-question"'), "add-question composer must register a nav guard");
  assert.ok(src.includes('useUnsavedChanges("teacher-quiz-details"'), "title/subject editor must register a nav guard");
});

test("quiz delete adopts the pre-delete impact gate (design F1, server-enforced)", () => {
  // The FIRST tap reads the server impact before anything arms…
  const impactIdx = src.indexOf("api.getQuizImpact(");
  const deleteIdx = src.indexOf("api.deleteQuiz(");
  assert.ok(impactIdx > -1, "removeQuiz must read api.getQuizImpact before deleting");
  assert.ok(deleteIdx > impactIdx, "the DELETE may only run after the impact gate");
  // …a published quiz is BLOCKED with the actionable reason (unpublish first),
  // never a raw deleteError after the fact.
  assert.match(src, /canDelete/);
  assert.ok(src.includes('t("deleteBlockedPublished")'), "publish-blocked reason must be the named copy");
  // The two-tap confirm is kept (arm → confirm).
  assert.match(src, /setArmDelete\(true\)/);
  // The DELETE carries If-Match from the impact read's version token…
  assert.match(src, /setDeleteVersion\(impact\.data\.version\)/);
  assert.match(src, /ifMatch: deleteVersion/);
  // …and a 409/412 re-reads + re-gates with the honest conflict banner
  // instead of retrying the stale delete.
  assert.match(src, /VERSION_CONFLICT/);
  assert.match(src, /STATE_CHANGED/);
  assert.ok(src.includes('t("deleteConflict")'), "conflict banner must be the named copy");
});

test("the screen consumes the RouteIntent (destination-contract evidence)", () => {
  assert.ok(src.includes("useRouteIntent("), "must read the RouteIntent addressed to the quizzes screen");
  assert.ok(src.includes("params.id"), "must open the EXACT quiz named by intent.params.id");
  // Honest not-found for an unresolvable id — never the list silently.
  assert.match(src, /RecoveryCard/);
  assert.match(src, /kind="not-found"/);
});
