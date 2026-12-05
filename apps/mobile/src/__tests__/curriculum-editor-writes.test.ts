import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * Regression locks for the native curriculum version editor (TeacherSyllabus
 * ReviewView — web ReviewEditor parity). Same static source-contract style as
 * therapist-teacher-fixes.test.ts: the RN component harness is dep-gated, so
 * these pin the wiring invariants the editor depends on:
 *
 *   1. Edits persist through the SHARED write endpoints — ONE wholesale
 *      saveCurriculumVersionUnits call (array order = orderIndex) plus
 *      updateCurriculumVersionMeta for the title, sent only when changed.
 *   2. A 409 (immutable status / concurrent publish) renders an HONEST
 *      conflict state (ConflictPanel): the server's message shows, keepMine
 *      keeps the local draft, and only the teacher-confirmed takeNewest
 *      refetches — the 409 branch itself never auto-applies server state.
 *   3. The unsaved-changes guard registers while the local draft diverges
 *      from the loaded units (JSON.stringify deep-compare).
 *   4. Reorder is real: moveUnit swaps array positions and the array index
 *      feeds orderIndex on save.
 *   5. The editOnWeb deferral no longer renders anywhere in the screen — the
 *      phone got the structured editor, not another pointer to the website.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
// Normalize CRLF so literal-\n matchers work on Windows checkouts.
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8").replace(/\r\n/g, "\n");
const screenSrc = () => read("apps/mobile/src/screens/TeacherSyllabus.tsx");

test("ReviewView persists edits through the shared write endpoints", () => {
  const src = screenSrc();
  // The two real writes, actually invoked.
  assert.match(src, /\bapi\.saveCurriculumVersionUnits\s*\(/, "units must save via api.saveCurriculumVersionUnits(...)");
  assert.match(src, /\bapi\.updateCurriculumVersionMeta\s*\(/, "the title must save via api.updateCurriculumVersionMeta(...)");
  // Title travels via the meta PATCH only when actually changed (web parity).
  assert.match(src, /trimmedTitle !== String\(data\.version\.title/, "the meta PATCH must be skipped when the title is unchanged");
  assert.match(src, /maxLength=\{255\}/, "the title input must cap at the server's 255-char column");
  // ONE wholesale units payload: array order becomes orderIndex.
  assert.match(src, /orderIndex: i/, "array order must become orderIndex in the units payload");
  // Success is server-confirmed and followed by a reload (saves reset
  // validation to pending server-side — the reload makes that visible).
  const successIdx = src.indexOf('r.status === "success" && r.data) {\n      setBanner({ text: t("review.savedToast") });');
  assert.ok(successIdx > -1, "the saved banner must be gated on the server's success envelope");
  const reloadAfter = src.indexOf("detail.reload()", successIdx);
  assert.ok(reloadAfter > successIdx, "a successful save must reload the version detail");
});

test("a 409 renders an honest conflict state and never auto-applies server state", () => {
  const src = screenSrc();
  const branches = [...src.matchAll(/SVC_409"\) \{\n(?:[^\n]*\n){1,6}?\s*\}/g)].map((m) => m[0]);
  assert.ok(branches.length >= 5, "meta save, units save, atomic save, validate and publish must each branch on SVC_409");
  for (const branch of branches) {
    // Every 409 branch hands off to the conflict state (the revision path's
    // openConflict holds the stored content in memory; it applies nothing)…
    assert.match(branch, /setConflict\(|onConflict\(|openConflict\(/, `409 branch must route to the conflict state:\n${branch}`);
    // …and NONE of them refetches/replaces the draft on its own.
    assert.ok(!branch.includes("detail.reload"), `a 409 must never auto-refetch the draft:\n${branch}`);
  }
  // The conflict UI is the StateKit ConflictPanel: keepMine keeps the local
  // draft (dismiss only), takeNewest is the teacher-confirmed reload.
  assert.match(src, /<ConflictPanel/, "the conflict state must render ConflictPanel");
  assert.match(src, /onKeepMine=\{\(\) => setConflict\(null\)\}/, "keepMine must only dismiss — the local draft stays");
  const takeNewest = src.match(/onTakeNewest=\{\(\) => \{[\s\S]{0,240}?\}\}/);
  assert.ok(takeNewest, "takeNewest handler must exist");
  assert.match(takeNewest![0], /detail\.reload\(\)/, "takeNewest is the explicit refetch-and-replace");
});

test("the draft registers the unsaved-changes guard while it diverges", () => {
  const src = screenSrc();
  assert.match(src, /useUnsavedChanges\(/, "the screen must register useUnsavedChanges(...)");
  // Deep-compare via JSON.stringify against the last-loaded snapshot.
  assert.match(src, /JSON\.stringify\(\{ title: versionTitle, units \}\) !== loadedSnapshot/);
  assert.match(src, /useUnsavedChanges\("teacher-syllabus-review", dirty,/);
});

test("unit reorder exists and drives the saved order", () => {
  const src = screenSrc();
  assert.match(src, /const moveUnit = \(index: number, dir: -1 \| 1\)/, "moveUnit must exist");
  assert.match(src, /moveUnit\(index, -1\)/, "the move-up button must call moveUnit");
  assert.match(src, /moveUnit\(index, 1\)/, "the move-down button must call moveUnit");
});

test("the editOnWeb deferral no longer renders — the phone has the editor", () => {
  const src = screenSrc();
  assert.ok(!src.includes("editOnWeb"), "the edit-on-web deferral must be gone from the screen");
  // The editor's structural pieces exist in its place.
  assert.match(src, /t\("review\.addUnit"\)/);
  assert.match(src, /t\("review\.addObjective"\)/);
  assert.match(src, /t\("review\.removeUnit"\)/);
  // Two-tap delete: arming state precedes the destructive removeUnit call.
  assert.match(src, /setRemoveArmedKey\(unit\.key\)/);
  assert.match(src, /removeArmedKey === unit\.key/);
});

/**
 * Revision-safe path (docs/curriculum-classroom-alignment/CONTRACT.md §1).
 * Behaviour is covered by the jest suite (TeacherSyllabusReview.test.tsx);
 * these pin the wiring a refactor must not quietly undo.
 */
test("the revision path saves atomically and never refetches after a save", () => {
  const src = screenSrc();
  const start = src.indexOf("const saveAtRevision = async");
  const end = src.indexOf("/** Legacy path (no revision capability): today's two-call save");
  assert.ok(start > -1 && end > start, "saveAtRevision must exist ahead of the legacy save");
  const body = src.slice(start, end);
  assert.match(body, /saveCurriculumVersionContent\(versionId, \{\n\s*expectedRevision: base\.number,/, "the atomic save must send the base revision");
  assert.ok(!body.includes("detail.reload"), "the loaded snapshot comes from the save response, never a refetch");
  assert.ok(!body.includes("getCurriculumVersionDetail"), "a successful save must not re-read the version");
  assert.match(body, /applyServer\(next\)/, "the save response replaces the loaded snapshot");
});

test("publish is bound to the acknowledged revision and gated on a clean, checked draft", () => {
  const src = screenSrc();
  assert.match(
    src,
    /const publishAllowed = capable && !dirty && !saving && !validating && !resolving && !conflicted && checkedThisRevision;/,
    "Publish needs a clean draft, no in-flight work, no unresolved conflict and a check of this revision",
  );
  assert.match(src, /validatedRevision === baseRevision\.number/, "the check must be of the base revision");
  assert.match(src, /publishCurriculumVersionAtRevision\(versionId, \{ \.\.\.input, expectedRevision \}\)/);
  // The only place the revision path opens the panel is behind the gate.
  assert.match(src, /if \(editable && publishAllowed\) setPublishOpen\(true\);/);
  assert.match(src, /if \(capable && publishOpen && !publishAllowed\) setPublishOpen\(false\);/);
});

test("Save & check validates the revision the save returned", () => {
  const src = screenSrc();
  assert.match(src, /const rev = dirty \? await saveAtRevision\(\) : baseRevision;\n\s*if \(rev\) await validateAtRevision\(rev\);/);
  assert.match(src, /validateCurriculumStandardsAtRevision\(versionId, rev\.number\)/);
});

test("the web handoff saves first and opens exactly this version", () => {
  const src = screenSrc();
  assert.match(src, /const path = `\/teacher\/syllabus\?versionId=\$\{versionId\}`;/);
  // RT-24: the shared helper, failing closed on Android when no Custom Tabs browser exists.
  assert.match(src, /await openExternal\(url, \{\n\s*requireCustomTabs: true,/);
  const start = src.indexOf("const openOnWeb = async");
  const body = src.slice(start, src.indexOf("const refreshAfterHandoff", start));
  const save = body.indexOf("await saveAtRevision()");
  const open = body.indexOf("openExternal(");
  assert.ok(save > -1 && open > save, "a dirty draft is saved before the browser opens");
  assert.match(body, /if \(!rev\) \{\n\s*setHandoff\("saveFailed"\);\n\s*return;/, "a failed save aborts the handoff");
  assert.ok(!/Sync now|syncNow/.test(src), "class sync stays admin-scoped: no teacher sync control");
});
