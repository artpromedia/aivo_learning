import { SUBJECT_IDS } from "@aivo/aivo-intelligence-contracts";
import en from "@messages/en.json";
import { normalizeSubjectId } from "@/lib/subjects/canonical";
import { subjectLabelKey as rawLabelKey } from "@mobile/lib/brainProfileControl";

/** ParentBrainProfile normalizes before looking up the label. */
const subjectLabelKey = (raw: string) => rawLabelKey(normalizeSubjectId(raw) ?? raw);

const labels = (en as { parent: { adaptationExplainability: Record<string, string> } }).parent
  .adaptationExplainability;

describe("mobile subject vocabulary", () => {
  it.each(SUBJECT_IDS)("brain profile labels canonical subject %s", (id) => {
    const key = subjectLabelKey(id);
    expect(key).not.toBeNull();
    expect(labels[key as string]).toBeTruthy();
  });

  it.each([
    ["social_studies", "subjectSocialStudies"],
    ["life_skills", "subjectLifeSkills"],
    ["life", "subjectLifeSkills"],
    ["executive-function", "subjectExecutiveFunction"],
    ["writing", "subjectWriting"],
  ])("normalizes %s before labelling", (raw, key) => {
    expect(subjectLabelKey(raw)).toBe(key);
  });
});
