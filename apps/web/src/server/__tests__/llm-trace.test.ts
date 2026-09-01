/**
 * AI/LLM observability tests (PRD gap C). Cover: cost estimation against the documented price table,
 * trace fields recorded for a real generation, the per-tenant daily budget cap (throws past the cap,
 * configurable default + per-tenant overrides), and env validation. All generation runs use the
 * deterministic fallback (no AI_SVC_URL — the governed path is unconfigured) so no network is needed.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  COST_PER_1K,
  DEFAULT_PRICE,
  estimateCostUsd,
  recordLlmTrace,
  __setTraceSink,
  type LlmTrace,
} from "../brain/llmTrace";
import {
  BudgetLedger,
  BudgetExceeded,
  ledgerFromEnv,
  _resetLedgerForTests,
  checkBudget,
  addSpend,
  spentToday,
} from "../brain/llmBudget";
import { generate } from "../brain/llm";
import { getLlmMetrics, _resetLlmMetrics } from "../core/observability";

describe("estimateCostUsd — cost from the documented per-1K table", () => {
  it("prices Opus by the published $5/$25-per-1M rate", () => {
    // 1000 prompt @ $0.005/1K + 1000 completion @ $0.025/1K = $0.030
    expect(estimateCostUsd("claude-opus-4-8", 1000, 1000)).toBeCloseTo(0.03, 6);
  });
  it("prices Sonnet and Haiku from their own table rows", () => {
    expect(estimateCostUsd("claude-sonnet-4-6", 1000, 1000)).toBeCloseTo(0.018, 6); // 0.003 + 0.015
    expect(estimateCostUsd("claude-haiku-4-5", 1000, 1000)).toBeCloseTo(0.006, 6); // 0.001 + 0.005
  });
  it("the deterministic path is free", () => {
    expect(estimateCostUsd("deterministic", 5000, 5000)).toBe(0);
    expect(COST_PER_1K.deterministic).toEqual({ inputUsd: 0, outputUsd: 0 });
  });
  it("an unknown model falls back to the documented default rate, never silently $0", () => {
    const known = estimateCostUsd("claude-opus-4-8", 2000, 500);
    const unknown = estimateCostUsd("some-future-model", 2000, 500);
    expect(unknown).toBeGreaterThan(0);
    expect(unknown).toBe(known); // default === Opus rate
    expect(DEFAULT_PRICE.inputUsd).toBeGreaterThan(0);
  });
  it("clamps negative/NaN token counts to zero (no negative charge)", () => {
    expect(estimateCostUsd("claude-opus-4-8", -100, -100)).toBe(0);
    expect(estimateCostUsd("claude-opus-4-8", NaN, 1000)).toBeCloseTo(0.025, 6);
  });
});

describe("recordLlmTrace — fields + metrics", () => {
  let captured: LlmTrace[];
  beforeEach(() => {
    captured = [];
    __setTraceSink((t) => captured.push(t));
    _resetLlmMetrics();
  });
  afterEach(() => __setTraceSink(null));

  it("records a complete trace with derived cost/total and no prompt text", () => {
    recordLlmTrace({
      model: "claude-opus-4-8",
      promptTokens: 1000,
      completionTokens: 200,
      latencyMs: 42,
      cacheHit: true,
      tenantId: "t1",
      learnerId: "l1",
    });
    expect(captured).toHaveLength(1);
    const t = captured[0];
    expect(t.model).toBe("claude-opus-4-8");
    expect(t.totalTokens).toBe(1200);
    expect(t.costUsd).toBeCloseTo(0.01, 6); // 0.005 + 0.2*0.025
    expect(t.latencyMs).toBe(42);
    expect(t.cacheHit).toBe(true);
    expect(t.tenantId).toBe("t1");
    expect(t.learnerId).toBe("l1");
    // PII guard: no prompt/response text on the trace shape.
    expect(Object.keys(t)).not.toContain("prompt");
    expect(Object.keys(t)).not.toContain("text");
  });

  it("bumps observability LLM metrics (count + cost + latency)", () => {
    recordLlmTrace({ model: "claude-opus-4-8", promptTokens: 1000, completionTokens: 1000, latencyMs: 10, tenantId: "t1" });
    recordLlmTrace({ model: "deterministic", grounded: true, latencyMs: 1, tenantId: "t1" });
    const m = getLlmMetrics();
    expect(m.generations).toBe(2);
    expect(m.groundedGenerations).toBe(1);
    expect(m.totalCostUsd).toBeCloseTo(0.03, 6);
    expect(m.byModel["claude-opus-4-8"]).toBe(1);
  });

  it("omits learnerId when not provided", () => {
    recordLlmTrace({ model: "deterministic", grounded: true, tenantId: "t1" });
    expect(captured[0]).not.toHaveProperty("learnerId");
  });
});

describe("generate() — deterministic fallback traces with zero cost and no key", () => {
  let captured: LlmTrace[];
  beforeEach(() => {
    captured = [];
    __setTraceSink((t) => captured.push(t));
    _resetLedgerForTests();
    delete process.env.AI_SVC_URL; // governed path unconfigured → the deterministic floor answers
  });
  afterEach(() => __setTraceSink(null));

  it("produces grounded fallback text, an attributed result, and a $0 trace for the right tenant/learner", async () => {
    const r = await generate({ system: "s", prompt: "p", fallback: "FALLBACK", tenantId: "t1", learnerId: "l1" });
    expect(r).toMatchObject({ text: "FALLBACK", model: "deterministic", grounded: true });
    expect(r.attribution).toMatchObject({ route: "deterministic-fallback", fallbackReason: "unconfigured", modelFamily: "deterministic", receiptId: null });
    expect(captured).toHaveLength(1);
    expect(captured[0].grounded).toBe(true);
    expect(captured[0].costUsd).toBe(0);
    expect(captured[0].route).toBe("deterministic-fallback");
    expect(captured[0].receiptId).toBeNull();
    expect(captured[0].tenantId).toBe("t1");
    expect(captured[0].learnerId).toBe("l1");
  });

  it("does not trace when there is no tenant context", async () => {
    const r = await generate({ system: "s", prompt: "p", fallback: "F" });
    expect(r.grounded).toBe(true);
    expect(captured).toHaveLength(0);
  });
});

describe("budget cap — throws past the cap, configurable, overridable", () => {
  beforeEach(() => _resetLedgerForTests());

  it("checkBudget throws BudgetExceeded once spend meets the cap", () => {
    const ledger = new BudgetLedger(1); // $1/day
    expect(() => ledger.checkBudget("t1")).not.toThrow();
    ledger.addSpend("t1", 0.99);
    expect(() => ledger.checkBudget("t1")).not.toThrow();
    ledger.addSpend("t1", 0.02); // total 1.01 >= 1
    expect(() => ledger.checkBudget("t1")).toThrow(BudgetExceeded);
    expect(ledger.spentToday("t1")).toBeCloseTo(1.01, 6);
  });

  it("the default cap is configurable via AI_DAILY_TENANT_CAP_USD", () => {
    process.env.AI_DAILY_TENANT_CAP_USD = "2";
    const ledger = ledgerFromEnv();
    expect(ledger.capFor("anyone")).toBe(2);
    ledger.addSpend("anyone", 2);
    expect(() => ledger.checkBudget("anyone")).toThrow(BudgetExceeded);
    delete process.env.AI_DAILY_TENANT_CAP_USD;
  });

  it("per-tenant overrides win over the default", () => {
    process.env.AI_DAILY_TENANT_CAP_USD = "50";
    process.env.AI_TENANT_CAP_OVERRIDES = JSON.stringify({ trial: 1, acme: { capUsd: 200 } });
    const ledger = ledgerFromEnv();
    expect(ledger.capFor("other")).toBe(50);
    expect(ledger.capFor("trial")).toBe(1);
    expect(ledger.capFor("acme")).toBe(200);
    ledger.addSpend("trial", 1);
    expect(() => ledger.checkBudget("trial")).toThrow(BudgetExceeded);
    delete process.env.AI_DAILY_TENANT_CAP_USD;
    delete process.env.AI_TENANT_CAP_OVERRIDES;
  });

  it("a blank tenantId is a no-op (internal/system calls)", () => {
    const ledger = new BudgetLedger(0.0001);
    ledger.addSpend("", 999);
    expect(() => ledger.checkBudget("")).not.toThrow();
  });

  it("module-level helpers operate on the singleton", () => {
    process.env.AI_DAILY_TENANT_CAP_USD = "5";
    _resetLedgerForTests();
    addSpend("z", 5);
    expect(spentToday("z")).toBeCloseTo(5, 6);
    expect(() => checkBudget("z")).toThrow(BudgetExceeded);
    delete process.env.AI_DAILY_TENANT_CAP_USD;
  });
});

describe("generate() — budget cap blocks a governed call before spend", () => {
  beforeEach(() => {
    _resetLedgerForTests();
    __setTraceSink(() => {});
  });
  afterEach(() => {
    __setTraceSink(null);
    vi.unstubAllGlobals();
    delete process.env.AI_SVC_URL;
    delete process.env.AI_DAILY_TENANT_CAP_USD;
  });

  it("throws BudgetExceeded when over cap and the governed path is available — before any network call", async () => {
    process.env.AI_DAILY_TENANT_CAP_USD = "1";
    process.env.AI_SVC_URL = "http://ai-svc.test"; // governed path "possible" → cap is enforced (dev token outside production)
    const fetchSpy = vi.fn(async () => { throw new Error("must not be called"); });
    vi.stubGlobal("fetch", fetchSpy);
    _resetLedgerForTests();
    addSpend("t1", 1);
    await expect(
      generate({ system: "s", prompt: "p", fallback: "F", tenantId: "t1" }),
    ).rejects.toBeInstanceOf(BudgetExceeded);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("does NOT enforce the cap when only the deterministic path runs (no AI_SVC_URL)", async () => {
    process.env.AI_DAILY_TENANT_CAP_USD = "1";
    delete process.env.AI_SVC_URL; // no governed path → fallback must still work
    _resetLedgerForTests();
    addSpend("t1", 999);
    const r = await generate({ system: "s", prompt: "p", fallback: "F", tenantId: "t1" });
    expect(r.grounded).toBe(true);
  });
});

describe("env validation — invalid caps are rejected, defaults used", () => {
  beforeEach(() => _resetLedgerForTests());

  it("NaN / negative AI_DAILY_TENANT_CAP_USD falls back to the $50 default", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const bad of ["not-a-number", "-5", "NaN"]) {
      process.env.AI_DAILY_TENANT_CAP_USD = bad;
      expect(ledgerFromEnv().capFor("t")).toBe(50);
    }
    delete process.env.AI_DAILY_TENANT_CAP_USD;
    warn.mockRestore();
  });

  it("malformed AI_TENANT_CAP_OVERRIDES JSON is ignored, not thrown", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    process.env.AI_TENANT_CAP_OVERRIDES = "{not valid json";
    expect(() => ledgerFromEnv()).not.toThrow();
    expect(ledgerFromEnv().capFor("acme")).toBe(50);
    delete process.env.AI_TENANT_CAP_OVERRIDES;
    warn.mockRestore();
  });

  it("non-numeric override entries are skipped while valid ones apply", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    process.env.AI_TENANT_CAP_OVERRIDES = JSON.stringify({ good: 3, bad: "x", alsoBad: { capUsd: "nope" } });
    const ledger = ledgerFromEnv();
    expect(ledger.capFor("good")).toBe(3);
    expect(ledger.capFor("bad")).toBe(50); // default — bad entry ignored
    expect(ledger.capFor("alsoBad")).toBe(50);
    delete process.env.AI_TENANT_CAP_OVERRIDES;
    warn.mockRestore();
  });
});

describe("recordLlmTrace — self-hosted (AIVO family) explicit cost from the central receipt", () => {
  let captured: LlmTrace | null = null;
  beforeEach(() => __setTraceSink((t) => { captured = t; }));
  afterEach(() => { __setTraceSink(null); captured = null; });

  it("honors costUsd:0 for a non-tabled AIVO family instead of billing DEFAULT_PRICE (Opus)", () => {
    const family = "aivo-educore"; // AIVO family id — NOT in COST_PER_1K; self-hosted, no per-token bill
    const t = recordLlmTrace({
      model: family,
      promptTokens: 1000,
      completionTokens: 1000,
      latencyMs: 5,
      grounded: false,
      cacheHit: false,
      costUsd: 0, // the central receipt's cost_cents (0 on the self-hosted plane)
      route: "self-hosted",
      receiptId: "44444444-4444-4444-8444-444444444444",
      requestId: "req-trace-1",
      tenantId: "t1",
    });
    expect(t.costUsd).toBe(0);
    expect(captured?.model).toBe(family); // family preserved for observability
    expect(captured).toMatchObject({ route: "self-hosted", receiptId: "44444444-4444-4444-8444-444444444444", requestId: "req-trace-1" });
    // Without the override the SAME unknown id would fall to DEFAULT_PRICE (Opus) and over-charge:
    expect(estimateCostUsd(family, 1000, 1000)).toBeCloseTo(
      DEFAULT_PRICE.inputUsd + DEFAULT_PRICE.outputUsd,
      6,
    );
  });

  it("direct callers that predate attribution get an honest route default, never an invented receipt", () => {
    const t = recordLlmTrace({ model: "deterministic", grounded: true, tenantId: "t1" });
    expect(t.route).toBe("deterministic-fallback");
    expect(t.receiptId).toBeNull();
    const u = recordLlmTrace({ model: "hosted", grounded: false, tenantId: "t1" });
    expect(u.route).toBe("unspecified");
  });
});
