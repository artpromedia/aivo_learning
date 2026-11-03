import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import messages from "../../../../messages/en.json";

vi.mock("next-intl/server", async () => {
  const { default: messages } = await import("../../../../messages/en.json");
  const lookup = (path: string) => path.split(".").reduce((value: any, part) => value?.[part], messages as any);
  return {
    getTranslations: async (namespace: string) => Object.assign(
      (key: string, values: Record<string, unknown> = {}) =>
        String(lookup(`${namespace}.${key}`)).replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? `{${name}}`)),
      { has: (key: string) => typeof lookup(`${namespace}.${key}`) === "string" },
    ),
  };
});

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
  it("renders reported result separately from evidence, binding, and provenance", async () => {
    const element = await ComplianceControlRow({
      control: {
        id: "https-ingress",
        label: "TLS ingress",
        status: "pass",
        evidenceState: "configured",
        lastCheckedAt: provenance.readAt,
        runbook: "https://example.com/runbook",
      },
      now,
    });
    const html = renderToStaticMarkup(element);
    const t = messages.platformB.complianceWork;
    for (const text of [
      "TLS ingress",
      t.reportedLabel,
      t.reported.pass,
      t.evidenceLevel.replace("{level}", t.configured),
      t.basis.configured,
      provenance.source,
      provenance.readAt,
      t.candidateNotBound,
      t.dependencyLabel,
      "https://example.com/runbook",
    ])
      expect(html).toContain(text);
    expect(html).not.toContain(">met<");
  });
  it("distinguishes permission-limited, unavailable and empty", async () => {
    const refused = renderToStaticMarkup(await ComplianceClient(
      { source: { ...provenance, state: "permission_limited", data: null } },
    ));
    expect(refused).toContain(
      messages.platformB.complianceWork.permissionLimited.replace("{dependency}", "B06/B07 backend guard parity"),
    );
    expect(refused).toContain("B06/B07 backend guard parity");
    expect(refused).not.toContain("No controls returned");
    expect(
      renderToStaticMarkup(await ComplianceClient(
        { source: { ...provenance, state: "unavailable", data: null } },
      )),
    ).toContain(messages.platformB.complianceWork.controlsUnavailable);
    expect(
      renderToStaticMarkup(await ComplianceClient(
        { source: { ...provenance, state: "empty", data: [] } },
      )),
    ).toContain(messages.platformB.complianceWork.noControls);
  });
  it("rejects unsafe runbook URLs and retains failed result text", async () => {
    const html = renderToStaticMarkup(await ComplianceControlRow({
      control: {
        id: "jwt-rs256",
        label: "JWT",
        status: "fail",
        runbook: "javascript:alert(1)",
      },
      now,
    }));
    expect(html).toContain(messages.platformB.complianceWork.reported.fail);
    expect(html).toContain(messages.platformB.complianceWork.unknown);
    expect(html).not.toContain("href=");
  });
  it("renders the two MFA populations separately and never greens a non-pass or configured result", async () => {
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
      await Promise.all(controls.map((control) => ComplianceControlRow({ control, now }))),
    );
    expect(html).toContain("Internal operators");
    expect(html).toContain("Customer administrators");
    expect(html.match(/bg-emerald-50/g)).toHaveLength(1);
  });
});
