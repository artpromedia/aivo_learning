import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../messages/en.json";
import {
  releaseCandidatesSchema,
  releaseBlockersSchema,
  releaseKinds,
  releaseStage,
} from "../release-evidence";
import { ReleaseEvidence } from "@/app/platform/compliance/ReleaseEvidence";
vi.mock("server-only", () => ({}));
vi.mock("../server", () => ({ svcJsonMeta: vi.fn() }));
import { svcJsonMeta } from "../server";
import {
  readReleaseCandidates,
  readReleaseBlockers,
} from "../release-evidence-server";
const at = "2026-10-29T12:00:00Z";
const candidate = {
  id: "release/a",
  gitSha: "abcdef",
  createdAt: "2026-10-29T10:00:00Z",
  digests: { content: "digest" },
};
const candidates = {
  contract: "release-candidates/v1",
  candidates: [candidate],
  asOf: at,
};
const rows = releaseKinds.map((kind) => ({
  id: kind,
  kind,
  status: "satisfied",
  candidateId: candidate.id,
  source: { system: "qualification", ref: "report", url: null },
  scope: "candidate",
  observedAt: "2026-10-29T11:00:00Z",
  expiresAt: null,
  owner: "owner",
  detail: "Evidence",
}));
const wire = {
  contract: "release-blockers/v1",
  candidateId: candidate.id,
  gitSha: candidate.gitSha,
  stages: [{ stage: "staging", decision: "ready", blockers: rows }],
  asOf: at,
};
const evidence = (value: unknown = wire) => releaseBlockersSchema.parse(value);
afterEach(() => vi.resetAllMocks());
describe("candidate-bound release readiness", () => {
  it("requires server ready and all four matched, satisfied kinds", () => {
    expect(releaseStage(candidate, evidence(), "staging", at).state).toBe(
      "ready",
    );
    expect(releaseStage(candidate, evidence(), "production", at).state).toBe(
      "unknown",
    );
    for (const decision of ["blocked", "unknown"])
      expect(
        releaseStage(
          candidate,
          evidence({ ...wire, stages: [{ ...wire.stages[0], decision }] }),
          "staging",
          at,
        ).state,
      ).toBe(decision);
  });
  it("excludes candidate, git SHA and digest mismatches from satisfaction", () => {
    for (const changes of [
      { candidateId: "other" },
      { gitSha: "different" },
      { digests: { content: "different" } },
    ]) {
      const result = releaseStage(
        candidate,
        evidence({ ...wire, ...changes }),
        "staging",
        at,
      );
      expect(result.state).toBe("unknown");
      expect(
        result.blockers.every(
          (blocker) => blocker.assessment === "candidateMismatch",
        ),
      ).toBe(true);
    }
    for (const changes of [
      { candidateId: "other" },
      { digests: { content: "different" } },
    ]) {
      const result = releaseStage(
        candidate,
        evidence({
          ...wire,
          stages: [
            {
              ...wire.stages[0],
              blockers: [{ ...rows[0], ...changes }, ...rows.slice(1)],
            },
          ],
        }),
        "staging",
        at,
      );
      expect(result.state).toBe("unknown");
      expect(result.missing).toEqual(["certification"]);
    }
  });
  it("never accepts stale, expired, pre-candidate or future evidence", () => {
    for (const changes of [
      { status: "stale" },
      { expiresAt: at },
      { observedAt: "2026-10-29T13:00:00Z" },
      { observedAt: "2026-10-28T12:00:00Z" },
    ]) {
      const result = releaseStage(
        candidate,
        evidence({
          ...wire,
          stages: [
            {
              ...wire.stages[0],
              blockers: [{ ...rows[0], ...changes }, ...rows.slice(1)],
            },
          ],
        }),
        "staging",
        at,
      );
      expect(result.state).toBe("unknown");
      expect(result.blockers[0].assessment).not.toBe("satisfied");
    }
  });
  it("does not treat missing kinds or empty stages as ready", () => {
    const result = releaseStage(
      candidate,
      evidence({
        ...wire,
        stages: [{ ...wire.stages[0], blockers: rows.slice(1) }],
      }),
      "staging",
      at,
    );
    expect(result.state).toBe("unknown");
    expect(result.missing).toEqual(["certification"]);
    expect(
      releaseStage(candidate, evidence({ ...wire, stages: [] }), "staging", at)
        .missing,
    ).toHaveLength(4);
    expect(
      releaseCandidatesSchema.parse({ ...candidates, candidates: [] })
        .candidates,
    ).toEqual([]);
  });
  it("rejects invalid contracts, timestamps and duplicate candidate or stage identities", () => {
    expect(() =>
      releaseCandidatesSchema.parse({
        ...candidates,
        candidates: [candidate, candidate],
      }),
    ).toThrow();
    for (const value of [
      {},
      { ...wire, contract: "v2" },
      { ...wire, asOf: "bad" },
      { ...wire, stages: [wire.stages[0], wire.stages[0]] },
    ])
      expect(() => evidence(value)).toThrow();
  });
  it("reads both proposed routes, encoding candidate IDs and preserving permission/unavailable", async () => {
    const source = vi.mocked(svcJsonMeta);
    source
      .mockResolvedValueOnce({ ok: true, body: candidates })
      .mockResolvedValueOnce({ ok: true, body: wire });
    expect((await readReleaseCandidates()).state).toBe("ok");
    expect((await readReleaseBlockers(candidate.id)).state).toBe("ok");
    expect(source).toHaveBeenCalledWith(
      "admin",
      "/api/admin-svc/release/candidates/release%2Fa/blockers",
    );
    for (const reason of ["forbidden", "network", "unconfigured"] as const) {
      source.mockResolvedValue({ ok: false, reason });
      expect((await readReleaseCandidates()).state).toBe(
        reason === "forbidden" ? "permission_limited" : "unavailable",
      );
      expect((await readReleaseBlockers(candidate.id)).state).toBe(
        reason === "forbidden" ? "permission_limited" : "unavailable",
      );
    }
    source.mockResolvedValue({ ok: true, body: {} });
    expect((await readReleaseBlockers(candidate.id)).state).toBe("unavailable");
  });
  it("renders candidate selection, mismatch and missing kinds without presenting CI as qualification", () => {
    const blockers = evidence({
      ...wire,
      stages: [
        {
          ...wire.stages[0],
          blockers: [{ ...rows[0], candidateId: "other" }, ...rows.slice(1)],
        },
      ],
    });
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
        <ReleaseEvidence
          candidates={{
            state: "ok",
            data: releaseCandidatesSchema.parse(candidates),
            readAt: at,
          }}
          selected={candidate}
          blockers={{ state: "ok", data: blockers, readAt: at }}
        />
      </NextIntlClientProvider>,
    );
    for (const text of [
      'name="candidate"',
      'method="get"',
      "Candidate mismatch",
      "Missing required blocker kinds",
      "Generic CI success never substitutes",
      "Unknown",
    ])
      expect(html).toContain(text);
    expect(html).not.toContain("Ready");
    expect(html).not.toContain("— Unavailable");
  });
  it("retains the original unavailable ledger and distinguishes permission-limited reads", () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
        <ReleaseEvidence
          candidates={{ state: "permission_limited", data: null, readAt: at }}
        />
      </NextIntlClientProvider>,
    );
    expect(html).toContain("Permission-limited");
    expect(html.match(/— Unavailable/g)).toHaveLength(4);
    expect(html).not.toContain("No evidence records returned");
  });
});
