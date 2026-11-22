import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  resolveMessage,
  lookupMessage,
  mergeCatalogOverlay,
} from "../i18n-resolve.ts";
import {
  RECOVERY_COPY,
  recoveryCopy,
  recentMessageDefects,
  _resetMessageDefects,
} from "../i18n-recovery.ts";

/**
 * The repaired resolver contract (audit UI-STR-01).
 *
 * The old `useTranslations` answered a failed lookup with `base + key`, so a
 * missing message, a wrong namespace, or a path landing on an object put a
 * dotted internal identifier into a label. These tests pin the replacement:
 * NOTHING that reaches the screen may be a key, and nothing may be blank.
 *
 * Both halves of the recovery policy are asserted explicitly rather than
 * inherited from the ambient environment: `asDevelopment` proves a defect is
 * diagnosable and test-failing, `asProduction` proves the shipped build
 * degrades to recovery copy instead of crashing a parent's screen.
 */

const MSG_DIR = join(import.meta.dirname, "..", "..", "..", "web", "messages");
const LOCALES = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;
const CATALOGS = Object.fromEntries(
  LOCALES.map((l) => [l, JSON.parse(readFileSync(join(MSG_DIR, `${l}.json`), "utf8"))]),
) as Record<(typeof LOCALES)[number], unknown>;

function withEnv<T>(env: string, fn: () => T): T {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = env;
  try {
    return fn();
  } finally {
    process.env.NODE_ENV = previous;
  }
}

/** Run `fn` as a production build would — the recovery half of the contract. */
const asProduction = <T,>(fn: () => T): T => withEnv("production", fn);
/** Run `fn` as a development/test build would — the fail-loudly half. */
const asDevelopment = <T,>(fn: () => T): T => withEnv("test", fn);

beforeEach(() => _resetMessageDefects());

test("a real key resolves to its translated text", () => {
  assert.equal(resolveMessage(CATALOGS, "en", "common.states.loading"), "Loading…");
  assert.notEqual(resolveMessage(CATALOGS, "es", "common.states.loading"), "Loading…");
});

test("family-offer mobile copy resolves in every locale with its values", () => {
  for (const locale of LOCALES) {
    const overlay = JSON.parse(readFileSync(join(import.meta.dirname, "..", "messages", `${locale}.json`), "utf8"));
    const catalogs = { en: mergeCatalogOverlay(CATALOGS.en, JSON.parse(readFileSync(join(import.meta.dirname, "..", "messages", "en.json"), "utf8"))), [locale]: mergeCatalogOverlay(CATALOGS[locale], overlay) };
    for (const [key, values] of [
      ["homeworkReset", { date: "2030-01-02" }],
      ["lessonProgress", { phase: "TEST_PHASE" }],
    ] as const) {
      const message = resolveMessage(catalogs, locale, `familyOfferCopy.${key}`, values);
      assert.ok(message.includes(Object.values(values)[0]), `${locale}.${key} did not interpolate`);
      assert.ok(!/[{}]/.test(message), `${locale}.${key} leaked a placeholder`);
    }
    assert.ok(resolveMessage(catalogs, locale, "familyOfferCopy.iepDisclaimer"));
  }
});

test("a missing key NEVER renders as namespace.key", () => {
  const key = "parent.curriculum.thisDoesNotExist";
  asDevelopment(() => assert.throws(() => resolveMessage(CATALOGS, "en", key), /missing-key/));
  const rendered = asProduction(() => resolveMessage(CATALOGS, "en", key));
  assert.notEqual(rendered, key);
  assert.ok(!rendered.includes("."), `a dotted identifier leaked: ${rendered}`);
  assert.ok(rendered.length > 0, "recovery must never be an empty label");
  assert.equal(rendered, recoveryCopy("en", "unavailable"));
});

test("a key that lands on an OBJECT is a defect, not [object Object]", () => {
  // "parent.curriculum.states" is a namespace, not a message.
  asDevelopment(() =>
    assert.throws(() => resolveMessage(CATALOGS, "en", "parent.curriculum.states"), /not-a-string/),
  );
  const rendered = asProduction(() => resolveMessage(CATALOGS, "en", "parent.curriculum.states"));
  assert.ok(!rendered.includes("object"), rendered);
  assert.equal(rendered, recoveryCopy("en", "unavailable"));
});

test("a message whose arguments are missing never renders {placeholder}", () => {
  // "parent.curriculum.subtitle" requires {name}.
  asDevelopment(() =>
    assert.throws(
      () => resolveMessage(CATALOGS, "en", "parent.curriculum.subtitle"),
      /format-failed/,
    ),
  );
  const rendered = asProduction(() => resolveMessage(CATALOGS, "en", "parent.curriculum.subtitle"));
  assert.ok(!/[{}]/.test(rendered), `template syntax leaked: ${rendered}`);
  assert.equal(rendered, recoveryCopy("en", "unavailable"));
});

test("recovery copy exists, is non-empty, and is translated for every locale", () => {
  const seen = new Set<string>();
  for (const locale of LOCALES) {
    const table = RECOVERY_COPY[locale];
    assert.ok(table, `no recovery table for ${locale}`);
    for (const key of ["unavailable", "defectTitle", "defectBody", "defectAction"] as const) {
      const value = table[key];
      assert.ok(value && value.trim().length > 0, `${locale}.${key} is empty`);
      assert.ok(!/[{}]/.test(value), `${locale}.${key} interpolates: ${value}`);
    }
    seen.add(table.unavailable);
  }
  // Ten distinct translations — English copied across would collapse this.
  assert.equal(seen.size, LOCALES.length, "some locales share English recovery copy");
});

test("recovery does not read the catalogs, so it survives a broken catalog", () => {
  // A catalog set with NOTHING in it still produces readable recovery text:
  // proof that the fallback cannot recurse into the resolver that just failed.
  const empty = Object.fromEntries(LOCALES.map((l) => [l, {}])) as typeof CATALOGS;
  const rendered = asProduction(() => resolveMessage(empty, "ar", "anything.at.all"));
  assert.equal(rendered, RECOVERY_COPY.ar.unavailable);
  assert.ok(rendered.length > 0);
});

test("each defect is recorded once, with the key and reason but no values", () => {
  asProduction(() => {
    resolveMessage(CATALOGS, "fr", "nope.not.here");
    resolveMessage(CATALOGS, "fr", "parent.curriculum.subtitle", {});
  });
  const defects = recentMessageDefects();
  assert.equal(defects.length, 2);
  assert.equal(defects[0].reason, "missing-key");
  assert.equal(defects[0].key, "nope.not.here");
  assert.equal(defects[0].locale, "fr");
  assert.equal(defects[1].reason, "format-failed");
  // Interpolation values carry learner names — the record must not hold any.
  for (const d of defects) {
    assert.ok(!("vals" in d), "a defect record must not carry interpolation values");
  }
});

test("per-key English fallback still works for an untranslated key", () => {
  // Resilience is retained: a key present only in English resolves rather than
  // becoming a defect. It is still an untranslated screen — which is the
  // catalog gate's job to report, not the resolver's to hide.
  const catalogs = {
    ...CATALOGS,
    es: { only: { in: { english: "" } } },
  } as typeof CATALOGS;
  assert.equal(lookupMessage(catalogs, "es", "common.states.loading"), "Loading…");
});

test("authored content with braces resolves unchanged", () => {
  // A catalog message containing set notation is product copy, not a template.
  const catalogs = {
    ...CATALOGS,
    en: { math: { sets: "The set {x | x > 0} is unbounded." } },
  } as typeof CATALOGS;
  assert.equal(
    resolveMessage(catalogs, "en", "math.sets"),
    "The set {x | x > 0} is unbounded.",
  );
});

test("mobile catalog overlays deep-merge without mutating either input", () => {
  const base = {
    shared: {
      web: "Web",
      nested: { fromBase: "base", overridden: "base" },
      items: ["base"],
    },
  };
  const overlay = {
    shared: {
      mobile: "Mobile",
      nested: { fromOverlay: "overlay", overridden: "overlay" },
      items: ["overlay"],
    },
  };

  const merged = mergeCatalogOverlay(base, overlay) as typeof base;

  assert.deepEqual(merged, {
    shared: {
      web: "Web",
      mobile: "Mobile",
      nested: { fromBase: "base", fromOverlay: "overlay", overridden: "overlay" },
      items: ["overlay"],
    },
  });
  assert.notStrictEqual(merged, base);
  assert.notStrictEqual(merged.shared, base.shared);
  assert.notStrictEqual(merged.shared.items, overlay.shared.items);
  assert.deepEqual(base.shared, {
    web: "Web",
    nested: { fromBase: "base", overridden: "base" },
    items: ["base"],
  });
  assert.deepEqual(overlay.shared, {
    mobile: "Mobile",
    nested: { fromOverlay: "overlay", overridden: "overlay" },
    items: ["overlay"],
  });
});
