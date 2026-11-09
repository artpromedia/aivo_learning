/**
 * GL-F02 regression suite: a DSAR may not COMPLETE on an incomplete or
 * unvalidated governance fan-out.
 *
 * Each case below reproduces one way the pre-fix orchestrator reported
 * success while nothing (or not everything) had actually been erased or
 * exported:
 *
 *   | reproduction                        | pre-fix       | required          |
 *   |-------------------------------------|---------------|-------------------|
 *   | all subscriber URLs unset (prod)    | 0 subs, pass  | config error      |
 *   | HTTP 200 with body ok:false         | ok:true       | failed receipt    |
 *   | HTTP 200 with {}                    | ok:true       | invalid receipt   |
 *   | receipt for a different subject     | ok:true       | invalid receipt   |
 *   | negative / fractional counts        | accepted      | invalid receipt   |
 *   | required owner absent from fan-out  | allConfirmed  | NOT confirmed     |
 *   | partial export results              | ready/fulfilled | partial, open   |
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GOVERNANCE_OWNERS,
  GovernanceConfigError,
  REQUIRED_OWNER_NAMES,
  assertGovernanceSubscribersConfigured,
  httpGovernanceFetch,
  resolveGovernanceSubscribers,
  type GovernanceFetch,
  type Subscriber,
} from "../orchestrator/subscribers.js";
import { validateReceipt } from "../orchestrator/receipt.js";
import { runErasureFanout } from "../orchestrator/erasure.js";
import {
  assembleExportBundle,
  exportCompleteness,
  runExportFanout,
  validateArt20Bundle,
} from "../orchestrator/export.js";

const SUBJECT = "11111111-1111-1111-1111-111111111111";
const TENANT = "44444444-4444-4444-4444-444444444444";
const DSAR = "99999999-9999-9999-9999-999999999999";

function receipt(over: Record<string, unknown> = {}) {
  return {
    receiptVersion: 1,
    service: "learning-svc",
    operation: "erase",
    ok: true,
    subjectId: SUBJECT,
    subjectType: "learner",
    tenantId: TENANT,
    dsarId: DSAR,
    counts: { lesson_runs: 2 },
    completedAt: new Date().toISOString(),
    ...over,
  };
}

const EXPECTATION = {
  service: "learning-svc",
  operation: "erase" as const,
  subjectId: SUBJECT,
  subjectType: "learner",
  tenantId: TENANT,
  dsarId: DSAR,
};

describe("receipt validation", () => {
  it("accepts a well-formed, subject-bound receipt", () => {
    const check = validateReceipt(receipt(), EXPECTATION);
    expect(check.valid).toBe(true);
    expect(check.counts).toEqual({ lesson_runs: 2 });
  });

  it("rejects an explicit body-level refusal carried on a 200", () => {
    const check = validateReceipt(receipt({ ok: false, error: "erase failed" }), EXPECTATION);
    expect(check.valid).toBe(false);
    expect(check.errors.join()).toMatch(/owner refused/);
  });

  it("rejects an empty object", () => {
    const check = validateReceipt({}, EXPECTATION);
    expect(check.valid).toBe(false);
    expect(check.errors).toContain("receipt is empty");
  });

  it("rejects a reply with no explicit ok", () => {
    const { ok, ...noOk } = receipt();
    void ok;
    expect(validateReceipt(noOk, EXPECTATION).valid).toBe(false);
  });

  it("rejects an unsupported receipt version", () => {
    const check = validateReceipt(receipt({ receiptVersion: 99 }), EXPECTATION);
    expect(check.errors.join()).toMatch(/receiptVersion 99 unsupported/);
  });

  it("rejects a receipt bound to a different subject, tenant or job", () => {
    expect(validateReceipt(receipt({ subjectId: "other" }), EXPECTATION).errors).toContain(
      "subjectId mismatch",
    );
    expect(validateReceipt(receipt({ tenantId: "other" }), EXPECTATION).errors).toContain(
      "tenantId mismatch",
    );
    expect(validateReceipt(receipt({ dsarId: "other" }), EXPECTATION).errors).toContain(
      "dsarId mismatch",
    );
  });

  it("rejects a receipt from the wrong owner or for the wrong operation", () => {
    expect(validateReceipt(receipt({ service: "billing-svc" }), EXPECTATION).valid).toBe(false);
    expect(validateReceipt(receipt({ operation: "export" }), EXPECTATION).valid).toBe(false);
  });

  it("rejects negative and fractional counts", () => {
    expect(validateReceipt(receipt({ counts: { rows: -1 } }), EXPECTATION).errors).toContain(
      "counts.rows must be nonnegative",
    );
    expect(validateReceipt(receipt({ counts: { rows: 1.5 } }), EXPECTATION).errors).toContain(
      "counts.rows must be an integer",
    );
  });

  it("requires a bundle on an export receipt", () => {
    const exportExpectation = { ...EXPECTATION, operation: "export" as const };
    const noBundle = receipt({ operation: "export" });
    expect(validateReceipt(noBundle, exportExpectation).errors).toContain(
      "export receipt must carry a bundle",
    );
    const withBundle = receipt({ operation: "export", bundle: { rows: [] } });
    expect(validateReceipt(withBundle, exportExpectation).valid).toBe(true);
  });

  it("does not demand a tenant/job echo the request never supplied", () => {
    const tenantless = receipt({ tenantId: null, dsarId: null });
    const check = validateReceipt(tenantless, {
      ...EXPECTATION,
      tenantId: null,
      dsarId: null,
    });
    expect(check.valid).toBe(true);
  });
});

describe("httpGovernanceFetch receipt enforcement", () => {
  const sub: Subscriber = { name: "learning-svc", baseUrl: "http://learning" };
  const body = { subjectId: SUBJECT, subjectType: "learner", tenantId: TENANT, dsarId: DSAR };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const stub = (payload: unknown, status = 200) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(payload), { status })),
    );

  it("confirms a valid receipt", async () => {
    stub(receipt());
    const res = await httpGovernanceFetch(sub, "/__governance/erase", body);
    expect(res.ok).toBe(true);
    expect(res.counts).toEqual({ lesson_runs: 2 });
  });

  it("a 200 carrying ok:false is a RETRYABLE failure, not a confirmation", async () => {
    stub(receipt({ ok: false, error: "db down" }));
    const res = await httpGovernanceFetch(sub, "/__governance/erase", body);
    expect(res.ok).toBe(false);
    expect(res.retryable).toBe(true);
    expect(res.counts).toEqual({});
  });

  it("a 200 carrying an empty object is an invalid receipt", async () => {
    stub({});
    const res = await httpGovernanceFetch(sub, "/__governance/erase", body);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/invalid governance receipt/);
  });

  it("a 200 for a different subject cannot confirm this job", async () => {
    stub(receipt({ subjectId: "22222222-2222-2222-2222-222222222222" }));
    const res = await httpGovernanceFetch(sub, "/__governance/erase", body);
    expect(res.ok).toBe(false);
    expect(res.receiptErrors).toContain("subjectId mismatch");
    // A contract mismatch is not worth burning the SLA clock on.
    expect(res.retryable).toBe(false);
  });

  it("unparseable JSON is a retryable failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("not json", { status: 200 })),
    );
    const res = await httpGovernanceFetch(sub, "/__governance/erase", body);
    expect(res.ok).toBe(false);
    expect(res.retryable).toBe(true);
  });

  it("marks 5xx/429/408 retryable and 4xx terminal", async () => {
    stub({ error: "boom" }, 503);
    expect((await httpGovernanceFetch(sub, "/__governance/erase", body)).retryable).toBe(true);
    stub({ error: "nope" }, 401);
    expect((await httpGovernanceFetch(sub, "/__governance/erase", body)).retryable).toBe(false);
  });
});

describe("subscriber manifest configuration", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    for (const owner of GOVERNANCE_OWNERS) delete process.env[owner.envVar];
  });
  afterEach(() => {
    process.env = { ...saved };
    vi.resetModules();
  });

  it("names every required data owner", () => {
    expect(REQUIRED_OWNER_NAMES).toContain("identity-svc");
    expect(REQUIRED_OWNER_NAMES).toContain("learning-svc");
    expect(REQUIRED_OWNER_NAMES).toContain("ai-svc");
    expect(REQUIRED_OWNER_NAMES.length).toBe(GOVERNANCE_OWNERS.length);
  });

  it("maps each owner to the data classes it is accountable for", () => {
    for (const owner of GOVERNANCE_OWNERS) {
      expect(owner.dataClasses.length).toBeGreaterThan(0);
    }
  });

  it("outside production, unset URLs fall back to dev ports (nothing is dropped)", () => {
    const { subscribers, missing } = resolveGovernanceSubscribers();
    expect(missing).toEqual([]);
    expect(subscribers.map((s) => s.name).sort()).toEqual([...REQUIRED_OWNER_NAMES].sort());
  });
});

describe("erasure completeness", () => {
  const confirm: GovernanceFetch = async (sub) => ({
    service: sub.name,
    ok: true,
    counts: { rows: 1 },
  });

  it("zero subscribers is NEVER a confirmed erasure", async () => {
    const outcome = await runErasureFanout(
      { subjectId: SUBJECT, tenantId: TENANT, dsarId: DSAR },
      { subscribers: [], fetchImpl: confirm },
    );
    // The pre-fix outcome here was allConfirmed:true with 0 rows erased.
    expect(outcome.allConfirmed).toBe(false);
    expect(outcome.totalErased).toBe(0);
    expect(outcome.missingServices.sort()).toEqual([...REQUIRED_OWNER_NAMES].sort());
  });

  it("a required owner absent from the fan-out blocks confirmation", async () => {
    const subscribers: Subscriber[] = [{ name: "learning-svc", baseUrl: "http://learning" }];
    const outcome = await runErasureFanout(
      { subjectId: SUBJECT },
      { subscribers, fetchImpl: confirm, requiredServices: ["learning-svc", "identity-svc"] },
    );
    expect(outcome.allConfirmed).toBe(false);
    expect(outcome.missingServices).toEqual(["identity-svc"]);
  });

  it("confirms only when every required owner returns a receipt", async () => {
    const subscribers: Subscriber[] = [
      { name: "learning-svc", baseUrl: "http://learning" },
      { name: "identity-svc", baseUrl: "http://id" },
    ];
    const outcome = await runErasureFanout(
      { subjectId: SUBJECT },
      {
        subscribers,
        fetchImpl: confirm,
        requiredServices: ["learning-svc", "identity-svc"],
      },
    );
    expect(outcome.allConfirmed).toBe(true);
    expect(outcome.totalErased).toBe(2);
  });

  it("does not count rows from an owner that FAILED", async () => {
    const subscribers: Subscriber[] = [
      { name: "learning-svc", baseUrl: "http://learning" },
      { name: "identity-svc", baseUrl: "http://id" },
    ];
    const half: GovernanceFetch = async (sub) =>
      sub.name === "identity-svc"
        ? { service: sub.name, ok: false, counts: { rows: 99 }, error: "HTTP 500" }
        : { service: sub.name, ok: true, counts: { rows: 1 } };
    const outcome = await runErasureFanout(
      { subjectId: SUBJECT },
      {
        subscribers,
        fetchImpl: half,
        maxRetries: 0,
        requiredServices: ["learning-svc", "identity-svc"],
      },
    );
    expect(outcome.allConfirmed).toBe(false);
    expect(outcome.totalErased).toBe(1);
  });

  it("retries a retryable owner and converges", async () => {
    const subscribers: Subscriber[] = [{ name: "learning-svc", baseUrl: "http://learning" }];
    let calls = 0;
    const flaky: GovernanceFetch = async (sub) => {
      calls += 1;
      if (calls < 3) {
        return { service: sub.name, ok: false, counts: {}, error: "timeout", retryable: true };
      }
      return { service: sub.name, ok: true, counts: { rows: 4 } };
    };
    const outcome = await runErasureFanout(
      { subjectId: SUBJECT },
      {
        subscribers,
        fetchImpl: flaky,
        requiredServices: ["learning-svc"],
        retryBaseMs: 1,
      },
    );
    expect(outcome.allConfirmed).toBe(true);
    expect(outcome.results[0].attempts).toBe(3);
  });

  it("does not retry a non-retryable contract failure", async () => {
    const subscribers: Subscriber[] = [{ name: "learning-svc", baseUrl: "http://learning" }];
    let calls = 0;
    const bad: GovernanceFetch = async (sub) => {
      calls += 1;
      return {
        service: sub.name,
        ok: false,
        counts: {},
        error: "invalid governance receipt: subjectId mismatch",
        retryable: false,
      };
    };
    await runErasureFanout(
      { subjectId: SUBJECT },
      { subscribers, fetchImpl: bad, requiredServices: ["learning-svc"], retryBaseMs: 1 },
    );
    expect(calls).toBe(1);
  });

  it("a resumed run skips owners that already confirmed", async () => {
    const subscribers: Subscriber[] = [
      { name: "learning-svc", baseUrl: "http://learning" },
      { name: "identity-svc", baseUrl: "http://id" },
    ];
    const seen: string[] = [];
    const track: GovernanceFetch = async (sub) => {
      seen.push(sub.name);
      return { service: sub.name, ok: true, counts: { rows: 1 } };
    };
    const outcome = await runErasureFanout(
      { subjectId: SUBJECT },
      {
        subscribers,
        fetchImpl: track,
        requiredServices: ["learning-svc", "identity-svc"],
        priorResults: [{ service: "learning-svc", ok: true, counts: { rows: 7 } }],
      },
    );
    expect(seen).toEqual(["identity-svc"]);
    expect(outcome.allConfirmed).toBe(true);
    // The earlier receipt's counts are preserved, not re-counted.
    expect(outcome.totalErased).toBe(8);
  });
});

describe("export completeness", () => {
  it("an empty fan-out is not a complete export", () => {
    const bundle = assembleExportBundle({ subjectId: SUBJECT }, [], undefined, ["identity-svc"]);
    expect(bundle.manifest.complete).toBe(false);
    const gate = exportCompleteness(bundle);
    expect(gate.complete).toBe(false);
    expect(gate.reasons.join()).toMatch(/no data owner returned a valid export receipt/);
  });

  it("a failed owner makes the bundle partial and names it", () => {
    const bundle = assembleExportBundle(
      { subjectId: SUBJECT },
      [
        { service: "identity-svc", ok: true, counts: { p: 1 }, bundle: { p: 1 } },
        { service: "billing-svc", ok: false, counts: {}, error: "timeout" },
      ],
      undefined,
      ["identity-svc", "billing-svc"],
    );
    const gate = exportCompleteness(bundle);
    expect(gate.complete).toBe(false);
    expect(gate.failedServices).toEqual(["billing-svc"]);
  });

  it("a required owner never dispatched to makes the bundle partial", () => {
    const bundle = assembleExportBundle(
      { subjectId: SUBJECT },
      [{ service: "identity-svc", ok: true, counts: { p: 1 }, bundle: { p: 1 } }],
      undefined,
      ["identity-svc", "learning-svc"],
    );
    expect(exportCompleteness(bundle).missingServices).toEqual(["learning-svc"]);
    expect(bundle.manifest.complete).toBe(false);
  });

  it("a complete fan-out passes both the completeness gate and Art. 20", async () => {
    const subscribers: Subscriber[] = [
      { name: "identity-svc", baseUrl: "http://id" },
      { name: "learning-svc", baseUrl: "http://learning" },
    ];
    const fetchImpl: GovernanceFetch = async (sub) => ({
      service: sub.name,
      ok: true,
      counts: { rows: 1 },
      bundle: { rows: [{ id: 1 }] },
    });
    const bundle = await runExportFanout(
      { subjectId: SUBJECT, tenantId: TENANT, dsarId: DSAR },
      { subscribers, fetchImpl, requiredServices: ["identity-svc", "learning-svc"] },
    );
    expect(exportCompleteness(bundle).complete).toBe(true);
    expect(validateArt20Bundle(bundle).valid).toBe(true);
  });

  it("Art. 20 validation refuses a bundle with no completeness verdict", () => {
    const check = validateArt20Bundle({
      manifest: {
        format: "json",
        generatedAt: new Date().toISOString(),
        subjectId: SUBJECT,
        services: [],
        regulation: "GDPR Art. 20",
      },
      data: {},
    });
    expect(check.valid).toBe(false);
    expect(check.errors).toContain("manifest.complete must be a boolean");
  });
});

describe("assertGovernanceSubscribersConfigured", () => {
  it("returns the resolved list when everything is configured", () => {
    for (const owner of GOVERNANCE_OWNERS) {
      process.env[owner.envVar] = `https://${owner.name}.internal`;
    }
    const subs = assertGovernanceSubscribersConfigured();
    expect(subs).toHaveLength(GOVERNANCE_OWNERS.length);
    for (const owner of GOVERNANCE_OWNERS) delete process.env[owner.envVar];
  });

  it("GovernanceConfigError names the owner AND the env var to set", () => {
    const err = new GovernanceConfigError([{ name: "billing-svc", envVar: "BILLING_SVC_URL" }]);
    expect(err.message).toMatch(/billing-svc \(BILLING_SVC_URL\)/);
    expect(err.message).toMatch(/CANNOT be completed/);
  });
});
