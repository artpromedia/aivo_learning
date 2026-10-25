/**
 * IX04 — the deep-linking activity catalogue is a pinned snapshot of the
 * platform's real sources:
 *   - tutors: `TUTOR_CATALOG` in packages/billing-entitlements/src/tutors.ts
 *     (the identity authority @aivo/lesson-shell's registry is keyed by);
 *   - skills: packages/skill-graphs/data/catalogue.generated.json (the
 *     exported @aivo/skill-graphs catalogue mastery-svc validates against).
 *
 * integration-svc does not depend on those packages at runtime (its image
 * ships only its own workspace deps), so the snapshot lives in
 * src/lti/activity-catalog.data.ts and this test fails when it drifts.
 * Regenerate with:
 *   AIVO_UPDATE_LTI_ACTIVITY_CATALOG=1 pnpm vitest run __tests__/lti-activity-catalog.test.ts
 */
import { describe, expect, it } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { TUTOR_CATALOG, ALL_TUTOR_KEYS } from "../../../packages/billing-entitlements/src/tutors.js";
import {
  listCatalogActivities,
  resolveCatalogActivity,
  CATALOG_MAX_PAGE,
} from "../src/lti/activity-catalog.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = resolve(__dirname, "../src/lti/activity-catalog.data.ts");
const SKILL_CATALOGUE = resolve(
  __dirname,
  "../../../packages/skill-graphs/data/catalogue.generated.json",
);

function renderData(): string {
  const tutors = ALL_TUTOR_KEYS.map((key) => ({
    slug: key,
    name: TUTOR_CATALOG[key].displayName,
    domain: TUTOR_CATALOG[key].primaryDomain,
  }));
  const catalogue = JSON.parse(readFileSync(SKILL_CATALOGUE, "utf8")) as {
    skills: Array<{ id: string; label: string; subject: string; gradeBand: string }>;
  };
  const skills = catalogue.skills.map((s) => ({
    id: s.id,
    label: s.label,
    subject: s.subject,
    gradeBand: s.gradeBand,
  }));
  const lines: string[] = [];
  lines.push("/**");
  lines.push(" * GENERATED — do not edit by hand. Snapshot of the platform activity sources");
  lines.push(" * the LTI deep-linking picker offers (IX04):");
  lines.push(" *   tutors  ← packages/billing-entitlements/src/tutors.ts (TUTOR_CATALOG)");
  lines.push(" *   skills  ← packages/skill-graphs/data/catalogue.generated.json");
  lines.push(" * Pinned by __tests__/lti-activity-catalog.test.ts; regenerate with");
  lines.push(" *   AIVO_UPDATE_LTI_ACTIVITY_CATALOG=1 pnpm vitest run __tests__/lti-activity-catalog.test.ts");
  lines.push(" */");
  lines.push("export interface CatalogTutor {");
  lines.push("  slug: string;");
  lines.push("  name: string;");
  lines.push("  domain: string;");
  lines.push("}");
  lines.push("export interface CatalogSkill {");
  lines.push("  id: string;");
  lines.push("  label: string;");
  lines.push("  subject: string;");
  lines.push("  gradeBand: string;");
  lines.push("}");
  lines.push("export const CATALOG_TUTORS: readonly CatalogTutor[] = [");
  for (const t of tutors) lines.push(`  ${JSON.stringify(t)},`);
  lines.push("];");
  lines.push("export const CATALOG_SKILLS: readonly CatalogSkill[] = [");
  for (const s of skills) lines.push(`  ${JSON.stringify(s)},`);
  lines.push("];");
  return `${lines.join("\n")}\n`;
}

describe("LTI activity catalogue snapshot", () => {
  it("matches the platform's tutor and skill sources (no drift)", () => {
    const expected = renderData();
    if (process.env.AIVO_UPDATE_LTI_ACTIVITY_CATALOG === "1") {
      writeFileSync(DATA_FILE, expected);
    }
    expect(readFileSync(DATA_FILE, "utf8")).toBe(expected);
  });

  it("offers tutor units, skill practice, per-subject assessments and homework help", () => {
    for (const activityType of ["tutor_unit", "skill_practice", "assessment", "homework"] as const) {
      const page = listCatalogActivities({ activityType, limit: CATALOG_MAX_PAGE });
      expect(page.total, activityType).toBeGreaterThan(0);
      for (const a of page.activities) {
        expect(a.activityType).toBe(activityType);
        expect(a.defaultScoreMaximum).toBe(100);
        expect(a.title.length).toBeGreaterThan(0);
        expect(a.activityId.length).toBeLessThanOrEqual(256);
      }
    }
  });

  it("pages are bounded and filterable", () => {
    const page = listCatalogActivities({ limit: 5_000 });
    expect(page.activities.length).toBeLessThanOrEqual(CATALOG_MAX_PAGE);
    const tutors = listCatalogActivities({ activityType: "tutor_unit" });
    expect(tutors.total).toBe(ALL_TUTOR_KEYS.length);
    const homework = listCatalogActivities({ activityType: "homework" });
    expect(homework.activities.every((a) => a.activityId.startsWith("tutor:"))).toBe(true);
    const math = listCatalogActivities({ activityType: "skill_practice", subject: "math" });
    expect(math.total).toBeGreaterThan(0);
    expect(math.activities.every((a) => a.subject === "math")).toBe(true);
    const q = listCatalogActivities({ q: "nova" });
    expect(q.activities.some((a) => a.activityId === "nova")).toBe(true);
    const second = listCatalogActivities({ activityType: "skill_practice", limit: 10, offset: 10 });
    expect(second.activities.length).toBe(10);
  });

  it("resolves only catalogue activities", () => {
    expect(resolveCatalogActivity("tutor_unit", "nova")?.title).toContain("Nova");
    expect(resolveCatalogActivity("tutor_unit", "nova:unit-3")?.activityId).toBe("nova:unit-3");
    expect(resolveCatalogActivity("tutor_unit", "not-a-tutor")).toBeNull();
    expect(resolveCatalogActivity("tutor_unit", "nova:<script>")).toBeNull();
    expect(resolveCatalogActivity("homework", "tutor:sage")).not.toBeNull();
    expect(resolveCatalogActivity("homework", "sage")).toBeNull();
    const anySkill = listCatalogActivities({ activityType: "skill_practice", limit: 1 }).activities[0];
    expect(resolveCatalogActivity("skill_practice", anySkill.activityId)).not.toBeNull();
    expect(resolveCatalogActivity("skill_practice", "made.up.skill")).toBeNull();
    expect(resolveCatalogActivity("assessment", "skill-check:math")).not.toBeNull();
    expect(resolveCatalogActivity("assessment", "skill-check:astrology")).toBeNull();
    expect(resolveCatalogActivity("bogus" as never, "nova")).toBeNull();
  });
});
