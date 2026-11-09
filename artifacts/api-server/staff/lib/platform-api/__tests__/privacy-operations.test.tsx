import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { scopedClientMessages } from "@/i18n/messages";
import messages from "../../../../messages/en.json";
import {
  adaptPrivacyJob,
  adaptPrivacyPolicies,
  adaptPrivacyJobs,
  canRetryPrivacyJob,
  eligiblePrivacyPolicies,
  privacyCreationAvailability,
  privacyCreateReceipt,
  readPrivacyJobs,
  readPrivacyPolicies,
} from "../privacy-execution";
import {
  PrivacyOperations,
  PrivacyProposedDetails,
} from "@/app/platform/privacy/jobs/PrivacyOperations";

vi.mock("@/components/auth/useStepUp", () => ({
  useStepUp: () => ({ run: vi.fn(), node: null }),
}));
const at = "2026-10-29T12:00:00Z";
const id = "10000000-0000-4000-8000-000000000001";
const tenantId = "20000000-0000-4000-8000-000000000001";
const policy = {
  id: "policy",
  version: "reviewed-2026.v1",
  manifestHash: "hash",
  status: "approved",
  proposedBy: "author",
  approvedBy: "reviewer",
  approvedAt: at,
  revokedAt: null,
  externalOwners: [],
  classCount: 1,
};
const policies = {
  contract: "privacy-policies/v1",
  policies: [policy],
  asOf: at,
};
const row = {
  id,
  tenant_id: tenantId,
  subject_id: id,
  operation: "erase",
  status: "partial",
};
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status });
const render = (node: React.ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={scopedClientMessages(messages, []) as AbstractIntlMessages}>
      {node}
    </NextIntlClientProvider>,
  );
afterEach(() => vi.unstubAllGlobals());

describe("proposed privacy v1 policy and list contracts", () => {
  it("preserves opaque backend policy versions and rejects numeric or empty versions", () => {
    expect(adaptPrivacyPolicies(policies).policies[0].version).toBe("reviewed-2026.v1");
    for (const version of [1, ""]) {
      expect(() => adaptPrivacyPolicies({ ...policies, policies: [{ ...policy, version }] })).toThrow();
    }
  });
  it("accepts empty lists, rejects malformed contracts, and does not infer independent approval", () => {
    expect(
      eligiblePrivacyPolicies(adaptPrivacyPolicies(policies)),
    ).toHaveLength(1);
    for (const changes of [
      { status: "draft" },
      { status: "revoked" },
      { approvedBy: "author" },
      { approvedBy: null },
      { approvedAt: null },
      { revokedAt: at },
    ]) {
      expect(
        eligiblePrivacyPolicies(
          adaptPrivacyPolicies({
            ...policies,
            policies: [{ ...policy, ...changes }],
          }),
        ),
      ).toEqual([]);
    }
    expect(
      privacyCreationAvailability({
        state: "ok",
        data: adaptPrivacyPolicies({ ...policies, policies: [] }),
      }),
    ).toBe("noPolicies");
    expect(() =>
      adaptPrivacyPolicies({ ...policies, asOf: "invalid" }),
    ).toThrow();
    expect(() =>
      adaptPrivacyPolicies({ ...policies, contract: "v2" }),
    ).toThrow();
    expect(() => adaptPrivacyJobs({ jobs: [] })).toThrow();
  });
  it.each([404, 501, 503])(
    "treats HTTP %s as list unavailable, never empty or eligible for creation",
    async (status) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({}, status)));
      const result = await readPrivacyPolicies();
      expect(privacyCreationAvailability(result)).toBe("policiesUnavailable");
      expect((await readPrivacyJobs(tenantId)).state).not.toBe("ok");
    },
  );
  it("separates permission-limited reads from absent policy lists", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(json({ error: "forbidden" }, 403)),
    );
    expect(privacyCreationAvailability(await readPrivacyPolicies())).toBe(
      "permission",
    );
    expect(await readPrivacyJobs(tenantId)).toMatchObject({
      state: "permission-limited",
    });
  });
  it("treats invalid successful payloads as unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ policies: [] })));
    expect(await readPrivacyPolicies()).toMatchObject({ state: "unavailable" });
  });
  it("validates list scope, pagination, and create receipts", async () => {
    const summary = {
      id,
      tenantId,
      subjectId: id,
      operation: "erase",
      status: "partial",
    };
    const page = {
      contract: "privacy-jobs/v1",
      jobs: [summary],
      nextCursor: "next",
      asOf: at,
    };
    expect(adaptPrivacyJobs(page)).toEqual(page);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          json({ ...page, jobs: [{ ...summary, tenantId: id }] }),
        ),
    );
    expect(await readPrivacyJobs(tenantId)).toMatchObject({
      state: "unavailable",
    });
    expect(
      privacyCreateReceipt({
        id,
        scope: "scoped",
        status: "planned",
        unclassifiedCount: 0,
      }),
    ).toBe(id);
    expect(privacyCreateReceipt({ id })).toBeNull();
  });
  it("renders creation unavailable without a free-form policy field", () => {
    const html = render(
      <PrivacyOperations
        operatorId="operator"
        operator={{ name: "Op", email: "op@example.com", initials: "OP" }}
        canManage
        viewGeneration={{ current: 0 }}
        onRead={() => {
          throw new Error("unexpected");
        }}
      />,
    );
    expect(html).toContain("Policy list unavailable");
    expect(html).toContain("free-form IDs are not accepted");
    expect(html).not.toContain('type="submit"');
    expect(html).toContain("<select");
  });
});

describe("optional job detail evidence", () => {
  it("requires both full scope and an actual boolean for full DSAR confirmation", () => {
    expect(
      adaptPrivacyJob({ ...row, scopeKind: "scoped", fullDsarConfirmed: true })
        .fullDsarConfirmed,
    ).toBe(false);
    expect(
      adaptPrivacyJob({ ...row, scopeKind: "full", fullDsarConfirmed: "true" })
        .fullDsarConfirmed,
    ).toBe(false);
    const full = adaptPrivacyJob({
      ...row,
      scopeKind: "full",
      fullDsarConfirmed: true,
    });
    expect(full.fullDsarConfirmed).toBe(true);
    expect(render(<PrivacyProposedDetails job={full} />)).toContain(
      "Full DSAR explicitly confirmed",
    );
  });
  it("renders legal hold, unclassified and owner receipts without implying coverage", () => {
    const job = adaptPrivacyJob({
      ...row,
      scopeKind: "scoped",
      fullDsarConfirmed: true,
      blockReason: "legal_hold",
      legalHolds: [
        {
          id: "hold",
          matterRef: "matter-42",
          scopeType: "subject",
          placedAt: at,
          expiresAt: null,
        },
      ],
      unclassified: [{ table: "unknown_table", reason: "no disposition" }],
      owners: [
        {
          owner: "store-owner",
          state: "failed",
          counts: { purged: 0 },
          error: "offline",
          receiptAt: null,
        },
      ],
    });
    expect(canRetryPrivacyJob(job)).toBe(false);
    const html = render(<PrivacyProposedDetails job={job} />);
    for (const text of [
      "not full DSAR",
      "matter-42",
      "unknown_table",
      "no disposition",
      "store-owner",
      "offline",
    ])
      expect(html).toContain(text);
  });
  it("keeps missing or invalid optional evidence not exposed and gates retries", () => {
    const job = adaptPrivacyJob({
      ...row,
      legalHolds: [{ id: "invalid" }],
      allowedActions: ["made-up"],
      objectStores: [{ state: "purged" }],
    });
    expect(job.details).toEqual({});
    expect(render(<PrivacyProposedDetails job={job} />)).toContain(
      "Not exposed",
    );
    expect(canRetryPrivacyJob(job)).toBe(true);
    expect(
      canRetryPrivacyJob(adaptPrivacyJob({ ...row, status: "blocked" })),
    ).toBe(false);
    expect(
      canRetryPrivacyJob(
        adaptPrivacyJob({
          ...row,
          status: "blocked",
          allowedActions: ["retry"],
        }),
      ),
    ).toBe(true);
  });
});
