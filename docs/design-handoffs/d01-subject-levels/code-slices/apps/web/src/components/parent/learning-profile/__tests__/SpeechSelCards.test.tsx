import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import type { CommunicationProfile, SELProfile } from "@/lib/api/family-learning-profile.v2";
import { parseCommunicationProfile, parseSELProfile } from "@/lib/api/family-learning-profile.v2";
import { CommunicationProfileCard } from "@/components/parent/learning-profile/CommunicationProfileCard";
import { SELProfileCard } from "@/components/parent/learning-profile/SELProfileCard";
import { renderWithIntl } from "@/test-utils/intl";

const comm: CommunicationProfile = {
  measure: { id: "comm-criterion-1", version: "1", kind: "criterion_referenced" },
  dimensions: [
    { key: "receptive", level: "Strong", note: "Followed 3-step directions independently", independent: true },
    { key: "expressive", level: "Emerging", note: "Supports: extra response time, sentence starters", independent: false },
  ],
  accessMode: "Spoken + AAC available (not required)",
  supports: ["extra response time"],
  evidence: { taskCount: 9, sources: ["learner", "slp"], assessedAt: "2026-09-12", assessedAtLabel: "12 Sep 2026" },
};

const sel: SELProfile = {
  strengths: ["Notices her feelings early"],
  skills: [
    { key: "emotional_awareness", description: "Names 4 feelings", sources: [{ role: "learner", setting: "discovery", observedAt: "2026-09-12", observedAtLabel: "12 Sep 2026" }] },
    { key: "regulation", description: null, sources: [{ role: "caregiver", setting: "home", observedAt: "2026-09-10" }, { role: "teacher", setting: "class", observedAt: "2026-09-11" }],
      conflict: { entries: [{ role: "caregiver", setting: "home", description: "Uses break card independently" }, { role: "teacher", setting: "class", description: "Needs a prompt to use it" }] } },
  ],
  supports: ["Predictable transitions", "2-minute break card"],
  observedAt: "2026-09-12",
};

describe("CommunicationProfileCard", () => {
  it("renders dimensions and access mode, and no grade equivalent unless served", () => {
    renderWithIntl(<CommunicationProfileCard profile={comm} coverage="sufficient" learnerName="Maya" />);
    expect(screen.getByText("Receptive language")).toBeInTheDocument();
    expect(screen.getByText("Spoken + AAC available (not required)")).toBeInTheDocument();
    expect(screen.queryByText(/Grade equivalent/)).toBeNull();
    expect(screen.getByText("Communication profile · no grade equivalent")).toBeInTheDocument();
  });
  it("deferred renders the pending body with a next step, not a blank", () => {
    renderWithIntl(<CommunicationProfileCard profile={null} coverage="deferred" learnerName="Maya" />);
    expect(screen.getByText("Deferred — audio unsupported on this device")).toBeInTheDocument();
    expect(screen.getByText(/What happens next/)).toBeInTheDocument();
  });
  it("parser rejects academic-shaped payloads", () => {
    expect(parseCommunicationProfile({ exactGradeEquivalent: 4.2, bandLabel: "3-5" })).toBeNull();
    expect(parseCommunicationProfile(comm)).not.toBeNull();
  });
});

describe("SELProfileCard", () => {
  it("shows strengths, skills and supports; conflicts render both sources, never an average", () => {
    renderWithIntl(<SELProfileCard profile={sel} coverage="sufficient" />);
    expect(screen.getByText("Notices her feelings early")).toBeInTheDocument();
    expect(screen.getByText("Sources differ")).toBeInTheDocument();
    expect(screen.getByText(/Uses break card independently/)).toBeInTheDocument();
    expect(screen.getByText(/Needs a prompt to use it/)).toBeInTheDocument();
    expect(screen.getAllByText("Not yet described").length).toBeGreaterThan(0); // social_interaction row not served
  });
  it("never renders a grade-like number", () => {
    const { container } = renderWithIntl(<SELProfileCard profile={sel} coverage="sufficient" />);
    expect(container.textContent).not.toMatch(/\bGrade\s?\d|\d\.\d|\d+%/);
  });
  it("parser drops numeric descriptions to null", () => {
    const parsed = parseSELProfile({ ...sel, skills: [{ key: "regulation", description: 3.2, sources: [] }] });
    expect(parsed?.skills[0].description).toBeNull();
  });
});
