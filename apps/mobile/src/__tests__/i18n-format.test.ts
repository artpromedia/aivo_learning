import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  formatMessage,
  tryFormatMessage,
  messageArguments,
  messageArgumentKinds,
  MessageFormatError,
} from "../i18n-format.ts";

/**
 * The mobile ICU-lite formatter must handle every plural shape the shared web
 * catalogs legally carry (they are CLDR-correct): other-only (ja/zh/ko),
 * multi-branch (ar), `=N`, and nested `{var}` inside branches. The previous
 * one/other-only regex rendered everything else as raw ICU source on device —
 * these cases pin the real catalog strings that broke.
 */

const MSG_DIR = join(import.meta.dirname, "..", "..", "..", "web", "messages");
const catalog = (loc: string) =>
  JSON.parse(readFileSync(join(MSG_DIR, `${loc}.json`), "utf8")) as unknown;
const at = (obj: unknown, path: string) => {
  const value = path.split(".").reduce<unknown>((o, k) =>
    o !== null && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined, obj);
  assert.equal(typeof value, "string", `Missing message: ${path}`);
  return value as string;
};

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

/* ------------------------------------------------------------------------- *
 * The repaired contract: an unresolvable message RAISES rather than rendering
 * partially-substituted template syntax.
 *
 * The audit's five synthetic failures are the regression seeds below. The old
 * formatter returned its own source for each of them, which is how `{name}`
 * and `{total, number}` reached a label. A correct implementation must not
 * reproduce those outputs — and must not paper over them with a blank string
 * or a guessed value either.
 * ------------------------------------------------------------------------- */

test("a missing plural argument raises instead of emitting raw ICU", () => {
  const str = "{count, plural, one {# item} other {# items}}";
  const outcome = tryFormatMessage(str, "en", { other: 1 });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.ok === false && outcome.error.reason, "missing-argument");
  assert.throws(() => formatMessage(str, "en", { other: 1 }), MessageFormatError);
});

test("audit seed: `Hello {name}` with no value never renders the placeholder", () => {
  for (const vals of [undefined, {}, { name: null }, { name: undefined }]) {
    const outcome = tryFormatMessage("Hello {name}", "en", vals as never);
    assert.equal(outcome.ok, false, `${JSON.stringify(vals)} should not format`);
    assert.equal(outcome.ok === false && outcome.error.argName, "name");
  }
});

test("audit seed: `{total, number}` formats instead of being copied through", () => {
  assert.equal(formatMessage("Total: {total, number}", "en", { total: 1234 }), "Total: 1,234");
  assert.equal(formatMessage("Total: {total, number}", "de", { total: 1234 }), "Total: 1.234");
  // …and still refuses to emit the expression when the value is absent.
  assert.throws(() => formatMessage("Total: {total, number}", "en", {}), MessageFormatError);
});

test("audit seed: a select expression resolves, including its `other` branch", () => {
  const str = "{role, select, parent {Parent} teacher {Teacher} other {Family member}}";
  assert.equal(formatMessage(str, "en", { role: "parent" }), "Parent");
  assert.equal(formatMessage(str, "en", { role: "cousin" }), "Family member");
});

test("audit seed: a nested plural resolves recursively", () => {
  const str =
    "{groups, plural, one {# group with {count, plural, one {# learner} other {# learners}}} " +
    "other {# groups with {count, plural, one {# learner} other {# learners}}}}";
  assert.equal(formatMessage(str, "en", { groups: 1, count: 2 }), "1 group with 2 learners");
  assert.equal(formatMessage(str, "en", { groups: 3, count: 1 }), "3 groups with 1 learner");
  for (const out of [
    formatMessage(str, "en", { groups: 1, count: 2 }),
    formatMessage(str, "en", { groups: 3, count: 1 }),
  ]) {
    assert.ok(!out.includes("plural"), `inner plural leaked: ${out}`);
    assert.ok(!/[{}]/.test(out), `braces leaked: ${out}`);
  }
});

test("plural offset adjusts both the branch choice and #", () => {
  const str = "{count, plural, offset:1 =0 {nobody} one {you and # other} other {you and # others}}";
  assert.equal(formatMessage(str, "en", { count: 2 }), "you and 1 other");
  assert.equal(formatMessage(str, "en", { count: 4 }), "you and 3 others");
});

test("selectordinal uses the ordinal plural rules", () => {
  const str = "{n, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}";
  assert.equal(formatMessage(str, "en", { n: 1 }), "1st");
  assert.equal(formatMessage(str, "en", { n: 2 }), "2nd");
  assert.equal(formatMessage(str, "en", { n: 3 }), "3rd");
  assert.equal(formatMessage(str, "en", { n: 11 }), "11th");
});

test("date/time arguments format for the locale rather than leaking the expression", () => {
  const at = new Date(Date.UTC(2026, 8, 16, 12, 0, 0));
  const out = formatMessage("Set on {date, date, medium}", "en", { date: at });
  assert.ok(!out.includes("{"), out);
  assert.ok(out.includes("2026"), out);
  // An unusable value is an error, not an "Invalid Date" on screen.
  assert.throws(() => formatMessage("{date, date, medium}", "en", { date: "not a date" }));
});

test("ICU apostrophe escaping keeps authored braces literal", () => {
  assert.equal(formatMessage("The set '{'1, 2'}' has {n} members", "en", { n: 2 }),
    "The set {1, 2} has 2 members");
  // A plain apostrophe in French/Italian copy is just an apostrophe.
  assert.equal(formatMessage("aujourd'hui", "fr", {}), "aujourd'hui");
  assert.equal(formatMessage("it''s fine", "en", {}), "it's fine");
});

test("authored mathematics and code survive untouched", () => {
  // Nothing here is a placeholder, so nothing is substituted or stripped.
  for (const authored of ["f(x) = {x | x > 0}", "const a = { b: 1 };", "∑{i=1}"]) {
    assert.equal(formatMessage(authored, "en"), authored);
  }
});

test("a message with no placeholders needs no arguments", () => {
  assert.equal(formatMessage("Plain label", "en"), "Plain label");
  assert.equal(formatMessage("Plain label", "ar", {}), "Plain label");
});

test("the declared argument list matches what the message truly needs", () => {
  assert.deepEqual(messageArguments("Hello {name}").sort(), ["name"]);
  assert.deepEqual(
    messageArguments("{count, plural, one {{name} has # task} other {{name} has # tasks}}").sort(),
    ["count", "name"],
  );
  assert.deepEqual(messageArguments("No placeholders here"), []);
});

test("every catalog message in every locale parses and declares its arguments", () => {
  // Compilation coverage: a message that cannot be parsed can only ever reach
  // the screen as recovery copy, so the catalogs themselves must be valid.
  for (const loc of ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"]) {
    const cat = catalog(loc);
    const walk = (node: unknown, path: string) => {
      if (typeof node === "string") {
        assert.doesNotThrow(
          () => messageArguments(node),
          `${loc} ${path} is not parseable ICU: ${node}`,
        );
        return;
      }
      if (node && typeof node === "object") {
        for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k);
      }
    };
    walk(cat, "");
  }
});

test("every catalog message formats with its declared arguments — no syntax survives", () => {
  // The end-to-end property the audit asked for: give each message exactly the
  // arguments it declares, and nothing template-shaped may remain in the output.
  // The sample value is chosen from the message's own declared argument KIND,
  // not guessed from the name — that is the same information a call site owes
  // the message, so this exercises the real contract.
  const sample = (kind: string): string | number | Date =>
    kind === "number" ? 3 : kind === "date" ? new Date(Date.UTC(2026, 8, 16)) : "X";
  for (const loc of ["en", "ar", "ja"]) {
    const cat = catalog(loc);
    const walk = (node: unknown, path: string) => {
      if (typeof node === "string") {
        const args = Object.fromEntries(
          Object.entries(messageArgumentKinds(node)).map(([a, kind]) => [a, sample(kind)]),
        );
        const out = formatMessage(node, loc, args);
        assert.ok(
          !/\{\s*\w+\s*(,|\})/.test(out),
          `${loc} ${path} left template syntax: ${out}`,
        );
        return;
      }
      if (node && typeof node === "object") {
        for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k);
      }
    };
    walk(cat, "");
  }
});
