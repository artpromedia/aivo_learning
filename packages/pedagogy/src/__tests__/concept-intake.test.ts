/**
 * Concept intake (B3): an ambiguous "cells" asks before changing the
 * target, biology cells never resolve to spreadsheet cells, and an unknown
 * request produces a coverage task — never a fabricated mapping.
 */
import { describe, it, expect } from "vitest";
import { resolveConceptRequest, type ConceptRegistry } from "../adaptive/concept-intake.js";

const REGISTRY: ConceptRegistry = {
  version: "test-registry/1",
  concepts: [
    {
      conceptId: "science.cells.plant-animal",
      version: "1",
      label: "Plant and animal cells",
      subjectKey: "science",
      aliases: ["plant and animal cells", "plant cells", "animal cells", "cell membrane", "organelles"],
      ambiguousStems: ["cell", "cells"],
      qualifiers: ["plant", "animal", "living", "biology", "organism", "nucleus"],
      clarificationLabel: "Cells in living things",
      objectiveRefs: [],
      skillIds: [],
      contentBundleId: null,
      reviewStatus: "draft_pending_review",
    },
    {
      conceptId: "science.electricity.battery-cells",
      version: "1",
      label: "Battery cells",
      subjectKey: "science",
      aliases: ["battery cells", "electric cells"],
      ambiguousStems: ["cell", "cells"],
      qualifiers: ["battery", "electric", "circuit", "voltage"],
      clarificationLabel: "Cells in a battery",
      objectiveRefs: [],
      skillIds: [],
      contentBundleId: null,
      reviewStatus: "draft_pending_review",
    },
    {
      conceptId: "coding.spreadsheets.cells",
      version: "1",
      label: "Spreadsheet cells",
      subjectKey: "coding",
      aliases: ["spreadsheet cells"],
      ambiguousStems: ["cell", "cells"],
      qualifiers: ["spreadsheet", "excel", "formula", "column", "row"],
      clarificationLabel: "Boxes in a spreadsheet",
      objectiveRefs: [],
      skillIds: [],
      contentBundleId: null,
      reviewStatus: "draft_pending_review",
    },
  ],
};

describe("resolveConceptRequest", () => {
  it("resolves an explicit request", () => {
    const r = resolveConceptRequest({ text: "Plant and animal cells!", tutorSubjectKey: "science", registry: REGISTRY });
    expect(r.status).toBe("resolved");
    if (r.status === "resolved") expect(r.concept.conceptId).toBe("science.cells.plant-animal");
  });

  it("a qualifier next to a shared stem selects the sense", () => {
    const r = resolveConceptRequest({ text: "what does the nucleus of a cell do", tutorSubjectKey: "science", registry: REGISTRY });
    expect(r.status).toBe("resolved");
    if (r.status === "resolved") expect(r.concept.conceptId).toBe("science.cells.plant-animal");
  });

  it("bare 'cells' in science asks the minimum clarification (living vs battery)", () => {
    const r = resolveConceptRequest({ text: "cells", tutorSubjectKey: "science", registry: REGISTRY });
    expect(r.status).toBe("ambiguous");
    if (r.status === "ambiguous") {
      expect(r.options.map((o) => o.conceptId)).toEqual(["science.cells.plant-animal", "science.electricity.battery-cells"]);
      expect(r.options.some((o) => o.subjectKey === "coding")).toBe(false);
    }
  });

  it("biology cells never resolve to spreadsheet cells, and vice versa", () => {
    const sheet = resolveConceptRequest({ text: "cells in a spreadsheet formula", tutorSubjectKey: "coding", registry: REGISTRY });
    expect(sheet.status).toBe("resolved");
    if (sheet.status === "resolved") expect(sheet.concept.subjectKey).toBe("coding");
    const bare = resolveConceptRequest({ text: "cells", tutorSubjectKey: "coding", registry: REGISTRY });
    expect(bare.status).toBe("resolved");
    if (bare.status === "resolved") {
      expect(bare.concept.conceptId).toBe("coding.spreadsheets.cells");
      expect(bare.narrowedByTutorDomain).toBe(true);
    }
  });

  it("a request belonging to another tutor's domain is unresolved here, with the other sense surfaced", () => {
    const r = resolveConceptRequest({ text: "spreadsheet cells", tutorSubjectKey: "science", registry: REGISTRY });
    expect(r.status).toBe("unresolved");
    if (r.status === "unresolved") {
      expect(r.coverageTask.reason).toBe("outside_tutor_domain");
      expect(r.otherDomainOptions.map((o) => o.conceptId)).toEqual(["coding.spreadsheets.cells"]);
    }
  });

  it("an unknown concept yields a coverage task, not a fabricated mapping", () => {
    const r = resolveConceptRequest({ text: "plate tectonics", tutorSubjectKey: "science", registry: REGISTRY });
    expect(r.status).toBe("unresolved");
    if (r.status === "unresolved") {
      expect(r.coverageTask).toMatchObject({ kind: "concept_coverage_request", reason: "no_mapping", normalizedText: "plate tectonics" });
    }
  });

  it("refuses empty and oversized input", () => {
    expect(resolveConceptRequest({ text: "  ?! ", registry: REGISTRY }).status).toBe("invalid");
    expect(resolveConceptRequest({ text: "x".repeat(201), registry: REGISTRY }).status).toBe("invalid");
  });
});
