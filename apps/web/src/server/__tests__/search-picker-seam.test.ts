/**
 * SearchPicker seam (ADMIN-SCOPE-001 / Inc 29).
 *
 * The picker itself is a "use client" component rendered in the
 * browser; vitest runs under Node with no DOM so we can't exercise
 * the dropdown/keyboard interactions here. What we CAN pin is:
 *
 *   1. The component module exists at the documented path.
 *   2. SearchPicker is exported and is a function (not accidentally
 *      tree-shaken to undefined by a bad re-export).
 *   3. The two BFF fetchers it consumes still satisfy the picker's
 *      contract: a function from a string to a Promise<Result<T[]>>.
 *      Future renames of listDistrictStaff / listDistrictSchools would
 *      surface here at unit-test time.
 *
 * Browser-level interaction tests (debounce, keyboard nav, selected
 * chip clear) belong in a Playwright suite that doesn't exist yet —
 * tracked as a follow-up.
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { SearchPicker } from "@/components/admin/SearchPicker";
import { listDistrictStaff, listDistrictSchools } from "@/lib/api";

const REPO_ROOT = path.resolve(__dirname, "../../..");

describe("SearchPicker module surface", () => {
  it("ships at the expected path", () => {
    const f = path.join(REPO_ROOT, "src/components/admin/SearchPicker.tsx");
    expect(fs.existsSync(f)).toBe(true);
  });

  it("exports SearchPicker as a function (component)", () => {
    expect(typeof SearchPicker).toBe("function");
  });
});

describe("SearchPicker BFF fetcher contracts (consumed by Inc 28 page)", () => {
  it("listDistrictStaff is callable with a search-only param", () => {
    // We don't await — just confirm the call type-checks at runtime
    // and produces a thenable. A network error or 503 is fine; we're
    // checking the function shape, not the response.
    const result = listDistrictStaff({ page: 1, pageSize: 10, search: "any" });
    expect(typeof (result as Promise<unknown>).then).toBe("function");
  });

  it("listDistrictSchools accepts a search string", () => {
    const result = listDistrictSchools("any");
    expect(typeof (result as Promise<unknown>).then).toBe("function");
  });

  it("the picker integrations support the multi-school caveat in the help text", () => {
    // listDistrictStaff filters to TEACHER/THERAPIST/CAREGIVER/
    // DISTRICT_ADMIN — it doesn't return existing SCHOOL_ADMIN or
    // SPED_LEAD users. The i18n string `schoolAdminsFieldUserMulti`
    // documents this caveat so a district admin trying to assign a
    // principal to a second school isn't left guessing.
    const messages = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "messages/en.json"), "utf8"),
    ) as Record<string, unknown>;
    const admin = (messages as { admin?: { district?: { pages?: Record<string, string> } } }).admin;
    const pages = admin?.district?.pages;
    expect(pages?.schoolAdminsFieldUserMulti).toBeTruthy();
    expect(pages?.schoolAdminsFieldUserMulti).toContain("API");
  });
});
