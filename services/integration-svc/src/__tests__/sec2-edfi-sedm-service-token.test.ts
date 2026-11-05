/**
 * SEC-2: the Ed-Fi SEDM export reads iep-svc with integration-svc's signed
 * service token (caller integration-svc, audience iep-svc, the export tenant
 * as a signed claim), not a user-style JWT: integration-svc no longer holds
 * the identity signing key (verify-only mode), so minting one would throw.
 */
import { afterEach, describe, expect, it } from "vitest";
import { generateServiceKeyPair, verifyServiceToken } from "@aivo/security";
import {
  createHttpEdFiSedmSourceClient,
  edfiSedmServiceHeaders,
} from "../connectors/edfi_sedm/source-client.js";

const ENV = [
  "SERVICE_SIGNING_KEY",
  "SERVICE_NAME",
  "SERVICE_PUBLIC_KEYS_JSON",
  "AIVO_SERVICE_AUTH_MODE",
  "INTERNAL_SERVICE_TOKEN",
  "JWT_PRIVATE_KEY",
] as const;
const saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
const keys = generateServiceKeyPair();

function configure(mode?: string) {
  process.env.SERVICE_SIGNING_KEY = keys.privateKeyPem;
  process.env.SERVICE_NAME = "integration-svc";
  process.env.SERVICE_PUBLIC_KEYS_JSON = JSON.stringify({ "integration-svc": keys.publicKeyPem });
  process.env.INTERNAL_SERVICE_TOKEN = "integration-legacy-secret";
  delete process.env.JWT_PRIVATE_KEY; // verify-only: integration-svc cannot mint user JWTs
  if (mode) process.env.AIVO_SERVICE_AUTH_MODE = mode;
  else delete process.env.AIVO_SERVICE_AUTH_MODE;
}

afterEach(() => {
  for (const k of ENV) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

describe("Ed-Fi SEDM export service credential", () => {
  it("is a signed service token for iep-svc carrying the export tenant (plus the legacy secret in accept mode)", async () => {
    configure();
    const headers = await edfiSedmServiceHeaders("tnt-1");
    expect(headers.authorization).toBeUndefined();
    const verified = verifyServiceToken(headers["x-aivo-service-token"]!, { expectedAudience: "iep-svc" });
    expect(verified.serviceName).toBe("integration-svc");
    expect(verified.tenantId).toBe("tnt-1");
    expect(headers["x-internal-service"]).toBe("integration-svc");
    expect(headers["x-tenant-id"]).toBe("tnt-1");
    expect(headers["x-service-token"]).toBe("integration-legacy-secret");
    expect(() => verifyServiceToken(headers["x-aivo-service-token"]!, { expectedAudience: "integration-svc" })).toThrow();
  });

  it("sends only the signed token in enforce mode", async () => {
    configure("enforce");
    const headers = await edfiSedmServiceHeaders("tnt-1");
    expect(headers["x-service-token"]).toBeUndefined();
    expect(typeof headers["x-aivo-service-token"]).toBe("string");
  });

  it("the source client presents those headers (and the drilldown reason) on every read", async () => {
    configure();
    const seen: Array<Record<string, string>> = [];
    const client = createHttpEdFiSedmSourceClient({
      baseUrl: "http://iep-svc",
      getAuthHeaders: edfiSedmServiceHeaders,
      fetchImpl: (async (_url: string, init: { headers: Record<string, string> }) => {
        seen.push(init.headers);
        return new Response(JSON.stringify({ id: "p1" }), { status: 200, headers: { "content-type": "application/json" } });
      }) as unknown as typeof fetch,
    });
    const result = await client.getPlan("tnt-9", "p1");
    expect(result.ok).toBe(true);
    expect(seen[0]!.authorization).toBeUndefined();
    expect(seen[0]!["x-support-reason"]).toBe("edfi_sedm_61_export");
    expect(verifyServiceToken(seen[0]!["x-aivo-service-token"]!, { expectedAudience: "iep-svc" }).tenantId).toBe("tnt-9");
  });
});
