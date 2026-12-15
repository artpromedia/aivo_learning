import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { createDb, closeDb, tenants, integrationConnections } from "@aivo/db";
import {
  assertProviderTokenEncryptionReady,
  decryptConnectionCredentials,
  encryptConnectionCredentials,
  reencryptConnectionCredentials,
} from "../lib/credentials.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const DATABASE_URL = process.env.DATABASE_URL;
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

describe("D20 Phase B Proposal 7: dedicated provider-token encryption key, kid rotation & boot refusal", () => {
  const key1 = crypto.randomBytes(32).toString("hex");
  const key2 = crypto.randomBytes(32).toString("hex");

  it("refuses production boot when INTEGRATION_TOKEN_ENCRYPTION_KEY is missing, malformed, or reuses AUTH_SECRET", () => {
    expect(() => assertProviderTokenEncryptionReady({ NODE_ENV: "production" })).toThrow(
      /INTEGRATION_TOKEN_ENCRYPTION_KEY/,
    );
    expect(() =>
      assertProviderTokenEncryptionReady({
        NODE_ENV: "production",
        INTEGRATION_TOKEN_ENCRYPTION_KEY: "too-short",
      }),
    ).toThrow(/32 bytes/);
    expect(() =>
      assertProviderTokenEncryptionReady({
        NODE_ENV: "production",
        AUTH_SECRET: key1,
        INTEGRATION_TOKEN_ENCRYPTION_KEY: key1,
      }),
    ).toThrow(/distinct from AUTH_SECRET/);

    // Valid distinct key passes
    expect(() =>
      assertProviderTokenEncryptionReady({
        NODE_ENV: "production",
        AUTH_SECRET: key2,
        INTEGRATION_TOKEN_ENCRYPTION_KEY: key1,
      }),
    ).not.toThrow();
  });

  it("encrypts with v2 + kid, decrypts across keyring rotation, and rejects tampered AAD/kid", () => {
    const envK1: NodeJS.ProcessEnv = {
      INTEGRATION_TOKEN_ENCRYPTION_KEY: key1,
      INTEGRATION_TOKEN_ENCRYPTION_KID: "k1",
    };
    const enc = encryptConnectionCredentials({ accessToken: "secret-tok-1" }, envK1);
    expect(enc.enc).toBe("v2");
    if (enc.enc === "v2") {
      expect(enc.kid).toBe("k1");
      expect(enc.envelope).not.toContain("secret-tok-1");
    }

    // Rotate active kid to k2 while keeping k1 in keyring -> decrypts k1 and re-encrypts to k2
    const envK2: NodeJS.ProcessEnv = {
      INTEGRATION_TOKEN_ENCRYPTION_KEYRING: JSON.stringify({ k1: key1, k2: key2 }),
      INTEGRATION_TOKEN_ENCRYPTION_KID: "k2",
    };
    expect(decryptConnectionCredentials(enc, envK2)).toEqual({ accessToken: "secret-tok-1" });

    const rotated = reencryptConnectionCredentials(enc, envK2);
    expect(rotated.rotated).toBe(true);
    expect(rotated.credentials.enc).toBe("v2");
    if (rotated.credentials.enc === "v2") {
      expect(rotated.credentials.kid).toBe("k2");
    }
    expect(decryptConnectionCredentials(rotated.credentials, envK2)).toEqual({
      accessToken: "secret-tok-1",
    });

    // Re-running rotation on an already-active kid is a no-op
    expect(reencryptConnectionCredentials(rotated.credentials, envK2).rotated).toBe(false);

    // Tampering with kid fails closed
    const tampered = { ...(rotated.credentials as any), kid: "k1" };
    expect(() => decryptConnectionCredentials(tampered, envK2)).toThrow(/kid mismatch/);
  });

  it.skipIf(SKIP)(
    "real Postgres: persists v2 envelope on integration_connections and rotates legacy v1 row onto v2/k2",
    async () => {
      const db = createDb(DATABASE_URL!);
      const suffix = crypto.randomUUID().slice(0, 8);
      const [tenant] = await db.insert(tenants).values({ name: `D20 P7 ${suffix}` } as any).returning();

      const legacyV1 = encryptConnectionCredentials({ accessToken: "legacy-v1-tok" }, {});
      expect(legacyV1.enc).toBe("v1");

      const [conn] = await db
        .insert(integrationConnections)
        .values({
          tenantId: tenant.id,
          connectorId: "clever",
          connectorName: "Clever",
          connectorType: "sis",
          status: "active",
          credentials: legacyV1,
          config: {},
        } as any)
        .returning();

      try {
        const envV2: NodeJS.ProcessEnv = {
          INTEGRATION_TOKEN_ENCRYPTION_KEYRING: JSON.stringify({ k1: key1, k2: key2 }),
          INTEGRATION_TOKEN_ENCRYPTION_KID: "k2",
        };
        const { rotated, credentials } = reencryptConnectionCredentials(conn.credentials, envV2);
        expect(rotated).toBe(true);
        await db
          .update(integrationConnections)
          .set({ credentials } as any)
          .where(eq(integrationConnections.id, conn.id));

        const [reloaded] = await db
          .select()
          .from(integrationConnections)
          .where(eq(integrationConnections.id, conn.id));
        expect((reloaded.credentials as any).enc).toBe("v2");
        expect((reloaded.credentials as any).kid).toBe("k2");
        expect(decryptConnectionCredentials(reloaded.credentials, envV2)).toEqual({
          accessToken: "legacy-v1-tok",
        });
      } finally {
        await db.delete(integrationConnections).where(eq(integrationConnections.tenantId, tenant.id)).catch(() => {});
        await db.delete(tenants).where(eq(tenants.id, tenant.id)).catch(() => {});
        await closeDb(db);
      }
    },
  );
});
