/**
 * SEC-3 (red team 2026-11-04): demo seeds run only in an explicitly local
 * environment, and no longer commit a fixed TOTP secret or admin password.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  assertDemoSeedEnvironment,
  decideDemoSeed,
  DemoSeedRefusedError,
  demoSecret,
  generateDemoPassword,
  generateTotpSecret,
} from "../demo-seed-guard.js";

const SRC = join(__dirname, "..");
const DEMO_SEEDS = [
  "seed.ts",
  "seed-demo.ts",
  "seed-district-overview.ts",
  "seed-enterprise-qa.ts",
  "seed-release-certification.ts",
];

describe("decideDemoSeed", () => {
  it("allows only an explicit development/test environment", () => {
    for (const env of [
      { NODE_ENV: "development" },
      { NODE_ENV: "test" },
      { AIVO_DEPLOY_ENV: "test" },
      { NODE_ENV: "development", AIVO_DEPLOY_ENV: "development" },
    ]) {
      expect(decideDemoSeed(env).allowed, JSON.stringify(env)).toBe(true);
    }
  });

  it("refuses production, staging, preview, unknown and unset environments", () => {
    const cases: [Record<string, string | undefined>, string][] = [
      [{}, "not_explicitly_local"],
      [{ NODE_ENV: "" }, "not_explicitly_local"],
      [{ NODE_ENV: "production" }, "node_env_not_local"],
      [{ NODE_ENV: "staging" }, "node_env_not_local"],
      [{ NODE_ENV: "qa" }, "node_env_not_local"],
      [{ NODE_ENV: "development", AIVO_DEPLOY_ENV: "production" }, "deploy_env_not_local"],
      [{ NODE_ENV: "test", AIVO_DEPLOY_ENV: "staging" }, "deploy_env_not_local"],
      [{ NODE_ENV: "development", APP_ENV: "prod" }, "deployed_environment_marker"],
      [{ NODE_ENV: "test", VERCEL_ENV: "preview" }, "deployed_environment_marker"],
    ];
    for (const [env, reason] of cases) {
      const d = decideDemoSeed(env);
      expect(d.allowed, JSON.stringify(env)).toBe(false);
      expect(d.reason, JSON.stringify(env)).toBe(reason);
    }
    expect(() => assertDemoSeedEnvironment("db:seed:demo", { NODE_ENV: "production" })).toThrow(DemoSeedRefusedError);
  });
});

describe("generated demo secrets", () => {
  it("TOTP secrets are fresh 32-char base32 strings", () => {
    const a = generateTotpSecret();
    const b = generateTotpSecret();
    expect(a).toMatch(/^[A-Z2-7]{32}$/);
    expect(a).not.toBe(b);
  });

  it("passwords are fresh and policy-shaped; an explicit env value pins one", () => {
    const p = generateDemoPassword();
    expect(p).not.toBe(generateDemoPassword());
    expect(p.length).toBeGreaterThanOrEqual(16);
    expect(p).toMatch(/[A-Z]/);
    expect(p).toMatch(/[a-z]/);
    expect(p).toMatch(/[0-9]/);
    expect(p).toMatch(/[^A-Za-z0-9]/);
    expect(demoSecret("X", () => "gen", { X: "pinned" })).toBe("pinned");
    expect(demoSecret("X", () => "gen", {})).toBe("gen");
  });
});

describe("demo seed entry points", () => {
  for (const file of DEMO_SEEDS) {
    it(`${file} asserts the guard before opening the database`, () => {
      const src = readFileSync(join(SRC, file), "utf8");
      const guard = src.indexOf("assertDemoSeedEnvironment(");
      const db = src.indexOf("createDb(", src.indexOf("async function"));
      expect(guard, "guard call present").toBeGreaterThan(0);
      expect(guard, "guard runs before createDb").toBeLessThan(db);
    });
  }

  it("no fixed TOTP secret or fixed admin/QA password remains in the demo seeds", () => {
    const all = DEMO_SEEDS.map((f) => readFileSync(join(SRC, f), "utf8")).join("\n");
    expect(all).not.toMatch(/AIVODEMOADMINSTEPUPSECRET/);
    expect(all).not.toMatch(/"admin123"/);
    expect(all).not.toMatch(/AivoQa!2026/);
    // The district demo no longer hard-codes the demo password.
    expect(readFileSync(join(SRC, "seed-district-overview.ts"), "utf8")).not.toMatch(/Demo123!/);
  });
});
