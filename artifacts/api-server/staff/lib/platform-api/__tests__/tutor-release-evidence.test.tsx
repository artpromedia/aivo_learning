import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../messages/en.json";
import {
  tutorCertificationSchema,
  tutorCoverageSchema,
  type TutorCertification,
} from "../tutor-release-evidence";
import {
  readTutorCertification,
  readTutorCoverage,
} from "../tutor-release-evidence-server";
import {
  TutorReleaseEvidence,
  CoverageEvidence,
} from "@/app/platform/compliance/TutorReleaseEvidence";
import { ContentActionLoop } from "@/app/platform/content/ContentActionLoop";
import { ManifestFacts } from "@/app/platform/compliance/ReleaseEvidence";
import { releaseManifestSchema } from "../release-evidence";
import { svcJsonMeta } from "../server";

vi.mock("server-only", () => ({}));
vi.mock("../server", () => ({ svcJsonMeta: vi.fn() }));
const fetchSource = vi.mocked(svcJsonMeta);
const at = "2026-10-30T12:00:00Z";
// 117af98cd: b02-ops-status.test.ts:101-136 asserts these flag/gate and nova lifecycle values;
// full envelopes are constructed from tutorOpsStatus.ts:98-120 (backend tests do not print a full JSON fixture).
const certification: TutorCertification = {
  state: "blocked",
  rolloutFlagOn: false,
  gate: {
    enabled: false,
    reason:
      "tutorAgenticMode flag off (set AIVO_FEATURE_TUTOR_AGENTIC_MODE to roll the agentic surface out)",
    scorecardSha: null,
    generatedAt: null,
  },
  lifecycles: [
    {
      tutorKey: "nova",
      stage: "shadow",
      rolloutPercent: 5,
      recertRequired: true,
      reason: "b02 ops test",
      updatedAt: at,
    },
  ],
  authority:
    "deployed scorecard evidence gate (agenticGate) + persisted tutor lifecycle rows. Per-candidate CI stage and the evidence-bucket URL live on the agent-certification workflow run for the exact image digests; this endpoint never maps generic CI success to certification.",
  asOf: at,
};
// b02-ops-status.test.ts:49-54 asserts includesCmsCatalog/summary.total/cells.length;
// coverageMatrix.ts:103-126 supplies the cell and summary shape.
const coverage = {
  generatedAt: at,
  includesCmsCatalog: true,
  cells: [
    {
      tutorKey: "nova",
      subject: "math",
      gradeBand: "K",
      declared: "missing",
      resolution: "unresolvable",
      candidateSources: [],
    },
  ],
  summary: {
    total: 1,
    covered_exact: 0,
    covered_band_group: 0,
    starter_only: 0,
    unresolvable: 1,
  },
};
const render = (node: React.ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
      {node}
    </NextIntlClientProvider>,
  );
const provenance = { source: "tutor-svc", readAt: at };
beforeEach(() => vi.clearAllMocks());
describe("published tutor operator evidence", () => {
  it("accepts backend flag-off, no-scorecard and persisted nova shapes and calls exact no-query tutor routes", async () => {
    fetchSource.mockResolvedValue({ ok: true, body: certification });
    expect(await readTutorCertification()).toMatchObject({
      state: "ok",
      data: certification,
    });
    expect(fetchSource).toHaveBeenLastCalledWith(
      "tutor",
      "/api/tutors/certification-state",
    );
    fetchSource.mockResolvedValue({ ok: true, body: coverage });
    expect(await readTutorCoverage()).toMatchObject({
      state: "ok",
      data: coverage,
    });
    expect(fetchSource).toHaveBeenLastCalledWith(
      "tutor",
      "/api/tutors/coverage-matrix",
    );
  });
  it.each([
    ["http_401", "unauthorized", false],
    ["forbidden", "permission_limited", false],
    ["http_403", "permission_limited", false],
    ["http_404", "unavailable", false],
    ["http_501", "unavailable", false],
    ["http_500", "unreadable", true],
    ["network", "unreadable", true],
    ["timeout", "unreadable", true],
    ["unconfigured", "unavailable", false],
    ["no_session", "unauthorized", false],
  ] as const)(
    "keeps %s distinct as %s with retry=%s on both endpoints",
    async (reason, state, retryable) => {
      fetchSource.mockResolvedValue({ ok: false, reason });
      for (const read of [readTutorCertification, readTutorCoverage])
        expect(await read()).toMatchObject({
          state,
          data: null,
          reasonCode: reason,
          retryable,
        });
    },
  );
  it.each([
    null,
    {},
    { ...certification, candidateId: "invented" },
    { ...certification, state: "ready" },
    { ...certification, gate: { ...certification.gate, scorecardSha: "bad" } },
    { ...certification, state: "certified_for_agentic" },
  ])(
    "rejects malformed, invented or inconsistent certification %j",
    async (body) => {
      fetchSource.mockResolvedValue({ ok: true, body });
      expect(await readTutorCertification()).toMatchObject({
        state: "unreadable",
        reasonCode: "invalid_response",
        data: null,
      });
    },
  );
  it("preserves certified_for_agentic exactly without upgrading its scope", () => {
    const ready = tutorCertificationSchema.parse({
      ...certification,
      state: "certified_for_agentic",
      rolloutFlagOn: true,
      gate: {
        enabled: true,
        reason: "current passing scorecard verified",
        scorecardSha: "a".repeat(64),
        generatedAt: at,
      },
    });
    const html = render(
      <TutorReleaseEvidence
        certification={{ ...provenance, state: "ok", data: ready }}
        coverage={{
          ...provenance,
          state: "ok",
          data: tutorCoverageSchema.parse(coverage),
        }}
      />,
    );
    expect(html).toContain("<strong>Certified for agentic use</strong>");
    expect(html).not.toContain("certified_for_agentic</strong>");
    expect(html).toContain(
      "not tutor lifecycle, rollout, coverage, D06 or release qualification",
    );
    expect(html).toContain(certification.authority);
  });
  it.each([
    "no evaluation scorecard at /app/scorecard.json — run `pnpm agent:eval`; an env flag alone cannot enable agentic mode",
    "scorecard is older than 30 days (or undated) — re-run `pnpm agent:eval`",
    "scorecard code SHA does not match the running image",
    "scorecard image digest does not match the running image (AGENT_IMAGE_DIGEST)",
    "scorecard was produced against a DIFFERENT eval corpus than this build ships — re-run `pnpm agent:eval`",
  ])(
    "renders the server's no-scorecard/stale/mismatch reason verbatim without inventing a state: %s",
    (reason) => {
      const data = tutorCertificationSchema.parse({
        ...certification,
        rolloutFlagOn: true,
        gate: { ...certification.gate, reason },
      });
      const html = render(
        <TutorReleaseEvidence
          certification={{ ...provenance, state: "ok", data }}
          coverage={{
            ...provenance,
            state: "ok",
            data: tutorCoverageSchema.parse(coverage),
          }}
        />,
      );
      expect(html).toContain(reason);
      expect(html).toContain("<strong>Blocked</strong>");
      expect(html).toContain("not-reviewed");
      expect(html).toContain("not exposed by this endpoint");
    },
  );
  it("shows empty lifecycle evidence as unknown, including possible lookup failure, never all checks passed", () => {
    const html = render(
      <TutorReleaseEvidence
        certification={{
          ...provenance,
          state: "ok",
          data: { ...certification, lifecycles: [] },
        }}
        coverage={{
          ...provenance,
          state: "ok",
          data: tutorCoverageSchema.parse(coverage),
        }}
      />,
    );
    expect(html).toContain(
      "Lifecycle evidence unknown (empty may mean lookup failure)",
    );
    expect(html).not.toContain("all policy checks passed");
    expect(html).toContain("workflow evidence URL are not exposed");
  });
  it.each([
    ["unauthorized", false, "Unauthorized"],
    ["permission_limited", false, "requires ai.read"],
    ["unreadable", true, "unreadable"],
  ] as const)(
    "renders %s without outage confusion and only offers permitted retry",
    (state, retryable, label) => {
      const html = render(
        <TutorReleaseEvidence
          certification={{
            ...provenance,
            state,
            retryable,
            data: null,
            reasonCode: "test",
          }}
          coverage={{
            ...provenance,
            state: "empty",
            data: {
              ...coverage,
              cells: [],
              summary: {
                total: 0,
                covered_exact: 0,
                covered_band_group: 0,
                starter_only: 0,
                unresolvable: 0,
              },
            },
          }}
        />,
      );
      expect(html).toContain(label);
      expect(html.includes("Re-read server evidence")).toBe(retryable);
    },
  );
  it("distinguishes empty coverage from unavailable, shows missing cells and seed-only limitations, and links without touching sufficiency", async () => {
    fetchSource.mockResolvedValue({
      ok: true,
      body: {
        ...coverage,
        cells: [],
        summary: {
          total: 0,
          covered_exact: 0,
          covered_band_group: 0,
          starter_only: 0,
          unresolvable: 0,
        },
      },
    });
    const empty = await readTutorCoverage();
    expect(empty.state).toBe("empty");
    expect(render(<CoverageEvidence source={empty} />)).toContain(
      "empty coverage matrix",
    );
    fetchSource.mockResolvedValue({ ok: false, reason: "http_404" });
    expect(
      render(<CoverageEvidence source={await readTutorCoverage()} />),
    ).not.toContain("empty coverage matrix");
    const html = render(
      <ContentActionLoop
        coverage={{
          ...provenance,
          state: "ok",
          data: tutorCoverageSchema.parse({
            ...coverage,
            includesCmsCatalog: false,
          }),
        }}
      />,
    );
    expect(html).toContain("nova");
    expect(html).toContain("unresolvable");
    expect(html).toContain("Seeds-only matrix");
    expect(html).toContain('href="/platform/content/sufficiency"');
  });
  it.each([
    null,
    {},
    { ...coverage, summary: { ...coverage.summary, total: 20 } },
    { ...coverage, candidateId: "invented" },
  ])("rejects malformed coverage %j", async (body) => {
    fetchSource.mockResolvedValue({ ok: true, body });
    expect(await readTutorCoverage()).toMatchObject({
      state: "unreadable",
      data: null,
    });
  });
  it("never lets evidence_complete in an untrusted manifest change server-blocked certification", () => {
    const digest = "a".repeat(64);
    const manifest = releaseManifestSchema.parse({
      schema: "aivo.release-evidence-manifest/v1",
      generatedAt: at,
      sections: {
        integration: {
          state: "evidence",
          sha: "a".repeat(40),
          dirtyWorkingTree: false,
        },
        migrations: {
          state: "evidence",
          latestTag: "test",
          journalCount: 1,
          latestDownMigrationPresent: true,
        },
        corpus: {
          state: "evidence",
          corpusSha256: digest,
          scenarioSha256: digest,
          orchestratorSha256: digest,
          promptVersions: {},
          evalTutors: [],
          passThreshold: 0.8,
        },
        certification: {
          state: "evidence",
          executionMode: "post-image-http",
          servedModel: null,
          imageDigest: null,
          corpusSha256: digest,
          verdict: "pass",
        },
        coverage: {
          state: "evidence",
          summary: {
            total: 0,
            covered_exact: 0,
            covered_band_group: 0,
            starter_only: 0,
            unresolvable: 0,
          },
          openGapCells: 0,
        },
      },
      blockers: [],
      verdict: "evidence_complete",
    });
    const html = render(
      <>
        <TutorReleaseEvidence
          certification={{ ...provenance, state: "ok", data: certification }}
          coverage={{
            ...provenance,
            state: "ok",
            data: tutorCoverageSchema.parse(coverage),
          }}
        />
        <ManifestFacts manifest={manifest} />
      </>,
    );
    expect(html).toContain("<strong>Blocked</strong>");
    expect(html).toContain("evidence_complete");
    expect(html).not.toContain("Certified for agentic use");
    expect(html).toContain("never override this state");
  });
});
