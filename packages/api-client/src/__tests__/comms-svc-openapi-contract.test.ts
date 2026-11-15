/**
 * Round-one follow-up (lane K): comms-svc's document is GENERATED.
 *
 * openapi/comms-svc.json and src/comms-svc.ts were a hand snapshot no command
 * reproduced, so POST /api/comms/push still advertised a 404 the route stopped
 * sending in X28 (an unknown user is the same 403 as another tenant's) and the
 * summary still said "currently a stub". scripts/dump-openapi.mjs now boots
 * comms-svc's buildApp() like the other services, and api:generate / api:check
 * cover it. `pnpm --filter @aivo/api-client run api:check` stays the
 * authoritative regenerate-and-diff gate; this companion needs no dist/.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(HERE, "..", "..");
const read = (...rel: string[]) => readFileSync(path.join(PKG, ...rel), "utf8");
const json = (...rel: string[]) => JSON.parse(read(...rel));

describe("comms-svc generated contract", () => {
  it("dump-openapi.mjs generates comms-svc and api:generate / api:check cover it", () => {
    expect(read("scripts", "dump-openapi.mjs")).toMatch(/name:\s*"comms-svc"/);
    const scripts = json("package.json").scripts as Record<string, string>;
    expect(scripts["api:generate"]).toContain("openapi-typescript openapi/comms-svc.json -o src/comms-svc.ts");
    expect(scripts["api:check"]).toContain("src/comms-svc.ts");
  });

  it("POST /api/comms/push lists exactly the statuses it sends (no 404)", () => {
    const op = json("openapi", "comms-svc.json").paths["/api/comms/push"].post;
    expect(op.operationId).toBe("sendPush");
    expect(Object.keys(op.responses).sort()).toEqual(["200", "400", "401", "403", "429"]);
    expect(op.summary).not.toMatch(/stub/i);
    const types = read("src", "comms-svc.ts");
    const sendPush = types.slice(types.indexOf("    sendPush: {"));
    expect(sendPush.slice(0, sendPush.indexOf("\n    };\n"))).not.toMatch(/\n\s+404: \{/);
  });

  it("the document is the service's: the Speech Buddy safety route is in it", () => {
    const spec = json("openapi", "comms-svc.json");
    expect(spec.paths["/api/comms/internal/speech-buddy-safety"]?.post?.operationId).toBe(
      "internalSendSpeechBuddySafetyAlert",
    );
  });
});
