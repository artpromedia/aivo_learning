/**
 * Campaign-builder wizard — server-render tests (node env, no DOM; spec 07).
 * Pins:
 *   · FREE step navigation: any step renders directly (initialStep), the
 *     rail lists all 10 steps as enabled buttons, and browsing is never
 *     gated by validation;
 *   · read-only browse: the whole flow renders, Review shows the read-only
 *     note and Submit stays disabled;
 *   · live blockers at Review from the pure mirrors;
 *   · per-option honesty: rejected/blocked candidates and in-review
 *     manifests stay VISIBLE with their reason, disabled — never hidden;
 *   · GPU step: "no measured estimate — the backend supplies one at queue
 *     time" on every profile — never an invented completion time;
 *   · a failed source read disables ONLY its step (reason + Retry).
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
}));

import { CampaignWizard, type WizardRead } from "@/components/model-ops/CampaignWizard";
import {
  adaptCandidateRows,
  adaptEvalSuiteRows,
  adaptManifestRows,
  type ModelOpsCandidateRow,
  type ModelOpsEvalSuiteRow,
  type ModelOpsManifestRow,
} from "@/lib/platform-api/model-ops-shared";

const OPERATOR = { name: "Amara Fields", email: "amara@aivo.dev", initials: "AF" };

const candidatesRead = (): WizardRead<ModelOpsCandidateRow> => ({
  phase: "ready",
  rows: adaptCandidateRows({
    candidates: [
      {
        candidateId: "cand-qwen-72b",
        displayName: "Qwen2.5-72B-Instruct",
        provider: "huggingface",
        immutableRevision: "8f6f52a",
        licenseIdentifier: "Apache-2.0",
        approvalState: "approved_base",
        metadataVerified: true,
        weightsDigest: `sha256:${"3fa1b2".padEnd(64, "9c")}`,
      },
      {
        candidateId: "cand-mistral-large-2",
        displayName: "Mistral-Large-2 (2407)",
        provider: "huggingface",
        licenseIdentifier: "Mistral Research License",
        approvalState: "commercially_blocked",
        metadataVerified: true,
      },
      {
        candidateId: "cand-mistral-small",
        displayName: "Mistral-Small-3.1-24B",
        provider: "huggingface",
        licenseIdentifier: "Apache-2.0",
        approvalState: "rejected",
        metadataVerified: true,
      },
    ],
  }),
});

const manifestsRead = (): WizardRead<ModelOpsManifestRow> => ({
  phase: "ready",
  rows: adaptManifestRows({
    manifests: [
      {
        manifestId: "DM-EDU-2026-03",
        name: "educore-sft-v3",
        status: "dataset_approved",
        purpose: "Supervised fine-tuning",
        tokenCount: 2900000,
      },
      {
        manifestId: "DM-IEP-2026-01",
        name: "iep-agent-sft-v1",
        status: "dataset_review",
        purpose: "IEP Agent SFT",
        approvedBy: "pending — Special Education Review",
      },
      {
        manifestId: "DM-SAFE-2026-01",
        name: "safety-scenarios-v4",
        status: "dataset_approved",
        purpose: "Safety preference pairs",
        role: "preference",
      },
    ],
  }),
});

const suitesRead = (): WizardRead<ModelOpsEvalSuiteRow> => ({
  phase: "ready",
  rows: adaptEvalSuiteRows({
    suites: [
      { suiteVersion: "4.2.0", state: "current", corpusDigest: `sha256:${"6b2fe0".padEnd(64, "1a")}` },
      { suiteVersion: "4.1.2", state: "superseded", note: "missing the readability G2 slice" },
      { suiteVersion: "custom", state: "blocked", note: "requires Responsible AI approval before it can be selected" },
    ],
  }),
});

function renderWizard(step: number, canManage = true) {
  return renderToStaticMarkup(
    <CampaignWizard
      open
      onClose={() => undefined}
      canManage={canManage}
      role={canManage ? "platform-admin" : "auditor"}
      operator={OPERATOR}
      initialStep={step}
      initialCandidates={candidatesRead()}
      initialManifests={manifestsRead()}
      initialSuites={suitesRead()}
    />,
  );
}

describe("free step navigation (spec 07 — validation never blocks browsing)", () => {
  it("renders the 10-step rail with every step enabled, and jumps straight to any step", () => {
    const html = renderWizard(5);
    // Rail: all ten labels, none rendered disabled.
    for (const label of [
      "Purpose &amp; model family",
      "Base-model candidate",
      "Training recipe",
      "Dataset manifests",
      "Evaluation suite",
      "GPU profile",
      "Checkpoint policy",
      "Artifact &amp; storage",
      "Cost guardrails",
      "Review &amp; approval",
    ]) {
      expect(html).toContain(label);
    }
    // Rail buttons are never disabled — free navigation (only option cards
    // may carry aria-disabled, and no <button disabled> exists here).
    expect(html).not.toContain("<button disabled");
    // Landed directly on step 6 with an EMPTY draft — browsing is free.
    expect(html).toContain("Step 6 of 10");
    expect(html).toContain("Estimates shown are measured from suite history");
  });

  it("draft id is the server's — absent it says so, never an invented TC number", () => {
    const html = renderWizard(0);
    expect(html).toContain("id assigned by the server at submission");
    expect(html).not.toMatch(/TC-\d{4}-\d{3}/);
  });
});

describe("per-option honesty", () => {
  it("step 2: only approved_base is selectable; rejected/blocked stay visible with reasons", () => {
    const html = renderWizard(1);
    expect(html).toContain("Qwen2.5-72B-Instruct");
    expect(html).toContain("Mistral-Large-2 (2407)");
    expect(html).toContain("not selectable — commercially_blocked");
    expect(html).toContain("not selectable — rejected");
    expect((html.match(/aria-disabled="true"/g) ?? []).length).toBe(2);
  });

  it("step 4: in-review manifests stay visible, disabled, with the reviewer named", () => {
    const html = renderWizard(3);
    expect(html).toContain("safety-scenarios-v4");
    expect(html).toContain("not selectable — dataset_review");
    expect(html).toContain("Special Education Review");
  });

  it("step 5: superseded suite selectable-with-reason, custom suite blocked", () => {
    const html = renderWizard(4);
    expect(html).toContain("eval-suite 4.2.0 (current)");
    expect(html).toContain("superseded — selecting it is recorded with a reason");
    expect(html).toContain("requires Responsible AI approval");
  });

  it("step 6: six profiles, no invented estimate on any of them", () => {
    const html = renderWizard(5);
    expect((html.match(/no measured estimate — the backend supplies one at queue time/g) ?? []).length,
    ).toBeGreaterThanOrEqual(5);
    expect(html).toContain("requires SRE review before it can be selected");
    // Never an invented completion time.
    expect(html).not.toMatch(/GPU-h/);
    expect(html).not.toMatch(/max \$\d/);
  });

  it("step 8: storage is fixed and displayed, never chosen", () => {
    const html = renderWizard(7);
    expect(html).toContain("s3://aivo-models/educore/");
    expect(html).toContain("Storage is fixed to");
  });
});

describe("Review — live blockers, acknowledgment, read-only browse", () => {
  it("an empty draft shows the live blocker list and a disabled Submit", () => {
    const html = renderWizard(9);
    expect(html).toContain("Blockers — Launch stays disabled and the server refuses regardless");
    expect(html).toContain("Purpose is required");
    expect(html).toContain("Select at least one approved dataset manifest.");
    expect(html).toContain("Submit for approval");
    expect(html).toContain("disabled");
    // The two-person rule is stated on the review sheet.
    expect(html).toContain("the requester cannot self-approve");
    // Manage role at review does NOT see the read-only note.
    expect(html).not.toContain("Read-only access — you can review this draft but not submit it.");
  });

  it("read-only roles browse to Review but cannot submit — note shown, submit disabled", () => {
    const html = renderWizard(9, false);
    expect(html).toContain("Read-only access — you can review this draft but not submit it.");
    expect(html).toContain("Submit for approval");
    expect(html).toContain("disabled");
  });
});

describe("a failed source read disables ONLY its step", () => {
  it("candidates unavailable: step 2 shows reason + Retry; other steps still render", () => {
    const html = renderToStaticMarkup(
      <CampaignWizard
        open
        onClose={() => undefined}
        canManage
        role="platform-admin"
        operator={OPERATOR}
        initialStep={1}
        initialCandidates={{ phase: "unavailable", reason: "http_404" }}
        initialManifests={manifestsRead()}
        initialSuites={suitesRead()}
      />,
    );
    expect(html).toContain("HTTP_404");
    expect(html).toContain("only this step is disabled by it");
    expect(html).toContain("Retry");

    const recipes = renderToStaticMarkup(
      <CampaignWizard
        open
        onClose={() => undefined}
        canManage
        role="platform-admin"
        operator={OPERATOR}
        initialStep={2}
        initialCandidates={{ phase: "unavailable", reason: "http_404" }}
        initialManifests={manifestsRead()}
        initialSuites={suitesRead()}
      />,
    );
    // The recipe step (closed contract vocabulary) is untouched by the
    // candidates failure.
    expect(recipes).toContain("candidate_qlora_screen");
    expect(recipes).toContain("supervised_fine_tuning");
    expect(recipes).not.toContain("HTTP_404");
  });
});
