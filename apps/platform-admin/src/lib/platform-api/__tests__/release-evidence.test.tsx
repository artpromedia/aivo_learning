import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../messages/en.json";
import {
  releaseManifestSchema,
  readReleaseManifestFile,
  MAX_MANIFEST_BYTES,
  RELEASE_MANIFEST_COMMAND,
} from "../release-evidence";
import {
  ManifestFacts,
  ReleaseEvidence,
} from "@/app/platform/compliance/ReleaseEvidence";

const at = "2026-10-30T12:00:00Z";
const digest = "a".repeat(64);
const complete = {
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
      latestTag: "0358_test",
      journalCount: 359,
      latestDownMigrationPresent: true,
    },
    corpus: {
      state: "evidence",
      corpusSha256: digest,
      scenarioSha256: digest,
      orchestratorSha256: digest,
      promptVersions: { tutor_chat: "test/1" },
      evalTutors: ["aivo-tutor"],
      passThreshold: 0.8,
    },
    certification: {
      state: "evidence",
      executionMode: "post-image-http",
      servedModel: "aivo-tutor",
      imageDigest: "sha256:abc",
      corpusSha256: digest,
      verdict: "passed",
    },
    coverage: {
      state: "evidence",
      generatedAt: at,
      summary: {
        total: 208,
        covered_exact: 208,
        covered_band_group: 0,
        starter_only: 0,
        unresolvable: 0,
      },
      openGapCells: 0,
    },
  },
  blockers: [],
  verdict: "evidence_complete",
};
const blocked = {
  ...complete,
  sections: {
    ...complete.sections,
    certification: {
      state: "blocked",
      reason: "no sealed post-image scorecard supplied",
    },
    coverage: {
      ...complete.sections.coverage,
      summary: {
        total: 208,
        covered_exact: 29,
        covered_band_group: 41,
        starter_only: 0,
        unresolvable: 138,
      },
      openGapCells: 138,
    },
  },
  blockers: [
    {
      section: "certification",
      reason: "no sealed post-image scorecard supplied",
    },
    {
      section: "coverage",
      reason: "138 promised cells lack objective coverage",
    },
  ],
  verdict: "blocked",
};
const render = (child: React.ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
      {child}
    </NextIntlClientProvider>,
  );
afterEach(() => vi.unstubAllGlobals());
describe("local CLI release manifest preview", () => {
  it("accepts blocked and evidence_complete manifests without changing the CLI result or section data", () => {
    for (const wire of [blocked, complete]) {
      const manifest = releaseManifestSchema.parse(wire);
      expect(manifest).toEqual(wire);
      const html = render(<ManifestFacts manifest={manifest} />);
      expect(html).toContain(wire.verdict);
      expect(html).toContain(wire.generatedAt);
      expect(html).toContain("corpusSha256");
      for (const blocker of wire.blockers)
        expect(html).toContain(blocker.reason);
    }
  });
  it("supports missing evidence, seeds-only summaries and nullable scorecard fields from the generator", () => {
    const reason = "source unavailable";
    const names = [
      "integration",
      "migrations",
      "corpus",
      "certification",
      "coverage",
    ];
    const wire = {
      ...complete,
      sections: Object.fromEntries(
        names.map((name) => [name, { state: "blocked", reason }]),
      ),
      blockers: names.map((section) => ({ section, reason })),
      verdict: "blocked",
    };
    expect(releaseManifestSchema.parse(wire)).toEqual(wire);
    expect(
      releaseManifestSchema.safeParse({
        ...wire,
        sections: {
          ...wire.sections,
          coverage: {
            state: "blocked",
            reason,
            summary: complete.sections.coverage.summary,
          },
        },
      }).success,
    ).toBe(true);
    for (const verdict of [true, false, null]) {
      expect(
        releaseManifestSchema.safeParse({
          ...complete,
          sections: {
            ...complete.sections,
            certification: {
              ...complete.sections.certification,
              servedModel: null,
              imageDigest: null,
              corpusSha256: null,
              verdict,
            },
          },
        }).success,
      ).toBe(true);
    }
  });
  it.each([
    { ...blocked, verdict: "evidence_complete" },
    { ...complete, blockers: blocked.blockers },
    { ...complete, verdict: "blocked" },
    { ...blocked, blockers: [] },
    {
      ...blocked,
      blockers: [{ section: "coverage", reason: "different reason" }],
    },
  ])("rejects inconsistent blockers and verdict", (wire) => {
    expect(releaseManifestSchema.safeParse(wire).success).toBe(false);
  });
  it("rejects corpus digest, summary count and gap mismatches and invented candidate/SHA/digest fields", () => {
    const variants = [
      {
        ...complete,
        sections: {
          ...complete.sections,
          certification: {
            ...complete.sections.certification,
            corpusSha256: "b".repeat(64),
          },
        },
      },
      {
        ...complete,
        sections: {
          ...complete.sections,
          coverage: { ...complete.sections.coverage, openGapCells: 138 },
        },
      },
      {
        ...complete,
        sections: {
          ...complete.sections,
          coverage: {
            ...complete.sections.coverage,
            summary: { ...complete.sections.coverage.summary, total: 209 },
          },
        },
      },
      { ...complete, candidateId: "invented", gitSha: "b".repeat(40) },
      {
        ...complete,
        sections: {
          ...complete.sections,
          certification: {
            ...complete.sections.certification,
            gitSha: "b".repeat(40),
            digests: {},
          },
        },
      },
    ];
    for (const value of variants)
      expect(releaseManifestSchema.safeParse(value).success).toBe(false);
  });
  it.each([
    null,
    {},
    { ...complete, schema: "v2" },
    { ...complete, generatedAt: "bad" },
    { ...complete, sections: {} },
    { ...complete, blockers: [{}] },
    {
      ...complete,
      sections: {
        ...complete.sections,
        integration: {
          state: "evidence",
          sha: "invalid",
          dirtyWorkingTree: "false",
        },
      },
    },
    {
      ...complete,
      sections: {
        ...complete.sections,
        coverage: {
          ...complete.sections.coverage,
          generatedAt: "2026-02-30T00:00:00Z",
        },
      },
    },
    {
      ...complete,
      sections: {
        ...complete.sections,
        certification: {
          ...complete.sections.certification,
          executionMode: "in-process",
        },
      },
    },
  ])("rejects malformed or unsupported manifests", (wire) => {
    expect(releaseManifestSchema.safeParse(wire).success).toBe(false);
  });
  it("reads only local file text; rejects unreadable, malformed and oversized files without a network request", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(
      await readReleaseManifestFile({
        size: 500,
        text: async () => JSON.stringify(blocked),
      }),
    ).toEqual(blocked);
    for (const text of [
      "",
      "{",
      "null",
      JSON.stringify({ ...blocked, verdict: "evidence_complete" }),
    ])
      await expect(
        readReleaseManifestFile({ size: text.length, text: async () => text }),
      ).rejects.toThrow();
    await expect(
      readReleaseManifestFile({
        size: 1,
        text: async () => {
          throw new Error("read failed");
        },
      }),
    ).rejects.toThrow("read failed");
    const text = vi.fn();
    await expect(
      readReleaseManifestFile({ size: MAX_MANIFEST_BYTES + 1, text }),
    ).rejects.toThrow("manifest_too_large");
    expect(text).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("renders a labelled local-only file picker and static CLI note, with no candidate selection, upload or readiness claim", () => {
    const html = render(<ReleaseEvidence />);
    for (const value of [
      'type="file"',
      'accept=".json,application/json"',
      "Choose manifest JSON",
      "Local file preview — not trusted or certified deployment evidence; the CLI verdict is the only result",
      "Deployed-build certification above is server-authoritative",
      "Nothing is uploaded or persisted",
    ])
      expect(html).toContain(value);
    expect(RELEASE_MANIFEST_COMMAND).toContain(
      "pnpm release:evidence-manifest --scorecard",
    );
    expect(html).toContain("--coverage");
    expect(html).toContain("--out");
    for (const value of [
      "<form",
      "<button",
      'name="candidate"',
      "Ready",
      "evidence_complete",
    ])
      expect(html).not.toContain(value);
  });
});
