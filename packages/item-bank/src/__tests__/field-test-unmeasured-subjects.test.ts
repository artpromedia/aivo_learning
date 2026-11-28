import { describe, expect, it } from "vitest";
import {
  UNMEASURED_BASELINE_SUBJECTS,
  UNMEASURED_SUBJECT_FIELD_TEST_ITEMS,
} from "../field-test-unmeasured-subjects.js";

describe("LJ WS6: uncalibrated field-test item candidates for 9 unmeasured subjects", () => {
  it("covers all 9 unmeasured subjects with >= 2 uncalibrated field-test items each", () => {
    expect(UNMEASURED_BASELINE_SUBJECTS.length).toBe(9);
    for (const subject of UNMEASURED_BASELINE_SUBJECTS) {
      const matching = UNMEASURED_SUBJECT_FIELD_TEST_ITEMS.filter((i) => i.subject === subject);
      expect(matching.length, subject).toBeGreaterThanOrEqual(2);
    }
  });

  it("marks every item uncalibrated, pending_human_review, approvedBy null, and experimental with cohortWeight 0", () => {
    const ids = new Set<string>();
    for (const item of UNMEASURED_SUBJECT_FIELD_TEST_ITEMS) {
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      expect(item.calibrationStatus).toBe("uncalibrated");
      expect(item.reviewStatus).toBe("pending_human_review");
      expect(item.approvedBy).toBeNull();
      expect(item.fieldTestOnly).toBe(true);
      expect(item.variants.length).toBeGreaterThan(0);
      for (const variant of item.variants) {
        expect(variant.status).toBe("experimental");
        expect(variant.cohortWeight).toBe(0);
      }
    }
  });
});
