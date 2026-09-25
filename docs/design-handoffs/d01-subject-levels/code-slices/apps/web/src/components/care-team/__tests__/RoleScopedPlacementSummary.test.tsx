import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import type { RoleScopedPlacementSummaryDTO } from "@/lib/brain-clone/team.v2";
import { RoleScopedPlacementSummary } from "@/components/care-team/RoleScopedPlacementSummary";
import { renderWithIntl } from "@/test-utils/intl";

const dto = (over: Partial<RoleScopedPlacementSummaryDTO>): RoleScopedPlacementSummaryDTO => ({
  role: "teacher", learnerLabel: "Maya R.", revisionId: "r3", profileVersion: 3, approvedAtLabel: "Sep 12",
  areas: [
    { key: "math", classTarget: "Grade 7", instructionalStart: "Grade 5 skills", supports: ["Read directions aloud"], evidence: { assessedAtLabel: "Sep 12", state: "sufficient" } },
    { key: "ela", classTarget: "Grade 7", instructionalStart: "Reading: Grade 4 demand", supports: ["Chunked text"], evidence: { assessedAtLabel: "Sep 12", state: "provisional" } },
    { key: "speech", supports: ["Extra response time"], evidence: { assessedAtLabel: "Sep 12", state: "sufficient" } },
    { key: "sel", supports: ["Break card"], evidence: { assessedAtLabel: "Sep 11", state: "sufficient" } },
  ],
  omitted: ["independent_vs_supported", "guardian_notes", "evidence_provenance"],
  ...over,
});

describe("RoleScopedPlacementSummary", () => {
  it("teacher: renders locked rows from omitted[] and no-grade placeholders for speech/sel", () => {
    renderWithIntl(<RoleScopedPlacementSummary summary={dto({})} inputHref="/x" />);
    expect(document.querySelectorAll("[data-omitted]")).toHaveLength(3);
    expect(screen.getAllByText("— no grade")).toHaveLength(2);
    expect(screen.queryByText(/guardian said|note from/i)).toBeNull();
  });
  it("caregiver: never renders a grade even if the payload carries classTarget", () => {
    const { container } = renderWithIntl(<RoleScopedPlacementSummary summary={dto({ role: "caregiver", omitted: ["academic_levels"], sel: { supports: ["Break card"], strengths: ["Asks for help"] } })} inputHref="/x" />);
    expect(container.textContent).not.toMatch(/Grade \d/);
    expect(screen.getByText("Math and ELA levels")).toBeInTheDocument();
    expect(screen.getByText("Asks for help")).toBeInTheDocument();
  });
  it("therapist: communication dimensions from the projection, academics only as access context", () => {
    renderWithIntl(<RoleScopedPlacementSummary summary={dto({ role: "therapist", omitted: ["academic_levels"], readingDemand: "Grade 4 · audio available", communication: { dimensions: [{ key: "receptive", label: "Receptive language", level: "Strong" }], accessMode: "Spoken + AAC" } })} inputHref="/x" />);
    expect(screen.getByText("Receptive language")).toBeInTheDocument();
    expect(screen.getByText("Grade 4 · audio available")).toBeInTheDocument();
    expect(screen.getByText("Math and ELA levels")).toBeInTheDocument();
    expect(screen.queryByText("Grade 5 skills")).toBeNull();
  });
});
