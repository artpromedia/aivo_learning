import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_DATA_DIR,
  createVariantStore,
  loadPolicy,
  loadSourceMarkers,
  readAllLocales,
  readLocaleDirectory,
} from "../server/store.js";
import { DEFAULT_POLICY, parsePolicy } from "../server/policy.js";
import { CONTENT_DOMAINS, CONTENT_VARIANTS_SCHEMA, TARGET_LOCALES } from "../types.js";
import { machineDraft } from "./fixtures.js";

const temps: string[] = [];
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function copyData(): string {
  const dir = mkdtempSync(join(tmpdir(), "content-variants-"));
  temps.push(dir);
  cpSync(DEFAULT_DATA_DIR, dir, { recursive: true });
  return dir;
}

describe("the shipped scaffold", () => {
  it("has a valid, empty manifest for each of the nine target locales and nothing else", () => {
    const locales = readAllLocales();
    expect(locales.map((l) => l.locale)).toEqual([...TARGET_LOCALES]);
    for (const locale of locales) {
      expect(locale.issues, locale.locale).toEqual([]);
      expect(locale.manifestPresent).toBe(true);
      expect(locale.files).toEqual([]);
    }
    expect(readdirSync(join(DEFAULT_DATA_DIR, "locales")).sort()).toEqual([...TARGET_LOCALES].sort());
  });

  it("ships the option A policy and empty marker files for every domain", () => {
    expect(loadPolicy()).toEqual({ policy: DEFAULT_POLICY, issues: [] });
    const { markers, issues } = loadSourceMarkers();
    expect(issues).toEqual([]);
    expect([...markers.keys()]).toEqual([...CONTENT_DOMAINS]);
    for (const file of markers.values()) expect(file.units).toEqual({});
  });

  it("contains no reviewed variant and no reviewer anywhere", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
    for (const path of walk(DEFAULT_DATA_DIR)) {
      const text = readFileSync(path, "utf8");
      expect(text, path).not.toMatch(/"reviewed"|"reviewer"\s*:\s*"/);
    }
  });
});

describe("policy", () => {
  it("implements option A only", () => {
    const other = parsePolicy({ ...DEFAULT_POLICY, literacy: { ...DEFAULT_POLICY.literacy, option: "B" } });
    expect(other.policy).toBeNull();
    expect(other.issues.map((i) => i.code)).toContain("literacy_option_not_implemented");
    expect(parsePolicy({ ...DEFAULT_POLICY, literacy: { ...DEFAULT_POLICY.literacy, subjects: ["ela"] } }).issues.map((i) => i.code)).toContain(
      "policy_subject",
    );
  });
});

describe("loading variant files", () => {
  const shardFile = (fields: Record<string, unknown>) => ({
    schema: CONTENT_VARIANTS_SCHEMA,
    locale: "es",
    domain: "lessons",
    shard: "nova",
    units: { "nova.compare.v1": { fields } },
  });

  it("serves valid variants lazily and reports, without throwing, files it cannot use", () => {
    const dir = copyData();
    mkdirSync(join(dir, "locales", "es", "lessons"));
    writeFileSync(
      join(dir, "locales", "es", "lessons", "nova.json"),
      JSON.stringify(shardFile({ "lesson.title": machineDraft("Comparar fracciones", "Comparing fractions"), "lesson.why": { text: "" } })),
    );
    writeFileSync(join(dir, "locales", "es", "lessons", "broken.json"), "{ not json");
    const store = createVariantStore({ dataDir: dir });
    const unit = store.get("es", "lessons", "nova.compare.v1");
    expect(Object.keys(unit!.fields)).toEqual(["lesson.title"]);
    expect(store.get("es", "scenes", "x")).toBeUndefined();
    expect(store.get("en", "lessons", "nova.compare.v1")).toBeUndefined();
    const codes = store.issues().map((i) => i.code);
    expect(codes).toContain("file_unreadable");
    expect(codes).toContain("variant_shape");
  });

  it("reports unexpected entries and a missing manifest", () => {
    const dir = copyData();
    writeFileSync(join(dir, "locales", "fr", "notes.txt"), "x");
    rmSync(join(dir, "locales", "de", "manifest.json"));
    expect(readLocaleDirectory("fr", dir).issues.map((i) => i.code)).toEqual(["unexpected_entry"]);
    expect(readLocaleDirectory("de", dir).manifestPresent).toBe(false);
  });
});
