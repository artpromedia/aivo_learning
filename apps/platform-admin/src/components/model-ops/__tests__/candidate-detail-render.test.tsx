/**
 * Foundation-candidate drawer/detail render (screen 02) + the tri-state
 * terms chip: `unverified` renders as a BLOCKING warn and never as allowed;
 * missing reviews render "not run — never a pass"; blocked candidates stay
 * visible with their recorded reason; the decision history renders the
 * insert-only human record.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TermStateChip } from "@/components/model-ops/ModelOpsBits";
import { CandidateDetailBody } from "@/components/model-ops/CandidateDetail";
import { adaptCandidateDetail } from "@/lib/platform-api/model-ops-shared";

describe("TermStateChip — unverified blocks, never allowed", () => {
  it("renders unverified as warn + blocking suffix", () => {
    const html = renderToStaticMarkup(<TermStateChip label="commercial" state="unverified" />);
    expect(html).toContain("commercial · unverified");
    expect(html).toContain("· blocks");
    expect(html).toContain("bg-amber-50"); // warn wash, never emerald
    expect(html).not.toContain("allowed");
    expect(html).toContain("fails closed exactly like prohibited");
  });

  it("renders allowed as emerald icon + word", () => {
    const html = renderToStaticMarkup(<TermStateChip label="derivatives" state="allowed" />);
    expect(html).toContain("derivatives · allowed");
    expect(html).toContain("bg-emerald-50");
  });

  it("renders prohibited as red icon + word", () => {
    const html = renderToStaticMarkup(<TermStateChip label="redistribution" state="prohibited" />);
    expect(html).toContain("redistribution · prohibited");
    expect(html).toContain("bg-red-50");
  });

  it("fails closed on a word outside the vocabulary — treated as unverified", () => {
    const html = renderToStaticMarkup(<TermStateChip label="output training" state="maybe" />);
    expect(html).toContain("maybe (unverified)");
    expect(html).toContain("· blocks");
    expect(html).not.toContain("bg-emerald-50");
  });
});

describe("CandidateDetailBody", () => {
  const detail = adaptCandidateDetail({
    candidate: {
      candidateId: "cand-mlarge-2",
      approvalState: "commercially_blocked",
      displayName: "Mistral-Large-2 (2407)",
      modelRef: "hf:mistralai/Mistral-Large-2@c41e0ff",
      provider: "huggingface",
      immutableRevision: "c41e0ff",
      architectureFamily: "mistral_7b",
      modelType: "dense_causal_lm",
      licenseIdentifier: "Mistral Research License",
      terms: { commercialUse: "prohibited", derivativeModels: "prohibited" },
      snapshot: {
        weightsDigest: `sha256:${"12ef09".padEnd(64, "6b")}`,
        tokenizerDigest: `sha256:${"98d4e1".padEnd(64, "af")}`,
      },
      tokenizerRef: "hf:mistralai/Mistral-Large-2@c41e0ff#tokenizer",
    },
    terms: {
      licenseIdentifier: "Mistral Research License",
      attributionRequirements: ["Research use only; commercial deployment prohibited."],
    },
    approvals: [
      {
        approvalId: "apr-77",
        decision: "commercially_blocked",
        decidedBy: "L. Marsh (Legal & Compliance)",
        decidedAt: "2026-07-07",
        reason: "counsel memo LGL-2026-081 — research license prohibits commercial deployment",
      },
    ],
    events: [{ at: "2026-07-07T10:00:00Z", action: "candidate.blocked", actor: "l.marsh" }],
  });
  const html = renderToStaticMarkup(<CandidateDetailBody detail={detail} />);

  it("renders every section of the drawer contract", () => {
    for (const section of [
      "Identity &amp; digests",
      "License &amp; terms — tri-state, fail closed",
      "Security review",
      "Compatibility",
      "Decision history — insert-only human record",
      "Events",
    ]) {
      expect(html).toContain(section);
    }
  });

  it("keeps a blocked candidate visible WITH its recorded reason", () => {
    expect(html).toContain("commercially blocked");
    expect(html).toContain("counsel memo LGL-2026-081");
    expect(html).toContain("L. Marsh");
  });

  it("renders identity digests truncated with the full value in the title", () => {
    expect(html).toContain("sha256:12ef09…6b");
    expect(html).toContain("sha256:98d4e1…af");
  });

  it("renders verbatim obligations and says when none were found", () => {
    expect(html).toContain("Research use only; commercial deployment prohibited.");
    expect(html).toContain("none found in the license text");
  });

  it("renders missing security/compat reviews as never-a-pass absences", () => {
    expect(html).toContain("No security review recorded");
    expect(html).toContain("No compatibility report recorded");
  });

  it("renders unverified terms fields as blocking, not allowed", () => {
    expect(html).toContain("redistribution · unverified");
    expect(html).toContain("output training · unverified");
  });

  it("renders the events timeline", () => {
    expect(html).toContain("candidate.blocked");
  });
});
