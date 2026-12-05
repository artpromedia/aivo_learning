import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { buildLearnerSupportParity } from "./learner-support-parity.js";
import { learnerSupportProfileSchema, supportContextWireSchema } from "./learner-support-schema.js";

const parityFile = join(__dirname, "..", "fixtures", "learner-support-parity.json");

describe("learner-support parity file (the Python mirror's pin)", () => {
  const onDisk = JSON.parse(readFileSync(parityFile, "utf8"));
  const built = JSON.parse(JSON.stringify(buildLearnerSupportParity()));

  it("matches the TypeScript rules", () => {
    expect(onDisk).toEqual(built);
  });

  it("covers every persona and every early stage in three subjects", () => {
    expect(built.cases.length).toBe(Object.keys(built.profiles).length * 3);
    expect(Object.keys(built.profiles)).toEqual(
      expect.arrayContaining(["tomi", "maya", "daniel", "nia", "omar", "grace", "ben", "lucas", "ava", "typical_eye_gaze_only"]),
    );
  });

  it("holds only valid profiles and wire blocks", () => {
    for (const [name, profile] of Object.entries(built.profiles)) {
      expect(learnerSupportProfileSchema.safeParse(profile).success, name).toBe(true);
    }
    for (const c of built.cases) {
      expect(supportContextWireSchema.safeParse(c.expected.supportContext).success, c.name).toBe(true);
    }
  });

  it("an access-only change leaves every academic answer as the typical learner's", () => {
    const byName = new Map<string, (typeof built.cases)[number]>(built.cases.map((c: { name: string }) => [c.name, c]));
    for (const subject of ["math", "reading", "life_skills"]) {
      const typical = byName.get(`typical/${subject}`)!;
      for (const variant of ["typical_eye_gaze_only", "typical_switch_only", "typical_sign_and_aac_device"]) {
        const changed = byName.get(`${variant}/${subject}`)!;
        expect(changed.expected.academicTarget).toEqual(typical.expected.academicTarget);
        expect(changed.expected.presentation.choiceLoad).toBe(typical.expected.presentation.choiceLoad);
        expect(changed.expected.presentation.readingLoad).toBe(typical.expected.presentation.readingLoad);
        expect(changed.expected.subjectsAndTutors).toEqual(typical.expected.subjectsAndTutors);
      }
    }
  });
});
