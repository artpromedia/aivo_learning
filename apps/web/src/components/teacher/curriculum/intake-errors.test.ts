import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { INTAKE_API_ERROR_CODES, intakeErrorKey } from "./intake-errors";

const en = JSON.parse(readFileSync(path.join(process.cwd(), "messages/en.json"), "utf8"));

/** Resolve a dotted key path inside the teacher.curriculum namespace. */
function resolveKey(keyPath: string): unknown {
  return keyPath
    .split(".")
    .reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part as never], en.teacher.curriculum);
}

describe("curriculum intake error-code → i18n key mapping", () => {
  it("maps every code the API can return to a real teacher.curriculum key", () => {
    for (const code of INTAKE_API_ERROR_CODES) {
      const key = intakeErrorKey(code);
      expect(key, `code "${code}" has no mapping`).toBeTruthy();
      const message = resolveKey(key!);
      expect(typeof message, `key "${key}" missing from en.json`).toBe("string");
      expect((message as string).length, `key "${key}" is empty`).toBeGreaterThan(0);
    }
  });

  it("covers exactly the intake.errors.* keys shipped in en.json", () => {
    // A new server code without copy (or copy without a code) should fail loudly.
    const shipped = Object.keys(en.teacher.curriculum.intake.errors).sort();
    const mapped = INTAKE_API_ERROR_CODES.map((c) => intakeErrorKey(c)!.split(".").pop()!).sort();
    expect(mapped).toEqual(shipped);
  });

  it("returns null for unknown or non-string codes", () => {
    expect(intakeErrorKey("not_a_real_code")).toBeNull();
    expect(intakeErrorKey(undefined)).toBeNull();
    expect(intakeErrorKey(413)).toBeNull();
  });
});
