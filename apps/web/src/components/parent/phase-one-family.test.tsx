// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PracticeCoach } from "../learner/PracticeCoach";
import { SponsorVoucher } from "./SponsorVoucher";
import { SubjectResponse } from "../learner/lesson-shell/SubjectResponse";
import { checkSubjectResponse } from "../../../../../packages/scoring/src/subject-checkers";
import * as React from "react";
import { viaServiceWrite } from "@/lib/api/wire/transport";
vi.mock("@/lib/api/wire/transport", () => ({ viaServiceWrite: vi.fn() }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string, values: Record<string, unknown> = {}) => [key, ...Object.values(values)].join(" ") }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("requires the sponsor-specific attestation and refreshes only a confirmed redemption for this child", async () => {
  const refresh = vi.fn();
  const write = vi.mocked(viaServiceWrite);
  write.mockResolvedValueOnce({ status: "error", error: { code: "SVC_400", message: "", details: {
    code: "eligibility_attestation_required", eligibilityPrompt: "I am eligible" } } });
  write.mockResolvedValueOnce({ status: "success", data: { status: "redeemed", sponsorName: "Community Fund", planId: "pro", learnerId: "child" } });
  render(<SponsorVoucher learnerId="child" refresh={refresh} />);
  fireEvent.change(screen.getByLabelText("code"), { target: { value: " WINGS " } });
  fireEvent.click(screen.getByRole("button", { name: "redeem" }));
  await screen.findByText("I am eligible");
  expect(refresh).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "redeem" }));
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  expect(write.mock.calls[1].slice(0, 3)).toEqual(["billing", "/api/billing/sponsors/vouchers/redeem",
    { method: "POST", body: { learnerId: "child", code: "WINGS", eligibilityAttested: true } }]);
});

it("displays waitlist position without granting a plan", async () => {
  vi.mocked(viaServiceWrite).mockResolvedValueOnce({ status: "success", data: { status: "waitlisted", position: 2, sponsorName: "Community Fund" } });
  const refresh = vi.fn();
  render(<SponsorVoucher initialCode="WAIT" learnerId="child" refresh={refresh} />);
  fireEvent.click(screen.getByRole("button", { name: "redeem" }));
  await screen.findByText("waitlist Community Fund 2");
  expect(refresh).not.toHaveBeenCalled();
});

it("offers a pause for successive rapid choices, preserves retry, and celebrates a confirmed revision", async () => {
  const revise = vi.fn();
  const wrong = { id: "one", at: 10_000, choice: true, outcome: "revise" as const };
  const view = render(<PracticeCoach attempt={wrong} feedback="Check the denominator" hint="Use fourths" onRevise={revise} />);
  await screen.findByText("effort");
  view.rerender(<PracticeCoach attempt={{ ...wrong, id: "two", at: 11_000 }} feedback="Check the denominator" onRevise={revise} />);
  await screen.findByText("pause");
  fireEvent.click(screen.getByRole("button", { name: "revise" }));
  expect(revise).toHaveBeenCalledTimes(1);
  view.rerender(<PracticeCoach attempt={{ ...wrong, id: "three", at: 19_000, outcome: "matched" }} />);
  await screen.findByText("revised");
  fireEvent.click(screen.getByRole("button", { name: "aac" }));
  fireEvent.click(screen.getByRole("button", { name: "compared" }));
  fireEvent.click(screen.getByRole("button", { name: "keep" }));
  await screen.findByText("myNote compared");
});

it("allows a dictated or typed explanation without requiring one to check an answer", async () => {
  render(<PracticeCoach attempt={{ id: "one", at: 1, choice: false, outcome: "matched" }} />);
  fireEvent.click(screen.getByRole("button", { name: "voice" }));
  await screen.findByText("dictate");
  fireEvent.change(screen.getByLabelText("reflection"), { target: { value: "I compared the two measures." } });
  fireEvent.click(screen.getByRole("button", { name: "keep" }));
  await screen.findByText("myNote I compared the two measures.");
});

const subjectCases = [
  [{ kind: "math_equivalence", accept: ["3/4"] }, "2/6", "0.75"],
  [{ kind: "science_cer", claimTerms: ["faster"], evidence: [42], conceptTerms: ["particles"] },
    "It dissolves faster.", "It dissolves faster in 42 seconds because the particles move."],
  [{ kind: "ela_evidence", passage: "Maya wrapped the injured bird in her scarf and carried it all the way home.", claimTerms: ["caring"] },
    "Maya is caring.", 'Maya is caring. She "wrapped the injured bird in her scarf", which shows she looks after others.'],
  [{ kind: "code_output", expected: "1\n2\n3" }, "1\n2", "1\n2\n3"],
  [{ kind: "rhythm_pattern", target: [1, 0, 1, 1] }, "1101", "1011"],
  [{ kind: "language_acceptance", accept: ["¿Cómo estás?"] }, "como estas", "cómo estás"],
] as const;

for (const [spec, first, revision] of subjectCases) {
  it(`retains and rechecks a constructed ${spec.kind} response`, async () => {
    const outcomes: string[] = [];
    const check = async (value: string) => { outcomes.push(checkSubjectResponse(spec, value).outcome); };
    render(<SubjectResponse kind={spec.kind} disabled={false} onCheck={check} />);
    const input = screen.getByLabelText(spec.kind);
    fireEvent.change(input, { target: { value: first } });
    fireEvent.click(screen.getByRole("button", { name: "submit" }));
    await waitFor(() => expect(outcomes).toEqual(["not_met"]));
    expect((input as HTMLTextAreaElement).value).toBe(first);
    fireEvent.change(input, { target: { value: revision } });
    fireEvent.click(screen.getByRole("button", { name: "submit" }));
    await waitFor(() => expect(outcomes).toEqual(["not_met", "met"]));
  });
}
