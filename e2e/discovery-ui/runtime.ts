import { createHmac } from "node:crypto";
import type { BaselineStack } from "../utils/baseline-stack/client";

export interface DiscoveryUiRuntime {
  webUrl: string;
  cookieSecret: string;
  stack: Pick<
    BaselineStack,
    | "assessmentUrl"
    | "familyUrl"
    | "dgovUrl"
    | "commsUrl"
    | "brainUrl"
    | "learningUrl"
    | "recommendationUrl"
    | "engagementUrl"
    | "identityUrl"
    | "sidecarUrl"
    | "databaseUrl"
    | "internalToken"
  >;
}

export function readDiscoveryUiRuntime(): DiscoveryUiRuntime {
  const value = process.env.DISCOVERY_UI_RUNTIME_JSON;
  if (!value) throw new Error("DISCOVERY_UI_RUNTIME_JSON is required");
  return JSON.parse(value) as DiscoveryUiRuntime;
}

async function sidecarPost<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(`baseline sidecar ${url} failed (${response.status}): ${json.error}`);
  return json;
}

export function stackFromRuntime(runtime: DiscoveryUiRuntime): BaselineStack {
  const { sidecarUrl } = runtime.stack;
  return {
    ...runtime.stack,
    logs: [],
    sql: async <T,>(sql: string, params: unknown[] = []) => {
      const result = await sidecarPost<{ rows: T[] }>(`${sidecarUrl}/sql`, { sql, params });
      return result.rows;
    },
    signJwt: async (payload, expiresIn) => {
      const result = await sidecarPost<{ token: string }>(`${sidecarUrl}/sign-jwt`, {
        payload,
        expiresIn,
      });
      return result.token;
    },
    drainFamilyOutbox: () =>
      sidecarPost(`${sidecarUrl}/drain-family-outbox`, {}),
    drainAssessmentOutbox: () =>
      sidecarPost(`${sidecarUrl}/drain-assessment-outbox`, {}),
    stop: async () => undefined,
  };
}

export function sealSessionCookie(
  claims: Record<string, unknown>,
  secret: string,
): string {
  const encode = (value: Buffer) => value.toString("base64url");
  const header = encode(Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = encode(Buffer.from(
    JSON.stringify({ s: claims, iat: Math.floor(Date.now() / 1000) }),
  ));
  const signature = createHmac("sha256", secret)
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${signature}`;
}
