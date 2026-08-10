/**
 * AAIE is the default engine in the embedded brain; Anthropic is the fallback beneath it.
 *
 * Two properties carry the design, and both fail silently rather than loudly:
 *
 *  1. **Unconfigured AAIE changes nothing.** Until the model is trained and served,
 *     AIVO_AAIE_BASE_URL is unset everywhere. If the tier ran anyway, every generation would
 *     spend a failed fetch — or a full 20 s timeout — before reaching Claude, with no error a
 *     user would ever see. So "no base URL means no call at all" is asserted directly.
 *
 *  2. **A failing engine falls back AND stops being retried.** Falling back is easy; not
 *     hammering a dead endpoint on every subsequent request is the part that needs a breaker,
 *     so the cooldown is asserted rather than assumed.
 *
 * `fetch` is stubbed throughout — these are routing assertions and must not touch a network.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  generate,
  buildAaieRequest,
  aaieAvailable,
  aaieModel,
  brainModelName,
  resetAaieBreaker,
} from "../brain/llm";

const BASE = "http://aaie.internal:8080";

function aaieOk(text: string) {
  return vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content: text } }] }),
  })) as unknown as typeof fetch;
}

function input(overrides: Partial<Parameters<typeof generate>[0]> = {}) {
  return {
    system: "you are a tutor",
    prompt: "what is 2+2?",
    fallback: "Let's work through it together.",
    ...overrides,
  };
}

describe("AAIE tier — off until configured", () => {
  beforeEach(() => {
    resetAaieBreaker();
    vi.unstubAllEnvs();
    vi.stubEnv("AIVO_AAIE_BASE_URL", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetAaieBreaker();
  });

  it("makes no network call at all when no base URL is set", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const r = await generate(input());

    // Straight to the deterministic floor — the tier must not probe an endpoint it doesn't have.
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(r.model).toBe("deterministic");
    expect(r.grounded).toBe(true);
    expect(aaieAvailable()).toBe(false);
  });

  it("reports the deterministic engine, not AAIE, when unconfigured", () => {
    expect(brainModelName()).toBe("deterministic");
  });
});

describe("AAIE tier — serving", () => {
  beforeEach(() => {
    resetAaieBreaker();
    vi.unstubAllEnvs();
    vi.stubEnv("AIVO_AAIE_BASE_URL", BASE);
    vi.stubEnv("ANTHROPIC_API_KEY", "");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetAaieBreaker();
  });

  it("serves the turn from our own engine, ahead of every other tier", async () => {
    const fetchSpy = aaieOk("four");
    vi.stubGlobal("fetch", fetchSpy);

    const r = await generate(input());

    expect(r.text).toBe("four");
    expect(r.model).toBe(`aivo/${aaieModel()}`);
    expect(r.grounded).toBe(false);
    const [url] = (fetchSpy as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe(`${BASE}/v1/chat/completions`);
  });

  it("strips a trailing slash instead of calling a doubled path", async () => {
    vi.stubEnv("AIVO_AAIE_BASE_URL", `${BASE}/`);
    const fetchSpy = aaieOk("ok");
    vi.stubGlobal("fetch", fetchSpy);

    await generate(input());

    const [url] = (fetchSpy as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe(`${BASE}/v1/chat/completions`);
  });

  it("sends the learner profile — AAIE is one shared model, not per-student weights", () => {
    const req = buildAaieRequest(
      input({ cachedContext: "Liam, grade 3, reads at grade 2." }) as Parameters<
        typeof buildAaieRequest
      >[0],
    );
    const system = req.messages[0];
    expect(system.role).toBe("system");
    // Profile leads so the prefix stays byte-stable per learner and remains cacheable.
    expect(system.content.startsWith("Liam, grade 3")).toBe(true);
    expect(system.content).toContain("you are a tutor");
    expect(req.messages[1]).toEqual({ role: "user", content: "what is 2+2?" });
  });

  it("carries the bearer token only when one is configured", async () => {
    // Guards against sending a literal `Bearer undefined` to an endpoint that checks it.
    const noKey = aaieOk("ok");
    vi.stubGlobal("fetch", noKey);
    await generate(input());
    const headersWithoutKey = (noKey as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1]
      .headers as Record<string, string>;
    expect(headersWithoutKey.authorization).toBeUndefined();

    vi.stubEnv("AIVO_AAIE_API_KEY", "s3cret");
    const withKey = aaieOk("ok");
    vi.stubGlobal("fetch", withKey);
    await generate(input());
    const headersWithKey = (withKey as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1]
      .headers as Record<string, string>;
    expect(headersWithKey.authorization).toBe("Bearer s3cret");
  });
});

describe("AAIE tier — falling back to Anthropic", () => {
  beforeEach(() => {
    resetAaieBreaker();
    vi.unstubAllEnvs();
    vi.stubEnv("AIVO_AAIE_BASE_URL", BASE);
    vi.stubEnv("ANTHROPIC_API_KEY", ""); // no key → the tier below AAIE is the deterministic floor
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    resetAaieBreaker();
  });

  it("falls through when the engine errors, never surfacing the failure to a learner", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      }),
    );

    const r = await generate(input());

    // The learner still gets a usable turn; this is a child-facing product.
    expect(r.text).toBe("Let's work through it together.");
    expect(r.model).toBe("deterministic");
  });

  it("falls through on a non-2xx from the engine", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })),
    );

    const r = await generate(input());

    expect(r.model).toBe("deterministic");
  });

  it("opens the breaker after a failure so the next turn skips the dead engine", async () => {
    const fetchSpy = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    vi.stubGlobal("fetch", fetchSpy);

    await generate(input());
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(aaieAvailable()).toBe(false);

    // Second turn: no second timeout paid. This is the difference between one
    // slow request during an outage and every request being slow.
    await generate(input());
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("recovers on its own once the cooldown expires", async () => {
    vi.stubEnv("AIVO_AAIE_COOLDOWN_MS", "1000");
    vi.useFakeTimers();
    try {
      const fetchSpy = vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      });
      vi.stubGlobal("fetch", fetchSpy);
      await generate(input());
      expect(aaieAvailable()).toBe(false);

      vi.advanceTimersByTime(1500);
      expect(aaieAvailable()).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a healthy engine leaves the breaker closed", async () => {
    vi.stubGlobal("fetch", aaieOk("fine"));
    await generate(input());
    expect(aaieAvailable()).toBe(true);
  });
});

describe("AAIE tier — ordering against the per-student adapter", () => {
  beforeEach(() => {
    resetAaieBreaker();
    vi.unstubAllEnvs();
    vi.stubEnv("AIVO_AAIE_BASE_URL", BASE);
    vi.stubEnv("ANTHROPIC_API_KEY", "");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetAaieBreaker();
  });

  it("a learner's own adapter still outranks the shared engine", async () => {
    // AAIE becoming the default must not demote per-student personalization,
    // which is strictly more specific than one shared model.
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        calls.push(url);
        return {
          ok: true,
          status: 200,
          json: async () => ({ choices: [{ message: { content: "from adapter" } }] }),
        };
      }),
    );

    const r = await generate(
      input({ adapter: { servingUrl: "http://lora:8080", model: "lora-t-liam" } }) as Parameters<
        typeof generate
      >[0],
    );

    expect(r.text).toBe("from adapter");
    expect(r.model).toBe("lora-t-liam");
    expect(calls).toEqual(["http://lora:8080/v1/chat/completions"]);
  });

  it("a learner whose adapter fails lands on AAIE, not straight on Claude", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        calls.push(url);
        if (url.startsWith("http://lora:8080")) throw new Error("adapter down");
        return {
          ok: true,
          status: 200,
          json: async () => ({ choices: [{ message: { content: "from aaie" } }] }),
        };
      }),
    );

    const r = await generate(
      input({ adapter: { servingUrl: "http://lora:8080", model: "lora-t-liam" } }) as Parameters<
        typeof generate
      >[0],
    );

    expect(r.text).toBe("from aaie");
    expect(r.model).toBe(`aivo/${aaieModel()}`);
    expect(calls).toEqual([
      "http://lora:8080/v1/chat/completions",
      `${BASE}/v1/chat/completions`,
    ]);
    vi.restoreAllMocks();
  });
});
