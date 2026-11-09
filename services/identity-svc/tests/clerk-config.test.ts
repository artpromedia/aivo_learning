/**
 * Clerk configuration tests (ADR 0022, Phase 13 — backend scenario "config").
 *
 * No database required: everything here exercises pure env parsing and the
 * fail-closed boot contract in src/lib/clerk/config.ts. Every test mutates
 * process.env, calls _resetClerkConfigCache(), and restores the prior state
 * in a finally block so ordering never matters.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  authProviderMode,
  clerkEnabled,
  clerkConfig,
  assertClerkBootConfig,
  _resetClerkConfigCache,
} from "../src/lib/clerk/config.js";

const CLERK_ENV_KEYS = [
  "AUTH_PROVIDER",
  "CLERK_SECRET_KEY",
  "CLERK_JWT_KEY",
  "CLERK_ISSUER",
  "CLERK_AUTHORIZED_PARTIES",
  "CLERK_AUDIENCE",
  "CLERK_WEBHOOK_SIGNING_SECRET",
  "CLERK_PARENT_SIGNUP_ENABLED",
  "CLERK_SMS_ENABLED",
  "CLERK_SOCIAL_ENABLED",
  "CLERK_MIGRATION_ENABLED",
  "NODE_ENV",
] as const;

/** Snapshot + scrub the Clerk env, run fn, restore exactly what was there. */
async function withEnv(
  overrides: Record<string, string | undefined>,
  fn: () => void | Promise<void>,
): Promise<void> {
  const saved = new Map<string, string | undefined>();
  for (const key of CLERK_ENV_KEYS) saved.set(key, process.env[key]);
  try {
    for (const key of CLERK_ENV_KEYS) delete process.env[key];
    for (const [key, value] of Object.entries(overrides)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    _resetClerkConfigCache();
    await fn();
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    _resetClerkConfigCache();
  }
}

/** A minimal VALID dual-mode env — tests override single fields off this base. */
const VALID_DUAL: Record<string, string> = {
  AUTH_PROVIDER: "dual",
  CLERK_SECRET_KEY: "sk_test_config_suite",
  CLERK_ISSUER: "https://clerk.test.aivo",
  CLERK_AUTHORIZED_PARTIES: "https://app.test.aivo,https://district.test.aivo",
};

type CapturedLog = { level: "error" | "warn" | "info"; message: string };
function captureLogger(sink: CapturedLog[]) {
  return {
    error: (message: string) => void sink.push({ level: "error", message }),
    warn: (message: string) => void sink.push({ level: "warn", message }),
    info: (message: string) => void sink.push({ level: "info", message }),
  };
}

test("authProviderMode: legacy default, dual/clerk parse, typo fails closed to legacy", async () => {
  await withEnv({}, () => {
    assert.equal(authProviderMode(), "legacy");
    assert.equal(clerkEnabled(), false);
  });
  await withEnv({ AUTH_PROVIDER: "dual" }, () => {
    assert.equal(authProviderMode(), "dual");
    assert.equal(clerkEnabled(), true);
  });
  await withEnv({ AUTH_PROVIDER: "clerk" }, () => {
    assert.equal(authProviderMode(), "clerk");
    assert.equal(clerkEnabled(), true);
  });
  // Whitespace/case are normalized, not treated as typos.
  await withEnv({ AUTH_PROVIDER: "  Dual " }, () => {
    assert.equal(authProviderMode(), "dual");
  });
  // A typo must NEVER open the Clerk door: fail closed to legacy.
  await withEnv({ AUTH_PROVIDER: "clerkk" }, () => {
    assert.equal(authProviderMode(), "legacy");
    assert.equal(clerkEnabled(), false);
  });
  await withEnv({ AUTH_PROVIDER: "duel" }, () => {
    assert.equal(authProviderMode(), "legacy");
  });
});

test("clerkConfig: legacy mode never throws, even with a completely empty env", async () => {
  await withEnv({}, () => {
    const cfg = clerkConfig();
    assert.equal(cfg.mode, "legacy");
    assert.equal(cfg.secretKey, "");
  });
});

test("clerkConfig: dual mode with missing secret/issuer/parties throws listing every problem", async () => {
  await withEnv({ AUTH_PROVIDER: "dual" }, () => {
    assert.throws(
      () => clerkConfig(),
      (e: unknown) => {
        const msg = String(e);
        assert.match(msg, /clerk configuration invalid/);
        assert.match(msg, /CLERK_SECRET_KEY is required/);
        assert.match(msg, /CLERK_ISSUER is required/);
        assert.match(msg, /CLERK_AUTHORIZED_PARTIES must list at least one origin/);
        return true;
      },
    );
  });
});

test("clerkConfig: malformed secret key and non-https issuer are rejected", async () => {
  await withEnv(
    {
      ...VALID_DUAL,
      CLERK_SECRET_KEY: "not-a-clerk-key",
      CLERK_ISSUER: "http://clerk.test.aivo",
    },
    () => {
      assert.throws(
        () => clerkConfig(),
        (e: unknown) => {
          const msg = String(e);
          assert.match(msg, /must be a Clerk secret key \(sk_test_\/sk_live_\)/);
          assert.match(msg, /CLERK_ISSUER must be an https URL/);
          return true;
        },
      );
    },
  );
});

test("clerkConfig: sk_test key is refused in production (and only there)", async () => {
  await withEnv(
    {
      ...VALID_DUAL,
      NODE_ENV: "production",
      CLERK_JWT_KEY: "-----BEGIN PUBLIC KEY-----\nMA==\n-----END PUBLIC KEY-----",
      CLERK_WEBHOOK_SIGNING_SECRET: "whsec_dGVzdA==",
    },
    () => {
      assert.throws(() => clerkConfig(), /test key — production requires sk_live_/);
    },
  );
  // Staging accepts sk_test_ (pre-prod instances use test keys)…
  await withEnv(
    {
      ...VALID_DUAL,
      NODE_ENV: "staging",
      CLERK_JWT_KEY: "-----BEGIN PUBLIC KEY-----\nMA==\n-----END PUBLIC KEY-----",
      CLERK_WEBHOOK_SIGNING_SECRET: "whsec_dGVzdA==",
    },
    () => {
      assert.equal(clerkConfig().mode, "dual");
    },
  );
});

test("clerkConfig: staging without a webhook signing secret or JWT key fails closed", async () => {
  await withEnv({ ...VALID_DUAL, NODE_ENV: "staging" }, () => {
    assert.throws(
      () => clerkConfig(),
      (e: unknown) => {
        const msg = String(e);
        assert.match(msg, /CLERK_WEBHOOK_SIGNING_SECRET is required in production\/staging/);
        assert.match(msg, /CLERK_JWT_KEY \(networkless verification\) is required/);
        return true;
      },
    );
  });
});

test("clerkConfig: development tolerates missing webhook secret and jwt key", async () => {
  await withEnv({ ...VALID_DUAL }, () => {
    const cfg = clerkConfig();
    assert.equal(cfg.mode, "dual");
    assert.equal(cfg.webhookSigningSecret, null);
    assert.equal(cfg.jwtKey, null);
    assert.deepEqual(cfg.authorizedParties, [
      "https://app.test.aivo",
      "https://district.test.aivo",
    ]);
    // Issuer is normalized without a trailing slash.
    assert.equal(cfg.issuer, "https://clerk.test.aivo");
  });
});

test("clerkConfig: boolean env parsing — 1/true (any case) on, everything else off, social defaults on", async () => {
  await withEnv(
    {
      ...VALID_DUAL,
      CLERK_PARENT_SIGNUP_ENABLED: "1",
      CLERK_SMS_ENABLED: "TRUE",
      CLERK_MIGRATION_ENABLED: "true",
    },
    () => {
      const cfg = clerkConfig();
      assert.equal(cfg.parentSignupEnabled, true);
      assert.equal(cfg.smsEnabled, true);
      assert.equal(cfg.migrationEnabled, true);
      assert.equal(cfg.socialEnabled, true, "CLERK_SOCIAL_ENABLED defaults true");
    },
  );
  await withEnv(
    {
      ...VALID_DUAL,
      CLERK_PARENT_SIGNUP_ENABLED: "0",
      CLERK_SMS_ENABLED: "no",
      CLERK_SOCIAL_ENABLED: "false",
      CLERK_MIGRATION_ENABLED: "",
    },
    () => {
      const cfg = clerkConfig();
      assert.equal(cfg.parentSignupEnabled, false);
      assert.equal(cfg.smsEnabled, false, "'no' is not a truthy boolean");
      assert.equal(cfg.socialEnabled, false, "explicit false overrides the social default");
      assert.equal(cfg.migrationEnabled, false, "empty string means unset → fallback");
    },
  );
});

test("clerkConfig: memoized until _resetClerkConfigCache is called", async () => {
  await withEnv({ ...VALID_DUAL }, () => {
    const first = clerkConfig();
    process.env.CLERK_ISSUER = "https://clerk.other.aivo";
    assert.equal(clerkConfig(), first, "same object — env change invisible until reset");
    _resetClerkConfigCache();
    assert.equal(clerkConfig().issuer, "https://clerk.other.aivo");
  });
});

test("assertClerkBootConfig: AUTH_PROVIDER typo is fatal in prod-like, a warning in dev", async () => {
  await withEnv({ AUTH_PROVIDER: "clerc", NODE_ENV: "production" }, () => {
    assert.throws(
      () => assertClerkBootConfig(captureLogger([])),
      /AUTH_PROVIDER="clerc" is not one of legacy\|dual\|clerk/,
    );
  });
  await withEnv({ AUTH_PROVIDER: "clerc", NODE_ENV: "staging" }, () => {
    assert.throws(() => assertClerkBootConfig(captureLogger([])), /not one of legacy\|dual\|clerk/);
  });
  await withEnv({ AUTH_PROVIDER: "clerc" }, () => {
    const logs: CapturedLog[] = [];
    assertClerkBootConfig(captureLogger(logs)); // must NOT throw in dev
    assert.ok(
      logs.some((l) => l.level === "warn" && /treating as legacy/.test(l.message)),
      "dev typo must be loudly warned about",
    );
    // The typo still resolves to legacy → Clerk stays off.
    assert.ok(logs.some((l) => l.level === "info" && /disabled/.test(l.message)));
  });
});

test("assertClerkBootConfig: unusable Clerk config is fatal in prod-like, a warning in dev", async () => {
  // dual mode with nothing configured.
  await withEnv({ AUTH_PROVIDER: "dual", NODE_ENV: "production" }, () => {
    assert.throws(() => assertClerkBootConfig(captureLogger([])), /clerk configuration invalid/);
  });
  await withEnv({ AUTH_PROVIDER: "dual", NODE_ENV: "staging" }, () => {
    assert.throws(() => assertClerkBootConfig(captureLogger([])), /clerk configuration invalid/);
  });
  await withEnv({ AUTH_PROVIDER: "dual" }, () => {
    const logs: CapturedLog[] = [];
    assertClerkBootConfig(captureLogger(logs)); // dev: warn + continue
    assert.ok(
      logs.some((l) => l.level === "warn" && /misconfigured/.test(l.message)),
      "dev misconfiguration must warn",
    );
  });
});

test("assertClerkBootConfig: valid dual config boots and logs enabled; legacy logs disabled", async () => {
  await withEnv({ ...VALID_DUAL }, () => {
    const logs: CapturedLog[] = [];
    assertClerkBootConfig(captureLogger(logs));
    assert.ok(logs.some((l) => l.level === "info" && /enabled \(AUTH_PROVIDER=dual\)/.test(l.message)));
  });
  await withEnv({}, () => {
    const logs: CapturedLog[] = [];
    assertClerkBootConfig(captureLogger(logs));
    assert.ok(logs.some((l) => l.level === "info" && /disabled \(AUTH_PROVIDER=legacy\)/.test(l.message)));
  });
});
