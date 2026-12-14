import { verify, type KeyObject } from "node:crypto";
import {
  platformPolicyResponseSchema, platformPolicyStatusSchema,
  type PlatformPolicyResponse, type PlatformPolicyStatus,
} from "@aivo/admin-contracts";

type Surface = keyof PlatformPolicyResponse;
type Deployment = NonNullable<PlatformPolicyStatus["data"]>;
type Owner = {
  publicKey: KeyObject;
  surface: Surface;
  revision: string;
  read: (signal: AbortSignal) => Promise<{ payload: string; signature: string }>;
};

/**
 * A deployment configuration is a server-side binding. No key, environment,
 * expected release, endpoint or attestation may come from the request.
 * Leave it absent until both owners publish the approved signed projection.
 */
export interface PolicyBinding {
  environment: string;
  deployment: string;
  planner: Owner;
  ranker: Owner;
}

const missing = (
  surface: Surface, readAt: string, reasonCode: string, state: "unavailable" | "not_configured",
): PlatformPolicyStatus => ({
  source: "admin-svc.policy." + surface, state, reasonCode, readAt,
  data: null, missingSources: [], sourceAsOf: null,
});

async function attest(binding: PolicyBinding, surface: Surface, signal: AbortSignal): Promise<Deployment> {
  const owner = binding[surface];
  const { payload, signature } = await owner.read(signal);
  if (owner.surface !== surface || owner.publicKey.type !== "public" || owner.publicKey.asymmetricKeyType !== "ed25519"
      || typeof payload !== "string" || payload.length > 4096 || !/^[\w-]{86}$/.test(signature)
      || !verify(null,Buffer.from(payload),owner.publicKey,Buffer.from(signature,"base64url"))) {
    throw new Error("policy_signature_invalid");
  }
  const { environment, deployment, surface: claim, ...data } = JSON.parse(payload);
  if (!environment || environment !== binding.environment || !deployment || binding.deployment !== deployment
      || surface !== claim || data.revision !== owner.revision) throw new Error("policy_binding_mismatch");
  // The strict schema rejects extra claims, unknown modes and future verification.
  platformPolicyStatusSchema.parse({
    source: "admin-svc.policy." + surface, state: "ok", reasonCode: null,
    readAt: new Date().toISOString(), sourceAsOf: data.verifiedAt, data, missingSources: [],
  });
  return data;
}

export async function policySummary(binding?: PolicyBinding): Promise<PlatformPolicyResponse> {
  if (!binding?.planner || !binding.ranker) {
    const readAt = new Date().toISOString();
    const absent = (key: Surface) => missing(key,readAt,"owner_attestation_missing","not_configured");
    return platformPolicyResponseSchema.parse({ planner: absent("planner"), ranker: absent("ranker") });
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1000);
  try {
    const [planner, ranker] = await Promise.race([
      Promise.all([attest(binding,"planner",controller.signal),attest(binding,"ranker",controller.signal)]),
      new Promise<never>((_, reject) => controller.signal.addEventListener("abort", () => reject(new Error("deadline")), {once:true})),
    ]);
    const readAt = new Date().toISOString();
    const proven = (key: Surface, data: Deployment) => ({
      source:"admin-svc.policy." + key, state:"ok", data, sourceAsOf:data.verifiedAt, readAt,
      missingSources:[], reasonCode:null,
    });
    return platformPolicyResponseSchema.parse({planner:proven("planner",planner),ranker:proven("ranker",ranker)});
  } catch {
    const readAt = new Date().toISOString();
    const reason = controller.signal.aborted ? "owner_deadline" : "deployment_unverified";
    return {planner:missing("planner",readAt,reason,"unavailable"),ranker:missing("ranker",readAt,reason,"unavailable")};
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}
