// Verify the review against the source tree without running an app or reading any credentials.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(process.argv[2] ?? join(here, "../../../apps/platform-admin/src"));
const read = (path) => readFileSync(path, "utf8");
const inventory = () => read(join(here, "MIGRATION.md"));
const app = join(source, "app");
const platform = join(app, "platform");
const posix = (s) => s.split(sep).join("/");
const tokens = (cell) => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1]);

function collect(root) {
  const paths = [];
  for (const item of readdirSync(root, { withFileTypes: true })) {
    if (item.name === "__tests__") continue;
    if (item.isDirectory()) paths.push(...collect(join(root, item.name)));
    else if (item.name.endsWith(".tsx") && !/\.(test|spec)\.tsx$/.test(item.name)) {
      paths.push(join(root, item.name));
    }
  }
  return paths;
}

const files = collect(platform);
const rows = (text) => text.split("\n").filter((line) => /^\| \d+ \|/.test(line))
  .map((line) => line.split("|").slice(1, -1).map((field) => field.trim()));
const routes = () => rows(inventory()).filter((row) => row.length === 6);
const inSection = (name) => {
  const section = inventory().split("## " + name + "\n")[1];
  assert.ok(section, "Missing section " + name);
  return rows(section.split("\n## ")[0]);
};

test("Every platform and sign-in page has one ordered migration or the explicit test-only exemption", () => {
  const pages = [...files, ...collect(join(app, "login"))]
    .filter((path) => path.endsWith(sep + "page.tsx"))
    .map((path) => "/" + posix(relative(app, dirname(path))));
  const fixture = "/platform/e2e-render-error";
  assert.ok(pages.includes(fixture) && inventory().includes("`" + fixture + "`"));
  const expected = pages.filter((page) => page !== fixture).sort();
  const listed = routes();
  assert.deepEqual(listed.map((row) => tokens(row[1])[0]).sort(), expected);
  const parts = new Set([
    "DashboardState", "SourceLine", "AttentionStrip", "KpiRow", "KpiCard", "TrendChart",
    "StatusPill", "TableHeader", "CountTiles", "Tabs", "Board", "BoardCard",
    "Field", "Dialog", "RecordHeader", "Timeline", "ComposeLog", "ApprovalStep", "DeniedState",
  ]);
  for (const [i, [order, route, local, shared, sample, instruction]] of listed.entries()) {
    assert.equal(Number(order), i + 1, route);
    assert.ok(tokens(local).length && tokens(shared).length && instruction, route);
    for (const part of tokens(shared)) assert.ok(parts.has(part), "Unknown target " + part + " on " + route);
    assert.match(sample, /^\[.+\]\(index\.html\?page=[a-z-]+\)$/, route);
  }
});

test("The listed local parts still exist in each route or its imported page components", () => {
  const paths = new Set([...files, ...collect(join(app, "login"))]);
  function collectNames(path, visited, names) {
    if (visited.has(path) || !paths.has(path)) return;
    visited.add(path);
    const text = read(path);
    for (const name of text.matchAll(/\b[A-Z]\w*\b/g)) names.add(name[0]);
    for (const [, specifier] of text.matchAll(/\bfrom\s*["'](\.[^"']+)["']/g)) {
      const local = resolve(dirname(path), specifier);
      collectNames(local + ".tsx", visited, names);
      collectNames(join(local, "index.tsx"), visited, names);
    }
  }
  for (const [, route, local] of routes()) {
    const names = new Set();
    collectNames(join(app, tokens(route)[0], "page.tsx"), new Set(), names);
    for (const name of tokens(local)) assert.ok(names.has(name), route + " no longer references " + name);
  }
});

function compareLocations(section, scan) {
  const byRoute = new Map(routes().map(([order, route]) => [tokens(route)[0], order]));
  const actual = [];
  for (const file of files) {
    const value = scan(read(file));
    if (!value) continue;
    const route = "/" + posix(relative(app, dirname(file)));
    actual.push([byRoute.get(route), posix(relative(platform, file)), value]);
  }
  const listed = inSection(section).map(([order, path, value]) => [
    order, tokens(path)[0], section === "Field styles" ? tokens(value).join(",") : Number(value),
  ]);
  assert.deepEqual(listed.sort(), actual.sort());
}

test("All named field styles appear at the step that owns their source file", () => {
  compareLocations("Field styles", (text) => [...text.matchAll(
    /\bconst\s+(FIELD|inputClass|fieldClass|field)\s*=\s*["'`][^"'`]*border[^"'`]*["'`]/g,
  )].map((m) => m[1]).join(","));
});

test("Local dialogs include conditional roles, alert dialogs and multiple dialogs in one file", () => {
  compareLocations("Local dialogs", (text) =>
    [...text.matchAll(/\brole\s*=\s*(?:\{[^}\n]*?)?["'](?:alertdialog|dialog)["']/g)].length);
});

test("Both ReadFailure implementations have a migration entry", () => {
  const components = join(source, "components");
  const exports = collect(components).filter((file) => /export function ReadFailure\b/.test(read(file)))
    .map((file) => posix(relative(components, file)));
  // This table has paths in the first column, unlike the numbered route tables.
  const paths = inventory().split("## Failed reads\n")[1].split("\n## ")[0]
    .split("\n").filter((line) => line.startsWith("| `")).map((line) => tokens(line)[0]);
  assert.deepEqual(paths.sort(), exports.sort());
  assert.equal(paths.length, 2);
});

test("Ten catalogues share complete labels and agree with the localized audience examples", () => {
  const catalogue = JSON.parse(read(join(here, "glossary.json")));
  const guide = read(join(here, "GLOSSARY.md"));
  assert.deepEqual(Object.keys(catalogue).sort(), "ar de en es fr hi ja ko pt zh".split(" "));
  const keys = [
    "staff", "organization", "district", "school", "family", "lead", "deal", "quote", "order",
    "contract", "case", "pilot", "codeRequest", "internalNote", "replyToCustomer", "activityLog",
    "supportView", "readOnly", "accessDenied", "markAsIssued",
  ].sort();
  for (const [locale, labels] of Object.entries(catalogue)) {
    assert.deepEqual(Object.keys(labels).sort(), keys, locale);
    for (const label of Object.values(labels)) {
      assert.ok(typeof label === "string" && label && label === label.trim(), locale);
      assert.doesNotMatch(label, /[-_]svc\b|\bBFF\b|[A-Z]{2,}_[A-Z_]+/);
    }
    assert.notEqual(labels.internalNote, labels.replyToCustomer, locale);
    assert.notEqual(labels.readOnly, labels.accessDenied, locale);
    const example = [locale, labels.internalNote, labels.replyToCustomer, labels.readOnly].join(" | ");
    assert.ok(guide.includes("| " + example + " |"), locale);
  }
});
