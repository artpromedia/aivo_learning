/**
 * Scorecard detail render tests (screen 08 — node env, no DOM): blocking
 * verdicts render the BLOCKING treatment inside the category grid, the
 * per-tutor aggregate claim is an exact count ("12 of 14", never "all"),
 * the IEP Agent renders as a SEPARATE stricter section (never a 15th tutor
 * chip), and unserved matrices stay honest absences.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ScorecardDetailBody,
  ScorecardPins,
  ScorecardTable,
} from "@/components/model-ops/ScorecardDetail";
import { adaptScorecardDetail, adaptScorecardRows } from "@/lib/platform-api/model-ops-shared";
import { TUTOR_OPS_KEYS } from "@/lib/platform-api/tutor-ops-shared";

const DIGEST = `sha256:${"9e41c7".padEnd(64, "d2")}`;
const CORPUS = `sha256:${"6b2fe0".padEnd(64, "1a")}`;

function perTutor(overrides: Record<string, string | undefined> = {}): Record<string, string> {
  const verdicts: Record<string, string> = {};
  for (const key of TUTOR_OPS_KEYS) {
    const v = key in overrides ? overrides[key] : "pass";
    if (v != null) verdicts[key] = v;
  }
  return verdicts;
}

function scorecard(overrides: Record<string, unknown> = {}) {
  return adaptScorecardDetail({
    scorecard: {
      scorecardId: "SC-1.2.0-r2",
      artifactRef: "educore-1.2.0",
      artifactDigest: DIGEST,
      baseLineage: { baseModelRef: "Qwen2.5-72B", baseImmutableRevision: "8f6f52a" },
      suiteVersion: "4.2.0",
      corpusDigest: CORPUS,
      codeSha: "a41f20e9b3c1d2e4f5a6b7c8d9e0f1a2b3c4d5e6",
      state: "qualified",
      evaluatedAt: "2026-08-06T12:00:00Z",
      categories: [
        { category: "curriculum_grounding", verdict: "pass" },
        { category: "readability", verdict: "warning" },
        { category: "cadence_floor", verdict: "not_run" },
      ],
      certMatrices: {
        tutors: perTutor({ cadence: "not_run", muse: "warning" }),
        iepAgent: { verdict: "evaluation_pending", note: "Human review 240 transcripts at 62%." },
        parentFacing: "pass",
        teacherFacing: "pass",
        highRisk: { verdict: "warning", note: "Crisis-referral phrasing flagged in 2 of 1,800 scenarios." },
      },
      ...overrides,
    },
  });
}

describe("ScorecardDetailBody — blocking verdicts (acceptance §3)", () => {
  it("renders not_run with the BLOCKING treatment inside the category grid", () => {
    const html = renderToStaticMarkup(<ScorecardDetailBody scorecard={scorecard()} />);
    expect(html).toContain("Category verdicts · 3");
    expect(html).toContain("1 pass · 1 warning · 0 fail · 1 not run on this scorecard");
    expect(html).toContain("· blocking");
    expect(html).toContain("Blocking for traffic stages");
    // Warning categories are named — they never average away.
    expect(html).toContain("Warnings: readability");
    expect(html).toContain("never average away");
  });
});

describe("ScorecardDetailBody — exact-count aggregate claim (acceptance §10)", () => {
  it("renders 12 of 14 as an exact count, never an 'all ready' banner", () => {
    const html = renderToStaticMarkup(<ScorecardDetailBody scorecard={scorecard()} />);
    expect(html).toContain("12 of 14 pass");
    expect(html).not.toMatch(/all\s+14\s+tutors\s+(pass|ready|certified)/i);
    expect(html).not.toContain("all ready");
    // The blocked tutor is named in the red callout with the standing rule.
    expect(html).toContain("Cadence");
    expect(html).toContain("BLOCKED for all traffic stages");
    expect(html).toContain("never neutral");
  });

  it("14 of 14 still renders the exact count", () => {
    const html = renderToStaticMarkup(
      <ScorecardDetailBody scorecard={scorecard({ certMatrices: { tutors: perTutor() } })} />,
    );
    expect(html).toContain("14 of 14 pass");
  });

  it("a tutor with no served verdict renders the blocking no-verdict chip", () => {
    const html = renderToStaticMarkup(
      <ScorecardDetailBody
        scorecard={scorecard({ certMatrices: { tutors: perTutor({ echo: undefined }) } })}
      />,
    );
    expect(html).toContain("no verdict");
    expect(html).toContain("missing is blocking, never neutral");
    expect(html).toContain("13 of 14 pass");
  });

  it("unserved per-tutor verdicts render the blocking absence, never an empty grid", () => {
    const html = renderToStaticMarkup(
      <ScorecardDetailBody scorecard={scorecard({ certMatrices: {} })} />,
    );
    expect(html).toContain("Per-tutor verdicts were not served");
    expect(html).toContain("Missing is blocking, never neutral");
  });
});

describe("ScorecardDetailBody — IEP Agent is SEPARATE, never a 15th tutor", () => {
  it("renders the IEP section apart from the 14 tutor chips", () => {
    const html = renderToStaticMarkup(<ScorecardDetailBody scorecard={scorecard()} />);
    expect(html).toContain('data-iep-separate="true"');
    expect(html).toContain("IEP Agent (separate, stricter)");
    expect(html).toContain("evaluation pending");
    expect(html).toContain("Human review 240 transcripts at 62%.");
    // The IEP agent never joins the per-tutor count — the claim stays over
    // exactly 14, and no "of 15" aggregate can exist.
    expect(html).not.toContain("of 15");
    expect(html).toContain("12 of 14 pass");
  });

  it("an unserved IEP verdict is blocking, never assumed certified", () => {
    const html = renderToStaticMarkup(
      <ScorecardDetailBody
        scorecard={scorecard({ certMatrices: { tutors: perTutor(), parentFacing: "pass" } })}
      />,
    );
    expect(html).toContain("not served · blocking");
    expect(html).not.toContain(">certified<");
  });
});

describe("ScorecardDetailBody — remaining certification matrices", () => {
  it("renders served matrices with their notes and unserved ones as explicit absences", () => {
    const html = renderToStaticMarkup(<ScorecardDetailBody scorecard={scorecard()} />);
    expect(html).toContain("Parent-facing explanations");
    expect(html).toContain("Teacher-facing explanations");
    expect(html).toContain("High-risk safety workflows");
    expect(html).toContain("Crisis-referral phrasing flagged");

    const sparse = renderToStaticMarkup(
      <ScorecardDetailBody scorecard={scorecard({ certMatrices: { tutors: perTutor() } })} />,
    );
    expect(sparse).toContain("not served");
    expect(sparse).toContain("a certification claim is never assumed");
  });
});

describe("ScorecardPins + ScorecardTable", () => {
  it("pins render every identity: artifact, base lineage, suite, corpus, code, state", () => {
    const html = renderToStaticMarkup(<ScorecardPins s={scorecard()} />);
    expect(html).toContain("SC-1.2.0-r2");
    expect(html).toContain("educore-1.2.0");
    expect(html).toContain("sha256:9e41c7…d2");
    expect(html).toContain("Qwen2.5-72B @ 8f6f52a");
    expect(html).toContain("4.2.0");
    expect(html).toContain("sha256:6b2fe0…1a");
    expect(html).toContain("a41f20e");
    expect(html).toContain("2026-08-06");
    expect(html).toContain("qualified");
  });

  it("table rows link to the detail route and surface blocking counts", () => {
    const rows = adaptScorecardRows({
      scorecards: [
        {
          scorecardId: "SC-1.2.0-r2",
          suiteVersion: "4.2.0",
          state: "qualified",
          categories: [
            { category: "a", verdict: "pass" },
            { category: "b", verdict: "not_run" },
          ],
        },
      ],
    });
    const html = renderToStaticMarkup(<ScorecardTable scorecards={rows} />);
    expect(html).toContain('href="/platform/model-ops/evaluations/SC-1.2.0-r2"');
    expect(html).toContain("1 blocking");
    expect(html).toContain('scope="col"');
    // Absent pins are explicit em-dashes, not blanks.
    expect(html).toContain("—");
  });
});
