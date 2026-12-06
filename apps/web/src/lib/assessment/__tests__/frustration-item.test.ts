import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FRUSTRATION_CONSTRUCT_ID,
  FRUSTRATION_INTAKE_KEY,
  FRUSTRATION_INTAKE_OPTIONS,
  FRUSTRATION_INTAKE_SECTION,
  FRUSTRATION_TRIGGER_SLOTS,
  mapFrustrationTriggers,
  optSlug,
  roleInstrument,
  type AssessorRole,
} from "../constructs";
import { answerKey } from "../instrument";

const ROLES: readonly AssessorRole[] = ["parent", "caregiver", "teacher", "therapist"];
const LOCALES = ["en", "es", "fr", "de", "pt", "ar", "hi", "ja", "ko", "zh"] as const;

describe("closed frustration intake item (attention.REG-04)", () => {
  it("exposes attention.REG-04 once in every role's attention section with Devin's exact 5 options in order", () => {
    expect(FRUSTRATION_INTAKE_KEY).toBe("attention.REG-04");
    expect(answerKey(FRUSTRATION_INTAKE_SECTION, FRUSTRATION_CONSTRUCT_ID)).toBe("attention.REG-04");

    for (const role of ROLES) {
      const sections = roleInstrument(role, "Maya");
      const attention = sections.find((s) => s.key === "attention");
      expect(attention).toBeDefined();
      const matches = attention!.questions.filter((q) => q.id === "REG-04");
      expect(matches).toHaveLength(1);
      const q = matches[0]!;
      expect(q.type).toBe("multi");
      expect(q.domain).toBe("regulation");
      expect(q.opts).toEqual([
        "Loud sounds",
        "Waiting",
        "Changes in routine",
        "Too many choices",
        "Being rushed",
      ]);
      expect(q.stem).toContain("Maya");
    }
  });

  it("maps the 4 supported frustration choices to existing trigger slots and leaves 'Too many choices' unmapped", () => {
    expect(FRUSTRATION_TRIGGER_SLOTS["Loud sounds"]).toBe("loud_sound");
    expect(FRUSTRATION_TRIGGER_SLOTS["Waiting"]).toBe("waiting");
    expect(FRUSTRATION_TRIGGER_SLOTS["Changes in routine"]).toBe("unexpected_change");
    expect(FRUSTRATION_TRIGGER_SLOTS["Too many choices"]).toBeNull();
    expect(FRUSTRATION_TRIGGER_SLOTS["Being rushed"]).toBe("time_pressure");

    expect(mapFrustrationTriggers(["Too many choices"])).toEqual([]);
    expect(mapFrustrationTriggers(FRUSTRATION_INTAKE_OPTIONS)).toEqual([
      "loud_sound",
      "waiting",
      "unexpected_change",
      "time_pressure",
    ]);
  });

  it("provides localized REG-04 labels, stems, and all 5 option slugs across all 10 locales", () => {
    const messagesDir = resolve(__dirname, "../../../../messages");
    const en = JSON.parse(readFileSync(resolve(messagesDir, "en.json"), "utf8"));
    const optionSlugs = FRUSTRATION_INTAKE_OPTIONS.map((opt) => optSlug(opt));
    expect(optionSlugs).toEqual([
      "loud_sounds",
      "waiting",
      "changes_in_routine",
      "too_many_choices",
      "being_rushed",
    ]);

    for (const locale of LOCALES) {
      const bundle = JSON.parse(readFileSync(resolve(messagesDir, `${locale}.json`), "utf8"));
      const inst = bundle.assessmentEcosystem.instrument;
      for (const role of ROLES) {
        const entry = inst.q[role].attention["REG-04"];
        expect(entry, `${locale}.${role}.attention.REG-04`).toBeDefined();
        expect(typeof entry.label).toBe("string");
        expect(entry.label.trim().length).toBeGreaterThan(0);
        expect(typeof entry.stem).toBe("string");
        expect(entry.stem).toContain("{name}");
        if (locale !== "en") {
          expect(entry.label).not.toBe(en.assessmentEcosystem.instrument.q[role].attention["REG-04"].label);
          expect(entry.stem).not.toBe(en.assessmentEcosystem.instrument.q[role].attention["REG-04"].stem);
        }
      }
      for (const slug of optionSlugs) {
        const label = inst.opts[slug];
        expect(typeof label, `${locale}.opts.${slug}`).toBe("string");
        expect(label.trim().length).toBeGreaterThan(0);
        if (locale !== "en") {
          expect(label).not.toBe(en.assessmentEcosystem.instrument.opts[slug]);
        }
      }
    }
  });
});
