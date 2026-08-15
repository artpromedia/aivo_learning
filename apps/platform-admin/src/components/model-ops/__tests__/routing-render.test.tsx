/**
 * Routing Policy — static render tests (spec 10, screen 13).
 *
 * Pins: the policy-table row anatomy (ordered fallback chips self-hosted →
 * hosted → deterministic, specialist "not deployed (optional)", blocked
 * tutor rows red-tinted BLOCKED with deterministic-only), the superseded
 * read-only banner, the verbatim validator-rejection surface, and honest
 * unavailable/empty states — never an empty-but-plausible table.
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
}));

import {
  FallbackChips,
  RoutingClient,
  RoutingPolicyTable,
  RoutingRejectionPanel,
} from "@/components/model-ops/RoutingClient";
import {
  adaptRoutingPolicies,
  type ModelOpsRoutingPolicy,
} from "@/lib/platform-api/model-ops-shared";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import { COPY } from "@/copy";

const READ_AT = "2026-08-15T18:02:00.000Z";
const OPERATOR = { name: "Amara Fields", email: "amara@aivo.dev", initials: "AF" };

function ok<T>(data: T): OverviewSourceResult<T> {
  return { state: "ok", data, source: "model-serving-svc · routing policies", readAt: READ_AT };
}

const policies = (): ModelOpsRoutingPolicy[] =>
  adaptRoutingPolicies({
    policies: [
      {
        policy_version: "RP-48",
        state: "applied",
        applied_by: "A. Fields",
        applied_at: "2026-08-12T10:00:00Z",
        rules: [
          {
            taskClass: "tutor_turn",
            tutorScope: [],
            primaryDeploymentRef: "dep-prod-0619",
            fallbackSequence: ["aivo_self_hosted", "hosted_fallback", "deterministic_fallback"],
            latencyBudgetMs: 2500,
            tokenBudget: 2048,
            enabled: true,
          },
          {
            // Blocked tutor row: disabled, no primary, deterministic-only.
            taskClass: "tutor_turn",
            tutorScope: ["cadence"],
            fallbackSequence: ["deterministic_fallback"],
            enabled: false,
          },
          {
            taskClass: "math_hard",
            tutorScope: ["nova"],
            primaryDeploymentRef: "dep-prod-0619",
            specialistDeploymentRef: null,
            fallbackSequence: ["aivo_self_hosted", "hosted_fallback", "deterministic_fallback"],
            enabled: true,
          },
          {
            taskClass: "iep_recommendation_draft",
            tutorScope: [],
            primaryDeploymentRef: "dep-prod-0619",
            fallbackSequence: ["aivo_self_hosted", "deterministic_fallback"],
            enabled: true,
          },
        ],
      },
      {
        policy_version: "RP-47",
        state: "superseded",
        drafted_by: "d.okafor",
        rules: [],
      },
    ],
  });

describe("RoutingPolicyTable (spec 10 row anatomy)", () => {
  it("renders fallback chips ordered and numbered self-hosted → hosted → deterministic", () => {
    const html = renderToStaticMarkup(<RoutingPolicyTable policy={policies()[0]} />);
    const selfAt = html.indexOf("1.self-hosted");
    const hostedAt = html.indexOf("2.hosted");
    const detAt = html.indexOf("3.deterministic");
    expect(selfAt).toBeGreaterThan(-1);
    expect(selfAt).toBeLessThan(hostedAt);
    expect(hostedAt).toBeLessThan(detAt);
  });

  it("specialist renders the explicit not-deployed-optional state, never a blank", () => {
    const html = renderToStaticMarkup(<RoutingPolicyTable policy={policies()[0]} />);
    expect(html).toContain(COPY.modelOps.routingSpecialistNone);
  });

  it("IEP task classes never name a specialist — em-dash with the validator rule", () => {
    const html = renderToStaticMarkup(<RoutingPolicyTable policy={policies()[0]} />);
    expect(html).toContain("iep_recommendation_draft");
    expect(html).toContain("IEP task classes never route to specialist models");
  });

  it("blocked tutor rows render red-tinted BLOCKED with deterministic-only", () => {
    const html = renderToStaticMarkup(<RoutingPolicyTable policy={policies()[0]} />);
    expect(html).toContain('data-blocked-route="true"');
    expect(html).toContain("bg-red-50");
    expect(html).toContain(COPY.modelOps.routingBlockedWord);
    expect(html).toContain(COPY.modelOps.routingDeterministicOnly);
    expect(html).toContain(COPY.modelOps.routingBlockedHint);
  });

  it("unserved rollout ref / tenant overlay are em-dashes, not invented values", () => {
    const html = renderToStaticMarkup(<RoutingPolicyTable policy={policies()[0]} />);
    expect(html).toContain("rollout ref not served");
    expect(html).toContain("tenant overlay not served");
  });
});

describe("RoutingClient", () => {
  it("shows the applied policy by default with version chips for every RP-n", () => {
    const html = renderToStaticMarkup(
      <RoutingClient initial={ok(policies())} canManage role="platform-admin" operator={OPERATOR} />,
    );
    expect(html).toContain("RP-48 · applied");
    expect(html).toContain("RP-47 · superseded");
    expect(html).toContain("tutor_turn");
    // The applied view carries no superseded banner.
    expect(html).not.toContain(COPY.modelOps.routingSupersededBanner("RP-48"));
    // Draft flow entry + versioned change-flow words.
    expect(html).toContain("Draft policy change");
    expect(html).toContain("draft → validate → diff → justify → step-up → apply");
  });

  it("a superseded policy views read-only with the banner", () => {
    const superseded = policies().filter((p) => p.state === "superseded");
    const html = renderToStaticMarkup(
      <RoutingClient initial={ok(superseded)} canManage={false} role="auditor" operator={OPERATOR} />,
    );
    expect(html).toContain(COPY.modelOps.routingSupersededBanner("RP-47"));
    // Read-only: no draft entry point at all for read roles.
    expect(html).not.toContain("Draft policy change");
  });

  it("unavailable read: reason code + not-zero, never an empty-but-plausible table", () => {
    const html = renderToStaticMarkup(
      <RoutingClient
        initial={{
          state: "unavailable",
          data: null,
          source: "model-serving-svc · routing policies",
          readAt: READ_AT,
          reasonCode: "http_404",
          retryable: true,
        }}
        canManage
        role="platform-admin"
        operator={OPERATOR}
      />,
    );
    expect(html).toContain("HTTP_404");
    expect(html).toContain("It is not zero.");
    expect(html).not.toContain("<table");
  });

  it("empty read: a truthful zero with the versioned-flow explanation", () => {
    const html = renderToStaticMarkup(
      <RoutingClient
        initial={{ state: "empty", data: [], source: "model-serving-svc · routing policies", readAt: READ_AT }}
        canManage
        role="platform-admin"
        operator={OPERATOR}
      />,
    );
    expect(html).toContain("No routing policies");
    expect(html).toContain("versioned, diffed and step-up gated");
  });
});

describe("RoutingRejectionPanel — the sensitive-predicate rejection surface", () => {
  it("renders server issues VERBATIM under the audit-recorded heading", () => {
    const issues = [
      'routing_predicate_attribute_forbidden: rules[0] predicate attribute "disability_status" is not in the closed allowlist — sensitive attributes are unrepresentable and unknown attributes fail closed',
      "routing_iep_specialist_forbidden: rules[2] — IEP task classes never route to specialist models",
    ];
    const html = renderToStaticMarkup(<RoutingRejectionPanel issues={issues} />);
    expect(html).toContain(COPY.modelOps.routingRejectionHeading);
    expect(html).toContain("disability_status");
    expect(html).toContain("routing_predicate_attribute_forbidden");
    expect(html).toContain("routing_iep_specialist_forbidden");
    expect(html).toContain('role="alert"');
  });

  it("renders nothing when there are no issues", () => {
    expect(renderToStaticMarkup(<RoutingRejectionPanel issues={[]} />)).toBe("");
  });
});

describe("FallbackChips", () => {
  it("an unserved sequence is an honest em-dash", () => {
    const html = renderToStaticMarkup(<FallbackChips sequence={[]} />);
    expect(html).toContain("fallback sequence not served");
  });

  it("unknown route kinds render as themselves, never coerced", () => {
    const html = renderToStaticMarkup(<FallbackChips sequence={["mystery_route"]} />);
    expect(html).toContain("mystery route");
  });
});
