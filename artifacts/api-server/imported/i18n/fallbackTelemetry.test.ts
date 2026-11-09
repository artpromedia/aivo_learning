/**
 * English fallback must be OBSERVABLE, not silent (audit UI-STR-05).
 *
 * The resilience behaviour is deliberately preserved: a missing key still
 * resolves to the English source rather than blanking a page. What these
 * tests pin is that the substitution is recorded — with enough detail to act
 * on and no message values, which carry learner and school names.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  countFallbacks,
  recordCatalogFallback,
  recentCatalogFallbacks,
  onCatalogFallback,
  _resetCatalogFallbacks,
} from "./fallbackTelemetry";
import { deepMerge } from "./request";

const MSG_DIR = join(__dirname, "..", "..", "messages");
const catalog = (locale: string) =>
  JSON.parse(readFileSync(join(MSG_DIR, `${locale}.json`), "utf8")) as Record<string, unknown>;

beforeEach(() => _resetCatalogFallbacks());

describe("catalog fallback telemetry", () => {
  it("counts a key that resolves through English, and names its path", () => {
    const en = { a: { b: "English B", c: "English C" } };
    const target = { a: { b: "Spanish B" } };
    const counted = countFallbacks(en, deepMerge(en, target) as typeof en);
    expect(counted.totalKeys).toBe(2);
    expect(counted.fallbackKeys).toBe(1);
    expect(counted.sampleKeys).toEqual(["a.c"]);
  });

  it("counts nothing when the catalog is complete", () => {
    const en = { a: { b: "English B" } };
    const target = { a: { b: "Spanish B" } };
    const counted = countFallbacks(en, deepMerge(en, target) as typeof en);
    expect(counted.fallbackKeys).toBe(0);
    expect(counted.sampleKeys).toEqual([]);
  });

  it("treats an empty translation as a fallback — deepMerge keeps the English", () => {
    // The merge deliberately skips empty overrides, so an empty string in a
    // target catalog renders English. That is a fallback and must be counted
    // as one, not read as "translated".
    const en = { a: "English" };
    const target = { a: "" };
    const counted = countFallbacks(en, deepMerge(en, target) as typeof en);
    expect(counted.fallbackKeys).toBe(1);
  });

  it("records message KEYS only — never message values", () => {
    const en = { greeting: "Hello {name}" };
    const counted = countFallbacks(en, deepMerge(en, {}) as typeof en);
    recordCatalogFallback({ kind: "keys-missing", locale: "es", ...counted });
    const [event] = recentCatalogFallbacks();
    expect(event.sampleKeys).toEqual(["greeting"]);
    // Learner and school names live in interpolated VALUES; none of the
    // recorded fields may carry message text.
    const serialized = JSON.stringify(event);
    expect(serialized).not.toContain("Hello");
    expect(serialized).not.toContain("{name}");
  });

  it("bounds the sample and the ring so telemetry cannot grow without limit", () => {
    const en = Object.fromEntries(
      Array.from({ length: 200 }, (_, i) => [`k${i}`, `value ${i}`]),
    );
    const counted = countFallbacks(en, deepMerge(en, {}) as typeof en);
    expect(counted.fallbackKeys).toBe(200);
    expect(counted.sampleKeys.length).toBeLessThanOrEqual(25);

    for (let i = 0; i < 50; i++) {
      recordCatalogFallback({ kind: "keys-missing", locale: "es", ...counted });
    }
    expect(recentCatalogFallbacks().length).toBeLessThanOrEqual(20);
  });

  it("distinguishes a missing catalog from missing keys", () => {
    recordCatalogFallback({
      kind: "catalog-missing",
      locale: "hi",
      fallbackKeys: 0,
      totalKeys: 0,
      sampleKeys: [],
    });
    expect(recentCatalogFallbacks()[0].kind).toBe("catalog-missing");
  });

  it("notifies subscribers and survives a listener that throws", () => {
    const seen: string[] = [];
    onCatalogFallback(() => {
      throw new Error("bad sink");
    });
    onCatalogFallback((e) => seen.push(e.locale));
    const recorded = recordCatalogFallback({
      kind: "keys-missing",
      locale: "fr",
      fallbackKeys: 1,
      totalKeys: 2,
      sampleKeys: ["a"],
    });
    // Reporting a recovery must never become the failure.
    expect(recorded).not.toBeNull();
    expect(seen).toEqual(["fr"]);
  });

  it("reports the real shipped catalogs — English is never counted against itself", () => {
    const en = catalog("en");
    expect(countFallbacks(en, deepMerge(en, en) as typeof en).totalKeys).toBeGreaterThan(0);
    // Every supported locale loads and merges without throwing, and the count
    // is a real ratio rather than a crash.
    for (const locale of ["es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"]) {
      const merged = deepMerge(en, catalog(locale));
      const counted = countFallbacks(en, merged as Record<string, unknown>);
      expect(counted.totalKeys).toBeGreaterThan(0);
      expect(counted.fallbackKeys).toBeLessThanOrEqual(counted.totalKeys);
    }
  });
});
