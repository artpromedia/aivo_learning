// The two design ratchets of D15 (scripts/ci/check-design-ratchets.mjs): a
// count per folder may fall and may never rise, the ledger must be lowered with
// it, and a converted folder stays at zero.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { folderOf, judge, LEDGER, lowered, scan, totals, validateLedger } from "../check-design-ratchets.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SCRIPT = join(ROOT, "scripts", "ci", "check-design-ratchets.mjs");
const dirs = [];
after(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function fixture(files, ledger) {
  const dir = mkdtempSync(join(tmpdir(), "design-ratchets-"));
  dirs.push(dir);
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  if (ledger !== undefined) {
    mkdirSync(dirname(join(dir, LEDGER)), { recursive: true });
    writeFileSync(join(dir, LEDGER), typeof ledger === "string" ? ledger : `${JSON.stringify(ledger, null, 2)}\n`);
  }
  return dir;
}
const ledger = (over = {}) => ({ schemaVersion: 1, strict: { focus: [], rawColours: [] }, focus: {}, rawColours: {}, ...over });
const run = (root, ...args) => spawnSync(process.execPath, [SCRIPT, "--root", root, ...args], { encoding: "utf8" });

const PARENT = "apps/web/src/components/parent";
const violetFocus = 'export const a = "rounded focus-visible:ring-primary focus:outline-violet-500";\n';
const blueFocus = 'export const a = "rounded focus-visible:ring-focus focus:outline-focus";\n';

describe("what is counted", () => {
  test("a folder is two levels below an app's src, and the app, service or package elsewhere", () => {
    assert.equal(folderOf("apps/web/src/components/parent/home/Card.tsx"), "apps/web/src/components/parent");
    assert.equal(folderOf("apps/web/src/app/(auth)/signin/page.tsx"), "apps/web/src/app/(auth)");
    assert.equal(folderOf("apps/web/src/app/globals.css"), "apps/web/src/app");
    assert.equal(folderOf("apps/mobile/src/theme.ts"), "apps/mobile/src");
    assert.equal(folderOf("services/comms-svc/src/lib/email-layout.ts"), "services/comms-svc");
    assert.equal(folderOf("packages/brand/src/assets.ts"), "packages/brand");
  });

  test("brand-coloured focus utilities are counted; ring-focus and outline-focus are not", () => {
    const counts = scan(fixture({ [`${PARENT}/A.tsx`]: violetFocus, [`${PARENT}/B.tsx`]: blueFocus, [`${PARENT}/C.tsx`]: 'export const c = "focus:ring-action focus-visible:outline-brand focus:ring-purple-600";\n' }));
    assert.deepEqual(counts.focus, { [PARENT]: 5 });
  });

  test("hex, rgb() and hsl() literals are counted; a token wrapped in rgb() and a comment are not", () => {
    const counts = scan(
      fixture({
        [`${PARENT}/A.tsx`]: 'export const a = { color: "#6331C8", background: "rgba(40, 35, 63, 0.5)", border: "hsl(258 60% 49%)" };\n// see pull request #598\nexport const b = "rgb(var(--ink-rgb) / 0.5)";\n',
        [`${PARENT}/a.module.css`]: ".a { color: #fff; /* was #000 */ background: rgb(var(--card-rgb) / 1); }\n",
      }),
    );
    assert.deepEqual(counts.rawColours, { [PARENT]: 4 });
  });

  test("test files, the token package, lesson content and other services are not counted", () => {
    const counts = scan(
      fixture({
        [`${PARENT}/A.test.tsx`]: 'export const a = "#6331C8 focus:ring-primary";\n',
        [`${PARENT}/__tests__/A.tsx`]: 'export const a = "#6331C8";\n',
        "packages/design-tokens/src/tokens.ts": 'export const a = "#6331C8";\n',
        "packages/content-pack/src/seeds/a.ts": 'export const a = "#6331C8";\n',
        "packages/lesson-shell/src/scene.ts": 'export const a = "#6331C8";\n',
        "services/tutor-svc/src/content-packs/nova.pack.ts": 'export const a = "#6331C8";\n',
        "apps/web/node_modules/x/src/a.ts": 'export const a = "#6331C8";\n',
        "services/comms-svc/src/lib/email-layout.ts": 'export const a = "#6331C8";\n',
        "services/reports-svc/src/runners/pdf.ts": 'export const a = "#111";\n',
        "packages/brand/src/assets.ts": 'export const a = "#7C3AED";\n',
        "apps/mobile/src/screens/Home.tsx": 'export const a = "#7C3AED focus:ring-primary";\n',
      }),
    );
    assert.deepEqual(counts.rawColours, { "apps/mobile/src/screens": 1, "packages/brand": 1, "services/comms-svc": 1, "services/reports-svc": 1 });
    assert.deepEqual(counts.focus, {}, "focus utilities are Tailwind's, so only the two Tailwind apps are read");
  });
});

describe("the ratchet", () => {
  test("a count equal to its record passes", () => {
    assert.deepEqual(judge({ focus: { [PARENT]: 2 }, rawColours: {} }, ledger({ focus: { [PARENT]: 2 } })), []);
  });
  test("a count above its record fails", () => {
    const failures = judge({ focus: { [PARENT]: 3 }, rawColours: {} }, ledger({ focus: { [PARENT]: 2 } }));
    assert.equal(failures.length, 1);
    assert.match(failures[0], /has 3 .* records 2; the count may only fall/);
  });
  test("a folder the ledger does not list is recorded as zero, so its first literal fails", () => {
    const failures = judge({ focus: {}, rawColours: { "apps/web/src/components/new-shell": 1 } }, ledger());
    assert.equal(failures.length, 1);
    assert.match(failures[0], /new-shell has 1 raw colour literals, the ledger records 0/);
  });
  test("a count below its record fails until the ledger is lowered", () => {
    const failures = judge({ focus: { [PARENT]: 1 }, rawColours: {} }, ledger({ focus: { [PARENT]: 2 } }));
    assert.equal(failures.length, 1);
    assert.match(failures[0], /still records 2; run .*--lower/);
    assert.match(judge({ focus: {}, rawColours: {} }, ledger({ focus: { [PARENT]: 2 } }))[0], /has 0 .* still records 2/);
  });
  test("a converted (strict) folder with one literal fails, and so does anything under it", () => {
    const strict = ledger({ strict: { focus: [PARENT], rawColours: ["apps/web/src/components"] } });
    assert.match(judge({ focus: { [PARENT]: 1 }, rawColours: {} }, strict)[0], /is converted \(strict\) and has 1/);
    assert.match(judge({ focus: {}, rawColours: { "apps/web/src/components/iep": 1 } }, strict)[0], /is converted \(strict\) and has 1/);
    assert.deepEqual(judge({ focus: {}, rawColours: {} }, strict), []);
  });
  test("a strict folder cannot also keep a recorded count", () => {
    const problems = validateLedger(ledger({ strict: { focus: [PARENT], rawColours: [] }, focus: { [PARENT]: 2 } }));
    assert.match(problems[0], /on the strict list and still has a recorded count/);
  });
  test("a malformed ledger fails: no ledger, a zero, a negative, a missing strict list", () => {
    assert.ok(judge({ focus: {}, rawColours: {} }, null).length > 0);
    assert.ok(validateLedger(ledger({ focus: { [PARENT]: 0 } })).length > 0);
    assert.ok(validateLedger(ledger({ rawColours: { [PARENT]: -1 } })).length > 0);
    assert.ok(validateLedger({ focus: {}, rawColours: {} }).length > 0);
  });
});

describe("lowering the ledger", () => {
  test("lowers to today's counts and drops a folder that reached zero", () => {
    const next = lowered({ focus: { [PARENT]: 1 }, rawColours: {} }, ledger({ focus: { [PARENT]: 2 }, rawColours: { "packages/brand": 4 } }));
    assert.deepEqual(next.focus, { [PARENT]: 1 });
    assert.deepEqual(next.rawColours, {});
  });
  test("refuses while any count is above its record: a ledger is never raised", () => {
    assert.throws(() => lowered({ focus: { [PARENT]: 3 }, rawColours: {} }, ledger({ focus: { [PARENT]: 2 } })), /only ever lowered/);
    assert.throws(() => lowered({ focus: {}, rawColours: { "packages/new": 1 } }, ledger()), /only ever lowered/);
    assert.throws(() => lowered({ focus: { [PARENT]: 1 }, rawColours: {} }, ledger({ strict: { focus: [PARENT], rawColours: [] } })), /only ever lowered/);
  });
});

describe("the command", () => {
  test("passes at the record, fails on one new utility, and prints the folder", () => {
    const at = fixture({ [`${PARENT}/A.tsx`]: violetFocus }, ledger({ focus: { [PARENT]: 2 } }));
    assert.equal(run(at).status, 0);
    const over = fixture({ [`${PARENT}/A.tsx`]: violetFocus, [`${PARENT}/B.tsx`]: 'export const b = "focus:ring-primary";\n' }, ledger({ focus: { [PARENT]: 2 } }));
    const r = run(over);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /components\/parent has 3 brand-coloured focus utilities, the ledger records 2/);
  });
  test("fails with no ledger and with an unreadable one", () => {
    assert.equal(run(fixture({ [`${PARENT}/A.tsx`]: blueFocus })).status, 1);
    assert.equal(run(fixture({ [`${PARENT}/A.tsx`]: blueFocus }, "{ not json")).status, 1);
  });
  test("--lower writes the lower counts and refuses a rise without touching the file", () => {
    const down = fixture({ [`${PARENT}/A.tsx`]: blueFocus }, ledger({ focus: { [PARENT]: 2 } }));
    assert.equal(run(down).status, 1, "below the record fails until lowered");
    assert.equal(run(down, "--lower").status, 0);
    assert.deepEqual(JSON.parse(readFileSync(join(down, LEDGER), "utf8")).focus, {});
    assert.equal(run(down).status, 0);

    const up = fixture({ [`${PARENT}/A.tsx`]: violetFocus }, ledger({ focus: { [PARENT]: 1 } }));
    const before = readFileSync(join(up, LEDGER), "utf8");
    assert.equal(run(up, "--lower").status, 1);
    assert.equal(readFileSync(join(up, LEDGER), "utf8"), before);
  });
});

describe("the real repository", () => {
  test("no folder is above or below its record", () => {
    const r = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8", cwd: ROOT });
    assert.equal(r.status, 0, r.stderr);
  });
  test("the totals have not risen above the starting counts of 2026-12-14", () => {
    const committed = JSON.parse(readFileSync(join(ROOT, LEDGER), "utf8"));
    const now = totals(scan(ROOT));
    assert.ok(now.focus <= committed.startingTotals.focus, `focus ${now.focus} > ${committed.startingTotals.focus}`);
    assert.ok(now.rawColours <= committed.startingTotals.rawColours, `raw colours ${now.rawColours} > ${committed.startingTotals.rawColours}`);
  });
  test("both Tailwind configs offer the focus colour the failure message tells people to use", () => {
    for (const app of ["web", "platform-admin"]) {
      assert.match(readFileSync(join(ROOT, "apps", app, "tailwind.config.ts"), "utf8"), /focus:\s*"var\(--focus-ring-color\)"/, app);
    }
  });
});
