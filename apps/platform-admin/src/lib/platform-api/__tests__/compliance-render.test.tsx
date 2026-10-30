import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ComplianceClient,
  ComplianceControlRow,
} from "@/app/platform/compliance/ComplianceClient";

const now = Date.parse("2026-10-01T12:00:00Z");
const provenance = {
  source: "admin-svc · /compliance/controls",
  readAt: new Date(now).toISOString(),
};

describe("compliance rendering", () => {
  it("renders reported result separately from evidence, binding, and provenance", () => {
    const html = renderToStaticMarkup(
      <ComplianceControlRow
        now={now}
        control={{
          id: "https-ingress",
          label: "TLS ingress",
          status: "pass",
          evidenceState: "configured",
          lastCheckedAt: provenance.readAt,
          runbook: "https://example.com/runbook",
        }}
      />,
    );
    for (const text of [
      "TLS ingress",
      "Reported probe result:",
      "pass",
      "Evidence level:",
      "configured",
      "not verified",
      provenance.source,
      provenance.readAt,
      "Candidate: not bound",
      "B08:",
      "https://example.com/runbook",
    ])
      expect(html).toContain(text);
    expect(html).not.toContain(">met<");
  });
  it("distinguishes permission-limited, unavailable and empty", () => {
    const refused = renderToStaticMarkup(
      <ComplianceClient
        source={{ ...provenance, state: "permission_limited", data: null }}
      />,
    );
    expect(refused).toContain("Permission-limited");
    expect(refused).toContain("B06/B07 backend guard parity");
    expect(refused).not.toContain("No controls returned");
    expect(
      renderToStaticMarkup(
        <ComplianceClient
          source={{ ...provenance, state: "unavailable", data: null }}
        />,
      ),
    ).toContain("Controls unavailable");
    expect(
      renderToStaticMarkup(
        <ComplianceClient
          source={{ ...provenance, state: "empty", data: [] }}
        />,
      ),
    ).toContain("No controls returned");
  });
  it("rejects unsafe runbook URLs and retains failed result text", () => {
    const html = renderToStaticMarkup(
      <ComplianceControlRow
        now={now}
        control={{
          id: "jwt-rs256",
          label: "JWT",
          status: "fail",
          runbook: "javascript:alert(1)",
        }}
      />,
    );
    expect(html).toContain("fail");
    expect(html).toContain("unknown");
    expect(html).not.toContain("href=");
  });
  it("renders the two MFA populations separately and never greens a non-pass or configured result", () => {
    const controls = [
      {
        id: "mfa-adoption",
        label: "Internal operators",
        status: "pass",
        evidenceState: "verified",
      },
      {
        id: "mfa-adoption-customer-admins",
        label: "Customer administrators",
        status: "warn",
        evidenceState: "observed",
      },
      {
        id: "https-ingress",
        label: "TLS",
        status: "pass",
        evidenceState: "configured",
      },
    ];
    const html = renderToStaticMarkup(
      <ComplianceClient
        source={{ ...provenance, state: "ok", data: controls }}
      />,
    );
    expect(html).toContain("Internal operators");
    expect(html).toContain("Customer administrators");
    expect(html.match(/bg-emerald-50/g)).toHaveLength(1);
  });
});
