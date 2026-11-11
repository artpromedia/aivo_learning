/**
 * F07-B — the model client FAILS CLOSED on any ai-svc response that does not
 * carry the full `ModelTurnResult` contract, served-identity fields
 * included. A missing/empty identity can therefore never flow into the
 * pipeline and be persisted as a certified generated result: the throw lands
 * in the orchestrator's model-unavailable/deterministic path. There is no
 * repair attempt here — repair is ai-svc's job; this side's bound is
 * refuse-and-degrade.
 */
import { describe, expect, it } from "vitest";
import type { ModelTurnRequest } from "@aivo/iep-contracts";
import { buildAiSvcModelClient, DEADLINE_HEADER } from "./ai-client.js";
import { ModelUnavailableError } from "../domain/agent/orchestrator.js";

const ENVELOPE = {
  tenantId: "00000000-0000-4000-8000-0000000000a1",
  districtId: "00000000-0000-4000-8000-0000000000a2",
  schoolId: "00000000-0000-4000-8000-0000000000a3",
  learnerId: "00000000-0000-4000-8000-0000000000a4",
  audience: "case_manager",
  mode: "progress_review",
  planId: "00000000-0000-4000-8000-0000000000a5",
  baseVersionId: "00000000-0000-4000-8000-0000000000b1",
  activeVersionId: "00000000-0000-4000-8000-0000000000b1",
  agentProfileVersion: "1.0.0",
  promptVersion: "iep-agent-turn@1",
  model: "requested-model",
  modelVersion: "1",
  deploymentId: "dep-req",
  hostingMode: "hosted",
  contractsVersion: "1.0.0",
  dataFreshAsOf: "2026-10-20T00:00:00Z",
  correlationId: "corr-1",
} as const;

const REQUEST: ModelTurnRequest = {
  envelope: ENVELOPE as ModelTurnRequest["envelope"],
  mode: "progress_review",
  audience: "case_manager",
  input: "Summarize progress",
  evidence: [],
  facts: [],
  allowedActions: ["summarize_progress", "abstain"],
  refusalCodes: ["POL-IDEA-ELIG"],
};

const VALID_RESULT = {
  action: "summarize_progress",
  answer: [],
  sufficiency: "n/a",
  missing: [],
  conflicts: [],
  refusal: null,
  proposal: null,
  reasonCodes: [],
  model: "served-model-x",
  modelVersion: "sha256:abc123",
  promptVersion: "iep-agent-turn@2",
  deploymentId: "dep-42",
  hostingMode: "self_hosted",
};

function fetchReturning(status: number, body: unknown): typeof fetch {
  return (async () =>
    new Response(typeof body === "string" ? body : JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    })) as unknown as typeof fetch;
}

async function expectUnavailable(fetchImpl: typeof fetch, code: string): Promise<void> {
  const client = buildAiSvcModelClient(fetchImpl);
  await expect(client.turn(REQUEST)).rejects.toSatisfy(
    (err: unknown) => err instanceof ModelUnavailableError && err.code === code,
    `expected ModelUnavailableError(${code})`,
  );
}

describe("buildAiSvcModelClient — fail-closed result parsing (F07-B)", () => {
  it("returns a fully valid result untouched", async () => {
    const client = buildAiSvcModelClient(fetchReturning(200, VALID_RESULT));
    const result = await client.turn(REQUEST);
    expect(result.model).toBe("served-model-x");
    expect(result.modelVersion).toBe("sha256:abc123");
    expect(result.hostingMode).toBe("self_hosted");
  });

  it('accepts `"anchor": null` in citations — ai-svc\'s pydantic wire spelling of an anchor-less cite — with the citation surviving, never a fake outage', async () => {
    // ai-svc declares `anchor: str | None = None` and FastAPI's
    // response_model serialization (no exclude_none) emits None as null; a
    // legitimate anchor-less citation must parse, not degrade the turn to
    // model-unavailable.
    const evidenceId = "00000000-0000-4000-8000-0000000000c1";
    const client = buildAiSvcModelClient(
      fetchReturning(200, {
        ...VALID_RESULT,
        answer: [
          {
            text: "Fluency is trending upward across the last three probes.",
            label: "ai_summary",
            cites: [{ evidenceId, kind: "goal_observation", anchor: null }],
            material: true,
          },
        ],
      }),
    );
    const result = await client.turn(REQUEST);
    const cite = result.answer[0]!.cites[0]!;
    expect(cite.evidenceId).toBe(evidenceId);
    expect(cite.kind).toBe("goal_observation");
    // Normalized to the canonical key-omitted absence.
    expect(cite.anchor).toBeUndefined();
  });

  it("a 200 missing the served model identity throws invalid-result-shape (never a silent env-default identity)", async () => {
    const { model: _m, deploymentId: _d, ...noIdentity } = VALID_RESULT;
    await expectUnavailable(fetchReturning(200, noIdentity), "invalid-result-shape");
  });

  it("a 200 with an EMPTY served model string throws invalid-result-shape", async () => {
    await expectUnavailable(fetchReturning(200, { ...VALID_RESULT, model: "" }), "invalid-result-shape");
  });

  it("a 200 whose body is not an object throws invalid-result-shape", async () => {
    await expectUnavailable(fetchReturning(200, "\"just a string\""), "invalid-result-shape");
  });

  it("a 200 with unparseable JSON throws invalid-json", async () => {
    await expectUnavailable(fetchReturning(200, "{not json"), "invalid-json");
  });

  it("keeps the existing status mappings: 502 invalid-output, 429 quota-exhausted, other non-2xx http-<status>", async () => {
    await expectUnavailable(fetchReturning(502, {}), "invalid-output");
    await expectUnavailable(fetchReturning(429, {}), "quota-exhausted");
    await expectUnavailable(fetchReturning(500, {}), "http-500");
  });

  it("network failure throws network:<name>", async () => {
    const failing = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    const client = buildAiSvcModelClient(failing);
    await expect(client.turn(REQUEST)).rejects.toSatisfy(
      (err: unknown) => err instanceof ModelUnavailableError && err.code.startsWith("network:"),
    );
  });

  it("sends its time budget so ai-svc can stop when this caller has given up", async () => {
    let seen: Headers | null = null;
    const capturing = (async (_url: unknown, init?: RequestInit) => {
      seen = new Headers(init?.headers);
      return new Response(JSON.stringify(VALID_RESULT), { status: 200, headers: { "Content-Type": "application/json" } });
    }) as unknown as typeof fetch;
    await buildAiSvcModelClient(capturing).turn(REQUEST);
    const budget = Number(seen!.get(DEADLINE_HEADER));
    expect(Number.isFinite(budget) && budget > 0).toBe(true);
  });

  it("carries ai-svc's own reason for an unserved turn instead of flattening it to http-<status>", async () => {
    for (const code of ["owned-plane-input-exceeded", "owned-plane-output-exceeded", "review-queued", "self_hosted_unavailable", "dependency-unavailable"]) {
      await expectUnavailable(fetchReturning(503, { detail: { error: { code, message: "x", retryable: false } } }), code);
    }
    await expectUnavailable(fetchReturning(504, { detail: { error: { code: "deadline-exceeded" } } }), "deadline-exceeded");
  });

  it("an unknown or malformed error body still fails closed as http-<status> — a code is never invented or echoed blindly", async () => {
    await expectUnavailable(fetchReturning(503, { detail: { error: { code: "something-new" } } }), "http-503");
    await expectUnavailable(fetchReturning(503, { detail: "IEP Agent model turn failed" }), "http-503");
    await expectUnavailable(fetchReturning(503, "not json"), "http-503");
  });

  it("the local abort is reported as the deadline, not as a network fault", async () => {
    const aborting = (async () => {
      const err = new Error("The operation was aborted due to timeout");
      err.name = "TimeoutError";
      throw err;
    }) as unknown as typeof fetch;
    await expectUnavailable(aborting, "deadline-exceeded");
  });
});

