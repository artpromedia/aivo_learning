import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import {
  labelDistribution,
  parsePrometheusText,
  pickGenerationFamilies,
} from "../parse";
import { validateScorecard } from "../scorecard";

const SAMPLE = `# HELP http_requests_total Total HTTP requests
# TYPE http_requests_total counter
http_requests_total{method="GET",path="/metrics",status="200"} 42
lesson_source_served_total{sourceMode="generated"} 7
lesson_source_served_total{sourceMode="authored_fallback",reason="model_unavailable"} 2
lesson_source_served_total{sourceMode="authored"} 11
assessment_submission_sync_total{outcome="delivered"} 30
assessment_submission_sync_total{outcome="dead_letter"} 1
baseline_generated_items_total 5
http_request_duration_seconds_bucket{le="0.1"} 12
garbage line that parses to nothing
`;

describe("parsePrometheusText", () => {
  it("parses samples with and without labels, skipping comments and garbage", () => {
    const fams = parsePrometheusText(SAMPLE);
    expect(fams.get("http_requests_total")?.total).toBe(42);
    expect(fams.get("lesson_source_served_total")?.total).toBe(20);
    expect(fams.get("lesson_source_served_total")?.samples).toHaveLength(3);
    expect(fams.get("baseline_generated_items_total")?.total).toBe(5);
    expect(fams.has("garbage")).toBe(false);
  });

  it("parses escaped label values", () => {
    const fams = parsePrometheusText('x_total{a="he said \\"hi\\""} 1');
    expect(fams.get("x_total")?.samples[0].labels.a).toBe('he said "hi"');
  });
});

describe("pickGenerationFamilies", () => {
  it("keeps assessment_/baseline_/lesson_ families and drops http_/process_", () => {
    const picked = pickGenerationFamilies(parsePrometheusText(SAMPLE)).map((f) => f.name);
    expect(picked).toEqual([
      "assessment_submission_sync_total",
      "baseline_generated_items_total",
      "lesson_source_served_total",
    ]);
  });

  it("keeps the policy_/requirement_/canonical_ families assessment-svc exports", () => {
    const text = 'policy_waiver_total{source="parent",role="teacher"} 2\nrequirement_expired_total{role="teacher"} 1\ncanonical_submission_lag_seconds_count 4';
    const picked = pickGenerationFamilies(parsePrometheusText(text)).map((f) => f.name);
    expect(picked).toEqual([
      "canonical_submission_lag_seconds_count",
      "policy_waiver_total",
      "requirement_expired_total",
    ]);
  });

  it("returns an empty list (tiles omitted) when only generic serving metrics exist", () => {
    const only = 'http_requests_total{method="GET"} 3\nnodejs_heap_bytes 12';
    expect(pickGenerationFamilies(parsePrometheusText(only))).toEqual([]);
  });
});

describe("labelDistribution", () => {
  it("aggregates by label with unlabelled bucket", () => {
    const fams = parsePrometheusText(
      'y_total{mode="a"} 2\ny_total{mode="a"} 3\ny_total{mode="b"} 1\ny_total 4',
    );
    expect(labelDistribution(fams.get("y_total")!, "mode")).toEqual([
      { label: "a", value: 5 },
      { label: "(unlabelled)", value: 4 },
      { label: "b", value: 1 },
    ]);
  });
});

describe("validateScorecard", () => {
  const seal = (body: Record<string, unknown>) => {
    const canonical = JSON.stringify(body);
    return JSON.stringify({ ...body, sha256: createHash("sha256").update(canonical).digest("hex") });
  };

  it("accepts a correctly sealed scorecard and surfaces its fields", () => {
    const raw = seal({
      schema: "aivo.lesson-cert.v1",
      status: "PASS",
      sealedAt: "2026-07-30T00:00:00Z",
      model: "m-1",
      promptVersion: "p-3",
    });
    const res = validateScorecard("/etc/aivo/lesson.json", raw);
    expect(res.state).toBe("sealed");
    if (res.state === "sealed") {
      expect(res.status).toBe("PASS");
      expect(res.sealedAt).toBe("2026-07-30T00:00:00Z");
      expect(res.fields.model).toBe("m-1");
    }
  });

  it("rejects a tampered body (seal mismatch)", () => {
    const raw = seal({ status: "FAIL" }).replace('"FAIL"', '"PASS"');
    const res = validateScorecard("/x", raw);
    expect(res.state).toBe("invalid");
    if (res.state === "invalid") expect(res.reason).toContain("seal");
  });

  it("rejects missing seal / non-JSON / missing file / unset path", () => {
    expect(validateScorecard("/x", JSON.stringify({ status: "PASS" })).state).toBe("invalid");
    expect(validateScorecard("/x", "not-json").state).toBe("invalid");
    expect(validateScorecard("/x", null).state).toBe("missing");
  });

  it("accepts the assessment scorecard's recursively key-sorted canonical form", () => {
    // Body keys deliberately out of order — the seal is over the SORTED form
    // (scripts/ci/verify-assessment-scorecard.mjs convention).
    const body = { status: "certified", boundModelPolicy: "mp-2", schemaVersion: 1, aField: { z: 1, a: 2 } };
    const sort = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(sort)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])]))
          : v;
    const sealHex = createHash("sha256").update(JSON.stringify(sort(body))).digest("hex");
    const raw = JSON.stringify({ ...body, sha256: sealHex });
    const res = validateScorecard("/x", raw);
    expect(res.state).toBe("sealed");
    if (res.state === "sealed") {
      expect(res.status).toBe("certified");
      expect(res.fields.boundModelPolicy).toBe("mp-2");
      expect(res.fields.schemaVersion).toBe("1");
    }
  });
});
