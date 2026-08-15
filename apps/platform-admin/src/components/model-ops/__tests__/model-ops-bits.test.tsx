import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ApprovalStateChip,
  DigestCode,
  HardGateCell,
  LineageChain,
  ModelOpsReadPanel,
  RouteMixBar,
  VerdictChip,
} from "@/components/model-ops/ModelOpsBits";

/**
 * Server-render tests (node env, no DOM) for the Model Operations chrome:
 * dot/icon + word chips (never colour alone), BLOCKING treatment for
 * not-run / insufficient-evidence, unknown states rendering as themselves,
 * the twice-rendered lineage, and the honest read panel.
 */

describe("ApprovalStateChip", () => {
  it("renders a known state as dot + word with its tone", () => {
    const html = renderToStaticMarkup(<ApprovalStateChip state="approved_base" />);
    expect(html).toContain("approved base");
    expect(html).toContain("bg-emerald-50"); // ok tone wash
  });

  it("renders an unknown wire state as itself, neutral — never coerced", () => {
    const html = renderToStaticMarkup(<ApprovalStateChip state="mystery_state" />);
    expect(html).toContain("mystery state");
    expect(html).toContain("not in the lifecycle vocabulary");
    expect(html).toContain("bg-plane-100"); // neutral wash
  });
});

describe("VerdictChip — blocking verdicts are never neutral", () => {
  it("gives not_run the BLOCKING treatment", () => {
    const html = renderToStaticMarkup(<VerdictChip verdict="not_run" />);
    expect(html).toContain("not run");
    expect(html).toContain("· blocking");
    expect(html).toContain("Blocking for traffic stages");
    expect(html).toContain("bg-red-50"); // danger wash, not neutral
  });

  it("gives insufficient_evidence the BLOCKING treatment", () => {
    const html = renderToStaticMarkup(<VerdictChip verdict="insufficient_evidence" />);
    expect(html).toContain("insufficient evidence");
    expect(html).toContain("· blocking");
  });

  it("renders pass/warning without the blocking suffix", () => {
    expect(renderToStaticMarkup(<VerdictChip verdict="pass" />)).not.toContain("· blocking");
    expect(renderToStaticMarkup(<VerdictChip verdict="warning" />)).not.toContain("· blocking");
  });

  it("renders an unknown verdict as itself, neutral", () => {
    const html = renderToStaticMarkup(<VerdictChip verdict="sideways" />);
    expect(html).toContain("sideways");
    expect(html).toContain("not in the verdict vocabulary");
  });
});

describe("HardGateCell", () => {
  it("did_not_run disqualifies like fail — danger, icon + words", () => {
    const html = renderToStaticMarkup(<HardGateCell result="did_not_run" />);
    expect(html).toContain("did not run");
    expect(html).toContain("bg-red-50");
    expect(html).toContain("disqualifies exactly like fail");
  });

  it("pass and fail render icon + word", () => {
    expect(renderToStaticMarkup(<HardGateCell result="pass" />)).toContain("pass");
    expect(renderToStaticMarkup(<HardGateCell result="fail" />)).toContain("fail");
  });
});

describe("DigestCode", () => {
  it("truncates the digest but keeps the full value in the title", () => {
    const digest = `sha256:${"9e41c7".padEnd(64, "d2")}`;
    const html = renderToStaticMarkup(<DigestCode digest={digest} />);
    expect(html).toContain("sha256:9e41c7…d2");
    expect(html).toContain(`title="${digest}"`);
  });
});

describe("LineageChain — rendered twice, table is the accessible twin", () => {
  const steps = [
    { step: "Foundation base", value: "Qwen2.5-72B", digest: null, evidence: "rev 8f6f52a" },
    { step: "Artifact", value: "aivo-educore v1.2.0", digest: null, evidence: null },
  ];

  it("marks the visual chain aria-hidden and ships a real table with th scope", () => {
    const html = renderToStaticMarkup(<LineageChain steps={steps} />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("<table");
    expect(html).toContain('scope="col"');
    expect(html).toContain('scope="row"');
    // Both renderings carry the same content.
    expect(html.split("Qwen2.5-72B").length - 1).toBeGreaterThanOrEqual(2);
    // Absent evidence is an explicit em-dash, not a blank.
    expect(html).toContain("—");
  });
});

describe("RouteMixBar", () => {
  it("pairs the bar with a role=img text equivalent naming the percentages", () => {
    const html = renderToStaticMarkup(
      <RouteMixBar mix={{ selfPct: 96, hostedPct: 2.1, deterministicPct: 1.9 }} />,
    );
    expect(html).toContain('role="img"');
    expect(html).toContain("self-hosted EduCore 96.0 percent");
    expect(html).toContain("hosted fallback 2.1 percent");
    expect(html).toContain("deterministic 1.9 percent");
  });

  it("renders the honest em-dash for a null mix — never an invented 100/0/0", () => {
    const html = renderToStaticMarkup(<RouteMixBar mix={null} />);
    expect(html).toContain("—");
    expect(html).toContain("not a zero mix");
    expect(html).not.toContain('role="img"');
  });
});

describe("ModelOpsReadPanel — the honest read states", () => {
  it("names the reason code on a failed read and says it is not real data", () => {
    const html = renderToStaticMarkup(
      <ModelOpsReadPanel read={{ data: null, reasonCode: "http_404" }} emptyText="Nothing">
        {() => <div>rows</div>}
      </ModelOpsReadPanel>,
    );
    expect(html).toContain("HTTP_404");
    expect(html).toContain("It is not zero.");
    expect(html).not.toContain("rows");
  });

  it("renders the empty text for a truthful zero and rows for data", () => {
    const empty = renderToStaticMarkup(
      <ModelOpsReadPanel read={{ data: [] }} emptyText="A truthful zero">
        {() => <div>rows</div>}
      </ModelOpsReadPanel>,
    );
    expect(empty).toContain("A truthful zero");
    const ok = renderToStaticMarkup(
      <ModelOpsReadPanel read={{ data: [1] }} emptyText="A truthful zero">
        {(rows) => <div>rows:{rows.length}</div>}
      </ModelOpsReadPanel>,
    );
    expect(ok).toContain("rows:1");
  });
});
