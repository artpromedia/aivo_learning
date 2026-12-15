import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Read the individual files without the request layer's English fallback.
const messages = new URL("../../../messages/", import.meta.url);
const catalogues = readdirSync(messages).filter((file) => /^[a-z]{2}\.json$/.test(file));

describe("IEP status copy", () => {
  it("checks every shipped catalogue", () => {
    expect(catalogues.length).toBeGreaterThanOrEqual(10);
  });

  it.each(catalogues)("reports a team change and a mapping decision in %s", (file) => {
    const copy = JSON.parse(readFileSync(new URL(file, messages), "utf8"));
    expect(copy.iep.caseload.subtitle).not.toMatch(/Aivo/i);
    if (file === "en.json") expect(copy.iep.caseload.subtitle).toBe("Living IEPs for your students.");
    const banner = copy.iep.banner;
    expect(banner).toEqual({
      lastUpdate: expect.stringMatching(/\S/),
      from: expect.stringContaining("{source}"),
    });
    const fields = copy.staffIep.author.edit.accommodations;
    expect(fields).not.toHaveProperty("appliedBadge");
    expect(fields.confirmedBadge).toContain("{support}");
    expect(fields.suggestedBadge).toContain("{support}");
    expect(fields.confirmedBadge).not.toBe(fields.suggestedBadge);
    if (file === "en.json") {
      expect(banner.lastUpdate).toBe("Last change by the team");
      expect(fields.confirmedBadge).toBe("Confirmed mapping: {support}");
      expect(fields.suggestedBadge).toBe("Suggested mapping: {support}");
      expect(fields.suggestedBannerBody).not.toMatch(/apply|lesson/i);
    }
  });

  it("keeps the change source and time without implying live updates or lesson delivery", () => {
    const plan = readFileSync(new URL("./LivingIEP.tsx", import.meta.url), "utf8");
    const author = readFileSync(new URL("../staff-iep/author/StaffIepDraftSections.tsx", import.meta.url), "utf8");
    const overview = readFileSync(new URL("../iep-canonical/LearnerOverviewCanonical.tsx", import.meta.url), "utf8");
    expect(overview).toContain('tAcc("confirmedBadge", { support: tSupports(tok) })');
    expect(overview).not.toContain("appliedBadge");
    expect(plan).toContain("iep.lastAutoUpdate.at");
    expect(plan).toContain("iep.lastAutoUpdate.source");
    expect(plan).not.toMatch(/banner\.(live|body)|in real time/i);
    expect(author).toContain('t("confirmedBadge", { support: tSupports(tok) })');
    expect(author).not.toMatch(/appliedBadge|applied in lessons/i);
  });
});
