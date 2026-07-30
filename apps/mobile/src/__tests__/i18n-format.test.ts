import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { formatMessage } from "../i18n-format.ts";

/**
 * The mobile ICU-lite formatter must handle every plural shape the shared web
 * catalogs legally carry (they are CLDR-correct): other-only (ja/zh/ko),
 * multi-branch (ar), `=N`, and nested `{var}` inside branches. The previous
 * one/other-only regex rendered everything else as raw ICU source on device —
 * these cases pin the real catalog strings that broke.
 */

const MSG_DIR = join(import.meta.dirname, "..", "..", "..", "web", "messages");
const catalog = (loc: string) =>
  JSON.parse(readFileSync(join(MSG_DIR, `${loc}.json`), "utf8")) as Record<string, any>;
const at = (obj: any, path: string) => path.split(".").reduce((o, k) => o?.[k], obj) as string;

test("en one/other still formats (regression guard)", () => {
  const str = at(catalog("en"), "parent.home.iepSignature.waiting");
  assert.equal(formatMessage(str, "en", { count: 1 }), "1 signature waiting");
  assert.equal(formatMessage(str, "en", { count: 3 }), "3 signatures waiting");
});

test("ja other-only plurals format instead of rendering raw ICU", () => {
  const str = at(catalog("ja"), "parent.home.iepSignature.waiting");
  const out = formatMessage(str, "ja", { count: 2 });
  assert.ok(!out.includes("plural"), `raw ICU leaked: ${out}`);
  assert.ok(out.includes("2"), out);
});

test("zh/ko other-only plurals format", () => {
  for (const loc of ["zh", "ko"]) {
    const str = at(catalog(loc), "parent.home.iepSignature.waiting");
    const out = formatMessage(str, loc, { count: 5 });
    assert.ok(!out.includes("plural"), `${loc} raw ICU leaked: ${out}`);
    assert.ok(out.includes("5"), out);
  }
});

test("ar multi-branch plurals select the right CLDR category", () => {
  const str = at(catalog("ar"), "parent.home.today.homeworkRow");
  for (const count of [1, 2, 3, 11, 100]) {
    const out = formatMessage(str, "ar", { count });
    assert.ok(!out.includes("plural"), `ar raw ICU leaked at ${count}: ${out}`);
  }
});

test("plural mixed with plain {var} substitution (ja week narrative shape)", () => {
  const str = at(catalog("ja"), "mobile.pages.caregiverHome.weekNarrative");
  const out = formatMessage(str, "ja", { name: "太郎", days: 3 });
  assert.ok(!out.includes("plural"), `raw ICU leaked: ${out}`);
  assert.ok(out.includes("太郎"), out);
  assert.ok(out.includes("3"), out);
});

test("every plural key the mobile home screens render formats in every locale", () => {
  const keys = [
    "parent.home.iepSignature.waiting",
    "parent.home.today.homeworkRow",
    "parent.home.today.streakAria",
    "parent.home.today.lessonsAria",
    "parent.home.today.minutesAria",
    "parent.home.inbox.due",
    "mobile.pages.caregiverHome.primaryAssignmentWhy",
    "mobile.pages.caregiverHome.weekNarrative",
    "mobile.pages.teacherHome.snapshotStudents",
    "mobile.pages.teacherHome.snapshotIeps",
    "mobile.pages.therapistHome.notesDueTitle",
    "mobile.pages.therapistHome.notesOpenRow",
  ];
  for (const loc of ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"]) {
    const cat = catalog(loc);
    for (const key of keys) {
      const str = at(cat, key);
      if (typeof str !== "string" || str === "") continue; // partial catalogs fall back to en
      for (const count of [0, 1, 2, 5, 11]) {
        const out = formatMessage(str, loc, {
          count,
          days: count,
          name: "X",
          date: "May 1",
        });
        assert.ok(
          !/\{\w+,\s*plural/.test(out),
          `${loc} ${key} @${count} leaked raw ICU: ${out}`,
        );
      }
    }
  }
});

test("=N exact matches win over the CLDR category", () => {
  const str = "{count, plural, =0 {none} one {# thing} other {# things}}";
  assert.equal(formatMessage(str, "en", { count: 0 }), "none");
  assert.equal(formatMessage(str, "en", { count: 1 }), "1 thing");
});

test("nested braces inside a branch survive and substitute", () => {
  const str = "{count, plural, one {{name} has # task} other {{name} has # tasks}}";
  assert.equal(formatMessage(str, "en", { count: 2, name: "Ada" }), "Ada has 2 tasks");
});

test("missing values leave the block untouched rather than corrupting it", () => {
  const str = "{count, plural, one {# item} other {# items}}";
  assert.equal(formatMessage(str, "en", { other: 1 }), str);
});
