/**
 * /api/onboarding/baseline-config — the adaptive baseline is offered ONLY
 * when the server-resolved `adaptiveBaselineV2` enterprise flag is on AND
 * assessment-svc is configured (ASSESSMENT_SVC_URL). The flag is a
 * KILL-SWITCH (manifest default TRUE — this is the shipped baseline): unset
 * behaves as on, and only an explicit `false` forces legacy-only.
 */
import { afterEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/onboarding/baseline-config/route";

const FLAG = "AIVO_FEATURE_ADAPTIVE_BASELINE_V2";
const SVC = "ASSESSMENT_SVC_URL";
const saved: Record<string, string | undefined> = {
  [FLAG]: process.env[FLAG],
  [SVC]: process.env[SVC],
};

afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

async function probe(): Promise<{ adaptive: boolean; allowLegacy: boolean }> {
  const res = await GET();
  const body = (await res.json()) as {
    status: string;
    data: { adaptive: boolean; allowLegacy: boolean };
  };
  expect(body.status).toBe("success");
  return body.data;
}

describe("GET /api/onboarding/baseline-config", () => {
  it("flag on + assessment-svc configured → adaptive offered", async () => {
    process.env[FLAG] = "true";
    process.env[SVC] = "http://assessment-svc:3000";
    const data = await probe();
    expect(data.adaptive).toBe(true);
  });

  it("flag off → legacy only, even with assessment-svc configured", async () => {
    process.env[FLAG] = "false";
    process.env[SVC] = "http://assessment-svc:3000";
    const data = await probe();
    expect(data.adaptive).toBe(false);
    expect(data.allowLegacy).toBe(true); // non-production test env
  });

  it("flag unset → manifest default (ON) → adaptive offered", async () => {
    // Kill-switch semantics: an environment that fails to mount the flag
    // configmap must NOT silently lock out the shipped baseline.
    delete process.env[FLAG];
    process.env[SVC] = "http://assessment-svc:3000";
    const data = await probe();
    expect(data.adaptive).toBe(true);
  });

  it("flag on but assessment-svc unconfigured → adaptive withheld", async () => {
    process.env[FLAG] = "true";
    delete process.env[SVC];
    const data = await probe();
    expect(data.adaptive).toBe(false);
  });
});
